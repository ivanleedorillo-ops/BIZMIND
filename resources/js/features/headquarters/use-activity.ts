import { useCallback, useEffect, useRef, useState } from 'react';
import { csrfHeaders } from '@/lib/csrf';
import type { Activity, Snapshot, Socket } from './activity';

type EventsPage = {
    events: Activity[];
    next_after: number;
    has_more: boolean;
    hq: Snapshot;
    server_time_ms?: number;
};

const ACTIVE_WORKFLOW_STATUSES = new Set([
    'queued',
    'running',
    'waiting',
    'reviewing',
    'cancelling',
]);
const ACTIVE_POLL_MS = 450;
const LIVE_RECONCILE_MS = 5000;

function mergeEvents(existing: Activity[], incoming: Activity[]): Activity[] {
    if (!incoming.length) return existing;
    const bySeq = new Map<number, Activity>();
    for (const event of existing) bySeq.set(event.sequence, event);
    let added = false;
    for (const event of incoming) {
        if (!bySeq.has(event.sequence)) added = true;
        bySeq.set(event.sequence, event);
    }
    if (!added) return existing;
    return Array.from(bySeq.values()).sort((a, b) => a.sequence - b.sequence);
}

export function useActivity(
    eventsUrl: string | null,
    initial: Snapshot | null,
    initialEvents: Activity[],
    socket: Socket | null,
) {
    const [snapshot, setSnapshot] = useState<Snapshot | null>(initial);
    const [events, setEvents] = useState<Activity[]>(initialEvents);
    const [connection, setConnection] = useState<
        'connecting' | 'live' | 'polling'
    >('connecting');
    const [unavailable, setUnavailable] = useState(false);
    const [failed, setFailed] = useState(false);
    const [latencyMs, setLatencyMs] = useState<number | null>(null);
    const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);

    const cursor = useRef(initialEvents.at(-1)?.sequence ?? 0);
    const endpointRef = useRef(eventsUrl);
    const reconcile = useRef<() => void>(() => undefined);
    const connectionRef = useRef(connection);
    const statusRef = useRef(initial?.status ?? '');
    const sequenceRef = useRef(initial?.sequence ?? 0);

    useEffect(() => {
        connectionRef.current = connection;
    }, [connection]);

    useEffect(() => {
        statusRef.current = snapshot?.status ?? '';
    }, [snapshot?.status]);

    // Cleanly reset/reconcile when switching to a different workflow within the same mounted office
    if (endpointRef.current !== eventsUrl) {
        endpointRef.current = eventsUrl;
        cursor.current = initialEvents.at(-1)?.sequence ?? 0;
        statusRef.current = initial?.status ?? '';
        sequenceRef.current = initial?.sequence ?? 0;
        setSnapshot(initial);
        setEvents(initialEvents);
        setFailed(false);
        setUnavailable(false);
        setLatencyMs(null);
        setConnection(socket && initial?.channel ? 'connecting' : 'polling');
    } else if (initial && (initial.sequence ?? 0) > sequenceRef.current) {
        sequenceRef.current = initial.sequence ?? 0;
        statusRef.current = initial.status;
        cursor.current = Math.max(
            cursor.current,
            initialEvents.at(-1)?.sequence ?? 0,
        );
        setSnapshot(initial);
        setEvents((current) => mergeEvents(current, initialEvents));
    }

    const channel = snapshot?.channel ?? null;
    const isActive = ACTIVE_WORKFLOW_STATUSES.has(snapshot?.status ?? '');
    const refresh = useCallback(() => reconcile.current(), []);

    useEffect(() => {
        if (!eventsUrl) {
            reconcile.current = () => undefined;
            return;
        }
        const endpoint = eventsUrl;
        const controller = new AbortController();
        let pending = false;
        let requestedAgain = false;
        let revoked = false;
        let timer: number | undefined;

        function scheduleNext() {
            if (revoked || controller.signal.aborted) return;
            if (timer !== undefined) window.clearTimeout(timer);
            const active = ACTIVE_WORKFLOW_STATUSES.has(statusRef.current);
            if (!active) return;
            const interval =
                connectionRef.current === 'live'
                    ? LIVE_RECONCILE_MS
                    : ACTIVE_POLL_MS;
            timer = window.setTimeout(() => {
                if (!document.hidden) void fetchEvents();
                else scheduleNext();
            }, interval);
        }

        async function fetchEvents() {
            if (revoked || controller.signal.aborted) return;
            if (pending) {
                requestedAgain = true;
                return;
            }
            pending = true;
            try {
                let hasMore = true;
                while (hasMore && !controller.signal.aborted) {
                    const url = new URL(endpoint, window.location.origin);
                    url.searchParams.set('hq', '1');
                    url.searchParams.set('after', String(cursor.current));
                    const response = await fetch(url, {
                        signal: controller.signal,
                        headers: { Accept: 'application/json' },
                        cache: 'no-store',
                    });
                    if (
                        controller.signal.aborted ||
                        endpointRef.current !== endpoint
                    )
                        return;
                    if ([401, 403, 404, 419].includes(response.status)) {
                        revoked = true;
                        setUnavailable(true);
                        setEvents([]);
                        setSnapshot(null);
                        return;
                    }
                    if (!response.ok)
                        throw new Error('Activity sync request failed.');
                    const receivedAt = Date.now();
                    const page: EventsPage = await response.json();
                    if (
                        controller.signal.aborted ||
                        endpointRef.current !== endpoint
                    )
                        return;
                    const additions = page.events.filter(
                        (event) => event.sequence > cursor.current,
                    );
                    if (additions.length) {
                        setEvents((current) => mergeEvents(current, additions));
                        const newest = additions.at(-1);
                        const eventMs =
                            newest?.at_ms ??
                            (newest ? Date.parse(newest.at) : NaN);
                        if (Number.isFinite(eventMs)) {
                            setLatencyMs(Math.max(0, receivedAt - eventMs));
                        }
                    } else if (page.server_time_ms) {
                        setLatencyMs(
                            Math.max(0, receivedAt - page.server_time_ms),
                        );
                    }
                    hasMore = page.has_more && page.next_after > cursor.current;
                    cursor.current = Math.max(page.next_after, cursor.current);
                    if (
                        (page.hq.sequence ?? page.next_after) >=
                        sequenceRef.current
                    ) {
                        sequenceRef.current =
                            page.hq.sequence ?? page.next_after;
                        statusRef.current = page.hq.status;
                        setSnapshot(page.hq);
                    }
                    setLastSyncedAt(receivedAt);
                    setFailed(false);
                }
            } catch {
                if (!controller.signal.aborted) setFailed(true);
            } finally {
                pending = false;
                if (requestedAgain && !controller.signal.aborted && !revoked) {
                    requestedAgain = false;
                    void fetchEvents();
                } else {
                    scheduleNext();
                }
            }
        }

        reconcile.current = () => void fetchEvents();
        const checkVisible = () => {
            if (!document.hidden) void fetchEvents();
        };
        document.addEventListener('visibilitychange', checkVisible);
        window.addEventListener('online', checkVisible);
        void fetchEvents();

        return () => {
            controller.abort();
            if (timer !== undefined) window.clearTimeout(timer);
            document.removeEventListener('visibilitychange', checkVisible);
            window.removeEventListener('online', checkVisible);
        };
    }, [eventsUrl]);

    // When connection mode flips while active (e.g., WebSocket drops to polling), kick a quick sync
    useEffect(() => {
        if (isActive && connection === 'polling') {
            refresh();
        }
    }, [connection, isActive, refresh]);

    useEffect(() => {
        if (!socket || !channel) {
            setConnection('polling');
            return;
        }
        let active = true;
        let disconnect: (() => void) | undefined;
        setConnection('connecting');

        void Promise.all([import('laravel-echo'), import('pusher-js')])
            .then(([{ default: Echo }, { default: Pusher }]) => {
                if (!active) return;
                const client = new Pusher(socket.key, {
                    cluster: 'mt1',
                    wsHost: socket.host,
                    wsPort: socket.port,
                    wssPort: socket.port,
                    forceTLS: socket.secure,
                    enabledTransports: socket.secure ? ['wss'] : ['ws'],
                    enableStats: false,
                    channelAuthorization: {
                        transport: 'ajax',
                        endpoint: socket.authUrl,
                        headersProvider: csrfHeaders,
                    },
                });
                const echo = new Echo({
                    broadcaster: 'reverb',
                    client,
                    key: socket.key,
                    withoutInterceptors: true,
                });
                client.connection.bind('disconnected', () => {
                    setConnection('polling');
                });
                client.connection.bind('unavailable', () => {
                    setConnection('polling');
                });
                echo.private(channel)
                    .listen('.workflow.activity', refresh)
                    .subscribed(() => {
                        setConnection('live');
                        refresh();
                    })
                    .error(() => {
                        setConnection('polling');
                        refresh();
                    });
                disconnect = () => {
                    client.connection.unbind('disconnected');
                    client.connection.unbind('unavailable');
                    echo.leave(channel);
                    echo.disconnect();
                };
            })
            .catch(() => {
                if (active) setConnection('polling');
            });

        return () => {
            active = false;
            disconnect?.();
        };
    }, [channel, refresh, socket]);

    return {
        snapshot,
        events,
        connection: channel ? connection : 'polling',
        failed,
        unavailable,
        latencyMs,
        lastSyncedAt,
        refresh,
    };
}

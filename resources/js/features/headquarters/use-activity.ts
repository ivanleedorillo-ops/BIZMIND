import { useCallback, useEffect, useRef, useState } from 'react';
import { csrfHeaders } from '@/lib/csrf';
import type { Activity, Snapshot, Socket } from './activity';

type Replay = {
    events: Activity[];
    next_after: number;
    has_more: boolean;
    hq: Snapshot;
};

export function useActivity(
    eventsUrl: string | null,
    initial: Snapshot | null,
    initialEvents: Activity[],
    socket: Socket | null,
) {
    const [snapshot, setSnapshot] = useState<Snapshot | null>(initial);
    const [events, setEvents] = useState(initialEvents);
    const [connection, setConnection] = useState<
        'connecting' | 'live' | 'polling'
    >('connecting');
    const [unavailable, setUnavailable] = useState(false);
    const [failed, setFailed] = useState(false);
    const cursor = useRef(initialEvents.at(-1)?.sequence ?? 0);
    const reconcile = useRef<() => void>(() => undefined);
    const channel = snapshot?.channel ?? null;
    const refresh = useCallback(() => reconcile.current(), []);

    useEffect(() => {
        if (!eventsUrl) return;
        const endpoint = eventsUrl;
        const controller = new AbortController();
        let pending = false;
        let requestedAgain = false;
        let revoked = false;

        async function replay() {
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
                    if ([401, 403, 404, 419].includes(response.status)) {
                        revoked = true;
                        setUnavailable(true);
                        setEvents([]);
                        setSnapshot(null);
                        return;
                    }
                    if (!response.ok) throw new Error('Replay request failed.');
                    const page: Replay = await response.json();
                    if (controller.signal.aborted) return;
                    const additions = page.events.filter(
                        (event) => event.sequence > cursor.current,
                    );
                    if (additions.length)
                        setEvents((current) => [...current, ...additions]);
                    hasMore = page.has_more && page.next_after > cursor.current;
                    cursor.current = Math.max(page.next_after, cursor.current);
                    setSnapshot(page.hq);
                    setFailed(false);
                }
            } catch {
                if (!controller.signal.aborted) setFailed(true);
            } finally {
                pending = false;
                if (requestedAgain && !controller.signal.aborted && !revoked) {
                    requestedAgain = false;
                    void replay();
                }
            }
        }

        reconcile.current = () => void replay();
        const checkVisible = () => {
            if (!document.hidden) void replay();
        };
        const timer = window.setInterval(checkVisible, 4500);
        document.addEventListener('visibilitychange', checkVisible);
        window.addEventListener('online', checkVisible);
        void replay();

        return () => {
            controller.abort();
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', checkVisible);
            window.removeEventListener('online', checkVisible);
        };
    }, [eventsUrl]);

    useEffect(() => {
        if (!socket || !channel) return;
        let active = true;
        let disconnect: (() => void) | undefined;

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
        refresh,
    };
}

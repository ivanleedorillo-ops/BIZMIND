import { Head, Link, router } from '@inertiajs/react';
import {
    Activity as ActivityIcon,
    ArrowDown,
    ArrowLeft,
    CircleAlert,
    Coffee,
    DoorOpen,
    Gamepad2,
    MonitorCog,
    Play,
    Radio,
    Sofa,
    Sprout,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    agentState,
    stateLabel,
    taskLabel,
} from '@/features/headquarters/activity';
import type {
    Activity,
    RoleCode,
    Selection,
    Snapshot,
    Socket,
    State,
    Task,
} from '@/features/headquarters/activity';
import Office from '@/features/headquarters/office';
import type {
    NeedEdit,
    OfficeSuggestion,
} from '@/features/headquarters/office';
import {
    AgentPortrait,
    ObjectInspector,
    PersonalityInspector,
    RoomInspector,
} from '@/features/headquarters/office-inspectors';
import {
    meetingRoles,
    officeDutyStates,
} from '@/features/headquarters/office-life';
import type {
    OfficeLifeSnapshot,
    OfficeLifeStatus,
} from '@/features/headquarters/office-life';
import { roomIds, rooms, stations } from '@/features/headquarters/office-map';
import type { Room } from '@/features/headquarters/office-map';
import {
    activities,
    personalities,
} from '@/features/headquarters/office-personalities';
import { useActivity } from '@/features/headquarters/use-activity';
import OfficeWorkspace, {
    OfficeFileDrop,
    OfficeNextStep,
    workspaceDocument,
} from '@/features/headquarters/workspace';
import type { Workspace } from '@/features/headquarters/workspace';
import { workflowNotes } from '@/features/headquarters/office-work-notes';
import {
    eventLabel,
    workflowError,
    workflowTime,
    workflowTitle,
} from '@/lib/workflow-display';
import type { WorkflowBusiness, WorkflowSummary } from '@/lib/workflow-display';
import { cn } from '@/lib/utils';

type Props = {
    business: WorkflowBusiness;
    workflow: WorkflowSummary | null;
    snapshot: Snapshot | null;
    events: Activity[];
    eventsUrl: string | null;
    socket: Socket | null;
    followUrl: string | null;
    workspace?: Workspace | null;
};

const surface = 'pixel-panel';
const number = new Intl.NumberFormat();
const estimate = (micro: number) => `USD ${(micro / 1_000_000).toFixed(6)}`;
const roomButtons = [
    { room: 'kitchen', name: 'Kitchen', icon: Coffee },
    { room: 'lounge', name: 'Lounge', icon: Sofa },
    { room: 'recreation', name: 'Recreation', icon: Gamepad2 },
    { room: 'garden', name: 'Garden', icon: Sprout },
] as const;
const idleAgents: Record<RoleCode, State> = {
    A01: 'idle',
    A02: 'idle',
    A03: 'idle',
    A04: 'idle',
    A05: 'idle',
};
const replayTypes = new Set([
    'task_assigned',
    'task_started',
    'meeting_started',
    'task_completed',
    'task_failed',
    'workflow_cancelled',
    'workflow_failed',
]);
const stateClasses: Record<State, string> = {
    idle: 'text-muted-foreground',
    queued: 'text-amber-700 dark:text-amber-300',
    working: 'text-emerald-700 dark:text-emerald-300',
    meeting: 'text-violet-700 dark:text-violet-300',
    waiting: 'text-amber-700 dark:text-amber-300',
    complete: 'text-emerald-700 dark:text-emerald-300',
    error: 'text-rose-700 dark:text-rose-300',
    cancelled: 'text-muted-foreground',
};

export default function Headquarters(props: Props) {
    return (
        <HeadquartersView
            key={props.workflow?.url ?? props.business.url}
            {...props}
        />
    );
}

function HeadquartersView({
    business,
    workflow,
    snapshot: initial,
    events: initialEvents,
    eventsUrl,
    socket,
    followUrl,
    workspace,
}: Props) {
    const {
        snapshot: activity,
        events,
        connection,
        failed,
        unavailable,
        refresh,
    } = useActivity(eventsUrl, initial, initialEvents, socket);
    const officeUrl = workspace?.officeUrl;
    const documentRunId = workflow?.id;
    const snapshot = useMemo(() => {
        if (!activity || !officeUrl || !documentRunId) return activity;
        return {
            ...activity,
            documents: {
                analytics: workspaceDocument(
                    officeUrl,
                    'analytics',
                    'snapshot',
                    activity.documents.analytics,
                    documentRunId,
                ),
                forecast: workspaceDocument(
                    officeUrl,
                    'forecast',
                    'forecast',
                    activity.documents.forecast,
                    documentRunId,
                ),
                report: workspaceDocument(
                    officeUrl,
                    'plan',
                    'report',
                    activity.documents.report,
                    documentRunId,
                ),
            },
        };
    }, [activity, officeUrl, documentRunId]);
    const currentRun =
        workflow && snapshot
            ? {
                  ...workflow,
                  status: snapshot.status,
                  active: !['completed', 'failed', 'cancelled'].includes(
                      snapshot.status,
                  ),
              }
            : workflow;
    useEffect(() => {
        if (
            workspace?.panel === 'plan' &&
            !workspace.content &&
            snapshot?.documents.report
        ) {
            router.reload({ only: ['workspace'] });
        }
    }, [workspace?.panel, workspace?.content, snapshot?.documents.report]);
    const [selection, setSelection] = useState<Selection>('A01');
    const [replay, setReplay] = useState<number | null>(null);
    const [playOffice, setPlayOffice] = useState(true);
    const [life, setLife] = useState<OfficeLifeSnapshot>({});
    const [needEdit, setNeedEdit] = useState<NeedEdit | null>(null);
    const [suggestion, setSuggestion] = useState<OfficeSuggestion | null>(null);
    const [accessEnded, setAccessEnded] = useState(false);
    const [visible, setVisible] = useState(
        () => typeof document === 'undefined' || !document.hidden,
    );
    const frames = useMemo(
        () => events.filter((event) => replayTypes.has(event.type)),
        [events],
    );
    const states = useMemo(
        () =>
            snapshot
                ? {
                      A01: agentState('A01', snapshot),
                      A02: agentState('A02', snapshot),
                      A03: agentState('A03', snapshot),
                      A04: agentState('A04', snapshot),
                      A05: agentState('A05', snapshot),
                  }
                : idleAgents,
        [snapshot],
    );
    const scene = useMemo(
        () =>
            replay === null ? states : replayStates(frames.slice(0, replay)),
        [frames, replay, states],
    );
    const notes = useMemo(
        () =>
            workflowNotes(
                scene,
                replay === null ? events : frames.slice(0, replay),
                snapshot,
                replay !== null,
            ),
        [scene, events, frames, snapshot, replay],
    );
    const watchNewRun =
        followUrl &&
        replay === null &&
        !['queued', 'running', 'waiting', 'reviewing'].includes(
            snapshot?.status ?? '',
        );
    const workflowId = workflow?.id ?? null;

    useEffect(() => {
        const update = () => setVisible(!document.hidden);
        document.addEventListener('visibilitychange', update);
        return () => document.removeEventListener('visibilitychange', update);
    }, []);

    useEffect(() => {
        if (!visible || replay === null || replay >= frames.length) return;
        const delay =
            frames[replay - 1]?.type === 'meeting_started' ? 7300 : 680;
        const timer = window.setTimeout(() => setReplay(replay + 1), delay);
        return () => window.clearTimeout(timer);
    }, [frames, replay, visible]);

    useEffect(() => {
        if (!watchNewRun || !followUrl || !visible) return;
        const controller = new AbortController();
        let checking = false;
        let reloading = false;
        async function check(url: string) {
            if (checking || reloading || controller.signal.aborted) return;
            checking = true;
            try {
                const response = await fetch(url, {
                    signal: controller.signal,
                    headers: { Accept: 'application/json' },
                    cache: 'no-store',
                });
                if ([401, 403, 404, 419].includes(response.status)) {
                    setAccessEnded(true);
                    controller.abort();
                    return;
                }
                if (!response.ok) return;
                const { workflow_id } = (await response.json()) as {
                    workflow_id: number | null;
                };
                if (!controller.signal.aborted && workflow_id !== workflowId) {
                    reloading = true;
                    router.reload({
                        onFinish: () => {
                            reloading = false;
                        },
                    });
                }
            } catch {
                // The next visible poll can retry a temporary connection failure.
            } finally {
                checking = false;
            }
        }
        const timer = window.setInterval(() => void check(followUrl), 4500);
        void check(followUrl);
        return () => {
            window.clearInterval(timer);
            controller.abort();
        };
    }, [followUrl, visible, watchNewRun, workflowId]);

    if (unavailable || accessEnded) {
        return (
            <div className="mx-auto max-w-2xl p-8">
                <Head title="Headquarters access" />
                <h1 className="text-2xl font-semibold">
                    Headquarters is unavailable
                </h1>
                <p className="my-4 text-sm text-muted-foreground">
                    Your access ended or the office was disabled. Reopen your
                    authorized businesses to continue.
                </p>
                <Button asChild>
                    <Link href="/businesses">Your businesses</Link>
                </Button>
            </div>
        );
    }

    const meeting = scene.A04 === 'meeting';
    const displayedState = (role: RoleCode) =>
        meeting && meetingRoles.has(role) ? 'meeting' : scene[role];
    const simulated = playOffice && !failed && replay === null;
    const celebration =
        replay === null
            ? (events.findLast((event) => event.type === 'workflow_completed')
                  ?.sequence ?? null)
            : null;
    const selectedRoom = selection in rooms ? (selection as Room) : null;
    const selectedAgent = stations.find(
        (station) => station.role === selection,
    )?.role;
    const status = failed
        ? 'Reconnecting'
        : connection === 'live'
          ? 'Live'
          : connection === 'connecting'
            ? 'Connecting'
            : 'Periodic updates';

    const printingPlan =
        workspace?.panel === 'plan' && Boolean(workspace.content);
    const officeFloor = (
        <Office
            state={{
                agents: scene,
                meeting,
                selection,
                enabled: simulated,
                replay: replay !== null,
                celebration,
                notes,
            }}
            onSelect={setSelection}
            onLife={setLife}
            needEdit={needEdit}
            suggestion={suggestion}
        />
    );

    return (
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 py-6 md:px-7 md:py-8">
            <Head title="AI Headquarters" />
            <Link
                href={
                    workspace || followUrl
                        ? business.url
                        : (workflow?.url ?? business.url)
                }
                className={cn(
                    'flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground',
                    printingPlan && 'print:hidden',
                )}
            >
                <ArrowLeft className="size-4" aria-hidden="true" />
                {workspace || followUrl ? business.name : 'Workflow activity'}
            </Link>
            <header
                className={cn(
                    'pixel-panel pixel-grid flex flex-wrap items-end justify-between gap-4 p-4 md:p-5',
                    printingPlan && 'print:hidden',
                )}
            >
                <div>
                    <h1 className="pixel-heading">AI Headquarters</h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {business.name}
                        {workflow?.source && ' / ' + workflow.source}
                        {workflow ? ` · ${workflowTitle(workflow)}` : ''}
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {workflow && (
                        <span
                            data-connection={
                                failed ? 'reconnecting' : connection
                            }
                            role="status"
                            className="inline-flex items-center gap-2 rounded-sm border bg-card px-2.5 py-1.5 font-mono text-[11px] font-medium"
                        >
                            <Radio
                                className={cn(
                                    'size-3.5',
                                    connection === 'live' && !failed
                                        ? 'text-emerald-600'
                                        : 'text-muted-foreground',
                                )}
                                aria-hidden="true"
                            />
                            {status}
                        </span>
                    )}
                    <span
                        className="rounded-sm border bg-card px-2.5 py-1.5 font-mono text-[11px] font-medium capitalize"
                        aria-label={
                            snapshot ? `Workflow ${snapshot.status}` : undefined
                        }
                    >
                        {snapshot?.status ?? 'No analysis yet'}
                    </span>
                    {!workspace && snapshot?.documents.report && (
                        <Button asChild size="sm">
                            <Link href={snapshot.documents.report}>
                                Open plan
                            </Link>
                        </Button>
                    )}
                    {workspace && (
                        <Button asChild size="sm" variant="ghost">
                            <a href="#hq-workspace">
                                Workspace <ArrowDown aria-hidden="true" />
                            </a>
                        </Button>
                    )}
                    {workspace?.cancelUrl && currentRun?.active && (
                        <Button asChild size="sm" variant="outline">
                            <Link
                                as="button"
                                method="post"
                                href={workspace.cancelUrl}
                            >
                                Cancel run
                            </Link>
                        </Button>
                    )}
                    {!workflow && !workspace && (
                        <Button asChild size="sm" variant="outline">
                            <Link href={business.workflowsUrl}>
                                Analysis workflows
                            </Link>
                        </Button>
                    )}
                </div>
            </header>
            {workspace && (
                <OfficeNextStep
                    workspace={workspace}
                    workflow={currentRun}
                    reportUrl={snapshot?.documents.report}
                />
            )}
            <div
                className={cn(
                    'grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] xl:grid-cols-[minmax(0,1fr)_21rem]',
                    printingPlan && 'print:hidden',
                )}
            >
                <section
                    aria-label="Office floor"
                    className="min-w-0 space-y-3 rounded-md border border-[#344e47] bg-[#162a29] p-3 text-[#e3f1e7] shadow-[3px_3px_0_var(--surface-edge)] md:p-4"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#294543] px-1 pb-3">
                        <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide">
                            <span
                                aria-hidden="true"
                                className="size-2 bg-[var(--office-mint)]"
                            />
                            Office floor
                        </h2>
                        <div className="flex flex-wrap items-center gap-2">
                            {replay === null && (
                                <button
                                    type="button"
                                    onClick={() => setPlayOffice(!playOffice)}
                                    aria-pressed={!playOffice}
                                    className="rounded-md border border-[#45675f] px-2.5 py-1 text-xs hover:bg-[#254340]"
                                >
                                    {playOffice
                                        ? 'Pause office life'
                                        : 'Resume office life'}
                                </button>
                            )}
                            {replay === null ? (
                                <button
                                    type="button"
                                    disabled={!frames.length}
                                    onClick={() => setReplay(0)}
                                    className="inline-flex items-center gap-1.5 rounded-md border border-[#45675f] px-2.5 py-1 text-xs hover:bg-[#254340] disabled:opacity-45"
                                >
                                    <Play
                                        className="size-3"
                                        aria-hidden="true"
                                    />{' '}
                                    Replay activity
                                </button>
                            ) : (
                                <>
                                    <span className="text-xs text-[#a7c5b8]">
                                        Replay {replay} of {frames.length}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setReplay(null)}
                                        className="rounded-md border border-[#45675f] px-2.5 py-1 text-xs hover:bg-[#254340]"
                                    >
                                        Return to current status
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                    <p className="px-1 text-xs text-[#a7c5b8]">
                        {replay !== null
                            ? 'Recorded workflow replay'
                            : `Office life · simulated${simulated ? '' : ' · paused'}`}
                    </p>
                    {workspace?.uploadUrl ? (
                        <OfficeFileDrop
                            url={workspace.uploadUrl}
                            maxKilobytes={workspace.uploadMaxKilobytes}
                            dataUrl={workspace.links.data}
                        >
                            {officeFloor}
                        </OfficeFileDrop>
                    ) : (
                        officeFloor
                    )}
                    <div
                        aria-label="Agent workstations"
                        className="grid gap-1.5 sm:grid-cols-5"
                    >
                        {stations.map((station) => {
                            const activity = life[station.role]?.activity;
                            const state = displayedState(station.role);
                            return (
                                <button
                                    key={station.role}
                                    type="button"
                                    data-agent-role={station.role}
                                    data-work-state={state}
                                    onClick={() => setSelection(station.role)}
                                    aria-pressed={selection === station.role}
                                    className={cn(
                                        'flex items-start gap-2 rounded-sm border px-2 py-2 text-left text-xs focus-visible:outline-2 focus-visible:outline-[#c3e7d1]',
                                        selection === station.role
                                            ? 'border-[#759a89] bg-[#294641]'
                                            : 'border-[#304b47] bg-[#192f2e] hover:bg-[#223d39]',
                                    )}
                                >
                                    <span
                                        aria-hidden="true"
                                        className="mt-1 size-2 shrink-0"
                                        style={{
                                            backgroundColor: station.color,
                                        }}
                                    />
                                    <span>
                                        <span className="block leading-tight font-medium">
                                            {personalities[station.role].name}
                                        </span>
                                        <span className="mt-0.5 block text-[11px] leading-tight text-[#a7c5b8]">
                                            {station.department}
                                        </span>
                                        <span className="mt-1 block text-[11px] leading-tight text-[#a7c5b8]">
                                            {stateLabel(state)}
                                        </span>
                                        {simulated &&
                                            !officeDutyStates.has(state) &&
                                            activity && (
                                                <span
                                                    data-simulated-activity={
                                                        activity
                                                    }
                                                    className="mt-1 block text-[11px] leading-tight text-emerald-200"
                                                >
                                                    {activities[activity].label}
                                                </span>
                                            )}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </section>
                <aside
                    aria-label="Office inspector"
                    className={cn(surface, 'min-w-0 space-y-4 p-4')}
                >
                    <h2 className="border-b pb-2 text-sm font-semibold">
                        Office inspector
                    </h2>
                    <div className="flex flex-wrap gap-2 border-b pb-3">
                        <RoomButton
                            title="Conference"
                            icon={DoorOpen}
                            selected={selection === 'conference'}
                            onClick={() => setSelection('conference')}
                        />
                        <RoomButton
                            title="Operations"
                            icon={MonitorCog}
                            selected={selection === 'operations'}
                            onClick={() => setSelection('operations')}
                        />
                        {roomButtons.map(({ room, name, icon }) => (
                            <RoomButton
                                key={room}
                                title={name}
                                icon={icon}
                                selected={selection === room}
                                onClick={() => setSelection(room)}
                            />
                        ))}
                        <label className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
                            <span>Go to room</span>
                            <select
                                className="min-w-0 rounded-md border bg-background px-2 py-1.5 text-foreground"
                                value={selectedRoom ?? ''}
                                onChange={(event) =>
                                    setSelection(event.target.value as Room)
                                }
                            >
                                <option value="" disabled>
                                    Choose a room
                                </option>
                                {roomIds.map((room) => (
                                    <option key={room} value={room}>
                                        {rooms[room].title}
                                    </option>
                                ))}
                            </select>
                        </label>
                    </div>
                    {selection === 'operations' && snapshot && workflow ? (
                        <Operations snapshot={snapshot} workflow={workflow} />
                    ) : selection === 'conference' && snapshot ? (
                        <Conference
                            snapshot={snapshot}
                            meeting={meeting}
                            events={events}
                        />
                    ) : selection.startsWith('object:') ? (
                        <ObjectInspector
                            selection={selection}
                            life={replay === null ? life : {}}
                            back={setSelection}
                        />
                    ) : selectedRoom ? (
                        <RoomInspector
                            room={selectedRoom}
                            life={replay === null ? life : {}}
                            inspect={setSelection}
                        />
                    ) : selectedAgent ? (
                        <AgentInspector
                            role={selectedAgent}
                            snapshot={snapshot}
                            events={events}
                            state={displayedState(selectedAgent)}
                            life={
                                replay === null
                                    ? life[selectedAgent]
                                    : undefined
                            }
                            simulated={
                                simulated &&
                                !officeDutyStates.has(
                                    displayedState(selectedAgent),
                                )
                            }
                            editNeed={setNeedEdit}
                            suggest={setSuggestion}
                        />
                    ) : (
                        <div>
                            <h2 className="text-lg font-semibold">
                                {selection === 'conference'
                                    ? 'Conference room'
                                    : 'Operations console'}
                            </h2>
                            <p className="text-sm text-muted-foreground">
                                No analysis run yet.
                            </p>
                        </div>
                    )}
                </aside>
            </div>
            {workspace && (
                <OfficeWorkspace workspace={workspace} workflow={currentRun} />
            )}
            <section
                aria-labelledby="hq-activity"
                className={cn(
                    surface,
                    'p-4 md:px-5',
                    printingPlan && 'print:hidden',
                )}
            >
                <div className="flex items-center justify-between gap-3 border-b pb-3">
                    <h2
                        id="hq-activity"
                        className="flex items-center gap-2 font-semibold"
                    >
                        <ActivityIcon
                            className="size-4 text-muted-foreground"
                            aria-hidden="true"
                        />{' '}
                        Workflow history
                    </h2>
                    {failed && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={refresh}
                        >
                            Refresh activity
                        </Button>
                    )}
                </div>
                <ActivityList events={events} tall />
            </section>
        </div>
    );
}

function RoomButton({
    title,
    icon: Icon,
    selected,
    onClick,
}: {
    title: string;
    icon: typeof DoorOpen;
    selected: boolean;
    onClick: () => void;
}) {
    return (
        <Button
            type="button"
            size="sm"
            variant={selected ? 'secondary' : 'outline'}
            aria-pressed={selected}
            onClick={onClick}
        >
            <Icon aria-hidden="true" className="size-4" /> {title}
        </Button>
    );
}

function replayStates(events: Activity[]): Record<RoleCode, State> {
    const states: Record<RoleCode, State> = {
        A01: 'idle',
        A02: 'idle',
        A03: 'idle',
        A04: 'idle',
        A05: 'idle',
    };
    for (const event of events) {
        const role = event.role_code;
        if (
            event.type === 'workflow_cancelled' ||
            event.type === 'workflow_failed'
        ) {
            for (const { role: code } of stations) {
                if (
                    ['queued', 'working', 'meeting', 'waiting'].includes(
                        states[code],
                    )
                )
                    states[code] = 'cancelled';
            }
        }
        if (role === null) continue;
        if (event.type === 'task_assigned') states[role] = 'queued';
        if (event.type === 'task_started') states[role] = 'working';
        if (event.type === 'meeting_started') states[role] = 'meeting';
        if (event.type === 'task_completed') states[role] = 'complete';
        if (event.type === 'task_failed')
            states[role] = event.status === 'waiting' ? 'waiting' : 'error';
    }
    return states;
}

function duration(task: Task | undefined, events: Activity[]): string {
    if (!task) return '—';
    const history = events.filter((event) => event.task_id === task.id);
    const start = history.findLast((event) => event.type === 'task_started');
    const end = history.findLast(
        (event) =>
            event.type === 'task_completed' || event.type === 'task_failed',
    );
    if (!start || !end || end.sequence < start.sequence) return '—';
    const seconds = Math.max(
        0,
        (Date.parse(end.at) - Date.parse(start.at)) / 1000,
    );
    return seconds < 1
        ? '< 1 second'
        : seconds < 60
          ? `${Math.floor(seconds)} s`
          : `${Math.floor(seconds / 60)} min ${Math.floor(seconds % 60)} s`;
}

function Documents({ documents }: { documents: Snapshot['documents'] }) {
    const links = [
        ['Sales analytics', documents.analytics],
        ['Revenue forecast', documents.forecast],
        ['Strategic plan', documents.report],
    ];
    const available = links.filter(
        (item): item is [string, string] => item[1] !== null,
    );

    return (
        <div className="space-y-2 text-sm">
            <h3 className="font-medium">Workflow documents</h3>
            {available.length ? (
                <ul className="space-y-1.5">
                    {available.map(([label, href]) => (
                        <li key={href}>
                            <Link
                                href={href}
                                className="text-muted-foreground underline decoration-border underline-offset-4 hover:text-foreground"
                            >
                                {label}
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-xs text-muted-foreground">
                    Documents appear when their tasks finish.
                </p>
            )}
        </div>
    );
}

function AgentInspector({
    role,
    snapshot,
    state,
    events,
    life,
    simulated,
    editNeed,
    suggest,
}: {
    role: RoleCode;
    snapshot: Snapshot | null;
    state: State;
    events: Activity[];
    life?: OfficeLifeStatus;
    simulated: boolean;
    editNeed: (edit: NeedEdit) => void;
    suggest: (suggestion: OfficeSuggestion) => void;
}) {
    const station = stations.find((item) => item.role === role);
    if (!station) return null;
    const tasks =
        snapshot?.tasks.filter((task) => task.role_code === role) ?? [];
    const latest = tasks.at(-1);
    const history = events.filter((event) => event.role_code === role);

    return (
        <>
            <div className="flex items-start gap-3">
                <AgentPortrait role={role} />
                <div className="space-y-1">
                    <p className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span
                            className="size-2.5 rounded-sm"
                            style={{ backgroundColor: station.color }}
                        />
                        {station.department}
                    </p>
                    <h2 className="text-lg leading-tight font-semibold">
                        {station.name}
                    </h2>
                    <p
                        className={cn(
                            'text-sm font-medium',
                            stateClasses[state],
                        )}
                    >
                        {taskLabel(role, state, latest?.code)}
                    </p>
                    {life && (
                        <p className="text-xs text-muted-foreground">
                            {life.location
                                ? rooms[life.location].title
                                : 'Hallway'}
                            {life.phase === 'travel' &&
                                life.destination &&
                                life.destination !== life.location &&
                                ` · Going to ${rooms[life.destination].title}`}
                        </p>
                    )}
                </div>
            </div>
            <p className="text-sm text-muted-foreground">{station.task}</p>
            {role === 'A01' && snapshot?.input_file && (
                <div className="rounded-sm border bg-muted p-3 text-sm">
                    <p className="font-medium">Input file</p>
                    <p className="mt-1 break-all">{snapshot.input_file.name}</p>
                    {snapshot.input_file.rows !== null && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            {number.format(snapshot.input_file.rows)} validated
                            records
                        </p>
                    )}
                </div>
            )}
            <dl className="grid grid-cols-2 gap-3 border-y py-3 text-sm">
                <div>
                    <dt className="text-xs text-muted-foreground">
                        Latest duration
                    </dt>
                    <dd className="mt-1 font-medium">
                        {duration(latest, history)}
                    </dd>
                </div>
                <div>
                    <dt className="text-xs text-muted-foreground">
                        Completed tasks
                    </dt>
                    <dd className="mt-1 font-medium">
                        {
                            tasks.filter((task) => task.status === 'completed')
                                .length
                        }
                    </dd>
                </div>
            </dl>
            {latest?.code && (
                <p className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                    <CircleAlert
                        className="size-4 shrink-0"
                        aria-hidden="true"
                    />
                    {workflowError(latest.code)}
                </p>
            )}
            <PersonalityInspector
                role={role}
                life={life}
                simulated={simulated}
                editNeed={editNeed}
                suggest={suggest}
            />
            {snapshot && <Documents documents={snapshot.documents} />}
            <div className="border-t pt-3">
                <h3 className="text-sm font-medium">Agent activity</h3>
                <ActivityList events={history.slice(-4)} />
            </div>
        </>
    );
}

function Conference({
    snapshot,
    meeting,
    events,
}: {
    snapshot: Snapshot;
    meeting: boolean;
    events: Activity[];
}) {
    const review = snapshot.disposition;
    return (
        <>
            <div>
                <h2 className="text-lg font-semibold">Conference room</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                    {meeting ? 'Analyst review in progress' : 'Analyst review'}
                </p>
            </div>
            <div className="border-b pb-3">
                <h3 className="text-sm font-medium">Review participants</h3>
                <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
                    {stations
                        .filter((station) => meetingRoles.has(station.role))
                        .map((station) => (
                            <li key={station.role}>{station.name}</li>
                        ))}
                </ul>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                    <dt className="text-xs text-muted-foreground">
                        Revision rounds
                    </dt>
                    <dd>{snapshot.review_round} of 2</dd>
                </div>
                <div>
                    <dt className="text-xs text-muted-foreground">
                        Accepted findings
                    </dt>
                    <dd>{review?.accepted.length ?? '—'}</dd>
                </div>
                <div>
                    <dt className="text-xs text-muted-foreground">
                        Rejected findings
                    </dt>
                    <dd>{review?.rejected.length ?? '—'}</dd>
                </div>
                <div>
                    <dt className="text-xs text-muted-foreground">
                        Unresolved roles
                    </dt>
                    <dd>{review?.unresolved_roles.length ?? '—'}</dd>
                </div>
            </dl>
            <Documents documents={snapshot.documents} />
            <div className="border-t pt-3">
                <h3 className="text-sm font-medium">Review activity</h3>
                <ActivityList
                    events={events
                        .filter((event) =>
                            [
                                'meeting_started',
                                'report_sent',
                                'revision_requested',
                            ].includes(event.type),
                        )
                        .slice(-4)}
                />
            </div>
        </>
    );
}

function Operations({
    snapshot,
    workflow,
}: {
    snapshot: Snapshot;
    workflow: WorkflowSummary;
}) {
    const rows = [
        [
            'Completed tasks',
            number.format(
                snapshot.tasks.filter((task) => task.status === 'completed')
                    .length,
            ),
        ],
        [
            'Failed tasks',
            number.format(
                snapshot.tasks.filter((task) => task.status === 'failed')
                    .length,
            ),
        ],
        ['Provider attempts', number.format(snapshot.usage.attempts)],
        ['Input tokens', number.format(snapshot.usage.input_tokens)],
        ['Output tokens', number.format(snapshot.usage.output_tokens)],
        [
            workflow.mode === 'mock' ? 'Simulated cost' : 'Estimated API cost',
            estimate(
                workflow.mode === 'mock'
                    ? snapshot.usage.simulated_microusd
                    : snapshot.usage.estimated_microusd,
            ),
        ],
    ];
    if (snapshot.usage.reserved_or_unknown)
        rows.push([
            'Reserved or unknown',
            estimate(snapshot.usage.reserved_or_unknown),
        ]);

    return (
        <>
            <div>
                <h2 className="text-lg font-semibold">Operations console</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                    {workflowTitle(workflow)} · {workflow.model}
                </p>
            </div>
            <dl className="divide-y border-y text-sm">
                {rows.map(([label, value]) => (
                    <div
                        key={label}
                        className="flex flex-wrap justify-between gap-2 py-2"
                    >
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-medium tabular-nums">{value}</dd>
                    </div>
                ))}
            </dl>
            <Documents documents={snapshot.documents} />
        </>
    );
}

function ActivityList({
    events,
    tall = false,
}: {
    events: Activity[];
    tall?: boolean;
}) {
    return events.length ? (
        <ol className={cn('divide-y', tall && 'max-h-[25rem] overflow-auto')}>
            {[...events].reverse().map((event) => (
                <li
                    key={event.sequence}
                    className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5 text-xs"
                >
                    <div>
                        <p className="font-medium">{eventLabel(event.type)}</p>
                        {event.role && (
                            <p className="mt-0.5 text-muted-foreground">
                                {event.role}
                            </p>
                        )}
                    </div>
                    {tall && (
                        <time
                            dateTime={event.at}
                            className="text-muted-foreground"
                        >
                            {workflowTime(event.at)}
                        </time>
                    )}
                </li>
            ))}
        </ol>
    ) : (
        <p className="py-2 text-xs text-muted-foreground">
            No events recorded yet.
        </p>
    );
}

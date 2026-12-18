import { Head, Link, router } from '@inertiajs/react';
import {
    Activity as ActivityIcon,
    CircleAlert,
    Coffee,
    DoorOpen,
    FastForward,
    Gamepad2,
    Layers,
    Loader2,
    MonitorCog,
    PanelRightClose,
    PanelRightOpen,
    Pause,
    Play,
    Radio,
    Sofa,
    Sprout,
    UserRound,
    Workflow as WorkflowIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import {
    agentState,
    stateLabel,
    taskLabel,
    waitingDependency,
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
import { workflowNotes } from '@/features/headquarters/office-work-notes';
import {
    buildStageBeats,
    consumeWorkflowStarted,
} from '@/features/headquarters/workflow-stage';
import {
    OfficeFileDrop,
    OfficeNextAction,
    OfficeUploadTrigger,
    OfficeWorkspaceDock,
    OfficeWorkspaceDrawer,
    useOfficeUpload,
    workspaceDocument,
} from '@/features/headquarters/workspace';
import type { Workspace } from '@/features/headquarters/workspace';
import { cn } from '@/lib/utils';
import {
    eventLabel,
    formatDurationMs,
    workflowError,
    workflowPreciseTime,
    workflowTime,
    workflowTitle,
} from '@/lib/workflow-display';
import type { WorkflowBusiness, WorkflowSummary } from '@/lib/workflow-display';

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

type InspectorTab = 'agent' | 'activity' | 'rooms' | 'workflow';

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

function hasPanelParam(): boolean {
    if (typeof window === 'undefined') return false;
    const params = new URLSearchParams(window.location.search);
    return (
        params.has('panel') ||
        params.has('import') ||
        params.has('report') ||
        params.has('forecast') ||
        params.has('snapshot') ||
        params.has('sale') ||
        window.location.hash === '#hq-workspace'
    );
}

function physicalStatus(
    role: RoleCode,
    state: State,
    actor: OfficeLifeStatus | undefined,
    isFinalBriefing: boolean,
): { inPosition: boolean; badge: string; detail: string | null } {
    const station = stations.find((item) => item.role === role);
    if (!station) {
        return { inPosition: true, badge: stateLabel(state), detail: null };
    }
    const inOffice =
        actor !== undefined &&
        actor.location === station.room &&
        actor.posture >= 1;
    const inConference =
        actor !== undefined &&
        actor.location === 'conference' &&
        actor.posture >= 1;

    if (state === 'working') {
        if (actor && !inOffice) {
            return {
                inPosition: false,
                badge: 'Heading to office',
                detail: `Walking to ${rooms[station.room].title}`,
            };
        }
        return { inPosition: true, badge: stateLabel(state), detail: null };
    }
    if (state === 'meeting') {
        if (actor && !inConference) {
            return {
                inPosition: false,
                badge: 'Joining meeting',
                detail: 'Heading to Conference room',
            };
        }
        if (isFinalBriefing) {
            return {
                inPosition: true,
                badge: 'Briefing',
                detail:
                    role === 'A05'
                        ? 'Presenting published plan'
                        : 'All-hands briefing',
            };
        }
        return { inPosition: true, badge: stateLabel(state), detail: null };
    }
    if (state === 'queued' && actor && !inOffice) {
        return {
            inPosition: false,
            badge: 'On the way',
            detail: `Heading to ${rooms[station.room].title}`,
        };
    }
    return { inPosition: true, badge: stateLabel(state), detail: null };
}

export default function Headquarters(props: Props) {
    // Key by business URL (not workflow URL) so starting or switching runs
    // inside the same workspace keeps the Phaser office mounted and stateful.
    return <HeadquartersView key={props.business.url} {...props} />;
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
        latencyMs,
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
    const [inspectorTab, setInspectorTab] = useState<InspectorTab>('agent');
    const [inspectorOpen, setInspectorOpen] = useState(
        () => typeof window === 'undefined' || window.innerWidth >= 1024,
    );
    const [dockOpen, setDockOpen] = useState(() => hasPanelParam());
    const [dockExpanded, setDockExpanded] = useState(false);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [playOffice, setPlayOffice] = useState(true);
    const [life, setLife] = useState<OfficeLifeSnapshot>({});
    const [needEdit, setNeedEdit] = useState<NeedEdit | null>(null);
    const [suggestion, setSuggestion] = useState<OfficeSuggestion | null>(null);
    const [accessEnded, setAccessEnded] = useState(false);
    const [visible, setVisible] = useState(
        () => typeof document === 'undefined' || !document.hidden,
    );
    const [presentingRunId, setPresentingRunId] = useState<number | null>(
        () => {
            if (!workflow?.id) return null;
            const startedRecently = consumeWorkflowStarted();
            const activeStart = [
                'queued',
                'running',
                'waiting',
                'reviewing',
            ].includes(initial?.status ?? workflow.status);
            if (activeStart || startedRecently) return workflow.id;
            return null;
        },
    );
    const [stageIndex, setStageIndex] = useState(0);
    const [startSignal, setStartSignal] = useState(0);
    const justStartedRef = useRef(false);
    const lastSeenRunIdRef = useRef<number | null>(workflow?.id ?? null);
    const beatStartedAtRef = useRef<number>(Date.now());
    const beatSettledAtRef = useRef<number | null>(null);
    const beatIdRef = useRef<string | null>(null);
    const lifeRef = useRef<OfficeLifeSnapshot>(life);
    lifeRef.current = life;

    const uploader = useOfficeUpload(
        workspace?.uploadUrl ?? null,
        workspace?.uploadMaxKilobytes ?? 65536,
        () => {
            if (typeof window !== 'undefined' && hasPanelParam()) {
                setDockOpen(true);
            } else {
                justStartedRef.current = true;
                setStartSignal((count) => count + 1);
                setDockOpen(false);
            }
        },
        {
            smartMode: true,
            autoAnalyze: Boolean(workspace?.guide.canRun),
        },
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
    const stageBeats = useMemo(
        () => buildStageBeats(events, snapshot),
        [events, snapshot],
    );
    const workflowTerminalError = [
        'failed',
        'cancelled',
        'cancelling',
    ].includes(snapshot?.status ?? '');

    // Activate choreographed live office presentation whenever a new run begins
    useEffect(() => {
        const id = workflow?.id ?? null;
        if (id === null) return;
        const switchedRun = lastSeenRunIdRef.current !== id;
        lastSeenRunIdRef.current = id;
        const activeNow = [
            'queued',
            'running',
            'waiting',
            'reviewing',
        ].includes(snapshot?.status ?? workflow?.status ?? '');
        const startedRecently = switchedRun ? consumeWorkflowStarted() : false;
        if ((snapshot?.generation ?? 1) > 1) return;
        if (
            (switchedRun &&
                (activeNow || startedRecently || justStartedRef.current)) ||
            (!switchedRun && justStartedRef.current)
        ) {
            justStartedRef.current = false;
            setPresentingRunId(id);
            setStageIndex(0);
            beatStartedAtRef.current = Date.now();
            beatSettledAtRef.current = null;
            beatIdRef.current = null;
        }
    }, [
        workflow?.id,
        workflow?.status,
        snapshot?.status,
        snapshot?.generation,
        startSignal,
    ]);

    // Stop visual presentation immediately on real failure or cancellation
    useEffect(() => {
        if (workflowTerminalError && presentingRunId !== null) {
            setPresentingRunId(null);
        }
    }, [workflowTerminalError, presentingRunId]);

    const presenting =
        presentingRunId !== null &&
        presentingRunId === (workflow?.id ?? null) &&
        !workflowTerminalError &&
        stageBeats.length > 0;
    const clampedStageIndex = presenting
        ? Math.min(stageIndex, stageBeats.length - 1)
        : 0;
    const activeBeat = presenting ? stageBeats[clampedStageIndex] : null;

    // Advance smoothly through each Start -> Mid -> End beat once focus agents physically arrive & sit down
    useEffect(() => {
        if (!presenting || !activeBeat || !visible) return;
        if (beatIdRef.current !== activeBeat.id) {
            beatIdRef.current = activeBeat.id;
            beatStartedAtRef.current = Date.now();
            beatSettledAtRef.current = null;
        }
        const reduced =
            typeof window !== 'undefined' &&
            window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const timer = window.setInterval(() => {
            const now = Date.now();
            const currentLife = lifeRef.current;
            const settled = activeBeat.focusRoles.every((role) => {
                const actor = currentLife[role];
                if (!actor || actor.posture < 1) return false;
                if (activeBeat.meeting) return actor.location === 'conference';
                const station = stations.find((s) => s.role === role);
                return station ? actor.location === station.room : false;
            });
            if (settled && beatSettledAtRef.current === null) {
                beatSettledAtRef.current = now;
            }
            const holdDone = reduced
                ? now - beatStartedAtRef.current >= 400
                : (beatSettledAtRef.current !== null &&
                      now - beatSettledAtRef.current >=
                          activeBeat.settledHoldMs) ||
                  now - beatStartedAtRef.current >= activeBeat.maxWaitMs;

            if (!holdDone || !activeBeat.backendDone) return;

            if (clampedStageIndex + 1 < stageBeats.length) {
                setStageIndex(clampedStageIndex + 1);
            } else if (snapshot?.status === 'completed') {
                setPresentingRunId(null);
            }
        }, 120);
        return () => window.clearInterval(timer);
    }, [
        presenting,
        activeBeat,
        visible,
        clampedStageIndex,
        stageBeats.length,
        snapshot?.status,
    ]);

    const scene = useMemo(() => {
        const base = activeBeat ? activeBeat.agents : states;
        if (uploader.uploading) {
            return { ...base, A01: 'working' as State };
        }
        if (
            !activeBeat &&
            !currentRun?.active &&
            workspace?.miraImport?.needsClarification
        ) {
            return { ...base, A01: 'waiting' as State };
        }
        return base;
    }, [
        activeBeat,
        states,
        uploader.uploading,
        currentRun?.active,
        workspace?.miraImport?.needsClarification,
    ]);
    const notes = useMemo(() => {
        if (uploader.uploading) {
            return {
                A01: {
                    key: `mira-upload-${uploader.progress === 100 ? 'inspect' : 'rx'}`,
                    text:
                        uploader.progress < 100
                            ? 'Receiving your uploaded CSV…'
                            : 'Inspecting CSV structure and mapping columns…',
                    kind: 'technical' as const,
                    require: 'office' as const,
                },
            };
        }
        if (activeBeat) return activeBeat.notes;
        const baseNotes = workflowNotes(scene, events, snapshot);
        if (
            !currentRun?.active &&
            workspace?.miraImport?.needsCoverageConfirmation &&
            !baseNotes.A01
        ) {
            return {
                ...baseNotes,
                A01: {
                    key: `mira-coverage-${workspace.miraImport.id}`,
                    text: 'Sales imported — awaiting reporting completeness confirmation.',
                    kind: 'technical' as const,
                    require: 'office' as const,
                },
            };
        }
        return baseNotes;
    }, [
        scene,
        events,
        snapshot,
        activeBeat,
        uploader.uploading,
        uploader.progress,
        currentRun?.active,
        workspace?.miraImport?.id,
        workspace?.miraImport?.needsCoverageConfirmation,
    ]);
    const watchNewRun =
        Boolean(followUrl) &&
        !['queued', 'running', 'waiting', 'reviewing'].includes(
            snapshot?.status ?? '',
        );
    const workflowId = workflow?.id ?? null;

    const runStartedMs =
        snapshot?.started_at_ms ??
        workflow?.started_at_ms ??
        events[0]?.at_ms ??
        (workflow?.started_at ? Date.parse(workflow.started_at) : null);
    const runFinishedMs =
        snapshot?.finished_at_ms ??
        workflow?.finished_at_ms ??
        (!currentRun?.active ? (events.at(-1)?.at_ms ?? null) : null);
    const actualRunDurationMs =
        runStartedMs !== null && runFinishedMs !== null
            ? Math.max(0, runFinishedMs - runStartedMs)
            : runStartedMs !== null && currentRun?.active
              ? Math.max(0, nowMs - runStartedMs)
              : null;

    useEffect(() => {
        if (!currentRun?.active || !visible) return;
        const timer = window.setInterval(() => setNowMs(Date.now()), 250);
        return () => window.clearInterval(timer);
    }, [currentRun?.active, visible]);

    function handleSelect(next: Selection) {
        setSelection(next);
        const isAgent = stations.some((s) => s.role === next);
        setInspectorTab(isAgent ? 'agent' : 'rooms');
        if (!inspectorOpen) setInspectorOpen(true);
    }

    useEffect(() => {
        const update = () => setVisible(!document.hidden);
        document.addEventListener('visibilitychange', update);
        return () => document.removeEventListener('visibilitychange', update);
    }, []);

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
                        only: [
                            'workflow',
                            'snapshot',
                            'events',
                            'eventsUrl',
                            'socket',
                            'workspace',
                        ],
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
        const timer = window.setInterval(() => void check(followUrl), 1500);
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

    const meeting = activeBeat ? activeBeat.meeting : scene.A04 === 'meeting';
    const meetingParticipantSet = activeBeat?.meetingParticipants
        ? new Set(activeBeat.meetingParticipants)
        : meetingRoles;
    const isFinalBriefing = Boolean(activeBeat?.celebrate);
    const displayedState = (role: RoleCode) =>
        meeting && meetingParticipantSet.has(role) ? 'meeting' : scene[role];
    const simulated = playOffice && !failed && !presenting;
    const celebration = !presenting
        ? (events.findLast((event) => event.type === 'workflow_completed')
              ?.sequence ?? null)
        : null;
    const selectedRoom = selection in rooms ? (selection as Room) : null;
    const selectedAgent: RoleCode =
        stations.find((station) => station.role === selection)?.role ?? 'A01';
    const status = failed
        ? 'Sync: Reconnecting'
        : connection === 'live'
          ? 'Sync: Live'
          : connection === 'connecting'
            ? 'Sync: Connecting'
            : 'Sync: Polling';
    const workerWaiting =
        snapshot?.status === 'queued' &&
        snapshot.queue_driver !== 'sync' &&
        actualRunDurationMs !== null &&
        actualRunDurationMs > 5000 &&
        !snapshot.tasks.some((task) => task.status === 'running');

    const latestEvent = events.at(-1);

    const printingPlan =
        workspace?.panel === 'plan' && Boolean(workspace.content);

    const officeToolbarExtra = (
        <>
            <button
                type="button"
                onClick={() => setPlayOffice(!playOffice)}
                aria-pressed={!playOffice}
                title={
                    playOffice
                        ? 'Pause simulated office life'
                        : 'Resume simulated office life'
                }
                className="inline-flex items-center gap-1 rounded border border-white/15 bg-[#262925] px-2 py-1 text-xs text-[var(--office-ink)] hover:bg-white/10"
            >
                {playOffice ? (
                    <Pause className="size-3" aria-hidden="true" />
                ) : (
                    <Play className="size-3" aria-hidden="true" />
                )}
                <span>
                    {playOffice ? 'Pause office life' : 'Resume office life'}
                </span>
            </button>
            {workspace?.uploadUrl && (
                <OfficeUploadTrigger
                    uploading={uploader.uploading}
                    progress={uploader.progress}
                    onFiles={uploader.upload}
                />
            )}
        </>
    );

    const officeFloor = (
        <Office
            fillViewport
            state={{
                agents: scene,
                meeting,
                meetingParticipants: activeBeat?.meetingParticipants,
                presentingRole: activeBeat?.presentingRole ?? null,
                workTransfers: activeBeat?.transfers,
                workCelebration: activeBeat?.celebrate,
                selection,
                enabled: simulated,
                celebration,
                notes,
            }}
            onSelect={handleSelect}
            onLife={setLife}
            needEdit={needEdit}
            suggestion={suggestion}
            toolbarExtra={officeToolbarExtra}
            statusNote={
                presenting && activeBeat
                    ? `Live workflow · ${activeBeat.label}`
                    : `Office life · simulated${simulated ? '' : ' · paused'}`
            }
        />
    );

    return (
        <div className="flex min-h-0 flex-1 flex-col bg-background lg:h-full lg:overflow-hidden">
            <Head title="AI Headquarters" />

            {/* Compact HQ Command Bar */}
            <header
                data-slot="hq-chrome"
                className={cn(
                    'flex shrink-0 flex-wrap items-center justify-between gap-2 border-b bg-card px-3 py-1.5 lg:px-4',
                    printingPlan && 'print:hidden',
                )}
            >
                <div className="flex min-w-0 items-center gap-2.5">
                    <h1 className="text-sm font-semibold tracking-tight whitespace-nowrap sm:text-base">
                        AI Headquarters
                    </h1>
                    <span
                        aria-hidden="true"
                        className="hidden h-4 w-px bg-border sm:block"
                    />
                    <p className="hidden truncate text-xs text-muted-foreground sm:block">
                        {business.name}
                        {workflow?.source && ` / ${workflow.source}`}
                        {workflow ? ` · ${workflowTitle(workflow)}` : ''}
                        {latestEvent
                            ? ` · ${eventLabel(latestEvent.type)}`
                            : ''}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {workflow && (
                        <span
                            data-execution-mode={workflow.mode}
                            title={
                                workflow.mode === 'gemini'
                                    ? `Real AI inference via Google Gemini (${workflow.model})`
                                    : workflow.mode === 'openai'
                                      ? `Real AI inference via OpenAI (${workflow.model})`
                                      : 'Deterministic local mock provider — no external AI API calls'
                            }
                            className={cn(
                                'inline-flex h-7 items-center gap-1.5 rounded-sm border px-2 font-mono text-[11px] font-medium',
                                workflow.mode !== 'mock'
                                    ? 'border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                                    : 'border-amber-600/40 bg-amber-500/10 text-amber-900 dark:text-amber-200',
                            )}
                        >
                            {workflow.mode === 'gemini'
                                ? 'Gemini · Live AI'
                                : workflow.mode === 'openai'
                                  ? 'OpenAI · Live AI'
                                  : 'Mock · Test mode'}
                        </span>
                    )}
                    {workflow && (
                        <span
                            data-connection={
                                failed ? 'reconnecting' : connection
                            }
                            role="status"
                            title={
                                connection === 'live' && !failed
                                    ? 'Real-time WebSocket event stream connected'
                                    : 'Receiving incremental workflow updates via polling'
                            }
                            className="inline-flex h-7 items-center gap-1.5 rounded-sm border bg-background px-2 font-mono text-[11px] font-medium"
                        >
                            <Radio
                                className={cn(
                                    'size-3',
                                    connection === 'live' && !failed
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-muted-foreground',
                                )}
                                aria-hidden="true"
                            />
                            {status}
                        </span>
                    )}
                    <span
                        className="inline-flex h-7 items-center gap-1.5 rounded-sm border bg-background px-2 font-mono text-[11px] font-medium capitalize"
                        aria-label={
                            snapshot ? `Workflow ${snapshot.status}` : undefined
                        }
                    >
                        {snapshot && (
                            <span
                                aria-hidden="true"
                                className={cn(
                                    'size-1.5 rounded-full',
                                    snapshot.status === 'completed'
                                        ? 'bg-emerald-500'
                                        : snapshot.status === 'failed'
                                          ? 'bg-rose-500'
                                          : [
                                                  'queued',
                                                  'running',
                                                  'reviewing',
                                                  'waiting',
                                              ].includes(snapshot.status)
                                            ? 'animate-pulse bg-amber-500 motion-reduce:animate-none'
                                            : 'bg-muted-foreground',
                                )}
                            />
                        )}
                        {snapshot?.status ?? 'No analysis yet'}
                        {actualRunDurationMs !== null && snapshot && (
                            <span className="border-l pl-1.5 text-muted-foreground tabular-nums">
                                {formatDurationMs(actualRunDurationMs)}
                            </span>
                        )}
                    </span>

                    {workspace ? (
                        <OfficeNextAction
                            workspace={workspace}
                            workflow={currentRun}
                            reportUrl={snapshot?.documents.report}
                            onOpenWorkspace={() => setDockOpen(true)}
                        />
                    ) : snapshot?.documents.report ? (
                        <Button
                            asChild
                            size="sm"
                            className="h-7 px-2.5 text-xs"
                        >
                            <Link href={snapshot.documents.report}>
                                Open plan
                            </Link>
                        </Button>
                    ) : !workflow ? (
                        <Button
                            asChild
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                        >
                            <Link href={business.workflowsUrl}>
                                Analysis workflows
                            </Link>
                        </Button>
                    ) : null}

                    {workspace?.cancelUrl &&
                        currentRun?.active &&
                        currentRun.status !== 'cancelling' && (
                            <Button
                                asChild
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 text-xs"
                            >
                                <Link
                                    as="button"
                                    method="post"
                                    href={workspace.cancelUrl}
                                >
                                    Cancel run
                                </Link>
                            </Button>
                        )}

                    {workspace && (
                        <Button
                            asChild
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs"
                        >
                            <a
                                href="#hq-workspace"
                                onClick={() => {
                                    setDockOpen((value) => !value);
                                }}
                            >
                                Workspace
                            </a>
                        </Button>
                    )}

                    <Tooltip>
                        <TooltipTrigger asChild>
                            <Button
                                type="button"
                                size="sm"
                                variant={
                                    inspectorOpen ? 'secondary' : 'outline'
                                }
                                onClick={() => setInspectorOpen(!inspectorOpen)}
                                aria-expanded={inspectorOpen}
                                aria-label={
                                    inspectorOpen
                                        ? 'Collapse inspector panel'
                                        : 'Open inspector panel'
                                }
                                className="h-7 gap-1 px-2 text-xs"
                            >
                                {inspectorOpen ? (
                                    <PanelRightClose className="size-3.5" />
                                ) : (
                                    <PanelRightOpen className="size-3.5" />
                                )}
                                <span className="hidden md:inline">
                                    Inspector
                                </span>
                            </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                            <p>
                                {inspectorOpen
                                    ? 'Collapse inspector to expand office floor'
                                    : 'Open contextual inspector'}
                            </p>
                        </TooltipContent>
                    </Tooltip>
                </div>
            </header>

            {workerWaiting && (
                <div
                    role="status"
                    className={cn(
                        'flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-950 lg:px-4 dark:text-amber-100',
                        printingPlan && 'print:hidden',
                    )}
                >
                    <p>
                        <strong>Waiting for queue worker:</strong> This run is
                        queued in the database driver. Start the local worker to
                        execute stages live:{' '}
                        <code className="rounded bg-background/70 px-1.5 py-0.5 font-mono text-[11px]">
                            php artisan queue:work database --queue=workflows
                        </code>
                    </p>
                </div>
            )}

            {/* Compact Horizontal 5-Agent Workforce Status Bar */}
            <div
                data-slot="hq-chrome"
                aria-label="Agent workstations"
                className={cn(
                    'grid shrink-0 grid-cols-2 gap-1.5 border-b bg-muted/35 px-3 py-1.5 sm:grid-cols-5 lg:px-4',
                    printingPlan && 'print:hidden',
                )}
            >
                {stations.map((station) => {
                    const actor = life[station.role];
                    const activity = actor?.activity;
                    const state = displayedState(station.role);
                    const physical = physicalStatus(
                        station.role,
                        state,
                        actor,
                        isFinalBriefing,
                    );
                    const dependency = !presenting
                        ? waitingDependency(station.role, snapshot)
                        : null;
                    const latestTask = snapshot?.tasks.findLast(
                        (task) => task.role_code === station.role,
                    );
                    const isSelected = selection === station.role;
                    const isWorking =
                        (state === 'working' || state === 'meeting') &&
                        physical.inPosition;
                    const liveTaskElapsed =
                        isWorking &&
                        latestTask?.started_at_ms != null &&
                        latestTask.completed_at_ms == null
                            ? formatDurationMs(
                                  Math.max(0, nowMs - latestTask.started_at_ms),
                              )
                            : null;
                    const statusText =
                        state === 'idle' && dependency
                            ? 'Waiting'
                            : physical.badge;
                    const subtitleText =
                        physical.detail !== null
                            ? physical.detail
                            : isWorking
                              ? taskLabel(
                                    station.role,
                                    state,
                                    latestTask?.code,
                                    snapshot?.provider,
                                )
                              : dependency
                                ? dependency
                                : station.department;

                    return (
                        <button
                            key={station.role}
                            type="button"
                            data-agent-role={station.role}
                            data-work-state={state}
                            data-in-position={
                                physical.inPosition ? 'true' : 'false'
                            }
                            onClick={() => handleSelect(station.role)}
                            aria-pressed={isSelected}
                            className={cn(
                                'relative flex min-w-0 items-center gap-2 overflow-hidden rounded-sm border px-2 py-1.5 text-left transition-colors',
                                isSelected
                                    ? 'border-primary bg-card shadow-[inset_3px_0_0_var(--primary)]'
                                    : 'border-border/80 bg-card/80 hover:border-primary/40 hover:bg-card',
                            )}
                        >
                            {isWorking && (
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 animate-pulse bg-emerald-500/80 motion-reduce:animate-none"
                                />
                            )}
                            <AgentPortrait
                                role={station.role}
                                className="size-8 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                    <span className="flex min-w-0 items-center gap-1.5">
                                        <span
                                            aria-hidden="true"
                                            className={cn(
                                                'size-2 shrink-0 rounded-xs',
                                                isWorking &&
                                                    'animate-pulse motion-reduce:animate-none',
                                            )}
                                            style={{
                                                backgroundColor: station.color,
                                            }}
                                        />
                                        <span className="truncate text-xs font-semibold">
                                            {personalities[station.role].name}
                                        </span>
                                    </span>
                                    <span
                                        className={cn(
                                            'shrink-0 text-[11px] font-medium tabular-nums',
                                            !physical.inPosition ||
                                                (state === 'idle' && dependency)
                                                ? 'text-amber-700 dark:text-amber-300'
                                                : stateClasses[state],
                                        )}
                                    >
                                        {liveTaskElapsed
                                            ? `${statusText} · ${liveTaskElapsed}`
                                            : statusText}
                                    </span>
                                </div>
                                <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
                                    <span className="truncate">
                                        {subtitleText}
                                    </span>
                                    {simulated &&
                                        !officeDutyStates.has(state) &&
                                        !dependency &&
                                        activity && (
                                            <span
                                                data-simulated-activity={
                                                    activity
                                                }
                                                className="hidden shrink-0 truncate rounded-xs bg-muted px-1 text-[10px] text-foreground/80 xl:inline"
                                            >
                                                {activities[activity].label}
                                            </span>
                                        )}
                                </div>
                            </div>
                        </button>
                    );
                })}
            </div>

            {/* Live Start -> Mid -> End Progress Strip while subagents execute office & conference workflow */}
            {presenting && activeBeat && (
                <div
                    role="status"
                    data-workflow-choreography="active"
                    data-workflow-phase={activeBeat.phase}
                    className={cn(
                        'flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-emerald-600/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-950 lg:px-4 dark:text-emerald-100',
                        printingPlan && 'print:hidden',
                    )}
                >
                    <div className="flex min-w-0 items-center gap-2">
                        <Loader2
                            aria-hidden="true"
                            className="size-3.5 shrink-0 animate-spin text-emerald-600 motion-reduce:animate-none dark:text-emerald-400"
                        />
                        <div
                            aria-label="Workflow phases"
                            className="hidden items-center gap-1 md:flex"
                        >
                            {(['start', 'mid', 'end'] as const).map(
                                (phaseKey, idx) => {
                                    const order = { start: 0, mid: 1, end: 2 };
                                    const currentOrder =
                                        order[activeBeat.phase];
                                    const isCurrent =
                                        activeBeat.phase === phaseKey;
                                    const isPast = idx < currentOrder;
                                    return (
                                        <span
                                            key={phaseKey}
                                            className={cn(
                                                'rounded-xs px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase',
                                                isCurrent
                                                    ? 'bg-emerald-700 text-white dark:bg-emerald-500 dark:text-emerald-950'
                                                    : isPast
                                                      ? 'bg-emerald-600/20 text-emerald-900 dark:text-emerald-200'
                                                      : 'bg-background/60 text-muted-foreground',
                                            )}
                                        >
                                            {phaseKey}
                                        </span>
                                    );
                                },
                            )}
                        </div>
                        <span className="font-semibold whitespace-nowrap">
                            Stage {clampedStageIndex + 1} of{' '}
                            {Math.max(stageBeats.length, 6)}
                        </span>
                        <span className="truncate font-medium">
                            {activeBeat.label}
                        </span>
                        <span className="hidden text-[11px] text-emerald-900/75 lg:inline dark:text-emerald-200/80">
                            {currentRun?.active
                                ? '· AI analyzing live…'
                                : '· AI ready · live office walkthrough'}
                        </span>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setPresentingRunId(null)}
                        className="h-6 gap-1 border-emerald-700/30 bg-background/80 px-2 text-[11px]"
                    >
                        <FastForward aria-hidden="true" className="size-3" />
                        Skip animation
                    </Button>
                </div>
            )}

            {/* Main Viewport Workspace: Dominant Office Floor + Collapsible Contextual Inspector + Overlay Workspace Drawer */}
            <div
                id="hq-workspace"
                tabIndex={-1}
                aria-label="Business workspace"
                className="relative flex min-h-0 flex-1 flex-col lg:overflow-hidden"
            >
                <div
                    className={cn(
                        'flex min-h-0 flex-1 flex-col gap-2 p-2 lg:flex-row lg:overflow-hidden lg:px-3 lg:py-2',
                        printingPlan && 'print:hidden',
                    )}
                >
                    <section
                        aria-label="Office floor"
                        className="flex min-h-0 min-w-0 flex-1 flex-col"
                    >
                        {workspace?.uploadUrl ? (
                            <OfficeFileDrop
                                uploading={uploader.uploading}
                                message={uploader.message}
                                dataUrl={workspace.links.data}
                                onFiles={uploader.upload}
                                onOpenData={() => setDockOpen(true)}
                            >
                                {officeFloor}
                            </OfficeFileDrop>
                        ) : (
                            officeFloor
                        )}
                    </section>

                    {/* Collapsible Contextual Inspector */}
                    {inspectorOpen && (
                        <aside
                            aria-label="Office inspector"
                            className="flex min-h-0 w-full shrink-0 flex-col overflow-hidden rounded-md border bg-card lg:h-full lg:w-[320px] xl:w-[348px]"
                        >
                            <div
                                role="tablist"
                                aria-label="Inspector views"
                                className="grid shrink-0 grid-cols-4 border-b bg-muted/40 p-1 text-xs"
                            >
                                {(
                                    [
                                        ['agent', 'Agent', UserRound],
                                        ['activity', 'Activity', ActivityIcon],
                                        ['rooms', 'Rooms', Layers],
                                        ['workflow', 'Workflow', WorkflowIcon],
                                    ] as const
                                ).map(([id, label, Icon]) => {
                                    const active = inspectorTab === id;
                                    return (
                                        <button
                                            key={id}
                                            type="button"
                                            role="tab"
                                            aria-selected={active}
                                            onClick={() => setInspectorTab(id)}
                                            className={cn(
                                                'flex items-center justify-center gap-1 rounded-sm px-1.5 py-1.5 font-medium transition-colors',
                                                active
                                                    ? 'bg-card text-foreground shadow-xs'
                                                    : 'text-muted-foreground hover:text-foreground',
                                            )}
                                        >
                                            <Icon
                                                aria-hidden="true"
                                                className="size-3.5 shrink-0"
                                            />
                                            <span className="truncate">
                                                {label}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex shrink-0 items-center gap-1 border-b bg-muted/20 px-2 py-1 text-xs">
                                <RoomButton
                                    title="Conference"
                                    icon={DoorOpen}
                                    selected={
                                        inspectorTab === 'rooms' &&
                                        selection === 'conference'
                                    }
                                    onClick={() => {
                                        setSelection('conference');
                                        setInspectorTab('rooms');
                                    }}
                                />
                                <RoomButton
                                    title="Operations"
                                    icon={MonitorCog}
                                    selected={
                                        inspectorTab === 'rooms' &&
                                        selection === 'operations'
                                    }
                                    onClick={() => {
                                        setSelection('operations');
                                        setInspectorTab('rooms');
                                    }}
                                />
                            </div>

                            <div className="hq-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                                {inspectorTab === 'agent' && (
                                    <AgentInspector
                                        role={selectedAgent}
                                        snapshot={snapshot}
                                        events={events}
                                        state={displayedState(selectedAgent)}
                                        life={life[selectedAgent]}
                                        isFinalBriefing={isFinalBriefing}
                                        simulated={
                                            simulated &&
                                            !officeDutyStates.has(
                                                displayedState(selectedAgent),
                                            )
                                        }
                                        editNeed={setNeedEdit}
                                        suggest={setSuggestion}
                                        onOpenDocument={() => setDockOpen(true)}
                                    />
                                )}

                                {inspectorTab === 'activity' && (
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between gap-2 border-b pb-2">
                                            <h2 className="text-sm font-semibold">
                                                Workflow activity
                                            </h2>
                                            {failed && (
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 px-2 text-xs"
                                                    onClick={refresh}
                                                >
                                                    Refresh activity
                                                </Button>
                                            )}
                                        </div>
                                        <ActivityList
                                            events={events}
                                            showTime
                                        />
                                    </div>
                                )}

                                {inspectorTab === 'rooms' && (
                                    <div className="space-y-3">
                                        <div className="flex flex-wrap gap-1.5 border-b pb-3">
                                            {roomButtons.map(
                                                ({ room, name, icon }) => (
                                                    <RoomButton
                                                        key={room}
                                                        title={name}
                                                        icon={icon}
                                                        selected={
                                                            selection === room
                                                        }
                                                        onClick={() =>
                                                            setSelection(room)
                                                        }
                                                    />
                                                ),
                                            )}
                                            <label className="mt-1 flex w-full items-center justify-between gap-2 text-xs text-muted-foreground">
                                                <span>Go to room</span>
                                                <select
                                                    className="pixel-select h-8 w-auto min-w-36 px-2 text-xs"
                                                    value={selectedRoom ?? ''}
                                                    onChange={(event) =>
                                                        setSelection(
                                                            event.target
                                                                .value as Room,
                                                        )
                                                    }
                                                >
                                                    <option value="" disabled>
                                                        Choose a room
                                                    </option>
                                                    {roomIds.map((room) => (
                                                        <option
                                                            key={room}
                                                            value={room}
                                                        >
                                                            {rooms[room].title}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                        </div>

                                        {selection === 'conference' &&
                                        snapshot ? (
                                            <Conference
                                                snapshot={snapshot}
                                                meeting={meeting}
                                                events={events}
                                                onOpenDocument={() =>
                                                    setDockOpen(true)
                                                }
                                            />
                                        ) : selection === 'operations' &&
                                          snapshot &&
                                          workflow ? (
                                            <Operations
                                                snapshot={snapshot}
                                                workflow={workflow}
                                                actualDurationMs={
                                                    actualRunDurationMs
                                                }
                                                latencyMs={latencyMs}
                                                onOpenDocument={() =>
                                                    setDockOpen(true)
                                                }
                                            />
                                        ) : selection.startsWith('object:') ? (
                                            <ObjectInspector
                                                selection={selection}
                                                life={life}
                                                back={setSelection}
                                            />
                                        ) : selectedRoom ? (
                                            <RoomInspector
                                                room={selectedRoom}
                                                life={life}
                                                inspect={setSelection}
                                            />
                                        ) : (
                                            <div className="space-y-2">
                                                <h2 className="text-base font-semibold">
                                                    {selection === 'conference'
                                                        ? 'Conference room'
                                                        : selection ===
                                                            'operations'
                                                          ? 'Operations console'
                                                          : 'Office spaces'}
                                                </h2>
                                                <p className="text-xs text-muted-foreground">
                                                    {selection ===
                                                        'conference' ||
                                                    selection === 'operations'
                                                        ? 'No analysis run yet. Start an analysis run from the workspace dock to inspect review rounds and telemetry.'
                                                        : 'Choose a room above or click directly on any room or fixture on the office floor.'}
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {inspectorTab === 'workflow' && (
                                    <WorkflowInspector
                                        snapshot={snapshot}
                                        workflow={currentRun}
                                        actualDurationMs={actualRunDurationMs}
                                        latencyMs={latencyMs}
                                        displayedState={displayedState}
                                        life={life}
                                        isFinalBriefing={isFinalBriefing}
                                        onSelectAgent={(role) => {
                                            setSelection(role);
                                            setInspectorTab('agent');
                                        }}
                                        onOpenDocument={() => setDockOpen(true)}
                                        onOpenRuns={() => setDockOpen(true)}
                                        runsUrl={workspace?.links.runs ?? null}
                                    />
                                )}
                            </div>
                        </aside>
                    )}
                </div>

                {/* Expandable Workspace Overlay Drawer inside the middle stage */}
                {workspace && (
                    <OfficeWorkspaceDrawer
                        workspace={workspace}
                        workflow={currentRun}
                        open={dockOpen}
                        expanded={dockExpanded}
                        onOpenChange={setDockOpen}
                        onExpandedChange={setDockExpanded}
                        onWorkflowStarted={() => {
                            justStartedRef.current = true;
                            setStartSignal((value) => value + 1);
                            setDockOpen(false);
                            setInspectorTab('workflow');
                            if (!inspectorOpen) setInspectorOpen(true);
                        }}
                    />
                )}

                {/* Compact Bottom Business Workspace Dock */}
                {workspace && (
                    <OfficeWorkspaceDock
                        workspace={workspace}
                        open={dockOpen}
                        onOpenChange={setDockOpen}
                    />
                )}
            </div>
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
            className="h-7 gap-1 px-2 text-xs"
        >
            <Icon aria-hidden="true" className="size-3.5" /> {title}
        </Button>
    );
}

function duration(task: Task | undefined, events: Activity[]): string {
    if (!task) return '—';
    if (
        task.started_at_ms != null &&
        task.completed_at_ms != null &&
        task.completed_at_ms >= task.started_at_ms
    ) {
        return formatDurationMs(task.completed_at_ms - task.started_at_ms);
    }
    const history = events.filter((event) => event.task_id === task.id);
    const start = history.findLast((event) => event.type === 'task_started');
    const end = history.findLast(
        (event) =>
            event.type === 'task_completed' || event.type === 'task_failed',
    );
    if (!start || !end || end.sequence < start.sequence) return '—';
    const startMs = start.at_ms ?? Date.parse(start.at);
    const endMs = end.at_ms ?? Date.parse(end.at);
    return formatDurationMs(Math.max(0, endMs - startMs));
}

function Documents({
    documents,
    onOpen,
}: {
    documents: Snapshot['documents'];
    onOpen?: () => void;
}) {
    const links = [
        ['Sales analytics', documents.analytics],
        ['Revenue forecast', documents.forecast],
        ['Strategic plan', documents.report],
    ];
    const available = links.filter(
        (item): item is [string, string] => item[1] !== null,
    );

    return (
        <div className="space-y-1.5 text-xs">
            <h3 className="font-semibold">Workflow documents</h3>
            {available.length ? (
                <ul className="flex flex-wrap gap-1.5">
                    {available.map(([label, href]) => (
                        <li key={href}>
                            <Link
                                href={href}
                                preserveState
                                preserveScroll
                                onClick={onOpen}
                                className="inline-flex items-center rounded-sm border bg-muted/40 px-2 py-1 font-medium transition-colors hover:border-primary/50 hover:bg-accent"
                            >
                                {label}
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="text-muted-foreground">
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
    isFinalBriefing,
    simulated,
    editNeed,
    suggest,
    onOpenDocument,
}: {
    role: RoleCode;
    snapshot: Snapshot | null;
    state: State;
    events: Activity[];
    life?: OfficeLifeStatus;
    isFinalBriefing: boolean;
    simulated: boolean;
    editNeed: (edit: NeedEdit) => void;
    suggest: (suggestion: OfficeSuggestion) => void;
    onOpenDocument: () => void;
}) {
    const station = stations.find((item) => item.role === role);
    if (!station) return null;
    const tasks =
        snapshot?.tasks.filter((task) => task.role_code === role) ?? [];
    const latest = tasks.at(-1);
    const history = events.filter((event) => event.role_code === role);
    const physical = physicalStatus(role, state, life, isFinalBriefing);

    return (
        <>
            <div className="flex items-start gap-2.5">
                <AgentPortrait role={role} />
                <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span
                            className="size-2 shrink-0 rounded-xs"
                            style={{ backgroundColor: station.color }}
                        />
                        <span className="truncate">{station.department}</span>
                    </p>
                    <h2 className="text-base leading-tight font-semibold">
                        {station.name}
                    </h2>
                    <p
                        className={cn(
                            'text-xs font-medium',
                            !physical.inPosition
                                ? 'text-amber-700 dark:text-amber-300'
                                : stateClasses[state],
                        )}
                    >
                        {physical.detail ??
                            taskLabel(
                                role,
                                state,
                                latest?.code,
                                snapshot?.provider,
                                waitingDependency(role, snapshot),
                            )}
                    </p>
                    {life && (
                        <p className="text-[11px] text-muted-foreground">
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
            <p className="text-xs leading-relaxed text-muted-foreground">
                {station.task}
            </p>
            {role === 'A01' && snapshot?.input_file && (
                <div className="rounded-sm border bg-muted/45 p-2.5 text-xs">
                    <p className="font-semibold">Input file</p>
                    <p className="mt-0.5 break-all">
                        {snapshot.input_file.name}
                    </p>
                    {snapshot.input_file.rows !== null && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                            {number.format(snapshot.input_file.rows)} validated
                            records
                        </p>
                    )}
                </div>
            )}
            <dl className="grid grid-cols-2 gap-2 border-y py-2 text-xs">
                <div>
                    <dt className="text-[11px] text-muted-foreground">
                        Latest duration
                    </dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                        {duration(latest, history)}
                    </dd>
                </div>
                <div>
                    <dt className="text-[11px] text-muted-foreground">
                        Completed tasks
                    </dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                        {
                            tasks.filter((task) => task.status === 'completed')
                                .length
                        }
                    </dd>
                </div>
                {latest?.request_id && (
                    <div className="col-span-2">
                        <dt className="text-[11px] text-muted-foreground">
                            Provider request ID
                        </dt>
                        <dd className="mt-0.5 truncate font-mono text-[11px]">
                            {latest.request_id}
                        </dd>
                    </div>
                )}
            </dl>
            {latest?.code && (
                <p className="flex items-start gap-1.5 rounded-sm border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
                    <CircleAlert
                        className="mt-0.5 size-3.5 shrink-0"
                        aria-hidden="true"
                    />
                    {workflowError(latest.code)}
                </p>
            )}
            {snapshot && (
                <Documents
                    documents={snapshot.documents}
                    onOpen={onOpenDocument}
                />
            )}
            <PersonalityInspector
                role={role}
                life={life}
                simulated={simulated}
                editNeed={editNeed}
                suggest={suggest}
            />
            <div className="border-t pt-2.5">
                <h3 className="text-xs font-semibold">Agent activity</h3>
                <ActivityList events={history.slice(-4)} />
            </div>
        </>
    );
}

function WorkflowInspector({
    snapshot,
    workflow,
    actualDurationMs,
    latencyMs,
    displayedState,
    life,
    isFinalBriefing,
    onSelectAgent,
    onOpenDocument,
    onOpenRuns,
    runsUrl,
}: {
    snapshot: Snapshot | null;
    workflow: WorkflowSummary | null;
    actualDurationMs: number | null;
    latencyMs: number | null;
    displayedState: (role: RoleCode) => State;
    life: OfficeLifeSnapshot;
    isFinalBriefing: boolean;
    onSelectAgent: (role: RoleCode) => void;
    onOpenDocument: () => void;
    onOpenRuns: () => void;
    runsUrl: string | null;
}) {
    if (!snapshot || !workflow) {
        return (
            <div className="space-y-3">
                <div>
                    <h2 className="text-base font-semibold">
                        Workflow overview
                    </h2>
                    <p className="mt-1 text-xs text-muted-foreground">
                        No analysis run yet. Commit sales data and start an
                        analysis run to observe live agent execution, review
                        rounds, and usage metrics.
                    </p>
                </div>
                {runsUrl && (
                    <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs"
                    >
                        <Link
                            href={runsUrl + '#hq-workspace'}
                            preserveState
                            preserveScroll
                            onClick={onOpenRuns}
                        >
                            Open analysis runs
                        </Link>
                    </Button>
                )}
            </div>
        );
    }

    const completedCount = snapshot.tasks.filter(
        (task) => task.status === 'completed',
    ).length;
    const failedCount = snapshot.tasks.filter(
        (task) => task.status === 'failed',
    ).length;

    return (
        <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
                <div>
                    <h2 className="text-base font-semibold">
                        {workflowTitle(workflow)}
                    </h2>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Revision {workflow.revision} · {workflow.model}
                    </p>
                </div>
                <StatusBadge
                    label={snapshot.status}
                    status={snapshot.status}
                    dot
                    pulse={workflow.active}
                />
            </div>

            {workflow.failure && (
                <p
                    role="alert"
                    className="rounded-sm border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive"
                >
                    {workflowError(workflow.failure)}
                </p>
            )}

            {snapshot.input_file && (
                <div className="rounded-sm border bg-muted/45 p-2.5 text-xs">
                    <p className="font-semibold">Input file</p>
                    <p className="mt-0.5 break-all">
                        {snapshot.input_file.name}
                    </p>
                    {snapshot.input_file.rows !== null && (
                        <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                            {number.format(snapshot.input_file.rows)} validated
                            records
                        </p>
                    )}
                </div>
            )}

            <div className="space-y-1.5 border-y py-2.5">
                <h3 className="text-xs font-semibold">Agent stages</h3>
                <ul className="space-y-1">
                    {stations.map((station) => {
                        const st = displayedState(station.role);
                        const physical = physicalStatus(
                            station.role,
                            st,
                            life[station.role],
                            isFinalBriefing,
                        );
                        return (
                            <li key={station.role}>
                                <button
                                    type="button"
                                    onClick={() => onSelectAgent(station.role)}
                                    className="flex w-full items-center justify-between gap-2 rounded-sm px-1.5 py-1 text-left text-xs transition-colors hover:bg-muted/60"
                                >
                                    <span className="flex min-w-0 items-center gap-2">
                                        <span
                                            aria-hidden="true"
                                            className="size-2 shrink-0 rounded-xs"
                                            style={{
                                                backgroundColor: station.color,
                                            }}
                                        />
                                        <span className="truncate font-medium">
                                            {personalities[station.role].name} ·{' '}
                                            {station.department}
                                        </span>
                                    </span>
                                    <StatusBadge
                                        label={physical.badge}
                                        status={
                                            physical.inPosition ? st : 'queued'
                                        }
                                    />
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </div>

            <dl className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-sm border bg-muted/25 p-2">
                    <dt className="text-[11px] text-muted-foreground">
                        Actual duration
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums">
                        {formatDurationMs(actualDurationMs)}
                    </dd>
                </div>
                <div className="rounded-sm border bg-muted/25 p-2">
                    <dt className="text-[11px] text-muted-foreground">
                        Sync latency
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums">
                        {latencyMs !== null ? `${latencyMs} ms` : '—'}
                    </dd>
                </div>
                <div className="rounded-sm border bg-muted/25 p-2">
                    <dt className="text-[11px] text-muted-foreground">
                        Completed / Failed
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums">
                        {number.format(completedCount)} /{' '}
                        {number.format(failedCount)}
                    </dd>
                </div>
                <div className="rounded-sm border bg-muted/25 p-2">
                    <dt className="text-[11px] text-muted-foreground">
                        Review rounds
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums">
                        {snapshot.review_round} of 2
                    </dd>
                </div>
                <div className="rounded-sm border bg-muted/25 p-2">
                    <dt className="text-[11px] text-muted-foreground">
                        Provider attempts
                    </dt>
                    <dd className="mt-0.5 font-semibold tabular-nums">
                        {number.format(snapshot.usage.attempts)}
                    </dd>
                </div>
                <div className="rounded-sm border bg-muted/25 p-2">
                    <dt className="text-[11px] text-muted-foreground">
                        {workflow.mode === 'mock'
                            ? 'Simulated cost'
                            : 'Estimated cost'}
                    </dt>
                    <dd className="mt-0.5 font-mono text-[11px] font-semibold tabular-nums">
                        {estimate(
                            workflow.mode === 'mock'
                                ? snapshot.usage.simulated_microusd
                                : snapshot.usage.estimated_microusd,
                        )}
                    </dd>
                </div>
            </dl>

            <Documents documents={snapshot.documents} onOpen={onOpenDocument} />
        </div>
    );
}

function Conference({
    snapshot,
    meeting,
    events,
    onOpenDocument,
}: {
    snapshot: Snapshot;
    meeting: boolean;
    events: Activity[];
    onOpenDocument: () => void;
}) {
    const review = snapshot.disposition;
    return (
        <>
            <div>
                <h2 className="text-base font-semibold">Conference room</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                    {meeting ? 'Analyst review in progress' : 'Analyst review'}
                </p>
            </div>
            <div className="border-b pb-2.5">
                <h3 className="text-xs font-semibold">Review participants</h3>
                <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground">
                    {stations
                        .filter((station) => meetingRoles.has(station.role))
                        .map((station) => (
                            <li key={station.role}>{station.name}</li>
                        ))}
                </ul>
            </div>
            <dl className="grid grid-cols-2 gap-2 text-xs">
                <div>
                    <dt className="text-[11px] text-muted-foreground">
                        Revision rounds
                    </dt>
                    <dd className="font-medium tabular-nums">
                        {snapshot.review_round} of 2
                    </dd>
                </div>
                <div>
                    <dt className="text-[11px] text-muted-foreground">
                        Accepted findings
                    </dt>
                    <dd className="font-medium tabular-nums">
                        {review?.accepted.length ?? '—'}
                    </dd>
                </div>
                <div>
                    <dt className="text-[11px] text-muted-foreground">
                        Rejected findings
                    </dt>
                    <dd className="font-medium tabular-nums">
                        {review?.rejected.length ?? '—'}
                    </dd>
                </div>
                <div>
                    <dt className="text-[11px] text-muted-foreground">
                        Unresolved roles
                    </dt>
                    <dd className="font-medium tabular-nums">
                        {review?.unresolved_roles.length ?? '—'}
                    </dd>
                </div>
            </dl>
            <Documents documents={snapshot.documents} onOpen={onOpenDocument} />
            <div className="border-t pt-2.5">
                <h3 className="text-xs font-semibold">Review activity</h3>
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
    actualDurationMs,
    latencyMs,
    onOpenDocument,
}: {
    snapshot: Snapshot;
    workflow: WorkflowSummary;
    actualDurationMs: number | null;
    latencyMs: number | null;
    onOpenDocument: () => void;
}) {
    const rows = [
        [
            'Execution mode',
            workflow.mode === 'mock'
                ? 'Mock (deterministic)'
                : workflow.mode === 'gemini'
                  ? 'Gemini (live AI)'
                  : 'OpenAI (live AI)',
        ],
        ['Actual duration', formatDurationMs(actualDurationMs)],
        ['Measured sync latency', latencyMs !== null ? `${latencyMs} ms` : '—'],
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
                <h2 className="text-base font-semibold">Operations console</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                    {workflowTitle(workflow)} · {workflow.model}
                </p>
            </div>
            <dl className="divide-y border-y text-xs">
                {rows.map(([label, value]) => (
                    <div
                        key={label}
                        className="flex flex-wrap justify-between gap-2 py-1.5"
                    >
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-medium tabular-nums">{value}</dd>
                    </div>
                ))}
            </dl>
            <Documents documents={snapshot.documents} onOpen={onOpenDocument} />
        </>
    );
}

function ActivityList({
    events,
    showTime = false,
}: {
    events: Activity[];
    showTime?: boolean;
}) {
    const colorByRole = new Map(stations.map((s) => [s.role, s.color]));
    return events.length ? (
        <ol className="divide-y">
            {[...events].reverse().map((event) => {
                const roleColor = event.role_code
                    ? colorByRole.get(event.role_code)
                    : undefined;
                return (
                    <li
                        key={event.sequence}
                        className="flex items-start justify-between gap-x-3 gap-y-1 py-2 text-xs"
                    >
                        <div className="flex min-w-0 items-start gap-2">
                            <span
                                aria-hidden="true"
                                className="mt-1.5 size-2 shrink-0 rounded-xs"
                                style={{
                                    backgroundColor:
                                        roleColor ?? 'var(--muted-foreground)',
                                }}
                            />
                            <div className="min-w-0">
                                <p className="font-medium">
                                    {eventLabel(event.type)}
                                </p>
                                {event.role && (
                                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                                        {event.role}
                                    </p>
                                )}
                                {event.description && (
                                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                                        {event.description}
                                    </p>
                                )}
                                {event.code && (
                                    <p className="mt-0.5 text-[11px] text-destructive">
                                        {workflowError(event.code)}
                                    </p>
                                )}
                            </div>
                        </div>
                        {showTime && (
                            <time
                                dateTime={event.at}
                                title={workflowTime(event.at)}
                                className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums"
                            >
                                {workflowPreciseTime(event.at)}
                            </time>
                        )}
                    </li>
                );
            })}
        </ol>
    ) : (
        <p className="py-2 text-xs text-muted-foreground">
            No events recorded yet.
        </p>
    );
}

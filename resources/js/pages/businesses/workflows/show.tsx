import { Head, Link, router } from '@inertiajs/react';
import {
    AlertCircle,
    Archive,
    ArrowUpRight,
    Building2,
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Clock,
    FileText,
    Info,
    Play,
    RotateCcw,
    RotateCw,
    SlidersHorizontal,
    Square,
    Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
    ConfirmWorkflowActionDialog,
    DeleteWorkflowDialog,
    RestartWorkflowDialog,
} from '@/components/businesses/workflow-action-dialogs';
import type {
    ConfirmActionKind,
    RestartConfig,
} from '@/components/businesses/workflow-action-dialogs';
import {
    PixelAgentPortrait,
    WORKFORCE_AGENTS,
} from '@/components/pixel-workforce';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import type { RoleCode } from '@/features/headquarters/activity';
import { cn } from '@/lib/utils';
import {
    eventLabel,
    formatDurationMs,
    providerDisplayName,
    workflowError,
    workflowTime,
    workflowTitle,
} from '@/lib/workflow-display';
import type { WorkflowBusiness, WorkflowSummary } from '@/lib/workflow-display';

type Task = {
    id: number;
    role: string;
    role_code?: RoleCode;
    revision: number;
    status: string;
    attempts: number;
    code: string | null;
    started_at_ms?: number | null;
    completed_at_ms?: number | null;
};

type Event = {
    sequence: number;
    type: string;
    status: string;
    description?: string;
    role: string | null;
    role_code?: RoleCode | null;
    code: string | null;
    at: string;
};

type Usage = {
    attempts: number;
    simulated_microusd: number;
    estimated_microusd: number;
    reserved_or_unknown: number;
    billed_microusd: number | null;
    input_tokens?: number;
    output_tokens?: number;
};

type ProviderAttempt = {
    ai_task_id: number;
    attempt_no: number;
    status: string;
    input_tokens: number | null;
    output_tokens: number | null;
    error_code: string | null;
    http_status: number | null;
    finish_reason: string | null;
    created_at: string | null;
    settled_at: string | null;
};

type FailureDetails = {
    stage: string | null;
    summary: string;
    detail: string;
    next_action: string;
    code: string;
    http_status: number | null;
    finish_reason: string | null;
    retry_after_seconds: number | null;
} | null;

type Recovery = {
    can_resume: boolean;
    resume_url: string | null;
    failed_stage: string | null;
    reason: string | null;
    reusable_stages: string[];
    action_label?: string;
    mode?: 'continue' | 'resume';
    cancellation_reason?: string | null;
} | null;

type HistoryActions = {
    archive_url: string | null;
    restore_url: string | null;
    archive_reason: string | null;
    can_delete?: boolean;
    delete_url?: string | null;
    delete_reason?: string | null;
    restart: RestartConfig | null;
} | null;

const usd = (micro: number) => `USD ${(micro / 1_000_000).toFixed(6)}`;
const statusDisplay = (status: string) =>
    status === 'cancelling' ? 'Cancelling' : status.replaceAll('_', ' ');

const ROLE_LABELS: Record<string, RoleCode> = {
    'Data Engineer': 'A01',
    'Sales and Financial Analyst': 'A02',
    'Marketing and Growth Analyst': 'A03',
    'Chief Analyst': 'A04',
    'Executive Business Strategist': 'A05',
};

const INITIAL_TIMELINE_COUNT = 6;

function taskDuration(task: Task): string | null {
    if (
        task.started_at_ms !== null &&
        task.started_at_ms !== undefined &&
        task.completed_at_ms !== null &&
        task.completed_at_ms !== undefined
    ) {
        return formatDurationMs(
            Math.max(0, task.completed_at_ms - task.started_at_ms),
        );
    }
    return null;
}

function eventDotColor(type: string, status: string): string {
    if (
        status === 'failed' ||
        type === 'task_failed' ||
        type === 'workflow_failed'
    ) {
        return 'bg-destructive ring-destructive/20';
    }
    if (
        status === 'completed' ||
        type === 'task_completed' ||
        type === 'workflow_completed' ||
        type === 'report_created'
    ) {
        return 'bg-emerald-600 dark:bg-emerald-400 ring-emerald-500/20';
    }
    if (
        status === 'running' ||
        type === 'task_started' ||
        type === 'analysis_started' ||
        type === 'meeting_started'
    ) {
        return 'bg-sky-600 dark:bg-sky-400 ring-sky-500/20';
    }
    if (
        status === 'cancelling' ||
        status === 'waiting' ||
        type === 'cancellation_requested' ||
        type === 'revision_requested'
    ) {
        return 'bg-amber-600 dark:bg-amber-400 ring-amber-500/20';
    }
    return 'bg-muted-foreground/70 ring-border';
}

function agentShortName(
    roleCode?: RoleCode | null,
    roleLabel?: string | null,
): string | null {
    if (roleCode) {
        return (
            WORKFORCE_AGENTS.find((a) => a.role === roleCode)?.name ??
            roleLabel ??
            null
        );
    }
    if (roleLabel && roleLabel in ROLE_LABELS) {
        const code = ROLE_LABELS[roleLabel];
        return WORKFORCE_AGENTS.find((a) => a.role === code)?.name ?? roleLabel;
    }
    return roleLabel ?? null;
}

export default function WorkflowShow({
    business,
    workflow,
    tasks,
    events,
    usage,
    providerAttempts,
    failureDetails,
    recovery,
    historyActions,
    cancelUrl,
    reportUrl,
    hqUrl,
}: {
    business: WorkflowBusiness;
    workflow: WorkflowSummary;
    tasks: Task[];
    events: Event[];
    usage: Usage;
    providerAttempts: ProviderAttempt[];
    failureDetails: FailureDetails;
    recovery: Recovery;
    historyActions: HistoryActions;
    cancelUrl: string | null;
    reportUrl: string | null;
    hqUrl: string | null;
}) {
    const [timelineExpanded, setTimelineExpanded] = useState(false);
    const [technicalOpen, setTechnicalOpen] = useState(false);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [restartDialogOpen, setRestartDialogOpen] = useState(false);
    const [confirmAction, setConfirmAction] = useState<{
        kind: ConfirmActionKind;
        url: string;
        extraNote?: string | null;
    } | null>(null);

    useEffect(() => {
        if (!workflow.active) return;
        const timer = window.setInterval(() => {
            if (!document.hidden) {
                router.reload({
                    only: [
                        'workflow',
                        'tasks',
                        'events',
                        'usage',
                        'providerAttempts',
                        'failureDetails',
                        'recovery',
                        'historyActions',
                        'cancelUrl',
                        'reportUrl',
                    ],
                });
            }
        }, 3000);
        return () => window.clearInterval(timer);
    }, [workflow.active]);

    const title = workflowTitle(workflow);
    const providerLabel = providerDisplayName(workflow.mode);
    const isArchived = Boolean(workflow.archived_at);
    const isCancelled = workflow.status === 'cancelled';
    const isCancelling = workflow.status === 'cancelling';
    const isFailed = workflow.status === 'failed';
    const isCompleted = workflow.status === 'completed';

    const durationLabel = useMemo(() => {
        if (
            workflow.started_at_ms !== null &&
            workflow.started_at_ms !== undefined &&
            workflow.finished_at_ms !== null &&
            workflow.finished_at_ms !== undefined
        ) {
            return formatDurationMs(
                Math.max(0, workflow.finished_at_ms - workflow.started_at_ms),
            );
        }
        if (workflow.active) return 'In progress';
        return 'Unavailable';
    }, [workflow.started_at_ms, workflow.finished_at_ms, workflow.active]);

    // Map actual tasks onto the 5 workforce agents without ever fabricating unscheduled tasks
    const agentStages = useMemo(() => {
        const byRole = new Map<RoleCode, Task[]>();
        for (const task of tasks) {
            const code = task.role_code ?? ROLE_LABELS[task.role];
            if (!code) continue;
            const list = byRole.get(code) ?? [];
            list.push(task);
            byRole.set(code, list);
        }

        return WORKFORCE_AGENTS.map((agent) => {
            const roleTasks = byRole.get(agent.role) ?? [];
            const latest = roleTasks.at(-1) ?? null;
            return {
                agent,
                latest,
                totalTasks: roleTasks.length,
            };
        });
    }, [tasks]);

    const completedStagesCount = useMemo(
        () =>
            agentStages.filter((item) => item.latest?.status === 'completed')
                .length,
        [agentStages],
    );

    const chronologicalEvents = useMemo(() => [...events].reverse(), [events]);
    const visibleEvents = timelineExpanded
        ? chronologicalEvents
        : chronologicalEvents.slice(0, INITIAL_TIMELINE_COUNT);

    const costLabel =
        workflow.mode === 'mock' ? 'Simulated cost' : 'Estimated API cost';
    const costValue = usd(
        workflow.mode === 'mock'
            ? usage.simulated_microusd
            : usage.estimated_microusd,
    );
    const settlementLabel = useMemo(() => {
        if (workflow.mode === 'mock') return 'Mock · No charge';
        if (usage.reserved_or_unknown > 0) return 'Pending settlement';
        if (usage.billed_microusd !== null) return usd(usage.billed_microusd);
        if (usage.attempts === 0) return 'No live attempts';
        return 'Awaiting reconciliation';
    }, [workflow.mode, usage]);

    const canContinueOrResume = Boolean(
        !isArchived && recovery?.can_resume && recovery.resume_url,
    );
    const canRestart = Boolean(
        !isArchived &&
        historyActions?.restart?.url &&
        historyActions?.restart?.configuration,
    );
    const canArchive = Boolean(historyActions?.archive_url);
    const canRestore = Boolean(historyActions?.restore_url);
    const canDelete = Boolean(historyActions?.delete_url);

    // Status panel contextual copy & tone
    const statusBanner = useMemo(() => {
        if (isCompleted) {
            return {
                tone: 'border-l-emerald-600 dark:border-l-emerald-400',
                icon: CheckCircle2,
                iconClass: 'text-emerald-700 dark:text-emerald-300',
                headline: 'Analysis completed and strategic plan published.',
                detail: reportUrl
                    ? 'All verified agent outputs were reconciled into an evidence-linked strategic plan.'
                    : 'All recorded agent stages finished cleanly.',
            };
        }
        if (isCancelling) {
            return {
                tone: 'border-l-amber-600 dark:border-l-amber-400',
                icon: Clock,
                iconClass: 'text-amber-700 dark:text-amber-300',
                headline: 'Cancellation requested — settling active work.',
                detail: 'Waiting for executing tasks and provider usage reservations to finish cleanly before lifecycle actions unlock.',
            };
        }
        if (isCancelled) {
            const reasonText = recovery?.cancellation_reason
                ? ` Reason: ${recovery.cancellation_reason}.`
                : '';
            return {
                tone: 'border-l-muted-foreground/60',
                icon: Info,
                iconClass: 'text-muted-foreground',
                headline: isArchived
                    ? 'Archived cancelled analysis.'
                    : 'Analysis cancelled. Completed, verified work remains saved.',
                detail: isArchived
                    ? 'Hidden from the active analysis list. Restore it to view in active history or permanently delete it when no longer needed.'
                    : `Unfinished stages were stopped cleanly.${reasonText}`,
            };
        }
        if (isFailed) {
            return {
                tone: 'border-l-destructive',
                icon: AlertCircle,
                iconClass: 'text-destructive',
                headline:
                    failureDetails?.summary ??
                    (workflow.failure
                        ? workflowError(workflow.failure)
                        : 'Analysis stopped because a stage failed.'),
                detail:
                    failureDetails?.next_action ??
                    'Review the failed stage below, then resume or start a fresh run.',
            };
        }
        return {
            tone: 'border-l-sky-600 dark:border-l-sky-400',
            icon: Clock,
            iconClass: 'text-sky-700 dark:text-sky-300',
            headline:
                workflow.status === 'queued'
                    ? 'Analysis is queued for execution.'
                    : 'Analysis is currently underway.',
            detail: 'This page refreshes automatically every 3 seconds as each agent records verified outputs.',
        };
    }, [
        isCompleted,
        isCancelling,
        isCancelled,
        isFailed,
        isArchived,
        reportUrl,
        recovery?.cancellation_reason,
        failureDetails,
        workflow.failure,
        workflow.status,
    ]);

    const BannerIcon = statusBanner.icon;

    // Concise inline guidance notes (only when relevant, never verbose walls)
    const actionNotes: string[] = [];
    if (!isArchived && (isCancelled || isFailed)) {
        if (!canContinueOrResume && recovery?.reason) {
            actionNotes.push(recovery.reason);
        }
        if (!canRestart && historyActions?.restart?.reason) {
            actionNotes.push(historyActions.restart.reason);
        }
        if (historyActions?.archive_reason) {
            actionNotes.push(historyActions.archive_reason);
        }
    }
    if (
        (isCancelled || isFailed) &&
        !canDelete &&
        historyActions?.delete_reason &&
        !historyActions.delete_reason.startsWith('Only business owners')
    ) {
        actionNotes.push(historyActions.delete_reason);
    }
    const uniqueNotes = Array.from(new Set(actionNotes));

    return (
        <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-5 sm:px-6 lg:px-8">
            <Head title={`${title} · ${business.name}`} />

            <div className="space-y-4">
                {/* A. Compact Header */}
                <header className="flex flex-wrap items-start justify-between gap-3 border-b pb-3.5">
                    <div className="min-w-0 space-y-1">
                        <nav
                            aria-label="Breadcrumb"
                            className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground"
                        >
                            <Link
                                href={business.url}
                                className="hover:text-foreground hover:underline"
                            >
                                {business.name}
                            </Link>
                            <ChevronRight
                                className="size-3.5 shrink-0 opacity-60"
                                aria-hidden="true"
                            />
                            <Link
                                href={business.workflowsUrl}
                                className="hover:text-foreground hover:underline"
                            >
                                Analysis runs
                            </Link>
                            <ChevronRight
                                className="size-3.5 shrink-0 opacity-60"
                                aria-hidden="true"
                            />
                            <span className="font-medium text-foreground">
                                Run #{workflow.id}
                            </span>
                        </nav>

                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                                {title}
                            </h1>
                            <StatusBadge
                                status={workflow.status}
                                label={statusDisplay(workflow.status)}
                                dot
                                pulse={workflow.active}
                            />
                            {isArchived && (
                                <StatusBadge
                                    status="archived"
                                    label="Archived"
                                />
                            )}
                        </div>

                        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                            <span>
                                {providerLabel} ·{' '}
                                <span className="font-mono text-foreground/85">
                                    {workflow.model}
                                </span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                                {workflow.period?.label ?? 'Saved coverage'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Dataset rev {workflow.revision}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                                Started {workflowTime(workflow.started_at)}
                            </span>
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {hqUrl && (
                            <Button asChild variant="outline" size="sm">
                                <Link href={hqUrl}>
                                    <Building2
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Open AI Headquarters
                                </Link>
                            </Button>
                        )}
                    </div>
                </header>

                {/* B. Compact Summary Metrics Strip */}
                <section
                    aria-label="Analysis summary metrics"
                    className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5"
                >
                    <div className="rounded-md border bg-card px-3.5 py-2.5">
                        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            Duration
                        </p>
                        <p className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                            {durationLabel}
                        </p>
                    </div>
                    <div className="rounded-md border bg-card px-3.5 py-2.5">
                        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            Agent stages
                        </p>
                        <p className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                            {completedStagesCount} of {WORKFORCE_AGENTS.length}
                            <span className="ml-1 text-xs font-normal text-muted-foreground">
                                completed
                            </span>
                        </p>
                    </div>
                    <div className="rounded-md border bg-card px-3.5 py-2.5">
                        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            Provider attempts
                        </p>
                        <p className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                            {usage.attempts}
                        </p>
                    </div>
                    <div className="rounded-md border bg-card px-3.5 py-2.5">
                        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            {costLabel}
                        </p>
                        <p className="mt-0.5 text-base font-semibold text-foreground tabular-nums">
                            {costValue}
                        </p>
                    </div>
                    <div className="col-span-2 rounded-md border bg-card px-3.5 py-2.5 sm:col-span-1">
                        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                            Usage settlement
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                            {settlementLabel}
                        </p>
                    </div>
                </section>

                {/* C. Unified Status & Action Panel */}
                <section
                    aria-label="Analysis status and actions"
                    className={cn(
                        'rounded-md border border-l-4 bg-card p-4',
                        statusBanner.tone,
                    )}
                >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex min-w-0 items-start gap-2.5">
                            <BannerIcon
                                className={cn(
                                    'mt-0.5 size-4 shrink-0',
                                    statusBanner.iconClass,
                                )}
                                aria-hidden="true"
                            />
                            <div className="min-w-0 space-y-0.5">
                                <p className="text-sm font-medium text-foreground">
                                    {statusBanner.headline}
                                </p>
                                <p className="text-xs leading-relaxed text-muted-foreground">
                                    {statusBanner.detail}
                                    {isFailed && failureDetails?.stage
                                        ? ` Failed stage: ${failureDetails.stage}.`
                                        : ''}
                                    {isFailed &&
                                    failureDetails?.retry_after_seconds
                                        ? ` Suggested wait: ${failureDetails.retry_after_seconds}s.`
                                        : ''}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
                            {/* Completed primary action */}
                            {isCompleted && reportUrl && (
                                <Button asChild size="sm">
                                    <Link href={reportUrl}>
                                        <FileText
                                            className="size-3.5"
                                            aria-hidden="true"
                                        />
                                        Open strategic plan
                                    </Link>
                                </Button>
                            )}

                            {/* Active cancel action */}
                            {cancelUrl && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    onClick={() =>
                                        setConfirmAction({
                                            kind: 'cancel',
                                            url: cancelUrl,
                                        })
                                    }
                                >
                                    <Square
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Cancel analysis
                                </Button>
                            )}

                            {/* Continue / Resume primary action */}
                            {canContinueOrResume && recovery?.resume_url && (
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() =>
                                        setConfirmAction({
                                            kind: isCancelled
                                                ? 'continue'
                                                : 'resume',
                                            url: recovery.resume_url!,
                                            extraNote:
                                                recovery.reusable_stages
                                                    .length > 0
                                                    ? `Saved verified stages that will be reused: ${recovery.reusable_stages.join(', ')}.`
                                                    : null,
                                        })
                                    }
                                >
                                    <Play
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    {isCancelled
                                        ? 'Continue analysis'
                                        : 'Resume failed stage'}
                                </Button>
                            )}

                            {/* Restart analysis modal trigger */}
                            {canRestart && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant={
                                        canContinueOrResume
                                            ? 'outline'
                                            : 'default'
                                    }
                                    onClick={() => setRestartDialogOpen(true)}
                                >
                                    <RotateCcw
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Restart analysis
                                </Button>
                            )}

                            {/* Restore archived run */}
                            {canRestore && historyActions?.restore_url && (
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() =>
                                        setConfirmAction({
                                            kind: 'restore',
                                            url: historyActions.restore_url!,
                                        })
                                    }
                                >
                                    <RotateCw
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Restore analysis
                                </Button>
                            )}

                            {/* Archive run */}
                            {canArchive && historyActions?.archive_url && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                        setConfirmAction({
                                            kind: 'archive',
                                            url: historyActions.archive_url!,
                                        })
                                    }
                                >
                                    <Archive
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Archive
                                </Button>
                            )}

                            {/* New analysis fallback link when neither continue nor restart is directly eligible */}
                            {!isArchived &&
                                (isCancelled || isFailed) &&
                                !canContinueOrResume &&
                                !canRestart && (
                                    <Button asChild size="sm" variant="default">
                                        <Link href={business.workflowsUrl}>
                                            New analysis
                                            <ArrowUpRight
                                                className="size-3.5"
                                                aria-hidden="true"
                                            />
                                        </Link>
                                    </Button>
                                )}

                            {/* Delete analysis destructive trigger (eligible runs only) */}
                            {canDelete && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="border-destructive/35 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                    onClick={() => setDeleteDialogOpen(true)}
                                >
                                    <Trash2
                                        className="size-3.5"
                                        aria-hidden="true"
                                    />
                                    Delete analysis
                                </Button>
                            )}
                        </div>
                    </div>

                    {uniqueNotes.length > 0 && (
                        <div className="mt-3 border-t pt-2.5 text-xs text-muted-foreground">
                            <ul className="space-y-1">
                                {uniqueNotes.map((note) => (
                                    <li key={note}>{note}</li>
                                ))}
                            </ul>
                        </div>
                    )}
                </section>

                {/* D & E. Agent Workforce Progress + Chronological Activity Timeline */}
                <div className="grid gap-4 lg:grid-cols-12">
                    {/* D. Agent Workforce Progress */}
                    <section
                        aria-labelledby="workforce-progress-heading"
                        className="flex flex-col rounded-md border bg-card lg:col-span-7"
                    >
                        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
                            <div>
                                <h2
                                    id="workforce-progress-heading"
                                    className="text-sm font-semibold text-foreground"
                                >
                                    Agent workforce progress
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Recorded stage execution for each BIZMIND
                                    specialist
                                </p>
                            </div>
                            <span className="rounded-sm bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                                {completedStagesCount} /{' '}
                                {WORKFORCE_AGENTS.length} done
                            </span>
                        </div>

                        <ol className="divide-y">
                            {agentStages.map(
                                ({ agent, latest, totalTasks }) => {
                                    const dur = latest
                                        ? taskDuration(latest)
                                        : null;
                                    const showCode =
                                        latest &&
                                        latest.code &&
                                        (latest.status === 'failed' ||
                                            latest.status === 'cancelled');

                                    return (
                                        <li
                                            key={agent.role}
                                            className="flex items-start gap-3 px-4 py-3"
                                        >
                                            <PixelAgentPortrait
                                                role={agent.role}
                                                scale={2}
                                                className="size-10 shrink-0 rounded-md border border-border/70 bg-muted/40"
                                                alt={`${agent.name} — ${agent.department}`}
                                            />
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <span className="text-sm font-semibold text-foreground">
                                                            {agent.name}
                                                        </span>
                                                        <span className="ml-1.5 text-xs text-muted-foreground">
                                                            {agent.department}
                                                        </span>
                                                    </div>
                                                    {latest ? (
                                                        <StatusBadge
                                                            status={
                                                                latest.status
                                                            }
                                                            label={statusDisplay(
                                                                latest.status,
                                                            )}
                                                            dot
                                                            pulse={
                                                                latest.status ===
                                                                'running'
                                                            }
                                                        />
                                                    ) : (
                                                        <StatusBadge
                                                            tone="neutral"
                                                            label="Not started"
                                                        />
                                                    )}
                                                </div>

                                                {latest ? (
                                                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
                                                        <span>
                                                            {latest.attempts}{' '}
                                                            {latest.attempts ===
                                                            1
                                                                ? 'attempt'
                                                                : 'attempts'}
                                                        </span>
                                                        {dur && (
                                                            <>
                                                                <span aria-hidden="true">
                                                                    ·
                                                                </span>
                                                                <span className="tabular-nums">
                                                                    {dur}
                                                                </span>
                                                            </>
                                                        )}
                                                        {totalTasks > 1 && (
                                                            <>
                                                                <span aria-hidden="true">
                                                                    ·
                                                                </span>
                                                                <span>
                                                                    Round{' '}
                                                                    {
                                                                        latest.revision
                                                                    }
                                                                </span>
                                                            </>
                                                        )}
                                                        <span aria-hidden="true">
                                                            ·
                                                        </span>
                                                        <span className="font-mono text-[11px]">
                                                            Task #{latest.id}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <p className="mt-1 text-xs text-muted-foreground">
                                                        Not scheduled in this
                                                        run
                                                    </p>
                                                )}

                                                {showCode && latest.code && (
                                                    <p
                                                        className={cn(
                                                            'mt-1 text-xs',
                                                            latest.status ===
                                                                'failed'
                                                                ? 'text-destructive'
                                                                : 'text-muted-foreground',
                                                        )}
                                                    >
                                                        {workflowError(
                                                            latest.code,
                                                        )}
                                                    </p>
                                                )}
                                            </div>
                                        </li>
                                    );
                                },
                            )}
                        </ol>
                    </section>

                    {/* E. Chronological Activity Timeline */}
                    <section
                        aria-labelledby="activity-timeline-heading"
                        className="flex flex-col rounded-md border bg-card lg:col-span-5"
                    >
                        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
                            <div>
                                <h2
                                    id="activity-timeline-heading"
                                    className="text-sm font-semibold text-foreground"
                                >
                                    Activity timeline
                                </h2>
                                <p className="text-xs text-muted-foreground">
                                    Chronological workflow and agent events
                                </p>
                            </div>
                            <span className="rounded-sm bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                                {events.length}{' '}
                                {events.length === 1 ? 'event' : 'events'}
                            </span>
                        </div>

                        {chronologicalEvents.length === 0 ? (
                            <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                                No workflow events recorded yet.
                            </p>
                        ) : (
                            <div className="flex-1 px-4 py-3">
                                <ol className="relative space-y-3 border-l border-border/80 pl-4">
                                    {visibleEvents.map((event) => {
                                        const actor = agentShortName(
                                            event.role_code,
                                            event.role,
                                        );
                                        const showEventCode =
                                            event.code &&
                                            event.code !==
                                                'cancelled_by_owner' &&
                                            (event.status === 'failed' ||
                                                event.type === 'task_failed' ||
                                                event.type ===
                                                    'workflow_failed' ||
                                                event.type ===
                                                    'task_cancelled');

                                        return (
                                            <li
                                                key={event.sequence}
                                                className="relative"
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className={cn(
                                                        'absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-4 ring-card',
                                                        eventDotColor(
                                                            event.type,
                                                            event.status,
                                                        ),
                                                    )}
                                                />
                                                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className="text-xs font-semibold text-foreground">
                                                            {eventLabel(
                                                                event.type,
                                                            )}
                                                        </span>
                                                        {actor && (
                                                            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                                                                {actor}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <time className="text-[11px] text-muted-foreground tabular-nums">
                                                        {workflowTime(event.at)}
                                                    </time>
                                                </div>
                                                {event.description &&
                                                    event.description !==
                                                        event.type && (
                                                        <p className="mt-0.5 text-xs text-muted-foreground">
                                                            {event.description}
                                                        </p>
                                                    )}
                                                {showEventCode &&
                                                    event.code && (
                                                        <p
                                                            className={cn(
                                                                'mt-0.5 text-xs',
                                                                event.status ===
                                                                    'failed'
                                                                    ? 'text-destructive'
                                                                    : 'text-muted-foreground',
                                                            )}
                                                        >
                                                            {workflowError(
                                                                event.code,
                                                            )}
                                                        </p>
                                                    )}
                                            </li>
                                        );
                                    })}
                                </ol>
                            </div>
                        )}

                        {chronologicalEvents.length >
                            INITIAL_TIMELINE_COUNT && (
                            <div className="border-t px-4 py-2">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 w-full text-xs text-muted-foreground hover:text-foreground"
                                    onClick={() =>
                                        setTimelineExpanded((prev) => !prev)
                                    }
                                >
                                    {timelineExpanded
                                        ? `Show latest ${INITIAL_TIMELINE_COUNT} events`
                                        : `Show all ${chronologicalEvents.length} events`}
                                </Button>
                            </div>
                        )}
                    </section>
                </div>

                {/* F. Collapsible Advanced Technical Details */}
                <Collapsible
                    open={technicalOpen}
                    onOpenChange={setTechnicalOpen}
                    className="rounded-md border bg-card"
                >
                    <CollapsibleTrigger asChild>
                        <button
                            type="button"
                            className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                            <div className="flex min-w-0 items-center gap-2">
                                <SlidersHorizontal
                                    className="size-4 shrink-0 text-muted-foreground"
                                    aria-hidden="true"
                                />
                                <span className="text-sm font-semibold text-foreground">
                                    Advanced technical details
                                </span>
                                <span className="hidden truncate text-xs text-muted-foreground sm:inline">
                                    · Versions, scope, tokens, and{' '}
                                    {providerAttempts.length} provider{' '}
                                    {providerAttempts.length === 1
                                        ? 'attempt'
                                        : 'attempts'}
                                </span>
                            </div>
                            <ChevronDown
                                className={cn(
                                    'size-4 shrink-0 text-muted-foreground transition-transform duration-150',
                                    technicalOpen && 'rotate-180',
                                )}
                                aria-hidden="true"
                            />
                        </button>
                    </CollapsibleTrigger>

                    <CollapsibleContent className="space-y-4 border-t px-4 py-4">
                        <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                            <div>
                                <dt className="text-muted-foreground">
                                    Sales source
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {workflow.source ?? 'All committed sources'}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Reporting dates
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {workflow.period?.from &&
                                    workflow.period?.to
                                        ? `${workflow.period.from} to ${workflow.period.to}`
                                        : 'Not recorded'}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Dataset revision
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    Revision {workflow.revision}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Execution generation
                                </dt>
                                <dd className="mt-0.5 font-mono text-foreground">
                                    Gen {workflow.execution_generation ?? 1}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Calculation version
                                </dt>
                                <dd className="mt-0.5 font-mono text-foreground">
                                    {workflow.calculation_version ??
                                        'Not recorded'}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Workflow version
                                </dt>
                                <dd className="mt-0.5 font-mono text-foreground">
                                    {workflow.workflow_version ??
                                        'Not recorded'}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Report schema version
                                </dt>
                                <dd className="mt-0.5 font-mono text-foreground">
                                    {workflow.plan_version ?? 'Not recorded'}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Review rounds used
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {workflow.review_round} of 2
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Provider tokens (in / out)
                                </dt>
                                <dd className="mt-0.5 font-mono text-foreground">
                                    {(usage.input_tokens ?? 0).toLocaleString()}{' '}
                                    /{' '}
                                    {(
                                        usage.output_tokens ?? 0
                                    ).toLocaleString()}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Finished
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {workflowTime(workflow.finished_at)}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Cancellation requested
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {workflowTime(workflow.cancel_requested_at)}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Last resumed
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {workflowTime(workflow.resumed_at)}
                                </dd>
                            </div>
                            {workflow.restarted_from_id && (
                                <div>
                                    <dt className="text-muted-foreground">
                                        Restart lineage
                                    </dt>
                                    <dd className="mt-0.5 font-mono text-foreground">
                                        Restarted from #
                                        {workflow.restarted_from_id}
                                    </dd>
                                </div>
                            )}
                            {failureDetails?.code && (
                                <div>
                                    <dt className="text-muted-foreground">
                                        Diagnostic code
                                    </dt>
                                    <dd className="mt-0.5 font-mono text-foreground">
                                        {failureDetails.code}
                                        {failureDetails.http_status
                                            ? ` · HTTP ${failureDetails.http_status}`
                                            : ''}
                                    </dd>
                                </div>
                            )}
                        </dl>

                        {providerAttempts.length > 0 && (
                            <div className="space-y-2 border-t pt-3">
                                <h3 className="text-xs font-semibold text-foreground">
                                    Provider attempts
                                </h3>
                                <div className="overflow-x-auto rounded-md border">
                                    <table className="w-full text-left text-xs">
                                        <thead className="border-b bg-muted/50 text-muted-foreground">
                                            <tr>
                                                <th className="px-3 py-2 font-medium">
                                                    Task / attempt
                                                </th>
                                                <th className="px-3 py-2 font-medium">
                                                    Status
                                                </th>
                                                <th className="px-3 py-2 font-medium">
                                                    Tokens (in / out)
                                                </th>
                                                <th className="px-3 py-2 font-medium">
                                                    Response
                                                </th>
                                                <th className="px-3 py-2 font-medium">
                                                    Requested / settled
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y">
                                            {providerAttempts.map((attempt) => (
                                                <tr
                                                    key={`${attempt.ai_task_id}-${attempt.attempt_no}`}
                                                >
                                                    <td className="px-3 py-2 font-mono whitespace-nowrap">
                                                        #{attempt.ai_task_id} /{' '}
                                                        {attempt.attempt_no}
                                                    </td>
                                                    <td className="px-3 py-2 capitalize">
                                                        {attempt.status}
                                                    </td>
                                                    <td className="px-3 py-2 font-mono whitespace-nowrap">
                                                        {attempt.input_tokens ??
                                                            '—'}{' '}
                                                        /{' '}
                                                        {attempt.output_tokens ??
                                                            '—'}
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        {attempt.error_code
                                                            ? workflowError(
                                                                  attempt.error_code,
                                                              )
                                                            : 'OK'}
                                                        {attempt.http_status
                                                            ? ` · HTTP ${attempt.http_status}`
                                                            : ''}
                                                        {attempt.finish_reason
                                                            ? ` · ${attempt.finish_reason}`
                                                            : ''}
                                                    </td>
                                                    <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                                                        {workflowTime(
                                                            attempt.created_at,
                                                        )}{' '}
                                                        /{' '}
                                                        {workflowTime(
                                                            attempt.settled_at,
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}
                    </CollapsibleContent>
                </Collapsible>
            </div>

            {/* Confirmation Dialogs */}
            <DeleteWorkflowDialog
                open={deleteDialogOpen}
                onOpenChange={setDeleteDialogOpen}
                workflowId={workflow.id}
                workflowLabel={title}
                deleteUrl={historyActions?.delete_url ?? null}
            />

            <RestartWorkflowDialog
                open={restartDialogOpen}
                onOpenChange={setRestartDialogOpen}
                workflowId={workflow.id}
                restart={historyActions?.restart ?? null}
            />

            <ConfirmWorkflowActionDialog
                open={confirmAction !== null}
                onOpenChange={(open) => {
                    if (!open) setConfirmAction(null);
                }}
                workflowId={workflow.id}
                kind={confirmAction?.kind ?? null}
                actionUrl={confirmAction?.url ?? null}
                extraNote={confirmAction?.extraNote}
            />
        </div>
    );
}

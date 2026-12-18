import { Link, router, useForm } from '@inertiajs/react';
import {
    Archive,
    Building2,
    ChevronRight,
    FileText,
    MoreHorizontal,
    RotateCw,
    Search,
    Square,
    Trash2,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import DataPage from '@/components/businesses/data-page';
import {
    ConfirmWorkflowActionDialog,
    DeleteWorkflowDialog,
} from '@/components/businesses/workflow-action-dialogs';
import type { ConfirmActionKind } from '@/components/businesses/workflow-action-dialogs';
import InputError from '@/components/input-error';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { markWorkflowStarted } from '@/features/headquarters/workflow-stage';
import { cn } from '@/lib/utils';
import {
    formatDurationMs,
    workflowTime,
    workflowTitle,
} from '@/lib/workflow-display';
import type {
    WorkflowBusiness,
    WorkflowMode,
    WorkflowSummary,
} from '@/lib/workflow-display';

export type ProviderReadiness = {
    live: boolean;
    default: WorkflowMode;
    available?: WorkflowMode[];
    configured: boolean;
    live_enabled: boolean;
    has_credential: boolean;
    restricted_to_synthetic: boolean;
    model: string;
    model_label: string;
    reason: string | null;
    openai?: {
        live: boolean;
        model: string;
        model_label: string;
        reason: string | null;
    };
    gemini?: {
        live: boolean;
        live_enabled: boolean;
        has_credential: boolean;
        credential_source: 'database' | 'env' | null;
        model: string;
        model_label: string;
        free_tier: boolean;
        reason: string | null;
    };
};

type StatusFilter = 'all' | 'active' | 'completed' | 'failed' | 'cancelled';

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'All statuses' },
    { value: 'active', label: 'Active' },
    { value: 'completed', label: 'Completed' },
    { value: 'failed', label: 'Failed' },
    { value: 'cancelled', label: 'Cancelled' },
];

function runDuration(run: WorkflowSummary): string | null {
    if (
        run.started_at_ms !== null &&
        run.started_at_ms !== undefined &&
        run.finished_at_ms !== null &&
        run.finished_at_ms !== undefined
    ) {
        return formatDurationMs(
            Math.max(0, run.finished_at_ms - run.started_at_ms),
        );
    }
    return null;
}

function buildFilterUrl(
    baseUrl: string,
    next: { status?: StatusFilter; q?: string },
): string {
    const parsed = new URL(baseUrl, 'http://localhost');
    if (next.status && next.status !== 'all') {
        parsed.searchParams.set('status', next.status);
    } else {
        parsed.searchParams.delete('status');
    }
    const q = next.q?.trim() ?? '';
    if (q) {
        parsed.searchParams.set('q', q);
    } else {
        parsed.searchParams.delete('q');
    }
    parsed.searchParams.delete('page');
    return parsed.pathname + (parsed.search ? parsed.search : '');
}

export default function WorkflowIndex({
    business,
    runs,
    counts,
    filters,
    startUrl,
    modes,
    providerStatus,
    embedded,
    selectedSource,
    sources = [],
    periods = [],
    periodRange,
    importUrl,
    currentRun,
    onStarted,
    archived = false,
    historyUrl,
    archivedUrl,
}: {
    archived?: boolean;
    historyUrl?: string;
    archivedUrl?: string;
    counts?: { active: number; archived: number };
    filters?: { status: StatusFilter; q: string };
    embedded?: boolean;
    selectedSource?: string | null;
    sources?: string[];
    periods?: { value: string; label: string; description: string }[];
    periodRange?: { min: string | null; max: string | null } | null;
    importUrl?: string | null;
    currentRun?: WorkflowSummary | null;
    providerStatus?: ProviderReadiness;
    onStarted?: () => void;
    business: WorkflowBusiness;
    runs: {
        data: WorkflowSummary[];
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    startUrl: string | null;
    modes: { default: WorkflowMode; live: boolean };
}) {
    const start = useForm<{
        mode: WorkflowMode;
        source: string;
        period: string;
        from: string;
        to: string;
        workflow: string;
    }>({
        mode: modes.default,
        source: selectedSource ?? '',
        period: 'auto',
        from: '',
        to: '',
        workflow: '',
    });

    const activeStatus: StatusFilter = filters?.status ?? 'all';
    const [searchText, setSearchText] = useState(filters?.q ?? '');
    const [deleteTarget, setDeleteTarget] = useState<{
        id: number;
        label: string;
        url: string;
    } | null>(null);
    const [confirmTarget, setConfirmTarget] = useState<{
        id: number;
        kind: ConfirmActionKind;
        url: string;
    } | null>(null);

    useEffect(() => {
        setSearchText(filters?.q ?? '');
    }, [filters?.q]);

    const currentBaseUrl = archived
        ? (archivedUrl ?? business.workflowsUrl)
        : (historyUrl ?? business.workflowsUrl);

    function applyFilters(next: { status?: StatusFilter; q?: string }) {
        const target = buildFilterUrl(currentBaseUrl, {
            status: next.status ?? activeStatus,
            q: next.q ?? searchText,
        });
        router.visit(target, {
            preserveState: true,
            preserveScroll: true,
        });
    }

    function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        applyFilters({ q: searchText });
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (startUrl) {
            markWorkflowStarted();
            start.post(startUrl, {
                onSuccess: () => {
                    onStarted?.();
                },
            });
        }
    }

    const availableModes: WorkflowMode[] =
        providerStatus?.available ??
        (modes.live ? [modes.default, 'mock'] : ['mock']);
    const hasGemini = availableModes.includes('gemini');
    const hasOpenAi = availableModes.includes('openai');
    const submitLabel = start.processing
        ? 'Starting…'
        : start.data.mode === 'gemini' && hasGemini
          ? 'Start Gemini analysis'
          : start.data.mode === 'openai' && hasOpenAi
            ? 'Start OpenAI analysis'
            : 'Start mock analysis';

    const hasActiveFilter =
        activeStatus !== 'all' || (filters?.q ?? '').trim().length > 0;

    return (
        <DataPage
            embedded={embedded}
            title={embedded ? 'Analysis runs' : 'Analysis runs'}
            description={
                modes.live
                    ? embedded
                        ? 'Start a new analysis or manage past runs without leaving AI Headquarters.'
                        : 'Run live Gemini, OpenAI, or mock analysis on committed sales data and manage past runs.'
                    : embedded
                      ? 'No live AI provider is currently active. Runs started here use the deterministic mock provider.'
                      : 'No live AI provider is currently active. Runs started here use the deterministic mock provider and are clearly labeled.'
            }
            back={{ href: business.url, label: business.name }}
            actions={
                startUrl &&
                !archived && (
                    <form
                        onSubmit={submit}
                        className="flex flex-wrap items-end gap-2"
                    >
                        {embedded && (
                            <div className="grid gap-1">
                                <Label
                                    htmlFor="analysis-source"
                                    className="text-xs"
                                >
                                    Sales source
                                </Label>
                                <select
                                    id="analysis-source"
                                    value={start.data.source}
                                    onChange={(event) =>
                                        start.setData(
                                            'source',
                                            event.target.value,
                                        )
                                    }
                                    className="pixel-select h-8 w-auto min-w-32 text-xs"
                                >
                                    <option value="">All sources</option>
                                    {sources.map((source) => (
                                        <option key={source} value={source}>
                                            {source}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                        {periods.length > 0 && (
                            <>
                                <div className="grid gap-1">
                                    <Label
                                        htmlFor="analysis-period"
                                        className="text-xs"
                                    >
                                        Analysis period
                                    </Label>
                                    <select
                                        id="analysis-period"
                                        value={start.data.period}
                                        onChange={(event) =>
                                            start.setData(
                                                'period',
                                                event.target.value,
                                            )
                                        }
                                        title={
                                            periods.find(
                                                (period) =>
                                                    period.value ===
                                                    start.data.period,
                                            )?.description
                                        }
                                        className="pixel-select h-8 w-auto min-w-36 text-xs"
                                    >
                                        {periods.map((period) => (
                                            <option
                                                key={period.value}
                                                value={period.value}
                                            >
                                                {period.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                {start.data.period === 'custom' && (
                                    <>
                                        <div className="grid gap-1">
                                            <Label
                                                htmlFor="analysis-from"
                                                className="text-xs"
                                            >
                                                Start date
                                            </Label>
                                            <Input
                                                id="analysis-from"
                                                type="date"
                                                className="h-8 text-xs"
                                                min={
                                                    periodRange?.min ??
                                                    '1000-01-01'
                                                }
                                                max={
                                                    periodRange?.max ??
                                                    undefined
                                                }
                                                value={start.data.from}
                                                onChange={(event) =>
                                                    start.setData(
                                                        'from',
                                                        event.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                        <div className="grid gap-1">
                                            <Label
                                                htmlFor="analysis-to"
                                                className="text-xs"
                                            >
                                                End date
                                            </Label>
                                            <Input
                                                id="analysis-to"
                                                type="date"
                                                className="h-8 text-xs"
                                                min={
                                                    start.data.from ||
                                                    periodRange?.min ||
                                                    '1000-01-01'
                                                }
                                                max={
                                                    periodRange?.max ??
                                                    undefined
                                                }
                                                value={start.data.to}
                                                onChange={(event) =>
                                                    start.setData(
                                                        'to',
                                                        event.target.value,
                                                    )
                                                }
                                            />
                                        </div>
                                    </>
                                )}
                            </>
                        )}
                        {modes.live && (
                            <div className="grid gap-1">
                                <Label
                                    htmlFor="analysis-mode"
                                    className="text-xs"
                                >
                                    Provider
                                </Label>
                                <select
                                    id="analysis-mode"
                                    value={start.data.mode}
                                    onChange={(event) => {
                                        const val = event.target.value;
                                        start.setData(
                                            'mode',
                                            val === 'gemini'
                                                ? 'gemini'
                                                : val === 'openai'
                                                  ? 'openai'
                                                  : 'mock',
                                        );
                                    }}
                                    className="pixel-select h-8 w-auto text-xs"
                                >
                                    {hasGemini && (
                                        <option value="gemini">
                                            Gemini ·{' '}
                                            {providerStatus?.gemini
                                                ?.model_label ??
                                                'Live AI (Free tier)'}
                                        </option>
                                    )}
                                    {hasOpenAi && (
                                        <option value="openai">
                                            OpenAI ·{' '}
                                            {providerStatus?.restricted_to_synthetic
                                                ? 'synthetic data'
                                                : (providerStatus?.openai
                                                      ?.model_label ??
                                                  'live AI')}
                                        </option>
                                    )}
                                    <option value="mock">
                                        Mock · test mode
                                    </option>
                                </select>
                            </div>
                        )}
                        <Button
                            type="submit"
                            size="sm"
                            className="h-8"
                            disabled={
                                start.processing ||
                                (embedded && currentRun?.active)
                            }
                        >
                            {submitLabel}
                        </Button>
                        <InputError
                            className="w-full"
                            message={
                                start.errors.workflow ??
                                start.errors.period ??
                                start.errors.source ??
                                start.errors.from ??
                                start.errors.to
                            }
                        />
                    </form>
                )
            }
        >
            {!modes.live && providerStatus?.reason && (
                <div
                    role="status"
                    className="pixel-callout pixel-callout-warning flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
                >
                    <p>
                        <strong className="font-semibold text-foreground">
                            Mock test mode active:
                        </strong>{' '}
                        {providerStatus.reason}
                    </p>
                </div>
            )}
            {embedded && !sources.length && importUrl && (
                <p className="pixel-callout pixel-callout-info text-sm text-muted-foreground">
                    <Link
                        href={importUrl}
                        className="font-medium text-foreground underline underline-offset-4"
                    >
                        Commit a sales CSV
                    </Link>{' '}
                    to start analysis.
                </p>
            )}
            {embedded && currentRun?.active && (
                <p className="pixel-callout pixel-callout-info text-sm text-muted-foreground">
                    An analysis is in progress. Follow its live status in AI
                    Headquarters above.
                </p>
            )}

            {/* Compact Filter & Search Toolbar */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                {historyUrl && archivedUrl ? (
                    <nav
                        aria-label="Analysis history filter"
                        className="inline-flex w-fit items-center rounded-md border bg-muted/40 p-0.5"
                    >
                        <Link
                            href={historyUrl}
                            preserveState
                            preserveScroll
                            aria-current={!archived ? 'page' : undefined}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors',
                                !archived
                                    ? 'bg-card text-foreground shadow-xs'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            <span>Active runs</span>
                            {counts && (
                                <span className="rounded bg-muted px-1.5 py-0.25 text-[11px] text-muted-foreground tabular-nums">
                                    {counts.active}
                                </span>
                            )}
                        </Link>
                        <Link
                            href={archivedUrl}
                            preserveState
                            preserveScroll
                            aria-current={archived ? 'page' : undefined}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors',
                                archived
                                    ? 'bg-card text-foreground shadow-xs'
                                    : 'text-muted-foreground hover:text-foreground',
                            )}
                        >
                            <span>Archived</span>
                            {counts && (
                                <span className="rounded bg-muted px-1.5 py-0.25 text-[11px] text-muted-foreground tabular-nums">
                                    {counts.archived}
                                </span>
                            )}
                        </Link>
                    </nav>
                ) : (
                    <div />
                )}

                <div className="flex flex-wrap items-center gap-2">
                    <form
                        onSubmit={handleSearchSubmit}
                        className="relative flex items-center"
                        role="search"
                    >
                        <Search
                            className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground"
                            aria-hidden="true"
                        />
                        <Input
                            type="search"
                            value={searchText}
                            onChange={(e) => setSearchText(e.target.value)}
                            placeholder="Search run #, model, source…"
                            aria-label="Search analysis runs"
                            className="h-8 w-52 pr-7 pl-8 text-xs sm:w-64"
                        />
                        {searchText && (
                            <button
                                type="button"
                                aria-label="Clear search"
                                onClick={() => {
                                    setSearchText('');
                                    applyFilters({ q: '' });
                                }}
                                className="absolute right-2 text-muted-foreground hover:text-foreground"
                            >
                                <X className="size-3.5" aria-hidden="true" />
                            </button>
                        )}
                    </form>

                    <select
                        aria-label="Filter by status"
                        value={activeStatus}
                        onChange={(e) =>
                            applyFilters({
                                status: e.target.value as StatusFilter,
                            })
                        }
                        className="pixel-select h-8 w-auto min-w-32 text-xs"
                    >
                        {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                                {opt.label}
                            </option>
                        ))}
                    </select>

                    {hasActiveFilter && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 px-2 text-xs text-muted-foreground"
                            onClick={() => {
                                setSearchText('');
                                applyFilters({ status: 'all', q: '' });
                            }}
                        >
                            Reset
                        </Button>
                    )}
                </div>
            </div>

            {runs.data.length ? (
                <section
                    aria-label="Analysis history"
                    className="overflow-x-auto rounded-md border bg-card"
                >
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/45 text-xs text-muted-foreground">
                            <tr>
                                <th
                                    scope="col"
                                    className="px-4 py-2.5 font-medium"
                                >
                                    Analysis run
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-2.5 font-medium"
                                >
                                    Period
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-2.5 font-medium"
                                >
                                    Started
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-2.5 font-medium"
                                >
                                    Status
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-2.5 text-right font-medium"
                                >
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {runs.data.map((run) => {
                                const status =
                                    run.id === currentRun?.id
                                        ? currentRun.status
                                        : run.status;
                                const detailsUrl = run.details_url ?? run.url;
                                const title = workflowTitle(run);
                                const duration = runDuration(run);
                                const actions = run.actions;
                                const hasRowMenuActions = Boolean(
                                    actions?.report_url ||
                                    actions?.cancel_url ||
                                    actions?.archive_url ||
                                    actions?.restore_url ||
                                    actions?.delete_url ||
                                    (embedded && run.url !== detailsUrl),
                                );

                                return (
                                    <tr
                                        key={run.id}
                                        className="group cursor-pointer transition-colors hover:bg-muted/30"
                                        onClick={(event) => {
                                            if (
                                                !(
                                                    event.target as HTMLElement
                                                ).closest(
                                                    'a, button, input, select, [role="menu"], [role="menuitem"], [data-row-interactive]',
                                                )
                                            ) {
                                                router.visit(detailsUrl);
                                            }
                                        }}
                                    >
                                        <th
                                            scope="row"
                                            className="px-4 py-3 font-normal"
                                        >
                                            <div className="flex items-center gap-2">
                                                <Link
                                                    className="font-semibold text-foreground underline-offset-4 hover:underline"
                                                    href={detailsUrl}
                                                >
                                                    {title}
                                                </Link>
                                                {embedded &&
                                                    currentRun?.id ===
                                                        run.id && (
                                                        <span className="rounded bg-primary/12 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-primary uppercase">
                                                            Current
                                                        </span>
                                                    )}
                                            </div>
                                            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                                                <span className="font-mono text-[11px]">
                                                    {run.model}
                                                </span>
                                                {run.source && (
                                                    <>
                                                        <span aria-hidden="true">
                                                            ·
                                                        </span>
                                                        <span>
                                                            {run.source}
                                                        </span>
                                                    </>
                                                )}
                                                <span aria-hidden="true">
                                                    ·
                                                </span>
                                                <span className="tabular-nums">
                                                    Rev {run.revision}
                                                </span>
                                            </p>
                                        </th>

                                        <td
                                            className="px-4 py-3 whitespace-nowrap"
                                            title={
                                                run.period?.from &&
                                                run.period?.to
                                                    ? `${run.period.from} to ${run.period.to}`
                                                    : undefined
                                            }
                                        >
                                            <p className="text-sm text-foreground">
                                                {run.period?.label ??
                                                    (run.input_import_id
                                                        ? 'Pinned import'
                                                        : run.purpose ===
                                                            'diagnostic'
                                                          ? 'Diagnostic'
                                                          : 'Default window')}
                                            </p>
                                            {run.period?.from &&
                                                run.period?.to && (
                                                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                                                        {run.period.from} –{' '}
                                                        {run.period.to}
                                                    </p>
                                                )}
                                        </td>

                                        <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                                            <p className="text-sm text-foreground">
                                                {workflowTime(run.started_at)}
                                            </p>
                                            {duration && (
                                                <p className="mt-0.5 text-xs text-muted-foreground">
                                                    {duration}
                                                </p>
                                            )}
                                        </td>

                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <StatusBadge
                                                    label={status.replaceAll(
                                                        '_',
                                                        ' ',
                                                    )}
                                                    status={status}
                                                    dot
                                                    pulse={[
                                                        'queued',
                                                        'running',
                                                        'reviewing',
                                                        'cancelling',
                                                    ].includes(status)}
                                                />
                                                {run.archived_at && (
                                                    <StatusBadge
                                                        label="Archived"
                                                        status="archived"
                                                    />
                                                )}
                                            </div>
                                        </td>

                                        <td
                                            className="px-4 py-3 text-right whitespace-nowrap"
                                            data-row-interactive
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <div className="inline-flex items-center justify-end gap-1">
                                                <Button
                                                    asChild
                                                    variant="ghost"
                                                    size="sm"
                                                    className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                                                >
                                                    <Link
                                                        href={detailsUrl}
                                                        aria-label={
                                                            status === 'failed'
                                                                ? `View failure details for ${title}`
                                                                : `View details for ${title}`
                                                        }
                                                    >
                                                        <span>View</span>
                                                        <ChevronRight
                                                            aria-hidden="true"
                                                            className="size-3.5"
                                                        />
                                                    </Link>
                                                </Button>

                                                {hasRowMenuActions && (
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger
                                                            asChild
                                                        >
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="icon"
                                                                className="size-7 text-muted-foreground hover:text-foreground"
                                                                aria-label={`Actions for ${title}`}
                                                                onClick={(e) =>
                                                                    e.stopPropagation()
                                                                }
                                                            >
                                                                <MoreHorizontal
                                                                    className="size-4"
                                                                    aria-hidden="true"
                                                                />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent
                                                            align="end"
                                                            className="w-48"
                                                            onClick={(e) =>
                                                                e.stopPropagation()
                                                            }
                                                        >
                                                            <DropdownMenuItem
                                                                asChild
                                                            >
                                                                <Link
                                                                    href={
                                                                        detailsUrl
                                                                    }
                                                                >
                                                                    <ChevronRight className="size-3.5" />
                                                                    View details
                                                                </Link>
                                                            </DropdownMenuItem>

                                                            {embedded &&
                                                                run.url !==
                                                                    detailsUrl && (
                                                                    <DropdownMenuItem
                                                                        asChild
                                                                    >
                                                                        <Link
                                                                            href={
                                                                                run.url
                                                                            }
                                                                        >
                                                                            <Building2 className="size-3.5" />
                                                                            Focus
                                                                            in
                                                                            HQ
                                                                        </Link>
                                                                    </DropdownMenuItem>
                                                                )}

                                                            {actions?.report_url && (
                                                                <DropdownMenuItem
                                                                    asChild
                                                                >
                                                                    <Link
                                                                        href={
                                                                            actions.report_url
                                                                        }
                                                                    >
                                                                        <FileText className="size-3.5" />
                                                                        Open
                                                                        strategic
                                                                        plan
                                                                    </Link>
                                                                </DropdownMenuItem>
                                                            )}

                                                            {actions?.cancel_url && (
                                                                <DropdownMenuItem
                                                                    onSelect={() =>
                                                                        setConfirmTarget(
                                                                            {
                                                                                id: run.id,
                                                                                kind: 'cancel',
                                                                                url: actions.cancel_url!,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    <Square className="size-3.5" />
                                                                    Cancel
                                                                    analysis
                                                                </DropdownMenuItem>
                                                            )}

                                                            {actions?.archive_url && (
                                                                <DropdownMenuItem
                                                                    onSelect={() =>
                                                                        setConfirmTarget(
                                                                            {
                                                                                id: run.id,
                                                                                kind: 'archive',
                                                                                url: actions.archive_url!,
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    <Archive className="size-3.5" />
                                                                    Archive
                                                                </DropdownMenuItem>
                                                            )}

                                                            {actions?.restore_url && (
                                                                <DropdownMenuItem
                                                                    onSelect={() =>
                                                                        setConfirmTarget(
                                                                            {
                                                                                id: run.id,
                                                                                kind: 'restore',
                                                                                url:
                                                                                    actions.restore_url! +
                                                                                    (embedded
                                                                                        ? ''
                                                                                        : '?from=index'),
                                                                            },
                                                                        )
                                                                    }
                                                                >
                                                                    <RotateCw className="size-3.5" />
                                                                    Restore
                                                                </DropdownMenuItem>
                                                            )}

                                                            {actions?.delete_url && (
                                                                <>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem
                                                                        className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                                                                        onSelect={() =>
                                                                            setDeleteTarget(
                                                                                {
                                                                                    id: run.id,
                                                                                    label: title,
                                                                                    url: actions.delete_url!,
                                                                                },
                                                                            )
                                                                        }
                                                                    >
                                                                        <Trash2 className="size-3.5 text-destructive" />
                                                                        Delete
                                                                        analysis
                                                                    </DropdownMenuItem>
                                                                </>
                                                            )}
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </section>
            ) : (
                <div className="rounded-md border border-dashed bg-card/50 p-6 text-center">
                    <p className="text-sm font-medium text-foreground">
                        {hasActiveFilter
                            ? 'No analysis runs match your current filters'
                            : archived
                              ? 'No archived analyses'
                              : 'No analysis runs yet'}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {hasActiveFilter
                            ? 'Try clearing your search or choosing a different status filter.'
                            : archived
                              ? 'Archived failed or cancelled runs will appear here.'
                              : 'Start an analysis above to generate an evidence-linked strategic plan.'}
                    </p>
                    {hasActiveFilter && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="mt-3 h-8 text-xs"
                            onClick={() => {
                                setSearchText('');
                                applyFilters({ status: 'all', q: '' });
                            }}
                        >
                            Clear filters
                        </Button>
                    )}
                </div>
            )}

            {(runs.prev_page_url || runs.next_page_url) && (
                <nav
                    aria-label="Analysis history pages"
                    className="flex items-center justify-between gap-2 pt-1"
                >
                    <div>
                        {runs.prev_page_url && (
                            <Button variant="outline" size="sm" asChild>
                                <Link href={runs.prev_page_url}>Previous</Link>
                            </Button>
                        )}
                    </div>
                    <div>
                        {runs.next_page_url && (
                            <Button variant="outline" size="sm" asChild>
                                <Link href={runs.next_page_url}>Next</Link>
                            </Button>
                        )}
                    </div>
                </nav>
            )}

            <DeleteWorkflowDialog
                open={deleteTarget !== null}
                onOpenChange={(open) => {
                    if (!open) setDeleteTarget(null);
                }}
                workflowId={deleteTarget?.id ?? 0}
                workflowLabel={deleteTarget?.label ?? ''}
                deleteUrl={deleteTarget?.url ?? null}
            />

            <ConfirmWorkflowActionDialog
                open={confirmTarget !== null}
                onOpenChange={(open) => {
                    if (!open) setConfirmTarget(null);
                }}
                workflowId={confirmTarget?.id ?? 0}
                kind={confirmTarget?.kind ?? null}
                actionUrl={confirmTarget?.url ?? null}
            />
        </DataPage>
    );
}

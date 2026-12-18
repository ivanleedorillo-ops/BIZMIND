import { Link, useForm } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';
import type { FormEvent } from 'react';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { markWorkflowStarted } from '@/features/headquarters/workflow-stage';
import { workflowTime, workflowTitle } from '@/lib/workflow-display';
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

export default function WorkflowIndex({
    business,
    runs,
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
}: {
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
        ? 'Starting analysis'
        : start.data.mode === 'gemini' && hasGemini
          ? 'Start Gemini analysis'
          : start.data.mode === 'openai' && hasOpenAi
            ? 'Start OpenAI analysis'
            : 'Start mock analysis';

    return (
        <DataPage
            embedded={embedded}
            title={embedded ? 'Run analysis' : 'Analysis workflows'}
            description={
                modes.live
                    ? embedded
                        ? 'Choose a sales source and AI provider, then watch agents execute live on the office floor.'
                        : 'Run live Gemini, OpenAI, or deterministic mock analysis on committed sales CSV data and review past strategic plans.'
                    : embedded
                      ? 'No live AI provider is currently active. Runs started here use the deterministic mock provider (no external AI calls or charges).'
                      : 'No live AI provider is currently active. Runs started here use the deterministic mock provider and are explicitly labeled Mock.'
            }
            back={{ href: business.url, label: business.name }}
            actions={
                startUrl && (
                    <form
                        onSubmit={submit}
                        className="flex flex-wrap items-end gap-2"
                    >
                        {embedded && (
                            <div className="grid gap-1.5">
                                <Label htmlFor="analysis-source">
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
                                    className="pixel-select w-auto min-w-36"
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
                                <div className="grid gap-1.5">
                                    <Label htmlFor="analysis-period">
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
                                        className="pixel-select w-auto min-w-40"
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
                                        <div className="grid gap-1.5">
                                            <Label htmlFor="analysis-from">
                                                Start date
                                            </Label>
                                            <Input
                                                id="analysis-from"
                                                type="date"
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
                                        <div className="grid gap-1.5">
                                            <Label htmlFor="analysis-to">
                                                End date
                                            </Label>
                                            <Input
                                                id="analysis-to"
                                                type="date"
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
                            <div className="grid gap-1.5">
                                <Label htmlFor="analysis-mode">Provider</Label>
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
                                    className="pixel-select w-auto"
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
                    An analysis is in progress. Follow its latest status above.
                </p>
            )}
            {runs.data.length ? (
                <section
                    aria-label="Analysis history"
                    className="pixel-panel overflow-x-auto"
                >
                    <table className="w-full text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
                        <thead className="bg-muted/60">
                            <tr>
                                <th scope="col">Run</th>
                                {embedded && <th scope="col">Sales source</th>}
                                <th scope="col">Analysis period</th>
                                <th scope="col">Started</th>
                                <th scope="col">Dataset revision</th>
                                <th scope="col">Status</th>
                                <th scope="col" className="w-8">
                                    <span className="sr-only">Open</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {runs.data.map((run) => {
                                const status =
                                    run.id === currentRun?.id
                                        ? currentRun.status
                                        : run.status;
                                const url =
                                    status === 'failed'
                                        ? (run.details_url ?? run.url)
                                        : run.url;
                                return (
                                    <tr key={run.id} className="border-t">
                                        <th scope="row">
                                            <Link
                                                className="font-medium underline-offset-4 hover:underline"
                                                href={url}
                                            >
                                                {workflowTitle(run)}
                                            </Link>
                                        </th>
                                        {embedded && (
                                            <td>
                                                {run.source ?? 'All sources'}
                                            </td>
                                        )}
                                        <td
                                            title={
                                                run.period?.from &&
                                                run.period?.to
                                                    ? `${run.period.from} → ${run.period.to}`
                                                    : undefined
                                            }
                                        >
                                            {run.period?.label ??
                                                (run.input_import_id
                                                    ? 'Pinned import coverage'
                                                    : run.purpose ===
                                                        'diagnostic'
                                                      ? 'Diagnostic'
                                                      : 'Default window')}
                                        </td>
                                        <td className="whitespace-nowrap tabular-nums">
                                            {workflowTime(run.started_at)}
                                        </td>
                                        <td className="tabular-nums">
                                            Revision {run.revision}
                                        </td>
                                        <td>
                                            <StatusBadge
                                                label={status}
                                                status={status}
                                                dot
                                                pulse={[
                                                    'queued',
                                                    'running',
                                                    'reviewing',
                                                ].includes(status)}
                                            />
                                        </td>
                                        <td className="text-right">
                                            <Link
                                                href={url}
                                                aria-label={
                                                    status === 'failed'
                                                        ? `View failure details for ${workflowTitle(run)}`
                                                        : `Open ${workflowTitle(run)}`
                                                }
                                                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                                            >
                                                {status === 'failed' && (
                                                    <span>
                                                        View failure details
                                                    </span>
                                                )}
                                                <ChevronRight
                                                    aria-hidden="true"
                                                    className="size-4"
                                                />
                                            </Link>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </section>
            ) : (
                <p className="pixel-panel border-dashed p-5 text-sm text-muted-foreground">
                    This business has no analysis runs yet.
                </p>
            )}
            {(runs.prev_page_url || runs.next_page_url) && (
                <nav aria-label="Analysis history pages" className="flex gap-2">
                    {runs.prev_page_url && (
                        <Button variant="outline" asChild>
                            <Link href={runs.prev_page_url}>Previous</Link>
                        </Button>
                    )}
                    {runs.next_page_url && (
                        <Button variant="outline" asChild>
                            <Link href={runs.next_page_url}>Next</Link>
                        </Button>
                    )}
                </nav>
            )}
        </DataPage>
    );
}

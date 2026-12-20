import { Link, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarDays,
    CheckCircle2,
    ChevronRight,
    Coins,
    Database,
    ListFilter,
    Percent,
    Receipt,
    ShieldCheck,
    TrendingDown,
    TrendingUp,
    Wallet,
} from 'lucide-react';
import { SummaryPerformance } from '@/components/summary-performance';
import { CustomerIntelligence } from '@/components/customer-intelligence';
import type { CustomerIntelligenceData } from '@/components/customer-intelligence';
import {
    DocumentPerformance,
    type DocumentDimensions,
} from '@/components/document-performance';
import type { SummaryPerformanceData } from '@/components/summary-performance';
import type { FormEvent } from 'react';
import { useMemo, useState } from 'react';
import AnalyticsChart from '@/components/businesses/analytics-chart';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { StatusBadge } from '@/components/status-badge';
import { TableExport } from '@/components/table-export';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { exactDecimal, money } from '@/lib/sales-display';
import { cn } from '@/lib/utils';

type Metrics = {
    revenue: string | null;
    transactions: number | null;
    average_transaction_value: string | null;
    gross_profit: string | null;
    gross_margin: string | null;
    line_count: number;
    costed_lines: number;
};
type Bucket = Metrics & {
    from: string;
    to: string;
    days: number;
    confirmed_days: number;
    recorded_days?: number;
};
type Ranking = {
    total: number;
    entries: {
        id: number;
        name: string;
        sku: string | null;
        revenue: string;
        quantity: string | null;
        gross_profit: string | null;
    }[];
};
type UnconfirmedImport = {
    id: number;
    name: string;
    source: string | null;
    dataset_type: string;
    completeness_status: string;
    reporting_frequency: string | null;
    recorded_start: string | null;
    recorded_end: string | null;
    coverage_end_before_partial?: string | null;
    recorded_periods: number | null;
    confirm_url: string;
};
type CoverageIntelligence = {
    simulated_data?: boolean;
    status:
        | 'confirmed'
        | 'awaiting_confirmation'
        | 'partial'
        | 'conflicting'
        | 'missing'
        | 'undated';
    status_label: string;
    dataset_type?: string;
    reporting_frequency: string;
    undated_summary?: boolean;
    total_days: number;
    recorded_days: number;
    recorded_pct: number;
    confirmed_days: number;
    confirmed_pct: number;
    confirmed_zero_days: number;
    inferred_days: number;
    missing_days: number;
    missing_pct: number;
    partial_days: number;
    conflicting_days: number;
    previous_recorded_days: number;
    previous_confirmed_days: number;
    synthetic_transactions: boolean;
    warnings: string[];
    unconfirmed_imports: UnconfirmedImport[];
};
type Snapshot = {
    id: number;
    revision: number;
    latest_revision: number;
    calculation_version: number;
    currency: string;
    timezone: string;
    from: string;
    to: string;
    group: string;
    source: string | null;
    data: {
        summary_performance?: SummaryPerformanceData | null;
        customer_intelligence?: CustomerIntelligenceData | null;
        transaction_dimensions?: DocumentDimensions;
        summary: Metrics & {
            credit_notes?: number | null;
            signed_credit_net?: string | null;
        };
        days: number;
        current_coverage: number;
        coverage?: CoverageIntelligence;
        previous: {
            from: string;
            to: string;
            confirmed_days: number;
            recorded_days?: number;
            days?: number;
            basis?: string;
            revenue: string | null;
        };
        growth: string | null;
        growth_reason: 'coverage' | 'baseline' | 'comparability' | null;
        provisional_growth?: string | null;
        growth_status?:
            | 'confirmed'
            | 'provisional'
            | 'new_revenue'
            | 'no_change'
            | 'incomparable'
            | 'insufficient'
            | 'unavailable';
        growth_detail?: string;
        growth_coverage?: {
            current_recorded_days: number;
            previous_recorded_days: number;
            window_days: number;
            current_recorded_pct: number;
            previous_recorded_pct: number;
            comparable: boolean;
        } | null;
        trend: Bucket[];
        products: Ranking;
        categories: Ranking;
        weekday_profile: {
            weekday: string;
            days: number;
            average_revenue: string | null;
        }[];
        selected_sources: string[];
        sources: {
            id: number;
            name: string;
            source: string;
            revision: number;
            coverage_start: string | null;
            coverage_end: string | null;
            recorded_start?: string | null;
            recorded_end?: string | null;
            dataset_type?: string | null;
            completeness_status?: string | null;
            reporting_frequency?: string | null;
        }[];
    };
};
type Props = {
    embedded?: boolean;
    business: { name: string; url: string };
    snapshot: Snapshot;
    historicalCustomerContext?: CustomerIntelligenceData | null;
    availableRange?: { min: string | null; max: string | null };
    minimumGroup?: string | null;
    canConfirmCoverage?: boolean;
    latestCalculation: number;
    availableSources: string[];
    analyticsUrl: string;
    snapshotUrl: string;
    importsUrl: string;
    salesUrl: string;
};

const integerFormat = new Intl.NumberFormat(undefined, { useGrouping: true });
const dayFormat = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
});

const datasetTypeLabels: Record<string, string> = {
    detailed: 'Detailed transactions',
    lines_no_id: 'Sales lines (auto IDs)',
    daily_summary: 'Daily summary',
    monthly_summary: 'Monthly summary',
    product_summary: 'Product summary',
    wide_format: 'Wide-format report',
    mixed: 'Mixed datasets',
};

function count(value: number | null): string {
    return value === null ? 'Unavailable' : integerFormat.format(value);
}

function percentage(value: string | null, signed = false): string {
    if (value === null) return 'Unavailable';
    return `${signed && Number(value) > 0 ? '+' : ''}${exactDecimal(value)}%`;
}

function Filters({
    snapshot,
    sources,
    url,
    embedded,
    availableRange,
    minimumGroup,
}: {
    snapshot: Snapshot;
    sources: string[];
    url: string;
    embedded?: boolean;
    availableRange?: { min: string | null; max: string | null };
    minimumGroup?: string | null;
}) {
    const form = useForm({
        from: snapshot.from,
        to: snapshot.to,
        group: snapshot.group,
        source: snapshot.source ?? '',
    });

    function apply(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.transform((data) =>
            embedded ? { ...data, panel: 'analytics' } : data,
        );
        form.get(url, { preserveState: 'errors', preserveScroll: embedded });
    }

    function applyPreset(preset: string) {
        router.get(
            url,
            {
                preset,
                source: form.data.source,
                ...(embedded ? { panel: 'analytics' } : {}),
            },
            { preserveState: 'errors', preserveScroll: embedded },
        );
    }

    const presets: {
        key: '7d' | '30d' | '90d' | '6m' | '12m' | 'ytd' | 'all';
        label: string;
    }[] = [
        { key: '7d', label: '7D' },
        { key: '30d', label: '30D' },
        { key: '90d', label: '90D' },
        { key: '6m', label: '6M' },
        { key: '12m', label: '12M' },
        { key: 'ytd', label: 'This year' },
        ...(availableRange?.min
            ? [{ key: 'all' as const, label: 'All data' }]
            : []),
    ];

    return (
        <form
            onSubmit={apply}
            aria-label="Sales analytics filters"
            className="pixel-panel space-y-3 p-4 md:p-5"
        >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5">
                <div
                    className="flex flex-wrap items-center gap-1.5"
                    role="group"
                    aria-label="Reporting period presets"
                >
                    <span className="mr-1 text-xs font-medium text-muted-foreground">
                        Quick range:
                    </span>
                    {presets.map((preset) => (
                        <Button
                            key={preset.key}
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => applyPreset(preset.key)}
                        >
                            {preset.label}
                        </Button>
                    ))}
                </div>
                {availableRange?.min && availableRange.max && (
                    <span className="font-mono text-[11px] text-muted-foreground">
                        Available: {availableRange.min} → {availableRange.max}
                    </span>
                )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_0.85fr_1.1fr_auto] lg:items-start">
                <div className="space-y-2">
                    <Label htmlFor="analytics-from">From</Label>
                    <Input
                        id="analytics-from"
                        type="date"
                        min="1000-01-01"
                        required
                        value={form.data.from}
                        onChange={(event) =>
                            form.setData('from', event.target.value)
                        }
                    />
                    <InputError message={form.errors.from} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="analytics-to">Through</Label>
                    <Input
                        id="analytics-to"
                        type="date"
                        min={form.data.from || '1000-01-01'}
                        required
                        value={form.data.to}
                        onChange={(event) =>
                            form.setData('to', event.target.value)
                        }
                    />
                    <InputError message={form.errors.to} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="analytics-group">Group by</Label>
                    <select
                        id="analytics-group"
                        className="pixel-select"
                        value={form.data.group}
                        onChange={(event) =>
                            form.setData('group', event.target.value)
                        }
                    >
                        {['day', 'week', 'month', 'quarter', 'year']
                            .slice(
                                Math.max(
                                    0,
                                    [
                                        'day',
                                        'week',
                                        'month',
                                        'quarter',
                                        'year',
                                    ].indexOf(minimumGroup ?? 'day'),
                                ),
                            )
                            .map((group) => (
                                <option key={group} value={group}>
                                    {group[0].toUpperCase() + group.slice(1)}
                                </option>
                            ))}
                    </select>
                    <InputError message={form.errors.group} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="analytics-source">Sales source</Label>
                    <select
                        id="analytics-source"
                        className="pixel-select"
                        value={form.data.source}
                        onChange={(event) =>
                            form.setData('source', event.target.value)
                        }
                    >
                        <option value="">All sources</option>
                        {sources.map((source) => (
                            <option key={source} value={source}>
                                {source}
                            </option>
                        ))}
                    </select>
                    <InputError message={form.errors.source} />
                </div>
                <div className="flex flex-wrap items-center gap-3 lg:pt-6">
                    <Button type="submit" disabled={form.processing}>
                        <ListFilter aria-hidden="true" />{' '}
                        {form.processing ? 'Loading…' : 'Apply filters'}
                    </Button>
                    <Link
                        href={url}
                        className="text-sm text-muted-foreground underline-offset-4 hover:underline"
                    >
                        Reset
                    </Link>
                </div>
            </div>
        </form>
    );
}

function CoverageIntelligencePanel({
    snapshot,
    snapshotUrl,
    canConfirmCoverage,
    embedded,
}: {
    snapshot: Snapshot;
    snapshotUrl: string;
    canConfirmCoverage: boolean;
    embedded?: boolean;
}) {
    const cov = snapshot.data.coverage;
    const totalDays = cov?.total_days ?? snapshot.data.days;
    const recordedDays = cov?.recorded_days ?? snapshot.data.current_coverage;
    const recordedPct =
        cov?.recorded_pct ??
        (totalDays > 0
            ? Math.round((recordedDays / totalDays) * 1000) / 10
            : 0);
    const confirmedDays = cov?.confirmed_days ?? snapshot.data.current_coverage;
    const confirmedPct =
        cov?.confirmed_pct ??
        (totalDays > 0
            ? Math.round((confirmedDays / totalDays) * 1000) / 10
            : 0);
    const unconfirmedImports = cov?.unconfirmed_imports ?? [];

    const [openConfirm, setOpenConfirm] = useState(false);
    const [selectedImportId, setSelectedImportId] = useState<number>(
        unconfirmedImports[0]?.id ?? 0,
    );
    const activeImport =
        unconfirmedImports.find((item) => item.id === selectedImportId) ??
        unconfirmedImports[0] ??
        null;

    const confirmForm = useForm({
        decision: 'complete' as 'complete' | 'partial' | 'unsure',
        coverage_start: activeImport?.recorded_start ?? snapshot.from,
        coverage_end:
            activeImport?.coverage_end_before_partial ??
            activeImport?.recorded_end ??
            snapshot.to,
        confirmed_zero_dates_text: '',
    });

    function selectImport(id: number) {
        setSelectedImportId(id);
        const found = unconfirmedImports.find((item) => item.id === id);
        if (found) {
            confirmForm.setData({
                ...confirmForm.data,
                coverage_start: found.recorded_start ?? snapshot.from,
                coverage_end:
                    found.coverage_end_before_partial ??
                    found.recorded_end ??
                    snapshot.to,
            });
        }
    }

    function submitConfirmation(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!activeImport) return;
        const zeroDates = confirmForm.data.confirmed_zero_dates_text
            .split(/[\s,]+/)
            .map((v) => v.trim())
            .filter(Boolean);
        confirmForm.transform((data) => ({
            decision: data.decision,
            coverage_start:
                data.decision === 'complete' ? data.coverage_start : null,
            coverage_end:
                data.decision === 'complete' ? data.coverage_end : null,
            confirmed_zero_dates: zeroDates,
            return_to: 'analytics',
            office: embedded ? 1 : 0,
        }));
        confirmForm.post(activeImport.confirm_url, {
            preserveScroll: true,
            onSuccess: () => setOpenConfirm(false),
        });
    }

    const isUndated =
        cov?.status === 'undated' || Boolean(cov?.undated_summary);
    const statusTone =
        cov?.status === 'confirmed'
            ? 'success'
            : cov?.status === 'undated'
              ? 'info'
              : cov?.status === 'conflicting'
                ? 'danger'
                : cov?.status === 'awaiting_confirmation' ||
                    cov?.status === 'partial'
                  ? 'warning'
                  : 'neutral';

    return (
        <section
            aria-label="Sales data coverage intelligence"
            className="pixel-panel space-y-3 bg-muted/25 p-4 text-sm"
        >
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <CalendarDays
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-primary"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold">
                                {isUndated
                                    ? 'Product sales summary (reporting period not provided)'
                                    : `Sales data coverage (${snapshot.from} – ${snapshot.to})`}
                            </p>
                            <StatusBadge
                                label={
                                    cov?.status_label ??
                                    `${confirmedPct}% confirmed`
                                }
                                tone={statusTone}
                                dot
                            />
                            {cov?.dataset_type && (
                                <span className="rounded-sm border bg-card px-2 py-0.5 text-xs text-muted-foreground">
                                    {datasetTypeLabels[cov.dataset_type] ??
                                        cov.dataset_type}{' '}
                                    · {cov.reporting_frequency}
                                </span>
                            )}
                        </div>
                        {isUndated ? (
                            <p className="text-xs text-muted-foreground">
                                Showing dataset-wide product revenue, units
                                sold, gross profit, and gross margin across all
                                committed product summary rows. Chronological
                                trends, period growth, weekday patterns, and
                                time-series forecasting remain unavailable until
                                dated sales exports are uploaded.
                            </p>
                        ) : (
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-medium text-foreground">
                                            Recorded sales
                                        </span>
                                        <span className="font-mono text-muted-foreground tabular-nums">
                                            {recordedDays} of {totalDays} days (
                                            {recordedPct}%)
                                        </span>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full bg-sky-600 transition-all dark:bg-sky-400"
                                            style={{
                                                width: `${Math.min(100, recordedPct)}%`,
                                            }}
                                        />
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-medium text-foreground">
                                            Confirmed completeness
                                        </span>
                                        <span className="font-mono text-muted-foreground tabular-nums">
                                            {confirmedDays} of {totalDays} days
                                            ({confirmedPct}%)
                                        </span>
                                    </div>
                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                        <div
                                            className="h-full bg-emerald-600 transition-all dark:bg-emerald-400"
                                            style={{
                                                width: `${Math.min(100, confirmedPct)}%`,
                                            }}
                                        />
                                    </div>
                                </div>
                            </div>
                        )}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span>
                                {snapshot.data.selected_sources.length
                                    ? `${snapshot.data.selected_sources.length} ${snapshot.data.selected_sources.length === 1 ? 'source' : 'sources'} in scope`
                                    : 'No committed sales sources yet'}
                            </span>
                            {(cov?.confirmed_zero_days ?? 0) > 0 && (
                                <span>
                                    {cov?.confirmed_zero_days} confirmed
                                    zero-sales day(s)
                                </span>
                            )}
                            {(cov?.missing_days ?? 0) > 0 && (
                                <span>
                                    {cov?.missing_days} missing day(s) (
                                    {cov?.missing_pct}%)
                                </span>
                            )}
                        </div>
                    </div>
                </div>
                <div className="flex flex-col items-start gap-2 sm:items-end">
                    <Link
                        href={snapshotUrl}
                        className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
                    >
                        <Database aria-hidden="true" className="size-4" />{' '}
                        Dataset revision {snapshot.revision}
                    </Link>
                    {snapshot.revision !== snapshot.latest_revision && (
                        <p className="text-xs text-muted-foreground">
                            Saved snapshot · Latest revision is{' '}
                            {snapshot.latest_revision}.
                        </p>
                    )}
                    {canConfirmCoverage &&
                        unconfirmedImports.length > 0 &&
                        !openConfirm && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => setOpenConfirm(true)}
                            >
                                <ShieldCheck aria-hidden="true" />
                                Confirm completeness
                            </Button>
                        )}
                </div>
            </div>

            {cov && cov.warnings.length > 0 && (
                <div
                    role="status"
                    className="pixel-callout pixel-callout-warning space-y-1 text-xs"
                >
                    {cov.warnings.map((warning) => (
                        <p key={warning} className="flex items-start gap-1.5">
                            <AlertTriangle
                                aria-hidden="true"
                                className="mt-0.5 size-3.5 shrink-0"
                            />
                            <span>{warning}</span>
                        </p>
                    ))}
                </div>
            )}

            {canConfirmCoverage && openConfirm && activeImport !== null && (
                <form
                    onSubmit={submitConfirmation}
                    className="space-y-3 rounded-md border bg-card p-4 text-sm"
                    aria-label="Confirm reporting coverage"
                >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                            <p className="font-semibold">
                                Confirm reporting completeness without
                                re-uploading
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                                Imported file{' '}
                                <span className="font-mono text-foreground">
                                    {activeImport.name}
                                </span>{' '}
                                {activeImport.recorded_start &&
                                    activeImport.recorded_end &&
                                    `(${activeImport.recorded_start} to ${activeImport.recorded_end})`}
                                . Confirming increments dataset revision and
                                unlocks official revenue growth & forecasts.
                            </p>
                            {activeImport.coverage_end_before_partial && (
                                <p className="mt-1 text-xs text-muted-foreground">
                                    The file includes an incomplete period.
                                    Complete coverage can end on{' '}
                                    {activeImport.coverage_end_before_partial}{' '}
                                    or earlier.
                                </p>
                            )}
                        </div>
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setOpenConfirm(false)}
                        >
                            Cancel
                        </Button>
                    </div>

                    {unconfirmedImports.length > 1 && (
                        <div className="space-y-1">
                            <Label htmlFor="cov-import-select">
                                Import to confirm
                            </Label>
                            <select
                                id="cov-import-select"
                                className="pixel-select"
                                value={activeImport.id}
                                onChange={(e) =>
                                    selectImport(Number(e.target.value))
                                }
                            >
                                {unconfirmedImports.map((imp) => (
                                    <option key={imp.id} value={imp.id}>
                                        {imp.name} ({imp.source ?? 'source'} ·{' '}
                                        {imp.recorded_start ?? '?'} –{' '}
                                        {imp.recorded_end ?? '?'})
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="grid gap-2 sm:grid-cols-3">
                        {[
                            {
                                value: 'complete' as const,
                                title: 'Complete sales report',
                                desc: 'Includes all sales for this range (days without rows had zero sales).',
                            },
                            {
                                value: 'partial' as const,
                                title: 'Partial sales records',
                                desc: 'Only a subset of dates, branches, or products is included.',
                            },
                            {
                                value: 'unsure' as const,
                                title: 'Not sure yet',
                                desc: 'Keep growth and forecasts marked as provisional.',
                            },
                        ].map((opt) => (
                            <label
                                key={opt.value}
                                className={cn(
                                    'flex cursor-pointer flex-col gap-1 rounded-sm border p-3 text-xs transition-colors',
                                    confirmForm.data.decision === opt.value
                                        ? 'border-primary bg-primary/8'
                                        : 'bg-muted/20 hover:bg-muted/40',
                                )}
                            >
                                <span className="flex items-center gap-2 font-semibold text-foreground">
                                    <input
                                        type="radio"
                                        name="coverage-decision"
                                        className="accent-primary"
                                        checked={
                                            confirmForm.data.decision ===
                                            opt.value
                                        }
                                        onChange={() =>
                                            confirmForm.setData(
                                                'decision',
                                                opt.value,
                                            )
                                        }
                                    />
                                    {opt.title}
                                </span>
                                <span className="text-muted-foreground">
                                    {opt.desc}
                                </span>
                            </label>
                        ))}
                    </div>

                    {confirmForm.data.decision === 'complete' && (
                        <details
                            className="rounded-sm border bg-muted/20 p-3 text-xs"
                            open={
                                Boolean(
                                    confirmForm.errors.coverage_start ||
                                    confirmForm.errors.coverage_end,
                                ) || undefined
                            }
                        >
                            <summary className="cursor-pointer font-medium">
                                Advanced coverage dates & confirmed zero-sales
                                days (optional)
                            </summary>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1">
                                    <Label htmlFor="cov-start">
                                        First covered day
                                    </Label>
                                    <Input
                                        id="cov-start"
                                        type="date"
                                        required
                                        value={confirmForm.data.coverage_start}
                                        onChange={(e) =>
                                            confirmForm.setData(
                                                'coverage_start',
                                                e.target.value,
                                            )
                                        }
                                    />
                                    <InputError
                                        message={
                                            confirmForm.errors.coverage_start
                                        }
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label htmlFor="cov-end">
                                        Last covered day
                                    </Label>
                                    <Input
                                        id="cov-end"
                                        type="date"
                                        required
                                        max={
                                            activeImport.coverage_end_before_partial ??
                                            undefined
                                        }
                                        value={confirmForm.data.coverage_end}
                                        onChange={(e) =>
                                            confirmForm.setData(
                                                'coverage_end',
                                                e.target.value,
                                            )
                                        }
                                    />
                                    <InputError
                                        message={
                                            confirmForm.errors.coverage_end
                                        }
                                    />
                                </div>
                                <div className="space-y-1 sm:col-span-2">
                                    <Label htmlFor="cov-zero-dates">
                                        Additional confirmed zero-sales dates
                                        (YYYY-MM-DD, comma separated)
                                    </Label>
                                    <Input
                                        id="cov-zero-dates"
                                        type="text"
                                        placeholder="e.g. 2026-12-25, 2026-12-26"
                                        value={
                                            confirmForm.data
                                                .confirmed_zero_dates_text
                                        }
                                        onChange={(e) =>
                                            confirmForm.setData(
                                                'confirmed_zero_dates_text',
                                                e.target.value,
                                            )
                                        }
                                    />
                                </div>
                            </div>
                        </details>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="submit"
                            size="sm"
                            disabled={confirmForm.processing}
                        >
                            <CheckCircle2 aria-hidden="true" />
                            {confirmForm.processing
                                ? 'Saving…'
                                : 'Save coverage status'}
                        </Button>
                        <InputError message={confirmForm.errors.decision} />
                    </div>
                </form>
            )}
        </section>
    );
}

function Trend({ snapshot }: { snapshot: Snapshot }) {
    const [metric, setMetric] = useState<'revenue' | 'transactions'>('revenue');
    const title =
        metric === 'revenue'
            ? 'Net revenue over time'
            : 'Sales transactions over time';
    const crossesYears = snapshot.from.slice(0, 4) !== snapshot.to.slice(0, 4);
    const points = useMemo(
        () =>
            snapshot.data.trend.map((row) => {
                const value = row[metric];
                const startLabel = crossesYears
                    ? row.from
                    : dayFormat.format(new Date(`${row.from}T00:00:00Z`));
                const quarterLabel = `${row.from.slice(0, 4)} Q${Math.floor((Number(row.from.slice(5, 7)) - 1) / 3) + 1}`;
                return {
                    label:
                        snapshot.group === 'year'
                            ? row.from.slice(0, 4)
                            : snapshot.group === 'quarter'
                              ? quarterLabel
                              : startLabel,
                    value: value === null ? null : Number(value),
                    tooltip:
                        metric === 'revenue'
                            ? money(row.revenue, snapshot.currency)
                            : `${count(row.transactions)} sales`,
                    complete: row.confirmed_days === row.days,
                };
            }),
        [
            crossesYears,
            metric,
            snapshot.currency,
            snapshot.data.trend,
            snapshot.group,
        ],
    );

    return (
        <section
            className="pixel-panel space-y-4 p-4 md:p-5"
            aria-labelledby="analytics-trend"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 id="analytics-trend" className="text-lg font-semibold">
                        Sales over time
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Periods without sales or confirmed coverage appear as
                        gaps rather than fabricated zeros.
                    </p>
                </div>
                <div
                    className="flex items-center gap-1 rounded-md border bg-muted/40 p-1"
                    aria-label="Trend measure"
                >
                    <Button
                        type="button"
                        size="sm"
                        variant={metric === 'revenue' ? 'secondary' : 'ghost'}
                        aria-pressed={metric === 'revenue'}
                        onClick={() => setMetric('revenue')}
                    >
                        Net revenue
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant={
                            metric === 'transactions' ? 'secondary' : 'ghost'
                        }
                        aria-pressed={metric === 'transactions'}
                        onClick={() => setMetric('transactions')}
                    >
                        Transactions
                    </Button>
                </div>
            </div>
            {points.some((point) => point.value !== null) ? (
                <>
                    <AnalyticsChart title={title} points={points} />
                    <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                            <span
                                aria-hidden="true"
                                className="size-2.5 rounded-sm bg-[var(--chart-1)]"
                            />{' '}
                            Confirmed complete coverage
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span
                                aria-hidden="true"
                                className="size-2.5 rounded-sm bg-[#bd8153]"
                            />{' '}
                            Recorded sales (unconfirmed completeness)
                        </span>
                    </div>
                </>
            ) : (
                <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                    No sales or confirmed coverage for this selection.
                </p>
            )}
            <details className="rounded-md border">
                <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
                    View trend data table
                </summary>
                <div className="flex justify-end border-t px-3 py-2">
                    <TableExport
                        data={snapshot.data.trend}
                        columns={[
                            { key: 'from', header: 'Period start' },
                            { key: 'to', header: 'Period end' },
                            {
                                key: 'selected_range',
                                header: 'Selected filter range',
                                render: () =>
                                    `${snapshot.from} to ${snapshot.to}`,
                            },
                            {
                                key: 'period_completeness',
                                header: 'Period completeness',
                                render: (row) => {
                                    if (snapshot.group === 'day') {
                                        return 'full_period';
                                    }
                                    if (snapshot.group === 'week') {
                                        return row.days === 7
                                            ? 'full_period'
                                            : 'partial_period';
                                    }
                                    if (snapshot.group === 'month') {
                                        const [y, m] = row.from
                                            .split('-')
                                            .map(Number);
                                        const expected = new Date(
                                            Date.UTC(y, m, 0),
                                        ).getUTCDate();
                                        return row.days === expected
                                            ? 'full_period'
                                            : 'partial_period';
                                    }
                                    if (snapshot.group === 'quarter') {
                                        return row.days >= 90
                                            ? 'full_period'
                                            : 'partial_period';
                                    }
                                    return row.days >= 365
                                        ? 'full_period'
                                        : 'partial_period';
                                },
                            },
                            { key: 'days', header: 'Days in bucket' },
                            {
                                key: 'currency',
                                header: 'Currency',
                                render: () => snapshot.currency,
                            },
                            { key: 'revenue', header: 'Net revenue' },
                            { key: 'transactions', header: 'Transactions' },
                            { key: 'recorded_days', header: 'Recorded days' },
                            { key: 'confirmed_days', header: 'Confirmed days' },
                        ]}
                        filename={`analytics-trend-${snapshot.group}-${snapshot.from}-${snapshot.to}`}
                    />
                </div>
                <div className="max-h-96 overflow-auto border-t">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-muted/60">
                            <tr>
                                {[
                                    'Period',
                                    'Net revenue',
                                    'Transactions',
                                    'Recorded days',
                                    'Confirmed days',
                                ].map((label) => (
                                    <th
                                        key={label}
                                        scope="col"
                                        className="px-3 py-2 font-medium whitespace-nowrap"
                                    >
                                        {label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {snapshot.data.trend.map((row) => (
                                <tr key={row.from} className="tabular-nums">
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        {row.from}
                                        {row.to !== row.from && ` to ${row.to}`}
                                    </td>
                                    <td className="px-3 py-2">
                                        {money(row.revenue, snapshot.currency)}
                                    </td>
                                    <td className="px-3 py-2">
                                        {count(row.transactions)}
                                    </td>
                                    <td className="px-3 py-2">
                                        {row.recorded_days ??
                                            row.confirmed_days}{' '}
                                        of {row.days}
                                    </td>
                                    <td className="px-3 py-2">
                                        {row.confirmed_days} of {row.days}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </section>
    );
}

function Rankings({ snapshot }: { snapshot: Snapshot }) {
    const [group, setGroup] = useState<'products' | 'categories'>('products');
    const ranking = snapshot.data[group];
    const points = useMemo(
        () =>
            ranking.entries.map((entry) => ({
                label:
                    entry.name.length <= 25
                        ? entry.name
                        : `${entry.name.slice(0, 24)}…`,
                value: Number(entry.revenue),
                tooltip: `${entry.name} · ${money(entry.revenue, snapshot.currency)}`,
            })),
        [ranking.entries, snapshot.currency],
    );

    return (
        <section
            className="pixel-panel space-y-4 p-4 md:p-5"
            aria-labelledby="catalog-metrics"
        >
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 id="catalog-metrics" className="text-lg font-semibold">
                        Product and category performance
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Ranked by net revenue
                        {ranking.total > 10
                            ? ` · Top 10 of ${ranking.total} ${group}`
                            : ''}
                        .
                    </p>
                </div>
                <div
                    className="flex items-center gap-1 rounded-md border bg-muted/40 p-1"
                    aria-label="Catalog breakdown"
                >
                    <Button
                        type="button"
                        size="sm"
                        variant={group === 'products' ? 'secondary' : 'ghost'}
                        aria-pressed={group === 'products'}
                        onClick={() => setGroup('products')}
                    >
                        Products
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant={group === 'categories' ? 'secondary' : 'ghost'}
                        aria-pressed={group === 'categories'}
                        onClick={() => setGroup('categories')}
                    >
                        Categories
                    </Button>
                </div>
            </div>
            {ranking.entries.length > 0 ? (
                <>
                    <AnalyticsChart
                        title={
                            group === 'products'
                                ? 'Products by net revenue'
                                : 'Categories by net revenue'
                        }
                        points={points}
                        horizontal
                    />
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <TableExport
                            data={ranking.entries}
                            columns={[
                                {
                                    key: 'name',
                                    header:
                                        group === 'products'
                                            ? 'Product'
                                            : 'Category',
                                },
                                {
                                    key: 'quantity',
                                    header: 'Quantity sold',
                                    render: (r) =>
                                        r.quantity === null
                                            ? 'Unavailable'
                                            : exactDecimal(r.quantity),
                                },
                                {
                                    key: 'revenue',
                                    header: 'Net revenue',
                                    render: (r) =>
                                        money(r.revenue, snapshot.currency),
                                },
                                {
                                    key: 'gross_profit',
                                    header: 'Gross profit',
                                    render: (r) =>
                                        money(
                                            r.gross_profit ?? '',
                                            snapshot.currency,
                                        ),
                                },
                            ]}
                            filename={`analytics-${group}-${snapshot.from}-${snapshot.to}`}
                        />
                    </div>
                    <div className="overflow-auto rounded-md border">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-muted/60">
                                <tr>
                                    {[
                                        group === 'products'
                                            ? 'Product'
                                            : 'Category',
                                        'Quantity sold',
                                        'Net revenue',
                                        'Gross profit',
                                    ].map((label) => (
                                        <th
                                            key={label}
                                            scope="col"
                                            className="px-3 py-2 text-left font-medium whitespace-nowrap"
                                        >
                                            {label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {ranking.entries.map((entry) => (
                                    <tr key={entry.id}>
                                        <th
                                            scope="row"
                                            className="px-3 py-2 text-left font-medium"
                                        >
                                            <span className="block">
                                                {entry.name}
                                            </span>
                                            {entry.sku && (
                                                <span className="font-mono text-xs text-muted-foreground">
                                                    {entry.sku}
                                                </span>
                                            )}
                                        </th>
                                        <td className="px-3 py-2 tabular-nums">
                                            {entry.quantity === null
                                                ? 'Unavailable'
                                                : exactDecimal(entry.quantity)}
                                        </td>
                                        <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                                            {money(
                                                entry.revenue,
                                                snapshot.currency,
                                            )}
                                        </td>
                                        <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                                            {money(
                                                entry.gross_profit,
                                                snapshot.currency,
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            ) : (
                <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
                    No purchased items in the selected period.
                </p>
            )}
        </section>
    );
}

export default function Analytics({
    business,
    snapshot,
    historicalCustomerContext = null,
    availableRange,
    minimumGroup,
    canConfirmCoverage = false,
    latestCalculation,
    availableSources,
    analyticsUrl,
    snapshotUrl,
    importsUrl,
    salesUrl,
    embedded,
}: Props) {
    const { summary, previous } = snapshot.data;
    const cov = snapshot.data.coverage;
    const observed = snapshot.data.current_coverage < snapshot.data.days;
    const historicalCalculation =
        snapshot.calculation_version < latestCalculation;
    const growthStatus =
        snapshot.data.growth_status ??
        (snapshot.data.growth !== null ? 'confirmed' : 'unavailable');
    const displayGrowth =
        snapshot.data.growth ??
        (growthStatus === 'provisional'
            ? (snapshot.data.provisional_growth ?? null)
            : null);
    const growthNumber = displayGrowth === null ? null : Number(displayGrowth);

    const growthValue =
        growthStatus === 'new_revenue'
            ? 'New revenue'
            : growthStatus === 'no_change' && displayGrowth === null
              ? 'No change'
              : percentage(displayGrowth, true);

    const growthBadge =
        growthStatus === 'confirmed'
            ? { label: 'Confirmed', tone: 'success' as const }
            : growthStatus === 'provisional'
              ? { label: 'Provisional', tone: 'warning' as const }
              : growthStatus === 'new_revenue'
                ? { label: 'New', tone: 'info' as const }
                : growthStatus === 'no_change'
                  ? { label: 'Unchanged', tone: 'neutral' as const }
                  : growthStatus === 'incomparable'
                    ? { label: 'Not comparable', tone: 'warning' as const }
                    : growthStatus === 'insufficient'
                      ? { label: 'Insufficient', tone: 'neutral' as const }
                      : null;

    const growthNote = historicalCalculation
        ? 'Saved with a previous growth calculation. Choose a range to recalculate using current coverage rules.'
        : growthStatus === 'provisional'
          ? `Recorded sales vs ${money(previous.revenue, snapshot.currency)} (${previous.from} – ${previous.to}) · Confirm completeness to lock`
          : growthStatus === 'confirmed'
            ? `Confirmed vs ${money(previous.revenue, snapshot.currency)} (${previous.from} – ${previous.to})`
            : (snapshot.data.growth_detail ??
              (snapshot.data.growth_reason === 'coverage'
                  ? 'Requires complete coverage in both periods'
                  : snapshot.data.growth_reason === 'baseline'
                    ? 'Requires positive prior revenue'
                    : `Previous: ${money(previous.revenue, snapshot.currency)}`));

    const metrics = [
        {
            label: 'Net revenue',
            value: money(summary.revenue, snapshot.currency),
            Icon: Wallet,
            badge: null as {
                label: string;
                tone: 'success' | 'warning' | 'info' | 'neutral';
            } | null,
            note:
                observed && summary.revenue !== null
                    ? cov && cov.recorded_days >= cov.total_days
                        ? 'Recorded sales (awaiting completeness confirmation)'
                        : 'Recorded sales from unconfirmed coverage'
                    : 'After line discounts',
        },
        {
            label: 'Sales transactions',
            value: count(summary.transactions),
            Icon: Receipt,
            badge: null,
            note: cov?.synthetic_transactions
                ? 'Line-level estimates (auto-generated IDs)'
                : summary.transactions === null && summary.revenue !== null
                  ? 'Unavailable for aggregated summary data'
                  : 'Distinct recorded sales',
        },
        {
            label: 'Average transaction',
            value: money(summary.average_transaction_value, snapshot.currency),
            Icon: Coins,
            badge: null,
            note: summary.transactions
                ? 'Net revenue per sale'
                : 'Requires transaction-level sales',
        },
        {
            label: 'Revenue growth',
            value: growthValue,
            Icon:
                growthNumber !== null && growthNumber < 0
                    ? TrendingDown
                    : TrendingUp,
            badge: growthBadge,
            tone:
                growthNumber === null
                    ? undefined
                    : growthNumber > 0
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : growthNumber < 0
                        ? 'text-rose-700 dark:text-rose-300'
                        : undefined,
            note: growthNote,
        },
        {
            label: 'Gross profit',
            value: money(summary.gross_profit, snapshot.currency),
            Icon: Wallet,
            badge: null,
            note: `${count(summary.costed_lines)} of ${count(summary.line_count)} lines have known costs`,
        },
        {
            label: 'Gross margin',
            value: percentage(summary.gross_margin),
            Icon: Percent,
            badge: null,
            note: 'Requires known costs and positive net revenue',
        },
    ];

    return (
        <DataPage
            embedded={embedded}
            title="Sales analytics"
            description={`${business.name} · ${snapshot.currency} · ${snapshot.timezone}`}
            back={{ label: business.name, href: business.url }}
            actions={
                <Button asChild variant="outline">
                    <Link href={salesUrl}>
                        View source sales <ChevronRight aria-hidden="true" />
                    </Link>
                </Button>
            }
        >
            <Filters
                key={snapshot.id}
                snapshot={snapshot}
                sources={availableSources}
                url={analyticsUrl}
                embedded={embedded}
                availableRange={availableRange}
                minimumGroup={minimumGroup}
            />
            <CoverageIntelligencePanel
                key={`cov-${snapshot.id}-${snapshot.revision}`}
                snapshot={snapshot}
                snapshotUrl={snapshotUrl}
                canConfirmCoverage={canConfirmCoverage}
                embedded={embedded}
            />
            {snapshot.data.coverage?.simulated_data && (
                <p className="pixel-callout pixel-callout-warning text-sm">
                    This analysis includes simulated or sample sales data.
                </p>
            )}
            <CustomerIntelligence
                data={snapshot.data.customer_intelligence}
                currency={snapshot.currency}
            />
            {historicalCustomerContext && (
                <CustomerIntelligence
                    data={historicalCustomerContext}
                    currency={snapshot.currency}
                    historical
                    defaultCollapsed={
                        snapshot.data.days > 0 && snapshot.data.days <= 45
                    }
                />
            )}
            <SummaryPerformance
                data={snapshot.data.summary_performance}
                currency={snapshot.currency}
            />
            <DocumentPerformance
                dimensions={snapshot.data.transaction_dimensions}
                currency={snapshot.currency}
                creditNotes={snapshot.data.summary.credit_notes}
                signedCreditNet={snapshot.data.summary.signed_credit_net}
            />
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {metrics.map(({ label, value, note, Icon, tone, badge }) => (
                    <div key={label} className="pixel-panel space-y-1.5 p-4">
                        <dt className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
                            <span className="flex items-center gap-2">
                                {label}
                                {badge && (
                                    <StatusBadge
                                        label={badge.label}
                                        tone={badge.tone}
                                    />
                                )}
                            </span>
                            <Icon
                                aria-hidden="true"
                                className="size-4 shrink-0 text-muted-foreground/75"
                            />
                        </dt>
                        <dd
                            className={cn(
                                'text-2xl font-semibold tracking-tight break-words tabular-nums',
                                tone,
                            )}
                        >
                            {value}
                        </dd>
                        <dd className="text-xs text-muted-foreground">
                            {note}
                        </dd>
                    </div>
                ))}
            </dl>
            {snapshot.data.selected_sources.length === 0 && (
                <EmptyState
                    variant="no-data"
                    title="No sales sources yet"
                    description="Commit a sales CSV to start tracking your business's results."
                    action={{ label: 'CSV imports', href: importsUrl }}
                />
            )}
            <Trend snapshot={snapshot} />
            <Rankings snapshot={snapshot} />
            <details className="pixel-panel">
                <summary className="cursor-pointer p-4 font-medium">
                    Weekday sales profile
                </summary>
                <div className="space-y-3 border-t p-4 text-sm">
                    <p className="text-muted-foreground">
                        A weekday average uses confirmed days and requires at
                        least four occurrences of that weekday.
                    </p>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <TableExport
                            data={snapshot.data.weekday_profile}
                            columns={[
                                { key: 'weekday', header: 'Weekday' },
                                { key: 'days', header: 'Confirmed days' },
                                {
                                    key: 'average_revenue',
                                    header: 'Average net revenue',
                                    render: (r) =>
                                        money(
                                            r.average_revenue ?? '',
                                            snapshot.currency,
                                        ),
                                },
                            ]}
                            filename={`analytics-weekday-${snapshot.from}-${snapshot.to}`}
                        />
                    </div>
                    <div className="overflow-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr>
                                    <th scope="col" className="p-2 font-medium">
                                        Weekday
                                    </th>
                                    <th scope="col" className="p-2 font-medium">
                                        Confirmed days
                                    </th>
                                    <th scope="col" className="p-2 font-medium">
                                        Average net revenue
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {snapshot.data.weekday_profile.map((row) => (
                                    <tr key={row.weekday}>
                                        <th
                                            scope="row"
                                            className="p-2 text-left font-medium"
                                        >
                                            {row.weekday}
                                        </th>
                                        <td className="p-2 tabular-nums">
                                            {row.days}
                                        </td>
                                        <td className="p-2 tabular-nums">
                                            {money(
                                                row.average_revenue,
                                                snapshot.currency,
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </details>
            <details className="pixel-panel">
                <summary className="cursor-pointer p-4 font-medium">
                    Source imports and comparison
                </summary>
                <div className="space-y-3 border-t p-4 text-sm">
                    <p className="text-muted-foreground">
                        Selected period {snapshot.from} to {snapshot.to} ·{' '}
                        {cov?.recorded_days ?? snapshot.data.current_coverage}{' '}
                        of {snapshot.data.days} days recorded ·{' '}
                        {snapshot.data.current_coverage} of {snapshot.data.days}{' '}
                        days confirmed.
                    </p>
                    <p className="text-muted-foreground">
                        {previous.basis === 'prior_year_to_date'
                            ? 'Prior year to date'
                            : previous.basis === 'calendar_months'
                              ? 'Previous calendar-month window'
                              : 'Previous period'}{' '}
                        {previous.from} to {previous.to} ·{' '}
                        {previous.recorded_days ?? previous.confirmed_days} of{' '}
                        {previous.days ?? snapshot.data.days} days recorded ·{' '}
                        {previous.confirmed_days} of{' '}
                        {previous.days ?? snapshot.data.days} days confirmed.
                    </p>
                    {snapshot.data.sources.length > 0 ? (
                        <>
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <TableExport
                                    data={snapshot.data.sources}
                                    columns={[
                                        { key: 'name', header: 'Source name' },
                                        {
                                            key: 'source',
                                            header: 'Source type',
                                        },
                                        { key: 'revision', header: 'Revision' },
                                        {
                                            key: 'coverage_start',
                                            header: 'Coverage start',
                                        },
                                        {
                                            key: 'coverage_end',
                                            header: 'Coverage end',
                                        },
                                    ]}
                                    filename={`analytics-sources-${snapshot.from}-${snapshot.to}`}
                                />
                            </div>
                            <ul className="divide-y">
                                {snapshot.data.sources.map((item) => (
                                    <li
                                        key={item.id}
                                        className="flex flex-wrap justify-between gap-2 py-2"
                                    >
                                        <Link
                                            href={`${importsUrl}/${item.id}`}
                                            className="font-medium underline-offset-4 hover:underline"
                                        >
                                            {item.name}
                                        </Link>
                                        <span className="text-muted-foreground">
                                            {item.source} · Revision{' '}
                                            {item.revision}
                                            {item.coverage_start
                                                ? ` · Confirmed ${item.coverage_start} to ${item.coverage_end}`
                                                : item.recorded_start
                                                  ? ` · Recorded ${item.recorded_start} to ${item.recorded_end} (unconfirmed)`
                                                  : ''}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : (
                        <EmptyState variant="no-data" />
                    )}
                </div>
            </details>
        </DataPage>
    );
}

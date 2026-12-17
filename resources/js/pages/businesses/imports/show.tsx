import { Link, useForm, usePage } from '@inertiajs/react';
import {
    BookmarkCheck,
    Check,
    CheckCircle2,
    ClipboardCheck,
    Download,
    HelpCircle,
    Info,
    ShieldCheck,
    Sparkles,
    TriangleAlert,
} from 'lucide-react';
import type { FormEvent } from 'react';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { markWorkflowStarted } from '@/features/headquarters/workflow-stage';
import { cn } from '@/lib/utils';

type Sample = {
    row: number;
    sale_id: string;
    sku: string;
    quantity: string;
    unit_price: string;
    line_discount: string;
    unit_cost: string | null;
};
type Report = {
    rows: number;
    new_sales: number;
    new_lines: number;
    duplicate_sales: number;
    duplicate_lines: number;
    repeated_rows: number;
    skipped_summary_rows?: number;
    products_identified?: number;
    products_created?: number;
    generated_identifiers?: {
        generated_sale_ids: number;
        generated_line_ids: number;
        generated_skus: number;
        matched_existing_skus: number;
    };
    total_net_revenue?: string;
    completed_sales?: number;
    credit_notes?: number;
    signed_credit_net?: string;
    total_cost?: string | null;
    total_gross_profit?: string | null;
    total_gross_margin_pct?: string | null;
    date_min?: string | null;
    date_max?: string | null;
    is_undated?: boolean;
    overlap_warning?: string | null;
    error_count: number;
    errors: { row: number; message: string }[];
    sample: Sample[];
};
type MappingDetail = {
    source_column: number;
    source_header: string;
    target_field: string;
    confidence: number;
    method: string;
    evidence: string;
    transformation: string;
    ambiguity: string | null;
};
type Clarification = {
    field: string;
    question: string;
    severity: string;
    options?: string[];
};
type IngestionInfo = {
    profile_matched: boolean;
    ai_assisted: boolean;
    ai_provider: string | null;
    ai_note: string | null;
    confidence: number | null;
    dataset: {
        type: string;
        label: string;
        supported: boolean;
        reason: string;
        capabilities: string[];
        limitations: string[];
    } | null;
    details: MappingDetail[];
    transformations: string[];
    clarifications: Clarification[];
    quality: {
        status: string;
        label: string;
        score: number;
        capabilities: string[];
        limitations: string[];
    } | null;
    optional_reporting_period?: { start: string; end: string } | null;
    profile_summary: {
        row_count: number;
        summary_rows: number;
        malformed_rows: number;
        detected_currencies: string[];
        date_evidence: string | null;
        date_ambiguous: boolean;
    } | null;
};
type Props = {
    embedded?: boolean;
    business: { name: string; currency: string };
    importRecord: {
        name: string;
        simulated?: boolean;
        status: string;
        superseded_revision?: number | null;
        dataset_type?: string;
        dataset_label?: string;
        processing_stage?: string | null;
        source: string | null;
        headers: string[];
        mapping: Record<string, number | null>;
        create_products: boolean;
        coverage_start: string | null;
        coverage_end: string | null;
        completeness_status?: string | null;
        reporting_frequency?: string | null;
        recorded_start?: string | null;
        recorded_end?: string | null;
        coverage_end_before_partial?: string | null;
        recorded_periods?: number | null;
        confirmed_zero_dates?: string[] | null;
        coverage_confirmed_at?: string | null;
        coverage_confirmation_method?: string | null;
        revision: number | null;
        format: {
            delimiter: string | null;
            encoding: string | null;
            date_format: string;
            decimal_mark: string;
            one_line_per_sale: boolean;
            smart_normalize?: boolean;
            auto_generate_ids?: boolean;
            auto_generate_skus?: boolean;
            skip_summary_rows?: boolean;
            discount_mode?: string;
            wide_year?: number | null;
        };
    };
    ingestion?: IngestionInfo | null;
    fields: { key: string; label: string; required: boolean }[];
    report: Report | null;
    rejectedUrl?: string | null;
    previewStale: boolean;
    canConfirmCoverage: boolean;
    confirmCoverageUrl?: string | null;
    previewUrl: string | null;
    commitUrl: string | null;
    previewToken: string | null;
    historyUrl: string;
    salesUrl: string;
    analyticsUrl?: string | null;
    analysisUrl?: string | null;
    analyzeFileUrl?: string | null;
    forecastUrl?: string | null;
    onStarted?: () => void;
};

const capabilityLabels: Record<string, string> = {
    daily_revenue_trends: 'Daily revenue trends',
    monthly_revenue_trends: 'Monthly revenue trends',
    product_performance: 'Product performance',
    transaction_analysis: 'Transaction & basket analysis',
    time_series_forecasting: 'Time-series forecasting',
    gross_profit_and_margin: 'Gross profit & margin',
    summary_reporting: 'Aggregate revenue reporting',
};

export default function ImportDetail({
    business,
    importRecord,
    ingestion,
    fields,
    report,
    rejectedUrl,
    previewStale,
    canConfirmCoverage,
    confirmCoverageUrl,
    previewUrl,
    commitUrl,
    previewToken,
    historyUrl,
    salesUrl,
    analyticsUrl,
    analysisUrl,
    analyzeFileUrl,
    forecastUrl,
    embedded,
    onStarted,
}: Props) {
    const preview = useForm({
        source_system: importRecord.source ?? '',
        mapping: Object.fromEntries(
            Object.entries(importRecord.mapping).map(([field, index]) => [
                field,
                index === null ? '' : String(index),
            ]),
        ),
        create_products: importRecord.create_products,
        date_format: importRecord.format.date_format,
        decimal_mark: importRecord.format.decimal_mark,
        one_line_per_sale: importRecord.format.one_line_per_sale,
        smart_normalize: importRecord.format.smart_normalize ?? true,
        auto_generate_ids: importRecord.format.auto_generate_ids ?? false,
        auto_generate_skus: importRecord.format.auto_generate_skus ?? false,
        skip_summary_rows: importRecord.format.skip_summary_rows ?? true,
        discount_mode: importRecord.format.discount_mode ?? 'amount',
        dataset_type: importRecord.dataset_type ?? 'detailed',
        wide_year: importRecord.format.wide_year
            ? String(importRecord.format.wide_year)
            : '',
        optional_period_start:
            ingestion?.optional_reporting_period?.start ?? '',
        optional_period_end: ingestion?.optional_reporting_period?.end ?? '',
        confirm_coverage: importRecord.coverage_start !== null,
        coverage_start: importRecord.coverage_start ?? '',
        coverage_end: importRecord.coverage_end ?? '',
    });
    const commit = useForm({ preview_token: previewToken ?? '' });
    const initialDecision =
        importRecord.completeness_status === 'confirmed_complete'
            ? 'complete'
            : importRecord.completeness_status === 'partial'
              ? 'partial'
              : importRecord.completeness_status === 'unsure'
                ? 'unsure'
                : 'complete';
    const coverageForm = useForm({
        decision: initialDecision as 'complete' | 'partial' | 'unsure',
        coverage_start:
            importRecord.coverage_start ??
            importRecord.recorded_start ??
            report?.date_min ??
            '',
        coverage_end:
            importRecord.coverage_end ??
            importRecord.coverage_end_before_partial ??
            importRecord.recorded_end ??
            report?.date_max ??
            '',
        reporting_frequency: importRecord.reporting_frequency ?? '',
        confirmed_zero_dates_text: (
            importRecord.confirmed_zero_dates ?? []
        ).join(', '),
    });
    const completed = importRecord.status === 'committed';
    const { errors } = usePage().props;
    const pageError =
        errors.preview ??
        errors.file ??
        errors.workflow ??
        errors.input_import ??
        errors.coverage;

    const isSummary = [
        'daily_summary',
        'monthly_summary',
        'product_summary',
        'wide_format',
    ].includes(preview.data.dataset_type);
    const isProductSummary = preview.data.dataset_type === 'product_summary';
    const isUndatedCommitted =
        completed &&
        (importRecord.reporting_frequency === 'undated' ||
            importRecord.completeness_status === 'undated_summary' ||
            report?.is_undated === true);

    const activeFields = fields.filter((field) => {
        if (isProductSummary && ['sale_id', 'line_id'].includes(field.key)) {
            return false;
        }
        return field.key !== 'line_id' || !preview.data.one_line_per_sale;
    });
    const isFieldRequired = (key: string, baseRequired: boolean): boolean => {
        if (isProductSummary) {
            if (key === 'product_name') return preview.data.mapping.sku === '';
            if (key === 'revenue')
                return !(
                    preview.data.mapping.quantity !== '' &&
                    preview.data.mapping.unit_price !== ''
                );
            return false;
        }
        if (preview.data.dataset_type === 'daily_summary') {
            return key === 'sale_date' || key === 'revenue';
        }
        if (preview.data.dataset_type === 'monthly_summary') {
            return (
                (key === 'period' && preview.data.mapping.sale_date === '') ||
                key === 'revenue'
            );
        }
        if (isSummary || !baseRequired) return false;
        if (key === 'sale_id') return !preview.data.auto_generate_ids;
        if (key === 'line_id')
            return (
                !preview.data.one_line_per_sale &&
                !preview.data.auto_generate_ids
            );
        if (key === 'sku')
            return !(
                preview.data.auto_generate_skus &&
                preview.data.mapping.product_name !== ''
            );
        if (key === 'unit_price')
            return !(
                preview.data.smart_normalize &&
                preview.data.mapping.revenue !== ''
            );
        return true;
    };

    const requiredFields = activeFields.filter((f) =>
        isFieldRequired(f.key, f.required),
    );
    const mappedRequired = requiredFields.filter(
        (field) =>
            preview.data.mapping[field.key] !== undefined &&
            preview.data.mapping[field.key] !== '',
    ).length;

    const quality = ingestion?.quality ?? null;
    const clarifications = ingestion?.clarifications ?? [];
    const unsupported = ingestion?.dataset?.supported === false;

    function runPreview(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (previewUrl) {
            preview.post(previewUrl, {
                preserveState: 'errors',
                onSuccess: () =>
                    requestAnimationFrame(() => {
                        const result = document.getElementById('import-review');
                        result?.focus({ preventScroll: true });
                        result?.scrollIntoView({ block: 'start' });
                    }),
            });
        }
    }

    function commitFile(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (commitUrl && !preview.isDirty)
            commit.post(commitUrl, { preserveScroll: true });
    }

    function submitCoverage(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!confirmCoverageUrl) return;
        const zeroDates = coverageForm.data.confirmed_zero_dates_text
            .split(/[\s,]+/)
            .map((v) => v.trim())
            .filter(Boolean);
        coverageForm.transform((data) => ({
            decision: data.decision,
            coverage_start:
                data.decision === 'complete' ? data.coverage_start : null,
            coverage_end:
                data.decision === 'complete' ? data.coverage_end : null,
            reporting_frequency: data.reporting_frequency || null,
            confirmed_zero_dates: zeroDates,
            office: embedded ? 1 : 0,
        }));
        coverageForm.post(confirmCoverageUrl, { preserveScroll: true });
    }

    return (
        <DataPage
            embedded={embedded}
            title={importRecord.name}
            description={`${business.name} · ${business.currency} · ${importRecord.dataset_label ?? importRecord.status}${importRecord.simulated ? ' · Simulated data' : ''}`}
            back={{ href: historyUrl, label: 'CSV imports' }}
            actions={
                completed && (
                    <div className="flex flex-wrap gap-2">
                        {!isSummary && (
                            <Button asChild variant="outline">
                                <Link href={salesUrl}>View sales records</Link>
                            </Button>
                        )}
                        {isSummary && analyticsUrl && (
                            <Button asChild variant="outline">
                                <Link href={analyticsUrl}>
                                    View product analytics
                                </Link>
                            </Button>
                        )}
                        {forecastUrl && (
                            <Button asChild variant="outline">
                                <Link href={forecastUrl}>View forecast</Link>
                            </Button>
                        )}
                        {analyzeFileUrl ? (
                            <Button asChild>
                                <Link
                                    href={analyzeFileUrl}
                                    method="post"
                                    as="button"
                                    onClick={() => {
                                        markWorkflowStarted();
                                    }}
                                    onSuccess={() => {
                                        onStarted?.();
                                    }}
                                >
                                    Analyze this file
                                </Link>
                            </Button>
                        ) : (
                            analysisUrl && (
                                <Button asChild>
                                    <Link href={analysisUrl}>
                                        Analyze this source
                                    </Link>
                                </Button>
                            )
                        )}
                    </div>
                )
            }
        >
            {importRecord.superseded_revision != null && (
                <p className="pixel-callout pixel-callout-warning text-sm">
                    This import was replaced in dataset revision{' '}
                    {importRecord.superseded_revision}. The original data is
                    available for historical review.
                </p>
            )}
            <ol
                aria-label="CSV import progress"
                className="grid grid-cols-3 gap-2 text-xs font-medium sm:text-sm"
            >
                {['Mira inspection', 'Review & commit', 'Imported'].map(
                    (label, index) => {
                        const step = completed
                            ? 2
                            : report && !preview.isDirty
                              ? 1
                              : 0;
                        const current = step === index;
                        const done = index < step;
                        return (
                            <li
                                key={label}
                                aria-current={current ? 'step' : undefined}
                                className={cn(
                                    'flex items-center gap-2 rounded-sm border-b-2 px-3 py-2.5',
                                    current
                                        ? 'border-primary bg-accent text-accent-foreground'
                                        : done
                                          ? 'border-emerald-600/50 bg-muted/35 text-foreground'
                                          : 'border-border bg-muted/20 text-muted-foreground',
                                )}
                            >
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        'grid size-5 shrink-0 place-items-center rounded-sm font-mono text-[11px]',
                                        done
                                            ? 'bg-emerald-600 text-white'
                                            : current
                                              ? 'bg-primary text-primary-foreground'
                                              : 'bg-muted text-muted-foreground',
                                    )}
                                >
                                    {done ? (
                                        <Check className="size-3" />
                                    ) : (
                                        index + 1
                                    )}
                                </span>
                                {label}
                            </li>
                        );
                    },
                )}
            </ol>

            {pageError && (
                <div
                    role="alert"
                    className="pixel-callout pixel-callout-danger"
                >
                    <InputError
                        message={
                            Array.isArray(pageError) ? pageError[0] : pageError
                        }
                    />
                </div>
            )}

            {/* Mira Data Intelligence Summary Card */}
            {ingestion && (
                <section
                    className="pixel-panel space-y-3 p-4 md:p-5"
                    aria-label="Mira Data Intelligence assessment"
                >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                            <h2 className="flex items-center gap-1.5 text-base font-semibold">
                                <Sparkles
                                    aria-hidden="true"
                                    className="size-4 text-primary"
                                />
                                Mira — Data Intelligence summary
                            </h2>
                            <p className="mt-0.5 text-sm text-muted-foreground">
                                {ingestion.dataset?.reason ??
                                    'Structure inspected and profiled.'}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {ingestion.profile_matched && (
                                <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-600/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                    <BookmarkCheck
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                    Saved profile reused
                                </span>
                            )}
                            {ingestion.ai_assisted && (
                                <span className="inline-flex items-center gap-1 rounded-sm border bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                                    AI-assisted ({ingestion.ai_provider})
                                </span>
                            )}
                            {quality && (
                                <StatusBadge
                                    label={`${quality.label} · ${quality.score}/100`}
                                    tone={
                                        quality.status ===
                                            'ready_for_automatic_analysis' ||
                                        quality.status ===
                                            'ready_with_limitations'
                                            ? 'success'
                                            : quality.status ===
                                                'requires_clarification'
                                              ? 'warning'
                                              : 'danger'
                                    }
                                    dot
                                />
                            )}
                        </div>
                    </div>

                    {clarifications.length > 0 && !completed && (
                        <div
                            role="status"
                            className={cn(
                                'pixel-callout space-y-2 text-sm',
                                unsupported
                                    ? 'pixel-callout-danger'
                                    : 'pixel-callout-warning',
                            )}
                        >
                            <p className="flex items-center gap-1.5 font-semibold">
                                <HelpCircle
                                    aria-hidden="true"
                                    className="size-4 shrink-0"
                                />
                                {unsupported
                                    ? 'Unsupported CSV structure'
                                    : 'Mira needs a quick clarification'}
                            </p>
                            <ul className="list-disc space-y-1.5 pl-5">
                                {clarifications.map((item, idx) => (
                                    <li key={`${item.field}-${idx}`}>
                                        <span>{item.question}</span>
                                        {item.field === 'date_format' &&
                                            item.options && (
                                                <span className="ml-2 inline-flex flex-wrap gap-1.5">
                                                    {item.options.map((fmt) => (
                                                        <Button
                                                            key={fmt}
                                                            type="button"
                                                            size="sm"
                                                            variant={
                                                                preview.data
                                                                    .date_format ===
                                                                fmt
                                                                    ? 'default'
                                                                    : 'outline'
                                                            }
                                                            className="h-6 px-2 text-xs"
                                                            onClick={() =>
                                                                preview.setData(
                                                                    'date_format',
                                                                    fmt,
                                                                )
                                                            }
                                                        >
                                                            Use{' '}
                                                            {fmt === 'm/d/Y'
                                                                ? 'MM/DD/YYYY'
                                                                : 'DD/MM/YYYY'}
                                                        </Button>
                                                    ))}
                                                </span>
                                            )}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {quality &&
                        (quality.capabilities.length > 0 ||
                            quality.limitations.length > 0) && (
                            <div className="grid gap-3 text-xs sm:grid-cols-2">
                                {quality.capabilities.length > 0 && (
                                    <div className="rounded-sm border bg-muted/20 p-3">
                                        <p className="font-semibold text-foreground">
                                            Supported analyses
                                        </p>
                                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                                            {quality.capabilities.map((cap) => (
                                                <span
                                                    key={cap}
                                                    className="rounded-sm bg-emerald-500/12 px-2 py-0.5 text-emerald-800 dark:text-emerald-300"
                                                >
                                                    {capabilityLabels[cap] ??
                                                        cap}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {quality.limitations.length > 0 && (
                                    <div className="rounded-sm border bg-muted/20 p-3">
                                        <p className="font-semibold text-foreground">
                                            Data limitations
                                        </p>
                                        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted-foreground">
                                            {quality.limitations.map((lim) => (
                                                <li key={lim}>{lim}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        )}

                    {(ingestion.transformations.length > 0 ||
                        ingestion.details.length > 0) && (
                        <details className="rounded border bg-muted/25 p-3 text-xs">
                            <summary className="w-fit cursor-pointer font-semibold text-foreground">
                                Transformation & column mapping audit (
                                {ingestion.details.length} mapped columns)
                            </summary>
                            {ingestion.ai_note && (
                                <p className="mt-2 flex items-center gap-1.5 text-muted-foreground">
                                    <Info
                                        aria-hidden="true"
                                        className="size-3.5 shrink-0"
                                    />
                                    {ingestion.ai_note}
                                </p>
                            )}
                            {ingestion.transformations.length > 0 && (
                                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                                    {ingestion.transformations.map((t) => (
                                        <li key={t}>{t}</li>
                                    ))}
                                </ul>
                            )}
                            {ingestion.details.length > 0 && (
                                <div className="mt-3 overflow-x-auto rounded border bg-card">
                                    <table className="w-full text-left text-xs">
                                        <thead className="border-b bg-muted/50">
                                            <tr>
                                                <th className="px-2.5 py-1.5 font-medium">
                                                    Source column
                                                </th>
                                                <th className="px-2.5 py-1.5 font-medium">
                                                    Target field
                                                </th>
                                                <th className="px-2.5 py-1.5 font-medium">
                                                    Method
                                                </th>
                                                <th className="px-2.5 py-1.5 font-medium">
                                                    Confidence
                                                </th>
                                                <th className="px-2.5 py-1.5 font-medium">
                                                    Evidence
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y">
                                            {ingestion.details.map((d) => (
                                                <tr
                                                    key={`${d.source_column}-${d.target_field}`}
                                                >
                                                    <td className="px-2.5 py-1.5 font-mono">
                                                        {d.source_header}
                                                    </td>
                                                    <td className="px-2.5 py-1.5 font-medium">
                                                        {d.target_field}
                                                    </td>
                                                    <td className="px-2.5 py-1.5 capitalize">
                                                        {d.method.replace(
                                                            '_',
                                                            ' ',
                                                        )}
                                                    </td>
                                                    <td className="px-2.5 py-1.5 tabular-nums">
                                                        {Math.round(
                                                            d.confidence * 100,
                                                        )}
                                                        %
                                                    </td>
                                                    <td className="px-2.5 py-1.5 text-muted-foreground">
                                                        {d.evidence}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </details>
                    )}
                </section>
            )}

            {completed && (
                <div
                    className="pixel-callout pixel-callout-success flex flex-wrap items-center justify-between gap-2 text-sm"
                    role="status"
                >
                    <span className="flex items-center gap-2">
                        <Check
                            aria-hidden="true"
                            className="size-4 text-emerald-700 dark:text-emerald-300"
                        />
                        Import committed from {importRecord.source}.
                        {importRecord.revision !== null &&
                            ` Dataset revision ${importRecord.revision}.`}
                    </span>
                    {(importRecord.recorded_start ?? report?.date_min) &&
                        (importRecord.recorded_end ?? report?.date_max) && (
                            <span className="font-mono text-xs text-muted-foreground">
                                Recorded range:{' '}
                                {importRecord.recorded_start ??
                                    report?.date_min}{' '}
                                →{' '}
                                {importRecord.recorded_end ?? report?.date_max}
                            </span>
                        )}
                </div>
            )}

            {isUndatedCommitted && (
                <section
                    className="pixel-panel space-y-2 p-4 text-sm md:p-5"
                    aria-label="Undated product summary status"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="flex items-center gap-2 text-base font-semibold">
                            <Info
                                aria-hidden="true"
                                className="size-4 text-primary"
                            />
                            Product summary — reporting dates not provided
                        </h2>
                        <StatusBadge
                            label="Undated product summary"
                            tone="info"
                            dot
                        />
                    </div>
                    <p className="text-muted-foreground">
                        This product report contains aggregated product
                        quantities, revenue, and costs without individual
                        transaction dates. Product performance, gross
                        profitability, and strategic business reports are ready.
                        Upload dated sales exports in the future to unlock
                        period growth and time-series forecasting.
                    </p>
                    {ingestion?.optional_reporting_period && (
                        <p className="font-mono text-xs text-muted-foreground">
                            Optional declared reporting range (metadata only):{' '}
                            {ingestion.optional_reporting_period.start} →{' '}
                            {ingestion.optional_reporting_period.end}
                        </p>
                    )}
                </section>
            )}

            {completed && canConfirmCoverage && confirmCoverageUrl && (
                <form
                    onSubmit={submitCoverage}
                    className="pixel-panel space-y-4 p-4 md:p-5"
                    aria-labelledby="smart-coverage-title"
                >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                            <h2
                                id="smart-coverage-title"
                                className="flex items-center gap-2 text-base font-semibold"
                            >
                                <ShieldCheck
                                    aria-hidden="true"
                                    className="size-4 text-primary"
                                />
                                Reporting completeness confirmation
                            </h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                                Does this file contain all sales for{' '}
                                <span className="font-mono text-foreground">
                                    {importRecord.recorded_start ??
                                        report?.date_min ??
                                        'its date range'}
                                </span>{' '}
                                to{' '}
                                <span className="font-mono text-foreground">
                                    {importRecord.recorded_end ??
                                        report?.date_max ??
                                        'end'}
                                </span>
                                {importRecord.recorded_periods
                                    ? ` (${importRecord.recorded_periods} recorded period${importRecord.recorded_periods === 1 ? '' : 's'})`
                                    : ''}
                                ? Confirming updates your dataset revision
                                without re-uploading or duplicating records.
                            </p>
                        </div>
                        <StatusBadge
                            label={
                                importRecord.completeness_status ===
                                'confirmed_complete'
                                    ? 'Confirmed complete'
                                    : importRecord.completeness_status ===
                                        'partial'
                                      ? 'Partial coverage'
                                      : importRecord.completeness_status ===
                                          'unsure'
                                        ? 'Provisional (unsure)'
                                        : 'Awaiting confirmation'
                            }
                            tone={
                                importRecord.completeness_status ===
                                'confirmed_complete'
                                    ? 'success'
                                    : 'warning'
                            }
                            dot
                        />
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-3">
                        {[
                            {
                                value: 'complete' as const,
                                title: 'Yes, complete sales report',
                                desc: 'Covers all sales in this period; dates without rows had zero sales.',
                            },
                            {
                                value: 'partial' as const,
                                title: 'No, partial sales records',
                                desc: 'Only covers part of the period, branch, or product catalog.',
                            },
                            {
                                value: 'unsure' as const,
                                title: "I'm not sure",
                                desc: 'Keep revenue growth and forecasts labeled provisional.',
                            },
                        ].map((option) => (
                            <label
                                key={option.value}
                                className={cn(
                                    'flex cursor-pointer flex-col gap-1 rounded-sm border p-3 text-xs transition-colors',
                                    coverageForm.data.decision === option.value
                                        ? 'border-primary bg-primary/8'
                                        : 'bg-muted/20 hover:bg-muted/40',
                                )}
                            >
                                <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                                    <input
                                        type="radio"
                                        name="import-coverage-decision"
                                        className="accent-primary"
                                        checked={
                                            coverageForm.data.decision ===
                                            option.value
                                        }
                                        onChange={() =>
                                            coverageForm.setData(
                                                'decision',
                                                option.value,
                                            )
                                        }
                                    />
                                    {option.title}
                                </span>
                                <span className="text-muted-foreground">
                                    {option.desc}
                                </span>
                            </label>
                        ))}
                    </div>

                    {importRecord.coverage_end_before_partial && (
                        <p className="text-xs text-muted-foreground">
                            The file includes an incomplete period. Complete
                            coverage can end on{' '}
                            {importRecord.coverage_end_before_partial} or
                            earlier.
                        </p>
                    )}

                    <details
                        className="rounded-sm border bg-muted/20 p-3 text-xs"
                        open={
                            Boolean(
                                coverageForm.errors.coverage_start ||
                                coverageForm.errors.coverage_end,
                            ) || undefined
                        }
                    >
                        <summary className="cursor-pointer font-medium">
                            Advanced coverage range, frequency & confirmed
                            zero-sales dates
                        </summary>
                        <div className="mt-3 grid gap-3 sm:grid-cols-3">
                            {coverageForm.data.decision === 'complete' && (
                                <>
                                    <div className="space-y-1">
                                        <Label htmlFor="retro-cov-start">
                                            First covered day
                                        </Label>
                                        <Input
                                            id="retro-cov-start"
                                            type="date"
                                            required
                                            value={
                                                coverageForm.data.coverage_start
                                            }
                                            onChange={(e) =>
                                                coverageForm.setData(
                                                    'coverage_start',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={
                                                coverageForm.errors
                                                    .coverage_start
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="retro-cov-end">
                                            Last covered day
                                        </Label>
                                        <Input
                                            id="retro-cov-end"
                                            type="date"
                                            required
                                            max={
                                                importRecord.coverage_end_before_partial ??
                                                undefined
                                            }
                                            value={
                                                coverageForm.data.coverage_end
                                            }
                                            onChange={(e) =>
                                                coverageForm.setData(
                                                    'coverage_end',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={
                                                coverageForm.errors.coverage_end
                                            }
                                        />
                                    </div>
                                </>
                            )}
                            <div className="space-y-1">
                                <Label htmlFor="retro-freq">
                                    Reporting frequency
                                </Label>
                                <select
                                    id="retro-freq"
                                    className="pixel-select"
                                    value={
                                        coverageForm.data.reporting_frequency
                                    }
                                    onChange={(e) =>
                                        coverageForm.setData(
                                            'reporting_frequency',
                                            e.target.value,
                                        )
                                    }
                                >
                                    <option value="">Auto-detected</option>
                                    <option value="transaction">
                                        Transaction-level
                                    </option>
                                    <option value="daily">Daily</option>
                                    <option value="weekly">Weekly</option>
                                    <option value="monthly">Monthly</option>
                                    <option value="quarterly">Quarterly</option>
                                    <option value="annual">Annual</option>
                                    <option value="irregular">Irregular</option>
                                </select>
                            </div>
                            <div className="space-y-1 sm:col-span-3">
                                <Label htmlFor="retro-zero-dates">
                                    Confirmed zero-sales dates (YYYY-MM-DD,
                                    comma separated)
                                </Label>
                                <Input
                                    id="retro-zero-dates"
                                    type="text"
                                    placeholder="e.g. 2026-12-25, 2026-12-26"
                                    value={
                                        coverageForm.data
                                            .confirmed_zero_dates_text
                                    }
                                    onChange={(e) =>
                                        coverageForm.setData(
                                            'confirmed_zero_dates_text',
                                            e.target.value,
                                        )
                                    }
                                />
                                <InputError
                                    message={
                                        (
                                            coverageForm.errors as Record<
                                                string,
                                                string | undefined
                                            >
                                        ).confirmed_zero_dates
                                    }
                                />
                            </div>
                        </div>
                    </details>

                    <div className="flex flex-wrap items-center gap-3">
                        <InputError message={coverageForm.errors.decision} />
                        <Button
                            type="submit"
                            disabled={coverageForm.processing}
                        >
                            <CheckCircle2 aria-hidden="true" />
                            {coverageForm.processing
                                ? 'Updating coverage…'
                                : importRecord.completeness_status ===
                                    'confirmed_complete'
                                  ? 'Update coverage confirmation'
                                  : 'Confirm coverage status'}
                        </Button>
                        {importRecord.coverage_start &&
                            importRecord.coverage_end && (
                                <span className="font-mono text-xs text-muted-foreground">
                                    Active confirmed range:{' '}
                                    {importRecord.coverage_start} →{' '}
                                    {importRecord.coverage_end}
                                </span>
                            )}
                    </div>
                </form>
            )}

            {previewUrl && !unsupported && (
                <form
                    onSubmit={runPreview}
                    className="pixel-panel space-y-5 p-4 md:p-5"
                    aria-labelledby="mapping-title"
                >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3">
                        <div>
                            <h2
                                id="mapping-title"
                                className="text-lg font-semibold"
                            >
                                Advanced mapping & validation settings
                            </h2>
                            <p className="mt-1 text-sm text-muted-foreground">
                                Review Mira’s detected mappings or adjust
                                columns, dates, and automatic ID generation.
                                {importRecord.format.encoding &&
                                    ' Detected encoding: ' +
                                        importRecord.format.encoding +
                                        '.'}
                            </p>
                        </div>
                        {!isSummary && (
                            <StatusBadge
                                label={`${mappedRequired} of ${requiredFields.length} required mapped`}
                                tone={
                                    mappedRequired === requiredFields.length
                                        ? 'success'
                                        : 'warning'
                                }
                                dot
                            />
                        )}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-2">
                            <Label htmlFor="source-system">
                                Sales source name
                            </Label>
                            <Input
                                id="source-system"
                                required
                                maxLength={64}
                                placeholder="e.g. register-1"
                                value={preview.data.source_system}
                                onChange={(event) =>
                                    preview.setData(
                                        'source_system',
                                        event.target.value,
                                    )
                                }
                            />
                            <p className="text-xs text-muted-foreground">
                                Reuse the same source name for repeat exports
                                from the same system.
                            </p>
                            <InputError
                                message={preview.errors.source_system}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="dataset-type">
                                Detected dataset structure
                            </Label>
                            <select
                                id="dataset-type"
                                className="pixel-select"
                                value={preview.data.dataset_type}
                                onChange={(event) =>
                                    preview.setData(
                                        'dataset_type',
                                        event.target.value,
                                    )
                                }
                            >
                                <option value="detailed">
                                    Detailed sales transactions
                                </option>
                                <option value="lines_no_id">
                                    Sales lines (auto-generated IDs)
                                </option>
                                <option value="daily_summary">
                                    Daily sales summary
                                </option>
                                <option value="monthly_summary">
                                    Calendar-period sales summary
                                </option>
                                <option value="product_summary">
                                    Product sales summary
                                </option>
                                <option value="wide_format">
                                    Wide-format sales report
                                </option>
                            </select>
                        </div>
                    </div>

                    {isProductSummary && (
                        <div className="pixel-callout pixel-callout-info space-y-1 text-xs">
                            <p className="font-semibold text-foreground">
                                Product sales summary mode — dates &amp; receipt
                                IDs are optional
                            </p>
                            <p className="text-muted-foreground">
                                Map aggregate cost columns (such as{' '}
                                <strong>Cost of Goods Sold</strong> or{' '}
                                <strong>Total Cost</strong>) to{' '}
                                <strong>Total Cost / COGS</strong> — BIZMIND
                                never multiplies aggregate COGS by quantity. Map
                                per-item cost only to <strong>Unit cost</strong>
                                .
                            </p>
                        </div>
                    )}

                    <details
                        className="rounded border bg-muted/40 p-3 text-sm"
                        open={
                            (!isProductSummary &&
                                (preview.data.one_line_per_sale ||
                                    preview.data.date_format !== 'Y-m-d' ||
                                    preview.data.auto_generate_ids ||
                                    preview.data.auto_generate_skus ||
                                    ingestion?.profile_summary
                                        ?.date_ambiguous)) ||
                            preview.data.decimal_mark !== '.'
                                ? true
                                : undefined
                        }
                    >
                        <summary className="w-fit cursor-pointer font-semibold">
                            {isProductSummary
                                ? 'Numbers, optional reporting period & normalization'
                                : 'Dates, numbers, and smart normalization'}
                        </summary>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            {!isProductSummary && (
                                <label className="space-y-1">
                                    Sale date format
                                    <select
                                        className="pixel-select"
                                        value={preview.data.date_format}
                                        onChange={(event) =>
                                            preview.setData(
                                                'date_format',
                                                event.target.value,
                                            )
                                        }
                                    >
                                        <option value="Y-m-d">
                                            YYYY-MM-DD
                                        </option>
                                        <option value="m/d/Y">
                                            MM/DD/YYYY
                                        </option>
                                        <option value="d/m/Y">
                                            DD/MM/YYYY
                                        </option>
                                        <option value="d.m.Y">
                                            DD.MM.YYYY
                                        </option>
                                        <option value="Y/m/d">
                                            YYYY/MM/DD
                                        </option>
                                        <option value="auto">
                                            Written / flexible dates (auto)
                                        </option>
                                    </select>
                                    <InputError
                                        message={preview.errors.date_format}
                                    />
                                </label>
                            )}
                            <label className="space-y-1">
                                Decimal mark
                                <select
                                    className="pixel-select"
                                    value={preview.data.decimal_mark}
                                    onChange={(event) =>
                                        preview.setData(
                                            'decimal_mark',
                                            event.target.value,
                                        )
                                    }
                                >
                                    <option value=".">Dot, e.g. 12.50</option>
                                    <option value=",">Comma, e.g. 12,50</option>
                                </select>
                                <InputError
                                    message={preview.errors.decimal_mark}
                                />
                            </label>
                            {isProductSummary && (
                                <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
                                    <div className="space-y-1">
                                        <Label htmlFor="optional-period-start">
                                            Optional reporting period start (not
                                            required)
                                        </Label>
                                        <Input
                                            id="optional-period-start"
                                            type="date"
                                            value={
                                                preview.data
                                                    .optional_period_start
                                            }
                                            onChange={(e) =>
                                                preview.setData(
                                                    'optional_period_start',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="optional-period-end">
                                            Optional reporting period end (not
                                            required)
                                        </Label>
                                        <Input
                                            id="optional-period-end"
                                            type="date"
                                            value={
                                                preview.data.optional_period_end
                                            }
                                            onChange={(e) =>
                                                preview.setData(
                                                    'optional_period_end',
                                                    e.target.value,
                                                )
                                            }
                                        />
                                    </div>
                                    <p className="text-xs text-muted-foreground sm:col-span-2">
                                        Stored strictly as reference metadata;
                                        does not fabricate daily/monthly sales
                                        or assert complete chronological
                                        coverage.
                                    </p>
                                </div>
                            )}
                            {preview.data.dataset_type === 'wide_format' && (
                                <label className="space-y-1">
                                    Report year (for month-only columns)
                                    <Input
                                        type="number"
                                        min={1990}
                                        max={2100}
                                        placeholder="e.g. 2026"
                                        value={preview.data.wide_year}
                                        onChange={(event) =>
                                            preview.setData(
                                                'wide_year',
                                                event.target.value,
                                            )
                                        }
                                    />
                                </label>
                            )}
                            <label className="flex items-center gap-2 sm:col-span-2">
                                <input
                                    type="checkbox"
                                    className="accent-primary"
                                    checked={preview.data.smart_normalize}
                                    onChange={(event) =>
                                        preview.setData(
                                            'smart_normalize',
                                            event.target.checked,
                                        )
                                    }
                                />
                                Strip currency symbols (PHP / ₱ / $), convert %
                                discounts, and derive unit price from revenue
                                when needed
                            </label>
                            {!isProductSummary && (
                                <>
                                    <label className="flex items-center gap-2 sm:col-span-2">
                                        <input
                                            type="checkbox"
                                            className="accent-primary"
                                            checked={
                                                preview.data.auto_generate_ids
                                            }
                                            onChange={(event) =>
                                                preview.setData(
                                                    'auto_generate_ids',
                                                    event.target.checked,
                                                )
                                            }
                                        />
                                        Auto-generate deterministic internal
                                        Sale IDs &amp; Line IDs when missing
                                    </label>
                                    <label className="flex items-center gap-2 sm:col-span-2">
                                        <input
                                            type="checkbox"
                                            className="accent-primary"
                                            checked={
                                                preview.data.auto_generate_skus
                                            }
                                            onChange={(event) =>
                                                preview.setData(
                                                    'auto_generate_skus',
                                                    event.target.checked,
                                                )
                                            }
                                        />
                                        Match existing products by name or
                                        assign consistent internal SKUs
                                        (BIZ-SKU-…) when SKU is missing
                                    </label>
                                </>
                            )}
                            <label className="flex items-center gap-2 sm:col-span-2">
                                <input
                                    type="checkbox"
                                    className="accent-primary"
                                    checked={preview.data.skip_summary_rows}
                                    onChange={(event) =>
                                        preview.setData(
                                            'skip_summary_rows',
                                            event.target.checked,
                                        )
                                    }
                                />
                                Automatically exclude summary / Total rows and
                                repeated headers
                            </label>
                            {!isProductSummary && (
                                <label className="flex items-center gap-2 sm:col-span-2">
                                    <input
                                        type="checkbox"
                                        className="accent-primary"
                                        checked={preview.data.one_line_per_sale}
                                        onChange={(event) =>
                                            preview.setData(
                                                'one_line_per_sale',
                                                event.target.checked,
                                            )
                                        }
                                    />
                                    My export has one row per sale and no line
                                    ID
                                </label>
                            )}
                        </div>
                    </details>

                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {activeFields.map((field) => {
                            const req = isFieldRequired(
                                field.key,
                                field.required,
                            );
                            return (
                                <div
                                    className="space-y-2 rounded-sm border bg-muted/20 p-3"
                                    key={field.key}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <Label htmlFor={`column-${field.key}`}>
                                            {field.label}
                                        </Label>
                                        <span
                                            className={cn(
                                                'rounded-sm px-1.5 py-0.5 text-[10px] font-medium uppercase',
                                                req
                                                    ? 'bg-primary/12 text-primary'
                                                    : 'bg-muted text-muted-foreground',
                                            )}
                                        >
                                            {req ? 'Required' : 'Optional'}
                                        </span>
                                    </div>
                                    <select
                                        id={`column-${field.key}`}
                                        className="pixel-select"
                                        required={req}
                                        value={
                                            preview.data.mapping[field.key] ??
                                            ''
                                        }
                                        onChange={(event) =>
                                            preview.setData('mapping', {
                                                ...preview.data.mapping,
                                                [field.key]: event.target.value,
                                            })
                                        }
                                    >
                                        <option value="">
                                            {req
                                                ? 'Choose a column'
                                                : 'Unmapped'}
                                        </option>
                                        {importRecord.headers.map(
                                            (header, index) => (
                                                <option
                                                    value={index}
                                                    key={`${index}-${header}`}
                                                >
                                                    {header}
                                                </option>
                                            ),
                                        )}
                                    </select>
                                    <InputError
                                        message={
                                            preview.errors[
                                                `mapping.${field.key}`
                                            ]
                                        }
                                    />
                                </div>
                            );
                        })}
                    </div>
                    <InputError message={preview.errors.mapping} />
                    <label className="flex items-start gap-2 text-sm">
                        <input
                            type="checkbox"
                            className="mt-1 accent-primary"
                            id="create-products"
                            checked={preview.data.create_products}
                            onChange={(event) =>
                                preview.setData(
                                    'create_products',
                                    event.target.checked,
                                )
                            }
                        />
                        <span>
                            Create missing products and their categories. Map
                            product names to use this option.
                        </span>
                    </label>
                    {canConfirmCoverage && !isProductSummary && (
                        <fieldset className="space-y-3 border-t pt-4">
                            <legend className="pr-2 text-sm font-medium">
                                Dates covered by this export
                            </legend>
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    className="accent-primary"
                                    checked={preview.data.confirm_coverage}
                                    onChange={(event) => {
                                        const checked = event.target.checked;
                                        preview.setData({
                                            ...preview.data,
                                            confirm_coverage: checked,
                                            coverage_start: checked
                                                ? preview.data.coverage_start
                                                : '',
                                            coverage_end: checked
                                                ? preview.data.coverage_end
                                                : '',
                                        });
                                    }}
                                />
                                I confirm this export covers every day in the
                                selected range.
                            </label>
                            <p className="text-xs text-muted-foreground">
                                Forecasting needs 16 consecutive confirmed
                                weeks. Only confirm the dates if this file
                                includes all sales within that period, including
                                days with zero sales.
                            </p>
                            {preview.data.confirm_coverage && (
                                <div className="grid max-w-lg gap-3 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="coverage-start">
                                            First covered day
                                        </Label>
                                        <Input
                                            id="coverage-start"
                                            type="date"
                                            required
                                            value={preview.data.coverage_start}
                                            onChange={(event) =>
                                                preview.setData(
                                                    'coverage_start',
                                                    event.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={
                                                preview.errors.coverage_start
                                            }
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="coverage-end">
                                            Last covered day
                                        </Label>
                                        <Input
                                            id="coverage-end"
                                            type="date"
                                            required
                                            value={preview.data.coverage_end}
                                            onChange={(event) =>
                                                preview.setData(
                                                    'coverage_end',
                                                    event.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={
                                                preview.errors.coverage_end
                                            }
                                        />
                                    </div>
                                </div>
                            )}
                            <InputError
                                message={preview.errors.confirm_coverage}
                            />
                        </fieldset>
                    )}
                    <Button
                        type="submit"
                        disabled={preview.processing || commit.processing}
                    >
                        <ClipboardCheck aria-hidden="true" />
                        {preview.processing
                            ? 'Checking…'
                            : 'Run validation preview'}
                    </Button>
                </form>
            )}

            {report && (
                <section
                    id="import-review"
                    tabIndex={-1}
                    className="pixel-panel scroll-mt-4 space-y-4 p-4 md:p-5"
                    aria-labelledby="report-title"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 id="report-title" className="text-lg font-semibold">
                            Data quality & import summary
                        </h2>
                        {rejectedUrl && (
                            <Button asChild size="sm" variant="outline">
                                <a href={rejectedUrl}>
                                    <Download aria-hidden="true" /> Download
                                    rejected rows CSV
                                </a>
                            </Button>
                        )}
                    </div>
                    {report.overlap_warning && (
                        <p
                            role="status"
                            className="pixel-callout pixel-callout-warning text-sm"
                        >
                            {report.overlap_warning}
                        </p>
                    )}
                    {previewStale && (
                        <p
                            role="status"
                            className="pixel-callout pixel-callout-danger text-sm text-destructive"
                        >
                            Business data changed. Run a new preview to confirm
                            this file.
                        </p>
                    )}
                    {preview.isDirty && previewUrl && (
                        <p
                            role="status"
                            className="pixel-callout pixel-callout-warning text-sm"
                        >
                            Run a fresh preview to use the changed mapping or
                            settings.
                        </p>
                    )}
                    {report.error_count > 0 && (
                        <p
                            role="alert"
                            className="pixel-callout pixel-callout-danger flex items-center gap-2 text-sm text-destructive"
                        >
                            <TriangleAlert
                                aria-hidden="true"
                                className="size-4 shrink-0"
                            />
                            Fix the issues and upload a corrected file, or
                            adjust the mapping and preview again.
                        </p>
                    )}
                    {commitUrl && (
                        <form
                            onSubmit={commitFile}
                            className={cn(
                                'pixel-callout flex flex-wrap items-center justify-between gap-3',
                                preview.isDirty
                                    ? 'pixel-callout-warning'
                                    : 'pixel-callout-success',
                            )}
                        >
                            <div>
                                <p className="text-sm font-semibold">
                                    {preview.isDirty
                                        ? 'Preview your latest changes'
                                        : 'Ready to import'}
                                </p>
                                <p className="mt-0.5 text-sm text-muted-foreground">
                                    {preview.isDirty
                                        ? 'Run validation again before committing.'
                                        : 'Check the totals below, then commit to save this file.'}
                                </p>
                                <InputError
                                    message={commit.errors.preview_token}
                                />
                            </div>
                            <Button
                                type="submit"
                                disabled={
                                    preview.isDirty ||
                                    commit.processing ||
                                    preview.processing
                                }
                            >
                                {commit.processing
                                    ? 'Committing…'
                                    : 'Commit import'}
                            </Button>
                        </form>
                    )}
                    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                        {[
                            { count: report.rows, label: 'Source rows' },
                            {
                                count: report.new_sales,
                                label: isSummary
                                    ? 'Summary records'
                                    : 'New documents',
                                highlight: report.new_sales > 0,
                            },
                            {
                                count: report.new_lines,
                                label: isSummary
                                    ? 'Imported periods'
                                    : 'New document lines',
                            },
                            {
                                count: report.duplicate_sales,
                                label: 'Duplicates skipped',
                            },
                            ...(!isSummary && (report.credit_notes ?? 0) > 0
                                ? [
                                      {
                                          count: report.completed_sales,
                                          label: 'Sales documents',
                                      },
                                      {
                                          count: report.credit_notes,
                                          label: 'Credit notes',
                                      },
                                      {
                                          count: `${business.currency} ${report.signed_credit_net}`,
                                          label: 'Signed returns already in net revenue',
                                      },
                                  ]
                                : []),
                            ...(report.total_net_revenue !== undefined
                                ? [
                                      {
                                          count: `${business.currency} ${Number(report.total_net_revenue).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                                          label: 'Reconciled net revenue',
                                      },
                                  ]
                                : []),
                            ...(report.products_identified !== undefined
                                ? [
                                      {
                                          count: `${report.products_identified} (${report.products_created ?? 0} new)`,
                                          label: 'Products identified',
                                      },
                                  ]
                                : []),
                            ...((report.skipped_summary_rows ?? 0) > 0
                                ? [
                                      {
                                          count:
                                              report.skipped_summary_rows ?? 0,
                                          label: 'Summary rows excluded',
                                      },
                                  ]
                                : []),
                            {
                                count: report.error_count,
                                label: 'Issues',
                                danger: report.error_count > 0,
                            },
                        ].map(({ count, label, highlight, danger }) => (
                            <div
                                key={label}
                                className={cn(
                                    'rounded-md border p-3',
                                    danger
                                        ? 'border-destructive/50 bg-destructive/10 text-destructive'
                                        : highlight
                                          ? 'border-emerald-600/30 bg-emerald-500/8'
                                          : 'bg-muted/20',
                                )}
                            >
                                <dt className="text-xs text-muted-foreground">
                                    {label}
                                </dt>
                                <dd className="mt-1 text-lg font-semibold tabular-nums">
                                    {count}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    {report.generated_identifiers &&
                        (report.generated_identifiers.generated_sale_ids > 0 ||
                            report.generated_identifiers.generated_line_ids >
                                0 ||
                            report.generated_identifiers.generated_skus >
                                0) && (
                            <p className="rounded-sm border bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
                                Generated internal identifiers:{' '}
                                {report.generated_identifiers
                                    .generated_sale_ids > 0 &&
                                    `${report.generated_identifiers.generated_sale_ids} synthetic Sale IDs · `}
                                {report.generated_identifiers
                                    .generated_line_ids > 0 &&
                                    `${report.generated_identifiers.generated_line_ids} Line IDs · `}
                                {report.generated_identifiers.generated_skus >
                                    0 &&
                                    `${report.generated_identifiers.generated_skus} internal SKUs (BIZ-SKU-…)`}
                                {report.generated_identifiers
                                    .matched_existing_skus > 0 &&
                                    ` · ${report.generated_identifiers.matched_existing_skus} matched existing catalog SKUs`}
                            </p>
                        )}
                    {report.error_count > 0 && (
                        <div>
                            <h3 className="mb-2 font-medium">
                                Validation issues
                            </h3>
                            <ul className="max-h-72 divide-y overflow-y-auto rounded-md border text-sm">
                                {report.errors.map((issue, index) => (
                                    <li
                                        key={`${issue.row}-${index}`}
                                        className="flex items-start gap-2.5 p-3"
                                    >
                                        <span className="rounded-sm bg-destructive/15 px-1.5 py-0.5 font-mono text-xs font-medium text-destructive">
                                            Row {issue.row}
                                        </span>
                                        <span>{issue.message}</span>
                                    </li>
                                ))}
                            </ul>
                            {report.error_count > report.errors.length && (
                                <p className="mt-2 text-xs text-muted-foreground">
                                    Showing the first {report.errors.length}{' '}
                                    issues.
                                </p>
                            )}
                        </div>
                    )}
                    {report.sample.length > 0 && (
                        <div className="overflow-x-auto rounded-md border">
                            <table className="w-full text-left text-sm">
                                <caption className="px-3 py-2 text-left font-medium">
                                    Sample of normalized records
                                </caption>
                                <thead className="border-y bg-muted/60">
                                    <tr>
                                        {[
                                            'Row',
                                            isSummary ? 'Period' : 'Sale ID',
                                            isSummary
                                                ? 'Scope / Product'
                                                : 'SKU',
                                            'Quantity',
                                            isSummary
                                                ? 'Net revenue'
                                                : 'Unit price',
                                            'Discount',
                                            'Unit cost',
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
                                    {report.sample.map((line) => (
                                        <tr
                                            key={`${line.row}-${line.sale_id}-${line.sku}`}
                                            className="tabular-nums"
                                        >
                                            <td className="p-3">{line.row}</td>
                                            <td className="p-3 font-mono text-xs">
                                                {line.sale_id}
                                            </td>
                                            <td className="p-3 font-mono text-xs">
                                                {line.sku}
                                            </td>
                                            <td className="p-3">
                                                {line.quantity}
                                            </td>
                                            <td className="p-3">
                                                {line.unit_price}
                                            </td>
                                            <td className="p-3">
                                                {line.line_discount}
                                            </td>
                                            <td className="p-3">
                                                {line.unit_cost ?? 'Unknown'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}
        </DataPage>
    );
}

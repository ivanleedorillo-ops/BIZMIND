import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    BarChart3,
    Briefcase,
    CalendarClock,
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    Compass,
    Database,
    FileCheck2,
    HeartPulse,
    Layers,
    Megaphone,
    Package,
    ShieldAlert,
    ShieldCheck,
    SlidersHorizontal,
    Target,
    TrendingUp,
    UserCheck,
    Users,
    Wallet,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useMemo, useState } from 'react';
import AppLogo from '@/components/app-logo';
import ForecastChart from '@/components/businesses/forecast-chart';
import type { ForecastPoint } from '@/components/businesses/forecast-chart';
import { PixelAgentPortrait } from '@/components/pixel-workforce';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import type { RoleCode } from '@/features/headquarters/activity';
import { evidenceDisplay, money, percentage } from '@/lib/sales-display';
import { cn } from '@/lib/utils';
import { workflowTime } from '@/lib/workflow-display';
import type { WorkflowSummary } from '@/lib/workflow-display';
import {
    CategoryShareChart,
    ProductPerformanceChart,
    RevenueTrendChart,
    WeekdayDemandChart,
} from './report-charts';
import { ReportScenarioPlanner } from './report-scenarios';
import type {
    ConsultancyReport,
    DetailedRecommendation,
    Evidence,
    Plan,
    ProfitLeakageProduct,
    ReportContext,
} from './report-types';

const sectionCard =
    'space-y-4 rounded-lg border bg-card p-4 shadow-xs md:p-6 scroll-mt-20';

function SectionHeader({
    number,
    id,
    title,
    subtitle,
    icon,
    badge,
}: {
    number: string;
    id: string;
    title: string;
    subtitle?: string;
    icon: ReactNode;
    badge?: ReactNode;
}) {
    return (
        <div
            data-print-section-header
            className="flex flex-wrap items-start justify-between gap-2 border-b pb-3"
        >
            <div className="flex items-start gap-2.5">
                <span
                    aria-hidden="true"
                    className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-md border bg-muted/50 text-primary"
                >
                    {icon}
                </span>
                <div>
                    <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                            Section {number}
                        </span>
                    </div>
                    <h2 id={id} className="text-base font-semibold md:text-lg">
                        {title}
                    </h2>
                    {subtitle && (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            {subtitle}
                        </p>
                    )}
                </div>
            </div>
            {badge}
        </div>
    );
}

function ensurePeriod(text: string): string {
    const trimmed = text.trim();
    if (!trimmed) return '';
    return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function evidenceValue(item: Evidence | null | undefined): string {
    return evidenceDisplay(item?.value, item?.unit);
}

function healthTone(status: string) {
    const s = status.toLowerCase();
    if (s === 'strong') return 'success' as const;
    if (s === 'stable') return 'info' as const;
    if (s === 'needs attention') return 'warning' as const;
    if (s === 'high risk') return 'danger' as const;
    return 'neutral' as const;
}

function capabilityTone(status: string) {
    if (status === 'supported') return 'success' as const;
    if (status === 'provisional') return 'warning' as const;
    return 'neutral' as const;
}

function quadrantBadge(code: string) {
    switch (code) {
        case 'star':
            return { label: 'Star', tone: 'success' as const };
        case 'revenue_driver':
            return { label: 'Revenue Driver', tone: 'info' as const };
        case 'profit_opportunity':
            return { label: 'Profit Opportunity', tone: 'warning' as const };
        case 'requires_review':
            return { label: 'Requires Review', tone: 'danger' as const };
        default:
            return { label: 'Insufficient Info', tone: 'neutral' as const };
    }
}

function priorityTone(priority: string) {
    const p = priority.toLowerCase();
    if (p === 'high' || p === 'critical') return 'warning' as const;
    if (p === 'low') return 'neutral' as const;
    return 'info' as const;
}

function severityTone(severity: string) {
    const s = severity.toLowerCase();
    if (s === 'high' || s === 'critical') return 'danger' as const;
    if (s === 'medium') return 'warning' as const;
    return 'info' as const;
}

function readinessTone(readiness: string) {
    const r = readiness.toLowerCase();
    if (r.includes('ready')) return 'success' as const;
    if (r.includes('experiment')) return 'info' as const;
    return 'warning' as const;
}

function EvidenceChips({
    ids,
    items,
}: {
    ids: string[];
    items: Record<string, Evidence>;
}) {
    const valid = ids.filter((id) => Boolean(items[id]));
    if (valid.length === 0) return null;
    return (
        <div className="flex flex-wrap gap-1.5">
            {valid.map((id) => (
                <a
                    key={id}
                    href={`#evidence-${id}`}
                    className="inline-flex items-center gap-1 rounded border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                    title={`${items[id].label}: ${evidenceValue(items[id])}`}
                >
                    <span>{items[id].label}</span>
                    <span className="text-foreground/80">
                        ({evidenceValue(items[id])})
                    </span>
                </a>
            ))}
        </div>
    );
}

/* ============================================================================
 * SECTION 01 — REPORT COVER & BUSINESS PROFILE
 * ========================================================================== */
export function Section01Cover({
    consultancy,
    workflow,
    publishedAt,
}: {
    consultancy: ConsultancyReport;
    workflow: WorkflowSummary;
    publishedAt: string;
}) {
    const { cover } = consultancy;
    const isConfirmed = cover.completeness_status === 'confirmed';
    const isUndated =
        Boolean(cover.is_undated) || cover.completeness_status === 'undated';

    return (
        <section
            id="sec-01-cover"
            data-print-cover
            aria-labelledby="cover-heading"
            className="scroll-mt-20 space-y-5 rounded-lg border bg-card p-5 shadow-xs md:p-7"
        >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
                <div className="space-y-2">
                    <div className="flex items-center gap-2.5">
                        <AppLogo size="sm" />
                        <span className="rounded border bg-muted/50 px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                            Consultancy Report v{cover.report_version}
                        </span>
                        {workflow.mode === 'mock' && (
                            <StatusBadge label="Mock analysis" tone="warning" />
                        )}
                    </div>
                    <h2
                        id="cover-heading"
                        className="text-xl font-bold tracking-tight md:text-2xl"
                    >
                        {cover.report_title}
                    </h2>
                    <p className="text-sm text-muted-foreground">
                        Prepared for{' '}
                        <strong className="font-semibold text-foreground">
                            {cover.business_name}
                        </strong>{' '}
                        ({cover.industry}) · Prepared by {cover.prepared_by}
                    </p>
                </div>
                <div className="flex flex-col items-start gap-1.5 sm:items-end">
                    <StatusBadge
                        label={
                            isUndated
                                ? 'Undated product summary'
                                : isConfirmed
                                  ? 'Confirmed complete coverage'
                                  : 'Provisional (unconfirmed coverage)'
                        }
                        tone={
                            isUndated
                                ? 'info'
                                : isConfirmed
                                  ? 'success'
                                  : 'warning'
                        }
                    />
                    <span className="font-mono text-xs text-muted-foreground">
                        Ref: {cover.report_reference}
                    </span>
                </div>
            </div>

            <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-md border bg-muted/25 p-2.5">
                    <dt className="text-muted-foreground">Reporting period</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-foreground">
                        {isUndated
                            ? cover.optional_reporting_period
                                ? `${cover.optional_reporting_period.start} → ${cover.optional_reporting_period.end} (note)`
                                : 'Not provided (undated)'
                            : `${cover.period_from ?? 'n/a'} → ${cover.period_to ?? 'n/a'}`}
                        {!isUndated && cover.analysis_scope?.label && (
                            <span className="mt-0.5 block font-sans text-[11px] font-normal text-muted-foreground">
                                {cover.analysis_scope.label}
                            </span>
                        )}
                    </dd>
                </div>
                <div className="rounded-md border bg-muted/25 p-2.5">
                    <dt className="text-muted-foreground">
                        {isUndated ? 'Report scope' : 'Window length'}
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold text-foreground">
                        {isUndated
                            ? 'Product summary'
                            : `${cover.period_days} calendar days`}
                    </dd>
                </div>
                <div className="min-w-0 rounded-md border bg-muted/25 p-2.5">
                    <dt className="text-muted-foreground">Sales source</dt>
                    <dd
                        className="mt-0.5 truncate font-medium text-foreground"
                        title={cover.sales_source}
                    >
                        {cover.sales_source}
                    </dd>
                </div>
                <div className="rounded-md border bg-muted/25 p-2.5">
                    <dt className="text-muted-foreground">Currency &amp; TZ</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-foreground">
                        {cover.currency} · {cover.timezone}
                    </dd>
                </div>
                <div className="rounded-md border bg-muted/25 p-2.5">
                    <dt className="text-muted-foreground">Dataset &amp; Run</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-foreground">
                        Rev {cover.dataset_revision} · Run #{cover.workflow_id}
                    </dd>
                </div>
                <div className="rounded-md border bg-muted/25 p-2.5">
                    <dt className="text-muted-foreground">Published</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-foreground">
                        {workflowTime(publishedAt)}
                    </dd>
                </div>
            </dl>
        </section>
    );
}

/* ============================================================================
 * SECTION 02 — EXECUTIVE SUMMARY
 * ========================================================================== */
export function Section02ExecutiveSummary({
    consultancy,
    plan,
    items,
    compact = false,
}: {
    consultancy: ConsultancyReport;
    plan: Plan;
    items: Record<string, Evidence>;
    compact?: boolean;
}) {
    const exec = consultancy.executive_summary;

    return (
        <section
            id="sec-02-executive"
            className={sectionCard}
            aria-labelledby="heading-exec"
        >
            <SectionHeader
                number="02"
                id="heading-exec"
                title="Executive Summary"
                subtitle="High-level financial performance, strategic takeaways, and immediate executive direction"
                icon={<Briefcase className="size-4" />}
            />

            <p className="rounded-md border-l-4 border-primary bg-muted/30 px-4 py-3 text-sm leading-relaxed font-medium text-foreground">
                {exec.headline}
            </p>

            {exec.key_findings.length > 0 && (
                <div className="grid gap-3 md:grid-cols-2">
                    {(compact
                        ? exec.key_findings.slice(0, 3)
                        : exec.key_findings
                    ).map((finding) => (
                        <div
                            key={finding.title}
                            data-print-avoid
                            className="space-y-2 rounded-md border bg-background p-3.5"
                        >
                            <h3 className="text-sm font-semibold">
                                {finding.title}
                            </h3>
                            <p className="text-sm leading-relaxed text-muted-foreground">
                                {finding.detail}
                            </p>
                            <EvidenceChips
                                ids={finding.evidence_ids}
                                items={items}
                            />
                        </div>
                    ))}
                </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
                {exec.priority_decisions.length > 0 && (
                    <div
                        data-print-avoid
                        className="space-y-2.5 rounded-md border bg-muted/20 p-4"
                    >
                        <h3 className="text-sm font-semibold">
                            Top Priority Decisions
                        </h3>
                        <ol className="space-y-2 text-sm">
                            {(compact
                                ? exec.priority_decisions.slice(0, 3)
                                : exec.priority_decisions
                            ).map((item, idx) => (
                                <li
                                    key={item.recommendation_id}
                                    data-print-avoid
                                    className="flex items-start justify-between gap-2 border-b pb-2 last:border-b-0 last:pb-0"
                                >
                                    <div className="flex items-start gap-2">
                                        <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded bg-primary font-mono text-[11px] font-semibold text-primary-foreground">
                                            {idx + 1}
                                        </span>
                                        <div>
                                            <a
                                                href={`#rec-${item.recommendation_id}`}
                                                className="font-medium underline-offset-4 hover:underline"
                                            >
                                                {item.title}
                                            </a>
                                            <p className="text-xs text-muted-foreground">
                                                {item.owner} · {item.duration}
                                            </p>
                                        </div>
                                    </div>
                                    <StatusBadge
                                        label={item.readiness}
                                        tone={readinessTone(item.readiness)}
                                    />
                                </li>
                            ))}
                        </ol>
                    </div>
                )}

                <div
                    data-print-avoid
                    className="flex flex-col justify-between gap-3 rounded-md border bg-muted/20 p-4"
                >
                    <div className="space-y-1.5">
                        <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                            <Compass
                                aria-hidden="true"
                                className="size-4 text-primary"
                            />
                            Recommended Executive Direction
                        </h3>
                        <p className="text-sm leading-relaxed text-muted-foreground">
                            {exec.recommended_direction}
                        </p>
                    </div>

                    {plan.readiness && plan.readiness.checks.length > 0 && (
                        <div className="space-y-1.5 border-t pt-3 text-xs">
                            <p className="flex items-center gap-1.5 font-semibold text-foreground">
                                <ShieldCheck
                                    aria-hidden="true"
                                    className="size-3.5 text-primary"
                                />
                                {plan.readiness.title}
                            </p>
                            <ul className="space-y-1 text-muted-foreground">
                                {(compact
                                    ? plan.readiness.checks.slice(0, 2)
                                    : plan.readiness.checks
                                ).map((check) => (
                                    <li
                                        key={check}
                                        className="flex items-start gap-1.5"
                                    >
                                        <CheckCircle2
                                            aria-hidden="true"
                                            className="mt-0.5 size-3.5 shrink-0 text-primary"
                                        />
                                        <span>{check}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}

/* ============================================================================
 * SECTION 03 — BUSINESS HEALTH ASSESSMENT
 * ========================================================================== */
export function Section03HealthAssessment({
    consultancy,
    items,
}: {
    consultancy: ConsultancyReport;
    items: Record<string, Evidence>;
}) {
    if (!consultancy.health_assessment.length) return null;

    return (
        <section
            id="sec-03-health"
            className={sectionCard}
            aria-labelledby="heading-health"
        >
            <SectionHeader
                number="03"
                id="heading-health"
                title="Business Health Assessment"
                subtitle="Transparent, evidence-backed diagnostic across six operational dimensions (no black-box universal score)"
                icon={<HeartPulse className="size-4" />}
            />

            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {consultancy.health_assessment.map((dim) => (
                    <article
                        key={dim.category}
                        data-print-avoid
                        className="flex flex-col justify-between gap-2.5 rounded-md border bg-background p-3.5 text-sm"
                    >
                        <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                                <h3 className="font-semibold">
                                    {dim.category}
                                </h3>
                                <StatusBadge
                                    label={dim.status}
                                    tone={healthTone(dim.status)}
                                />
                            </div>
                            <p className="rounded bg-muted/40 px-2.5 py-1.5 font-mono text-xs text-foreground">
                                {dim.evidence}
                            </p>
                            <p className="text-xs leading-relaxed text-muted-foreground">
                                {dim.interpretation}
                            </p>
                        </div>
                        <div className="space-y-1.5 border-t pt-2.5 text-xs">
                            <p>
                                <strong className="font-medium text-foreground">
                                    Implication:{' '}
                                </strong>
                                <span className="text-muted-foreground">
                                    {dim.implication}
                                </span>
                            </p>
                            <p>
                                <strong className="font-medium text-foreground">
                                    Response:{' '}
                                </strong>
                                <span className="text-muted-foreground">
                                    {dim.recommended_response}
                                </span>
                            </p>
                            <EvidenceChips
                                ids={dim.evidence_ids}
                                items={items}
                            />
                        </div>
                    </article>
                ))}
            </div>
        </section>
    );
}

/* ============================================================================
 * SECTION 04 — DATA QUALITY, COVERAGE & CAPABILITY MATRIX
 * ========================================================================== */
export function Section04DataQuality({
    consultancy,
}: {
    consultancy: ConsultancyReport;
}) {
    const dq = consultancy.data_quality;
    const costPct =
        dq.sale_lines > 0
            ? Math.round((dq.costed_lines / dq.sale_lines) * 1000) / 10
            : 0;

    return (
        <section
            id="sec-04-data-quality"
            className={sectionCard}
            aria-labelledby="heading-dq"
        >
            <SectionHeader
                number="04"
                id="heading-dq"
                title="Data Quality, Coverage & Analytical Capability Matrix"
                subtitle="Mira's deterministic verification of what this dataset supports, qualifies as provisional, or excludes"
                icon={<Database className="size-4" />}
                badge={
                    dq.quality_score !== null ? (
                        <StatusBadge
                            label={`Data Quality ${dq.quality_score}/100${dq.quality_label ? ` · ${dq.quality_label}` : ''}`}
                            tone={
                                dq.quality_score >= 80 ? 'success' : 'warning'
                            }
                        />
                    ) : undefined
                }
            />

            <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                <div className="rounded-md border bg-muted/25 p-3">
                    <dt className="text-xs text-muted-foreground">
                        {dq.is_undated
                            ? 'Reporting dates'
                            : 'Recorded coverage'}
                    </dt>
                    <dd className="mt-1 font-mono text-base font-semibold tabular-nums">
                        {dq.is_undated
                            ? 'Not provided'
                            : `${dq.recorded_days}/${dq.total_days} days (${dq.recorded_pct}%)`}
                    </dd>
                </div>
                <div className="rounded-md border bg-muted/25 p-3">
                    <dt className="text-xs text-muted-foreground">
                        {dq.is_undated
                            ? 'Chronological coverage'
                            : 'Confirmed completeness'}
                    </dt>
                    <dd className="mt-1 font-mono text-base font-semibold tabular-nums">
                        {dq.is_undated
                            ? 'Not applicable'
                            : `${dq.confirmed_days}/${dq.total_days} days (${dq.confirmed_pct}%)`}
                    </dd>
                </div>
                <div className="rounded-md border bg-muted/25 p-3">
                    <dt className="text-xs text-muted-foreground">
                        {dq.is_undated
                            ? 'Product cost coverage'
                            : 'Unit cost coverage'}
                    </dt>
                    <dd className="mt-1 font-mono text-base font-semibold tabular-nums">
                        {dq.costed_lines}/{dq.sale_lines}{' '}
                        {dq.is_undated ? 'rows' : 'lines'} ({costPct}%)
                    </dd>
                </div>
                <div className="rounded-md border bg-muted/25 p-3">
                    <dt className="text-xs text-muted-foreground">
                        Dataset structure
                    </dt>
                    <dd className="mt-1 text-sm font-semibold capitalize">
                        {dq.dataset_type.replaceAll('_', ' ')} ·{' '}
                        {dq.reporting_frequency}
                    </dd>
                </div>
            </dl>

            {dq.synthetic_transactions && (
                <div className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground">
                    <AlertTriangle
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400"
                    />
                    <p>
                        <strong>Synthetic transaction identifiers:</strong> The
                        source CSV did not contain original receipt/invoice
                        numbers. Row-level internal IDs were generated so
                        revenue and product totals remain exact, but average
                        ticket size and co-purchase basket metrics are
                        restricted.
                    </p>
                </div>
            )}

            {dq.capabilities.length > 0 && (
                <div
                    data-print-scroll
                    className="overflow-x-auto rounded-md border"
                >
                    <table className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5">
                        <thead className="bg-muted/60 text-xs">
                            <tr>
                                <th scope="col">Analytical capability</th>
                                <th scope="col">Status</th>
                                <th scope="col">Verification note</th>
                            </tr>
                        </thead>
                        <tbody>
                            {dq.capabilities.map((cap) => (
                                <tr key={cap.key} className="border-t">
                                    <th scope="row" className="font-medium">
                                        {cap.label}
                                    </th>
                                    <td className="whitespace-nowrap">
                                        <StatusBadge
                                            label={cap.status}
                                            tone={capabilityTone(cap.status)}
                                        />
                                    </td>
                                    <td className="text-xs text-muted-foreground">
                                        {cap.reason}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {dq.recommendations.length > 0 && (
                <div className="space-y-1.5 rounded-md border bg-muted/20 p-3.5 text-xs">
                    <h3 className="font-semibold text-foreground">
                        Recommended Data Improvements
                    </h3>
                    <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                        {dq.recommendations.map((rec) => (
                            <li key={rec}>{rec}</li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}

/* ============================================================================
 * SECTION 05 — FINANCIAL PERFORMANCE ANALYSIS
 * ========================================================================== */
export function Section05FinancialAnalysis({
    consultancy,
    currency,
}: {
    consultancy: ConsultancyReport;
    currency: string;
}) {
    const fin = consultancy.financial_analysis;
    const m = fin.metrics;
    const drivers = fin.revenue_drivers ?? null;
    const momentum = drivers?.product_momentum ?? null;
    const gainers = Array.isArray(momentum?.gainers)
        ? momentum.gainers.filter((item) => typeof item?.name === 'string')
        : [];
    const decliners = Array.isArray(momentum?.decliners)
        ? momentum.decliners.filter((item) => typeof item?.name === 'string')
        : [];
    const leakage = fin.profit_leakage ?? null;
    const discountProducts = Array.isArray(leakage?.top_discount_products)
        ? leakage.top_discount_products.filter(
              (item) => typeof item?.name === 'string',
          )
        : [];
    const marginGapProducts = Array.isArray(leakage?.margin_gap_products)
        ? leakage.margin_gap_products.filter(
              (item) => typeof item?.name === 'string',
          )
        : [];
    const productKey = (product: ProfitLeakageProduct) =>
        JSON.stringify([product.name, product.category, product.revenue]);
    const discountKeys = discountProducts.map(productKey);
    const marginKeys = marginGapProducts.map(productKey);
    const mergedMargins = new Set<number>();
    const leakageProducts = discountProducts.map((product, index) => {
        const key = discountKeys[index];
        const match = marginKeys.indexOf(key);
        if (
            match < 0 ||
            marginKeys.lastIndexOf(key) !== match ||
            discountKeys.indexOf(key) !== discountKeys.lastIndexOf(key)
        ) {
            return product;
        }
        mergedMargins.add(match);
        return { ...product, ...marginGapProducts[match] };
    });
    leakageProducts.push(
        ...marginGapProducts.filter((_, index) => !mergedMargins.has(index)),
    );
    const recovery = leakage?.recovery ?? null;
    const discountRate = percentage(leakage?.discount_rate_pct, '');

    const tiles: [string, string, string][] = [
        [
            'Gross sales (before discounts)',
            money(m.gross_sales, currency),
            m.discount_rate_pct !== null
                ? `Discounts: ${money(m.discounts, currency)} (${m.discount_rate_pct}%)`
                : 'Before line discounts',
        ],
        [
            'Recorded net revenue',
            money(m.net_revenue, currency),
            m.returns_refunds != null
                ? `Reported returns and refunds ${money(m.returns_refunds, currency)}`
                : m.monthly_avg_revenue !== null
                  ? `Avg ${money(m.monthly_avg_revenue, currency)} / month`
                  : 'Total period net sales',
        ],
        [
            'Verified COGS',
            money(m.cogs, currency),
            `${m.costed_lines}/${m.line_count} lines costed (${m.cost_coverage_pct}%)`,
        ],
        [
            'Gross profit (not net profit)',
            money(m.gross_profit, currency),
            m.gross_margin_pct !== null
                ? `${m.gross_margin_pct}% gross margin`
                : 'Requires complete unit costs',
        ],
        [
            m.synthetic_transactions
                ? 'Estimated sales lines'
                : 'Sales transactions',
            m.transactions === null
                ? 'Unavailable'
                : new Intl.NumberFormat().format(m.transactions),
            m.average_transaction_value !== null
                ? `Avg ${money(m.average_transaction_value, currency)}`
                : m.synthetic_transactions
                  ? 'Synthetic line IDs'
                  : 'Aggregate dataset',
        ],
        [
            'Revenue stability (CV)',
            m.volatility_cv_pct !== null
                ? `${m.volatility_cv_pct}%`
                : 'Unavailable',
            m.volatility_label,
        ],
    ];

    return (
        <section
            id="sec-05-financial"
            className={sectionCard}
            aria-labelledby="heading-financial"
        >
            <SectionHeader
                number="05"
                id="heading-financial"
                title="Financial Performance Analysis"
                subtitle="Exact BigDecimal financial breakdown with plain-English owner interpretation"
                icon={<Wallet className="size-4" />}
            />

            <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
                {tiles.map(([label, value, sub]) => (
                    <div
                        key={label}
                        data-print-avoid
                        className="rounded-md border bg-muted/25 p-3"
                    >
                        <dt className="text-xs text-muted-foreground">
                            {label}
                        </dt>
                        <dd className="mt-1 font-mono text-base font-semibold tabular-nums">
                            {value}
                        </dd>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {sub}
                        </p>
                    </div>
                ))}
            </dl>

            {fin.trading && (
                <TradingFindings trading={fin.trading} currency={currency} />
            )}

            {(fin.interpretations ?? []).length > 0 && (
                <div className="grid gap-3 md:grid-cols-2">
                    {(fin.interpretations ?? []).map((item) => (
                        <div
                            key={item.name}
                            data-print-avoid
                            className="space-y-1.5 rounded-md border bg-background p-3.5 text-xs"
                        >
                            <div className="flex items-baseline justify-between gap-2 border-b pb-1.5">
                                <h3 className="text-sm font-semibold">
                                    {item.name}
                                </h3>
                                <span className="font-mono font-semibold text-primary">
                                    {item.value}
                                </span>
                            </div>
                            <p className="text-muted-foreground">
                                <strong className="text-foreground">
                                    What it means:{' '}
                                </strong>
                                {item.meaning}
                            </p>
                            <p className="text-muted-foreground">
                                <strong className="text-foreground">
                                    Business implication:{' '}
                                </strong>
                                {item.implication}
                            </p>
                            <p className="text-muted-foreground">
                                <strong className="text-foreground">
                                    Next step:{' '}
                                </strong>
                                {item.next_step}
                            </p>
                        </div>
                    ))}
                </div>
            )}

            {drivers?.supported && drivers.window && (
                <div className="space-y-2.5 rounded-md border bg-background p-3.5 text-xs">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-1.5">
                        <h3 className="text-sm font-semibold">
                            Revenue Driver Decomposition
                        </h3>
                        <span className="font-mono text-[11px] text-muted-foreground">
                            {money(drivers.window.current_revenue, currency)}{' '}
                            vs.{' '}
                            {money(drivers.window.previous_revenue, currency)}
                        </span>
                    </div>
                    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div>
                            <dt className="text-muted-foreground">
                                Volume effect
                            </dt>
                            <dd className="font-mono font-semibold">
                                {money(drivers.window.volume_effect, currency)}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-muted-foreground">
                                Price / mix effect
                            </dt>
                            <dd className="font-mono font-semibold">
                                {money(
                                    drivers.window.price_mix_effect,
                                    currency,
                                )}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-muted-foreground">
                                Total change
                            </dt>
                            <dd className="font-mono font-semibold">
                                {money(drivers.window.total_change, currency)}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-muted-foreground">
                                Rounding residual
                            </dt>
                            <dd className="font-mono font-semibold">
                                {money(
                                    drivers.window.rounding_residual,
                                    currency,
                                )}
                            </dd>
                        </div>
                    </dl>
                    <p className="text-muted-foreground">
                        {drivers.window.interpretation}
                    </p>
                    {momentum?.supported &&
                        (gainers.length > 0 || decliners.length > 0) && (
                            <div className="space-y-2 border-t pt-2">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="font-semibold text-foreground">
                                        {momentum.comparison_label ??
                                            'Within-window half-split momentum (not YoY)'}
                                    </p>
                                    {momentum.first_half_from &&
                                        momentum.second_half_to && (
                                            <span className="font-mono text-[11px] text-muted-foreground">
                                                {momentum.first_half_from}–
                                                {momentum.first_half_to} vs{' '}
                                                {momentum.second_half_from}–
                                                {momentum.second_half_to}
                                            </span>
                                        )}
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    {(
                                        [
                                            ['Second-half gainers', gainers],
                                            [
                                                'Second-half decliners',
                                                decliners,
                                            ],
                                        ] as const
                                    ).map(([label, items]) =>
                                        items.length > 0 ? (
                                            <div key={label}>
                                                <p className="mb-1 font-semibold text-foreground">
                                                    {label}
                                                </p>
                                                <ul className="space-y-0.5 text-muted-foreground">
                                                    {items.map((item) => (
                                                        <li
                                                            key={item.name}
                                                            className="flex justify-between gap-2"
                                                        >
                                                            <span className="truncate">
                                                                {item.name}
                                                            </span>
                                                            <span className="font-mono whitespace-nowrap">
                                                                {money(
                                                                    item.change,
                                                                    currency,
                                                                )}
                                                            </span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        ) : null,
                                    )}
                                </div>
                            </div>
                        )}
                    <p className="text-[11px] text-muted-foreground">
                        {drivers.note}
                    </p>
                </div>
            )}

            {leakage?.supported && (
                <div className="space-y-2.5 rounded-md border bg-background p-3.5 text-xs">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-1.5">
                        <h3 className="text-sm font-semibold">
                            Historical Discount &amp; Profit Leakage
                        </h3>
                        <span className="font-mono text-[11px] text-muted-foreground">
                            {discountRate
                                ? `${discountRate} of gross sales discounted`
                                : 'Discount rate unavailable'}
                        </span>
                    </div>
                    {leakage.discount_cost != null && (
                        <p className="text-muted-foreground">
                            Recorded discounts total{' '}
                            <span className="font-mono font-semibold text-foreground">
                                {money(leakage.discount_cost, currency)}
                            </span>
                            . Recovery figures below are hypothetical ceilings
                            that hold volume constant; they are not forecasts or
                            guaranteed savings.
                        </p>
                    )}
                    {leakageProducts.length > 0 && (
                        <div
                            data-print-scroll
                            className="overflow-x-auto rounded-md border"
                        >
                            <table
                                data-print-financial
                                className="w-full text-left [&_td]:p-2 [&_th]:p-2"
                            >
                                <thead className="bg-muted/60 text-[11px]">
                                    <tr>
                                        <th scope="col">Item</th>
                                        <th scope="col" className="text-right">
                                            Revenue
                                        </th>
                                        <th scope="col" className="text-right">
                                            Discounts
                                        </th>
                                        <th scope="col" className="text-right">
                                            Discount rate
                                        </th>
                                        <th scope="col" className="text-right">
                                            Margin gap
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {leakageProducts.map((item, index) => (
                                        <tr
                                            key={`${productKey(item)}-${index}`}
                                            className="border-t"
                                        >
                                            <th
                                                scope="row"
                                                className="font-medium"
                                            >
                                                {item.name}
                                            </th>
                                            <td
                                                data-print-number
                                                className="text-right font-mono whitespace-nowrap"
                                            >
                                                {item.revenue
                                                    ? money(
                                                          item.revenue,
                                                          currency,
                                                      )
                                                    : '—'}
                                            </td>
                                            <td
                                                data-print-number
                                                className="text-right font-mono whitespace-nowrap"
                                            >
                                                {item.discounts
                                                    ? money(
                                                          item.discounts,
                                                          currency,
                                                      )
                                                    : '—'}
                                            </td>
                                            <td
                                                data-print-number
                                                className="text-right font-mono whitespace-nowrap"
                                            >
                                                {percentage(
                                                    item.discount_rate_pct,
                                                    '—',
                                                )}
                                            </td>
                                            <td className="text-right font-mono">
                                                {item.margin_gap_pp != null ? (
                                                    <>
                                                        <div data-print-number>
                                                            {evidenceDisplay(
                                                                item.margin_gap_pp,
                                                                'pp',
                                                            )}
                                                        </div>
                                                        <div className="text-muted-foreground">
                                                            {evidenceDisplay(
                                                                item.gross_margin_pct,
                                                                '%',
                                                            )}{' '}
                                                            vs company{' '}
                                                            {evidenceDisplay(
                                                                item.company_margin_pct,
                                                                '%',
                                                            )}
                                                        </div>
                                                    </>
                                                ) : item.gap_vs_company_margin !=
                                                  null ? (
                                                    <div title="Historical estimate of the gross profit difference at the company margin">
                                                        <span data-print-number>
                                                            {money(
                                                                item.gap_vs_company_margin,
                                                                currency,
                                                            )}
                                                        </span>{' '}
                                                        (estimate)
                                                    </div>
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {recovery &&
                        (recovery.one_point_of_gross_sales != null ||
                            recovery.ten_percent_of_discounts != null) && (
                            <dl className="grid gap-2 sm:grid-cols-2">
                                <div className="rounded-md border bg-muted/25 p-2">
                                    <dt className="text-muted-foreground">
                                        Hypothetical recovery ceiling: +1 point
                                        of gross sales
                                    </dt>
                                    <dd className="mt-0.5 font-mono font-semibold">
                                        {money(
                                            recovery.one_point_of_gross_sales,
                                            currency,
                                        )}
                                    </dd>
                                </div>
                                <div className="rounded-md border bg-muted/25 p-2">
                                    <dt className="text-muted-foreground">
                                        Hypothetical recovery ceiling: 10% of
                                        discounts
                                    </dt>
                                    <dd className="mt-0.5 font-mono font-semibold">
                                        {money(
                                            recovery.ten_percent_of_discounts,
                                            currency,
                                        )}
                                    </dd>
                                </div>
                            </dl>
                        )}
                    <p className="text-[11px] text-muted-foreground">
                        {leakage.note}
                    </p>
                </div>
            )}

            {consultancy.channel_category_trajectories &&
                ((consultancy.channel_category_trajectories.channel?.length ??
                    0) > 0 ||
                    (consultancy.channel_category_trajectories.category
                        ?.length ?? 0) > 0) && (
                    <div className="space-y-3 rounded-md border bg-background p-3.5 text-xs">
                        <div
                            data-print-keep-next
                            className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-1.5"
                        >
                            <h3 className="text-sm font-semibold">
                                Channel &amp; Category Annual Trajectories
                            </h3>
                            <span className="font-mono text-[11px] text-muted-foreground">
                                {
                                    consultancy.channel_category_trajectories
                                        .from_year
                                }{' '}
                                →{' '}
                                {
                                    consultancy.channel_category_trajectories
                                        .to_year
                                }
                            </span>
                        </div>
                        {(
                            [
                                [
                                    'Sales channels',
                                    consultancy.channel_category_trajectories
                                        .channel ?? [],
                                ],
                                [
                                    'Product categories',
                                    consultancy.channel_category_trajectories
                                        .category ?? [],
                                ],
                            ] as const
                        ).map(([heading, rows]) =>
                            rows.length > 0 ? (
                                <div key={heading} className="space-y-1.5">
                                    <p
                                        data-print-keep-next
                                        className="font-semibold text-foreground"
                                    >
                                        {heading}
                                    </p>
                                    <div
                                        data-print-scroll
                                        className="overflow-x-auto rounded-md border"
                                    >
                                        <table
                                            data-print-financial
                                            className="w-full text-left [&_td]:p-2 [&_th]:p-2"
                                        >
                                            <thead className="bg-muted/60 text-[11px]">
                                                <tr>
                                                    <th scope="col">Segment</th>
                                                    <th
                                                        scope="col"
                                                        className="text-right"
                                                    >
                                                        {
                                                            consultancy
                                                                .channel_category_trajectories
                                                                ?.from_year
                                                        }
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="text-right"
                                                    >
                                                        {
                                                            consultancy
                                                                .channel_category_trajectories
                                                                ?.to_year
                                                        }
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="text-right"
                                                    >
                                                        Change
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="text-right"
                                                    >
                                                        Growth
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="text-right"
                                                    >
                                                        GM %
                                                    </th>
                                                    <th
                                                        scope="col"
                                                        className="text-right"
                                                    >
                                                        After-ship %
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {rows.map((row) => {
                                                    const gmVal =
                                                        row.current_gross_margin_pct ??
                                                        row.current_gross_margin ??
                                                        null;
                                                    const afterShipVal =
                                                        row.current_after_shipping_margin_pct ??
                                                        row.current_after_shipping_margin ??
                                                        null;
                                                    return (
                                                        <tr
                                                            key={row.label}
                                                            className="border-t"
                                                        >
                                                            <th
                                                                scope="row"
                                                                className="font-medium"
                                                            >
                                                                {row.label}
                                                            </th>
                                                            <td
                                                                data-print-number
                                                                className="text-right font-mono whitespace-nowrap"
                                                            >
                                                                {money(
                                                                    row.prior_revenue,
                                                                    currency,
                                                                )}
                                                            </td>
                                                            <td
                                                                data-print-number
                                                                className="text-right font-mono whitespace-nowrap"
                                                            >
                                                                {money(
                                                                    row.current_revenue,
                                                                    currency,
                                                                )}
                                                            </td>
                                                            <td
                                                                data-print-number
                                                                className="text-right font-mono whitespace-nowrap"
                                                            >
                                                                {money(
                                                                    row.change,
                                                                    currency,
                                                                )}
                                                            </td>
                                                            <td
                                                                data-print-number
                                                                className="text-right font-mono whitespace-nowrap"
                                                            >
                                                                {row.growth_status ===
                                                                'newly_observed'
                                                                    ? 'Newly observed'
                                                                    : percentage(
                                                                          row.growth_pct,
                                                                          'Unavailable',
                                                                      )}
                                                            </td>
                                                            <td
                                                                data-print-number
                                                                className="text-right font-mono whitespace-nowrap"
                                                                title={
                                                                    gmVal ===
                                                                    null
                                                                        ? (row.gross_margin_unavailable_reason ??
                                                                          'Unavailable')
                                                                        : undefined
                                                                }
                                                            >
                                                                {percentage(
                                                                    gmVal,
                                                                    'Unavailable',
                                                                )}
                                                            </td>
                                                            <td
                                                                data-print-number
                                                                className="text-right font-mono whitespace-nowrap"
                                                                title={
                                                                    afterShipVal ===
                                                                    null
                                                                        ? (row.after_shipping_margin_unavailable_reason ??
                                                                          'Unavailable')
                                                                        : undefined
                                                                }
                                                            >
                                                                {percentage(
                                                                    afterShipVal,
                                                                    'Unavailable',
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            ) : null,
                        )}
                        <p className="text-[11px] text-muted-foreground">
                            GM % = Gross Profit ÷ Net Revenue for{' '}
                            {consultancy.channel_category_trajectories.to_year}.
                            After-ship % = (Gross Profit − Mapped Shipping) ÷
                            Net Revenue. Marked Unavailable when segment revenue
                            is zero or cost/shipping records are incomplete.
                        </p>
                    </div>
                )}

            {consultancy.shipping_risks?.supported && (
                <div className="space-y-2.5 rounded-md border bg-background p-3.5 text-xs">
                    <div
                        data-print-keep-next
                        className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-1.5"
                    >
                        <h3 className="text-sm font-semibold">
                            Regional &amp; Channel Fulfillment Risk Hotspots
                        </h3>
                        {consultancy.shipping_risks.scope && (
                            <span className="font-mono text-[11px] text-muted-foreground">
                                {consultancy.shipping_risks.scope.from} to{' '}
                                {consultancy.shipping_risks.scope.to}
                            </span>
                        )}
                    </div>
                    {(
                        [
                            ['By region', consultancy.shipping_risks.by_region],
                            [
                                'By channel',
                                consultancy.shipping_risks.by_channel,
                            ],
                        ] as const
                    ).map(([label, rows]) =>
                        rows.length > 0 ? (
                            <div key={label} className="space-y-1.5">
                                <p
                                    data-print-keep-next
                                    className="font-semibold text-foreground"
                                >
                                    {label}
                                </p>
                                <div
                                    data-print-scroll
                                    className="overflow-x-auto rounded-md border"
                                >
                                    <table
                                        data-print-financial
                                        className="w-full text-left [&_td]:p-2 [&_th]:p-2"
                                    >
                                        <thead className="bg-muted/60 text-[11px]">
                                            <tr>
                                                <th scope="col">{label}</th>
                                                <th
                                                    scope="col"
                                                    className="text-right"
                                                >
                                                    Net revenue
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="text-right"
                                                >
                                                    Mapped shipping
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="text-right"
                                                >
                                                    Shipping %
                                                </th>
                                                <th
                                                    scope="col"
                                                    className="text-right"
                                                >
                                                    After-ship margin
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {rows.map((row) => (
                                                <tr
                                                    key={row.label}
                                                    className="border-t"
                                                >
                                                    <th
                                                        scope="row"
                                                        className="font-medium"
                                                    >
                                                        {row.label}
                                                        {row.high_cost_flag && (
                                                            <span className="ml-1.5 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
                                                                Hotspot
                                                            </span>
                                                        )}
                                                    </th>
                                                    <td
                                                        data-print-number
                                                        className="text-right font-mono whitespace-nowrap"
                                                    >
                                                        {money(
                                                            row.net_revenue,
                                                            currency,
                                                        )}
                                                    </td>
                                                    <td
                                                        data-print-number
                                                        className="text-right font-mono whitespace-nowrap"
                                                    >
                                                        {money(
                                                            row.shipping,
                                                            currency,
                                                        )}
                                                    </td>
                                                    <td
                                                        data-print-number
                                                        className="text-right font-mono whitespace-nowrap"
                                                    >
                                                        {percentage(
                                                            row.shipping_rate_pct,
                                                            '—',
                                                        )}
                                                    </td>
                                                    <td
                                                        data-print-number
                                                        className="text-right font-mono whitespace-nowrap"
                                                    >
                                                        {percentage(
                                                            row.after_shipping_margin_pct,
                                                            '—',
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        ) : null,
                    )}
                    <p className="text-[11px] text-muted-foreground">
                        {consultancy.shipping_risks.note}
                    </p>
                </div>
            )}

            {consultancy.credit_intelligence?.supported && (
                <div className="space-y-2.5 rounded-md border bg-background p-3.5 text-xs">
                    <div
                        data-print-keep-next
                        className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-1.5"
                    >
                        <h3 className="text-sm font-semibold">
                            Credit-Note &amp; Returns Exposure
                        </h3>
                        <span className="font-mono text-[11px] text-muted-foreground">
                            {
                                consultancy.credit_intelligence.totals
                                    .credit_notes
                            }{' '}
                            credit notes /{' '}
                            {
                                consultancy.credit_intelligence.totals
                                    .completed_purchases
                            }{' '}
                            purchases (
                            {percentage(
                                consultancy.credit_intelligence.totals
                                    .credit_doc_ratio_pct,
                                '—',
                            )}
                            ) · {consultancy.credit_intelligence.scope.from} to{' '}
                            {consultancy.credit_intelligence.scope.to}
                        </span>
                    </div>
                    {consultancy.credit_intelligence.by_category.length > 0 && (
                        <div
                            data-print-scroll
                            className="overflow-x-auto rounded-md border"
                        >
                            <table
                                data-print-financial
                                className="w-full text-left [&_td]:p-2 [&_th]:p-2"
                            >
                                <thead className="bg-muted/60 text-[11px]">
                                    <tr>
                                        <th scope="col">Category</th>
                                        <th scope="col" className="text-right">
                                            Credits / Purchases
                                        </th>
                                        <th scope="col" className="text-right">
                                            Doc ratio
                                        </th>
                                        <th scope="col" className="text-right">
                                            Reversed net
                                        </th>
                                        <th scope="col" className="text-right">
                                            Value ratio
                                        </th>
                                        <th scope="col" className="text-right">
                                            Peak year
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {consultancy.credit_intelligence.by_category.map(
                                        (row) => (
                                            <tr
                                                key={row.label}
                                                className="border-t"
                                            >
                                                <th
                                                    scope="row"
                                                    className="font-medium"
                                                >
                                                    {row.label}
                                                </th>
                                                <td
                                                    data-print-number
                                                    className="text-right font-mono whitespace-nowrap"
                                                >
                                                    {row.credit_notes} /{' '}
                                                    {row.completed_purchases}
                                                </td>
                                                <td
                                                    data-print-number
                                                    className="text-right font-mono whitespace-nowrap"
                                                >
                                                    {percentage(
                                                        row.credit_doc_ratio_pct,
                                                        '—',
                                                    )}
                                                </td>
                                                <td
                                                    data-print-number
                                                    className="text-right font-mono whitespace-nowrap"
                                                >
                                                    {money(
                                                        row.abs_credit_net,
                                                        currency,
                                                    )}
                                                </td>
                                                <td
                                                    data-print-number
                                                    className="text-right font-mono whitespace-nowrap"
                                                >
                                                    {percentage(
                                                        row.credit_value_ratio_pct,
                                                        '—',
                                                    )}
                                                </td>
                                                <td className="text-right font-mono whitespace-nowrap">
                                                    {row.peak_year
                                                        ? `${row.peak_year.year} (${row.peak_year.credit_doc_ratio_pct}%)`
                                                        : '—'}
                                                </td>
                                            </tr>
                                        ),
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                        {consultancy.credit_intelligence.note}
                    </p>
                </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5 rounded-md border bg-muted/25 p-3.5 text-xs">
                    <h3 className="font-semibold text-foreground">
                        Financial Terminology Safeguards
                    </h3>
                    <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                        {(fin.terminology_safeguards ?? []).map((rule) => (
                            <li key={rule}>{rule}</li>
                        ))}
                    </ul>
                </div>
                <div className="space-y-1.5 rounded-md border bg-muted/25 p-3.5 text-xs">
                    <h3 className="font-semibold text-foreground">
                        Information Outside V1 Sales Exports
                    </h3>
                    <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                        {m.unavailable_fields.map((field) => (
                            <li key={field}>{field}</li>
                        ))}
                    </ul>
                </div>
            </div>
        </section>
    );
}

function TradingFindings({
    trading,
    currency,
}: {
    trading: NonNullable<ConsultancyReport['financial_analysis']['trading']>;
    currency: string;
}) {
    const receipts = trading.receipts;
    const costs = Array.isArray(trading.cost_changes)
        ? trading.cost_changes
        : [];
    const historicalCosts = Array.isArray(trading.historical_cost_changes)
        ? trading.historical_cost_changes
        : [];
    const losses = Array.isArray(trading.loss_making_sales)
        ? trading.loss_making_sales
        : [];
    return (
        <div className="space-y-3 rounded-md border p-3 text-sm">
            <h3 className="font-semibold">
                Receipt drivers, dated costs and below-cost sales
            </h3>
            {receipts && (
                <div className="space-y-2">
                    <p>
                        {receipts.current_period} compared with{' '}
                        {receipts.previous_period} ({receipts.status}).
                    </p>
                    <p>
                        Revenue {percentage(receipts.revenue_change_pct)} and
                        gross profit{' '}
                        {percentage(receipts.gross_profit_change_pct)}. Receipts
                        moved from {receipts.prior.receipts} to{' '}
                        {receipts.recent.receipts}.
                    </p>
                    <p>
                        Average receipt value moved from{' '}
                        {money(receipts.prior.average_receipt, currency)} to{' '}
                        {money(receipts.recent.average_receipt, currency)}.
                        Average items per receipt moved from{' '}
                        {receipts.prior.average_units_per_receipt} to{' '}
                        {receipts.recent.average_units_per_receipt}, using the
                        units as recorded.
                    </p>
                    <p>
                        Receipt count effect{' '}
                        {money(receipts.receipt_count_effect, currency)} ·
                        average receipt effect{' '}
                        {money(receipts.average_receipt_effect, currency)} ·
                        rounding residual{' '}
                        {money(receipts.rounding_residual, currency)}.
                    </p>
                    <p>
                        Average distinct products per receipt{' '}
                        {receipts.prior.average_products_per_receipt} →{' '}
                        {receipts.recent.average_products_per_receipt}.
                        Multi-product receipts{' '}
                        {receipts.prior.multi_product_receipts} →{' '}
                        {receipts.recent.multi_product_receipts}. Gross profit
                        per receipt{' '}
                        {money(
                            receipts.prior.average_gross_profit_per_receipt,
                            currency,
                        )}{' '}
                        →{' '}
                        {money(
                            receipts.recent.average_gross_profit_per_receipt,
                            currency,
                        )}
                        .
                    </p>
                    {receipts.recent.observed_pairs[0] && (
                        <p>
                            Observed together in{' '}
                            {receipts.recent.observed_pairs[0].receipts} recent
                            receipts:{' '}
                            {receipts.recent.observed_pairs[0].products.join(
                                ' and ',
                            )}
                            .
                        </p>
                    )}
                </div>
            )}
            {costs.map((item) => (
                <div key={item.sku} className="space-y-1 border-t pt-2">
                    <h4 className="font-semibold">
                        {item.name} ({item.sku})
                    </h4>
                    <p>
                        Unit cost {money(item.earliest_unit_cost, currency)} →{' '}
                        {money(item.latest_unit_cost, currency)} (
                        {percentage(item.unit_cost_change_pct)}). The later cost
                        was first observed on {item.after.from}. Weighted unit
                        cost for the full period was{' '}
                        {money(item.weighted_unit_cost, currency)}.
                    </p>
                    <p>
                        At the two observed costs, list price{' '}
                        {money(item.before.list_price_weighted, currency)} →{' '}
                        {money(item.after.list_price_weighted, currency)},
                        realized price{' '}
                        {money(item.before.realized_price_weighted, currency)} →{' '}
                        {money(item.after.realized_price_weighted, currency)},
                        and gross margin{' '}
                        {percentage(item.before.gross_margin_pct)} →{' '}
                        {percentage(item.after.gross_margin_pct)}.
                    </p>
                    <p>
                        Cost difference at the later observed volume was{' '}
                        {money(item.higher_cost_at_observed_units, currency)}.
                        Verify purchase costs and pack size before approving
                        volume promotions.
                    </p>
                </div>
            ))}
            {losses.map((item) => (
                <div key={item.sku} className="space-y-1 border-t pt-2">
                    <h4 className="font-semibold">
                        {item.name} ({item.sku})
                    </h4>
                    <p>
                        {item.loss.lines} below-cost lines ·{' '}
                        {evidenceDisplay(item.affected_receipts)} distinct
                        receipts · {item.zero_profit_lines} break-even lines.
                        Affected net sales{' '}
                        {money(item.loss.net_revenue, currency)}, costs{' '}
                        {money(item.loss.product_cost, currency)}, and gross
                        profit {money(item.loss.gross_profit, currency)}.
                    </p>
                    <p>
                        Gross margin {percentage(item.historical_margin_pct)}{' '}
                        before {trading.recent_from} and{' '}
                        {percentage(item.recent_margin_pct)} through{' '}
                        {trading.recent_to}. Review the affected discounts (
                        {money(item.loss.discounts, currency)}) against verified
                        costs.
                    </p>
                </div>
            ))}
            {historicalCosts.length > 0 && (
                <div className="space-y-2 border-t pt-2.5 text-xs">
                    <div
                        data-print-keep-next
                        className="flex flex-wrap items-baseline justify-between gap-2"
                    >
                        <div>
                            <h4 className="text-sm font-semibold">
                                Multi-Year Observed Unit-Cost Changes
                            </h4>
                            <p className="text-[11px] text-muted-foreground">
                                Methodology:{' '}
                                {trading.historical_cost_method_label ??
                                    'Annual quantity-weighted unit cost (Eligible COGS ÷ Eligible positive units)'}
                            </p>
                        </div>
                        {trading.historical_cost_scope && (
                            <span className="font-mono text-[11px] text-muted-foreground">
                                {trading.historical_cost_scope.from} to{' '}
                                {trading.historical_cost_scope.to}
                            </span>
                        )}
                    </div>
                    {(
                        trading.historical_cost_pressure_by_category ?? []
                    ).filter((cat) => cat.sku_count >= 2).length > 0 && (
                        <div className="rounded-md border bg-muted/25 p-2.5 text-[11px]">
                            <p className="font-semibold text-foreground">
                                Category Materiality Rollup (Estimated Annual
                                Impact — Not Realized Loss)
                            </p>
                            <ul className="mt-1 space-y-0.5 text-muted-foreground">
                                {(
                                    trading.historical_cost_pressure_by_category ??
                                    []
                                )
                                    .filter((cat) => cat.sku_count >= 2)
                                    .slice(0, 3)
                                    .map((cat) => (
                                        <li key={cat.category}>
                                            <strong className="text-foreground">
                                                {cat.category}
                                            </strong>{' '}
                                            ({cat.sku_count} affected SKUs,{' '}
                                            {cat.comparable_units} latest-year
                                            units): estimated annual cost impact{' '}
                                            <span className="font-mono font-semibold text-foreground">
                                                {money(
                                                    cat.estimated_cost_impact,
                                                    currency,
                                                )}
                                            </span>
                                        </li>
                                    ))}
                            </ul>
                        </div>
                    )}
                    <div
                        data-print-scroll
                        className="overflow-x-auto rounded-md border"
                    >
                        <table
                            data-print-financial
                            className="w-full text-left [&_td]:p-2 [&_th]:p-2"
                        >
                            <thead className="bg-muted/60 text-[11px]">
                                <tr>
                                    <th scope="col">Product</th>
                                    <th scope="col" className="text-right">
                                        Earliest wt. cost
                                    </th>
                                    <th scope="col" className="text-right">
                                        Latest wt. cost
                                    </th>
                                    <th scope="col" className="text-right">
                                        Cost change
                                    </th>
                                    <th scope="col" className="text-right">
                                        Latest units
                                    </th>
                                    <th scope="col" className="text-right">
                                        Est. cost impact
                                    </th>
                                    <th scope="col" className="text-right">
                                        Gross margin
                                    </th>
                                    <th scope="col" className="text-right">
                                        Years
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {historicalCosts.slice(0, 8).map((item) => (
                                    <tr key={item.sku} className="border-t">
                                        <th scope="row" className="font-medium">
                                            <div>{item.name}</div>
                                            <span className="font-mono text-[10px] font-normal text-muted-foreground">
                                                {item.sku}
                                                {item.category
                                                    ? ` · ${item.category}`
                                                    : ''}
                                            </span>
                                        </th>
                                        <td
                                            data-print-number
                                            className="text-right font-mono whitespace-nowrap"
                                        >
                                            {money(
                                                item.earliest_unit_cost,
                                                currency,
                                            )}
                                        </td>
                                        <td
                                            data-print-number
                                            className="text-right font-mono whitespace-nowrap"
                                        >
                                            {money(
                                                item.latest_unit_cost,
                                                currency,
                                            )}
                                        </td>
                                        <td
                                            data-print-number
                                            className="text-right font-mono whitespace-nowrap"
                                        >
                                            {percentage(
                                                item.unit_cost_change_pct,
                                                '—',
                                            )}
                                        </td>
                                        <td
                                            data-print-number
                                            className="text-right font-mono whitespace-nowrap"
                                        >
                                            {item.comparable_units ??
                                                item.after.units}
                                        </td>
                                        <td
                                            data-print-number
                                            className="text-right font-mono whitespace-nowrap"
                                            title={item.impact_note}
                                        >
                                            {money(
                                                item.estimated_cost_impact ??
                                                    item.higher_cost_at_observed_units,
                                                currency,
                                            )}
                                        </td>
                                        <td
                                            data-print-number
                                            className="text-right font-mono whitespace-nowrap"
                                        >
                                            {percentage(
                                                item.before.gross_margin_pct,
                                                '—',
                                            )}{' '}
                                            →{' '}
                                            {percentage(
                                                item.after.gross_margin_pct,
                                                '—',
                                            )}
                                        </td>
                                        <td className="text-right font-mono text-[11px] whitespace-nowrap">
                                            {item.comparable_period_before ??
                                                item.before.from?.slice(
                                                    0,
                                                    4,
                                                )}{' '}
                                            →{' '}
                                            {item.comparable_period_after ??
                                                item.after.to?.slice(0, 4)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                        {trading.historical_cost_note ??
                            'Observed unit-cost changes reflect annual quantity-weighted recorded COGS divided by eligible positive units across non-overlapping calendar years. Estimated cost impact = Latest-year comparable units × observed unit-cost change (estimate only, not a realized accounting loss). Confirm supplier invoices, pack sizes, and costing updates before assuming supplier inflation.'}
                    </p>
                </div>
            )}
            <p className="text-xs text-muted-foreground">{trading.note}</p>
        </div>
    );
}

/* ============================================================================
 * SECTION 06 — SALES INTELLIGENCE & MULTI-HORIZON COMPARISONS
 * ========================================================================== */
export function Section06SalesIntelligence({
    consultancy,
    currency,
}: {
    consultancy: ConsultancyReport;
    currency: string;
}) {
    const sales = consultancy.sales_intelligence;
    const wd = sales.weekday_analysis;
    const horizonItems = Array.isArray(sales.horizons?.items)
        ? sales.horizons.items.filter(
              (item) =>
                  typeof item?.key === 'string' &&
                  typeof item.label === 'string',
          )
        : [];
    const legacyComparisons = Array.isArray(sales.comparisons)
        ? sales.comparisons
        : [];
    const comparisons =
        horizonItems.length > 0 ? horizonItems : legacyComparisons;
    const partial = sales.partial_period;
    const partialActive =
        partial !== null &&
        partial !== undefined &&
        (partial.starts_mid_month || partial.ends_mid_month);
    const hasCoverage = comparisons.some((comp) => comp.coverage);

    return (
        <section
            id="sec-06-sales"
            className={sectionCard}
            aria-labelledby="heading-sales"
        >
            <SectionHeader
                number="06"
                id="heading-sales"
                title="Sales Intelligence, Growth Horizons & Demand Cadence"
                subtitle="Multi-horizon comparable growth periods, periodic trends, and weekday vs. weekend behavior"
                icon={<TrendingUp className="size-4" />}
            />

            <RevenueTrendChart
                monthly={sales.monthly_series}
                weekly={sales.weekly_series}
                currency={currency}
            />

            {partialActive && (
                <p className="flex items-start gap-2 rounded-md border border-amber-300/60 bg-amber-50/60 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                        <strong className="font-semibold">
                            Partial-period safeguard:{' '}
                        </strong>
                        {partial?.label} Growth comparisons against full
                        calendar periods are withheld or labeled provisional
                        rather than annualized.
                    </span>
                </p>
            )}

            {comparisons.length > 0 && (
                <div
                    data-print-scroll
                    className="overflow-x-auto rounded-md border"
                >
                    <table
                        data-print-horizons
                        className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5"
                    >
                        <thead className="bg-muted/60 text-xs">
                            <tr>
                                <th scope="col">Comparison horizon</th>
                                <th scope="col">Current and prior dates</th>
                                <th scope="col" className="text-right">
                                    Current and prior revenue
                                </th>
                                <th scope="col" className="text-right">
                                    Change
                                </th>
                                {hasCoverage && <th scope="col">Coverage</th>}
                                <th scope="col">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {comparisons.map((comp) => {
                                const growth = percentage(comp.growth_pct, '');
                                const coverage = comp.coverage;
                                const current =
                                    coverage?.current_recorded_days === 0 &&
                                    coverage.current_confirmed_days === 0
                                        ? null
                                        : comp.current_revenue;
                                const previous =
                                    coverage?.previous_recorded_days === 0 &&
                                    coverage.previous_confirmed_days === 0
                                        ? null
                                        : comp.previous_revenue;
                                return (
                                    <tr
                                        key={comp.key}
                                        className="border-t align-top"
                                    >
                                        <th scope="row" className="font-medium">
                                            <div>{comp.label}</div>
                                            {comp.note && (
                                                <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                                                    {comp.note}
                                                </p>
                                            )}
                                        </th>
                                        <td className="font-mono text-xs text-muted-foreground">
                                            <div>{comp.current_period}</div>
                                            <div>
                                                vs. {comp.previous_period}
                                            </div>
                                        </td>
                                        <td
                                            data-print-number
                                            className="text-right whitespace-nowrap tabular-nums"
                                        >
                                            <div>
                                                {money(current, currency)}
                                            </div>
                                            <div className="text-muted-foreground">
                                                {money(previous, currency)}
                                            </div>
                                        </td>
                                        <td
                                            data-print-number={
                                                growth ? '' : undefined
                                            }
                                            className="text-right font-mono font-semibold whitespace-nowrap tabular-nums"
                                        >
                                            {growth
                                                ? `${Number(comp.growth_pct) > 0 ? '+' : ''}${growth}`
                                                : comp.status === 'new_revenue'
                                                  ? 'New revenue'
                                                  : 'Withheld'}
                                        </td>
                                        {hasCoverage && (
                                            <td className="text-xs whitespace-nowrap text-muted-foreground">
                                                {comp.coverage ? (
                                                    <>
                                                        <div>
                                                            Current:{' '}
                                                            {percentage(
                                                                comp.coverage
                                                                    .current_recorded_pct,
                                                                'n/a',
                                                            )}
                                                        </div>
                                                        <div>
                                                            Prior:{' '}
                                                            {percentage(
                                                                comp.coverage
                                                                    .previous_recorded_pct,
                                                                'n/a',
                                                            )}
                                                        </div>
                                                    </>
                                                ) : (
                                                    'n/a'
                                                )}
                                            </td>
                                        )}
                                        <td className="whitespace-nowrap">
                                            <StatusBadge
                                                label={
                                                    typeof comp.status ===
                                                    'string'
                                                        ? comp.status.replaceAll(
                                                              '_',
                                                              ' ',
                                                          )
                                                        : 'Unavailable'
                                                }
                                                tone={
                                                    comp.status === 'confirmed'
                                                        ? 'success'
                                                        : comp.status ===
                                                            'provisional'
                                                          ? 'warning'
                                                          : 'neutral'
                                                }
                                            />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {sales.horizons?.note && (
                <p className="text-xs text-muted-foreground">
                    {sales.horizons.note}
                </p>
            )}

            {wd.supported && wd.days && (
                <div className="space-y-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                        <div className="rounded-md border bg-muted/25 p-3 text-xs">
                            <p className="text-muted-foreground">
                                Weekday average (Mon–Fri)
                            </p>
                            <p className="mt-1 font-mono text-sm font-semibold">
                                {money(wd.weekday_avg ?? null, currency)}
                            </p>
                        </div>
                        <div className="rounded-md border bg-muted/25 p-3 text-xs">
                            <p className="text-muted-foreground">
                                Weekend average (Sat–Sun)
                            </p>
                            <p className="mt-1 font-mono text-sm font-semibold">
                                {money(wd.weekend_avg ?? null, currency)}
                            </p>
                        </div>
                        <div className="rounded-md border bg-muted/25 p-3 text-xs">
                            <p className="text-muted-foreground">
                                Weekend vs. weekday lift
                            </p>
                            <p className="mt-1 font-mono text-sm font-semibold">
                                {wd.weekend_lift_pct !== null &&
                                wd.weekend_lift_pct !== undefined
                                    ? `${Number(wd.weekend_lift_pct) > 0 ? '+' : ''}${wd.weekend_lift_pct}%`
                                    : 'Unavailable'}
                            </p>
                        </div>
                    </div>
                    <WeekdayDemandChart
                        days={wd.days}
                        strongest={wd.strongest_day?.weekday}
                        weakest={wd.weakest_day?.weekday}
                        currency={currency}
                    />
                    {wd.note && (
                        <p className="text-xs text-muted-foreground">
                            {wd.note}
                        </p>
                    )}
                </div>
            )}

            <p className="rounded-md border bg-muted/20 px-3.5 py-2.5 text-xs text-muted-foreground">
                <strong className="font-semibold text-foreground">
                    Seasonality guardrail:{' '}
                </strong>
                {sales.seasonality_note}
            </p>
        </section>
    );
}

/* ============================================================================
 * SECTION 07 — PRODUCT & CATEGORY OPPORTUNITY MATRIX
 * ========================================================================== */
export function Section07ProductIntelligence({
    consultancy,
    currency,
}: {
    consultancy: ConsultancyReport;
    currency: string;
}) {
    const prod = consultancy.product_intelligence;

    return (
        <section
            id="sec-07-products"
            className={sectionCard}
            aria-labelledby="heading-products"
        >
            <SectionHeader
                number="07"
                id="heading-products"
                title="Product & Category Opportunity Matrix"
                subtitle="Revenue concentration, gross margin positioning, and internal catalog benchmarking"
                icon={<Package className="size-4" />}
                badge={
                    prod.supported && prod.total_products ? (
                        <span className="font-mono text-xs text-muted-foreground">
                            {prod.total_products} products ·{' '}
                            {prod.total_categories ?? 0} categories
                        </span>
                    ) : undefined
                }
            />

            {!prod.supported ? (
                <p className="text-sm text-muted-foreground">
                    Product-level performance is unavailable because this
                    dataset contains aggregate revenue summaries without SKU or
                    item breakdown. Upload an item-level POS CSV to unlock
                    profitability quadrants.
                </p>
            ) : (
                <>
                    {prod.concentration && (
                        <dl className="grid grid-cols-3 gap-3 text-sm">
                            <div className="rounded-md border bg-muted/25 p-3">
                                <dt className="text-xs text-muted-foreground">
                                    Top 1 product share
                                </dt>
                                <dd className="mt-1 font-mono text-base font-semibold">
                                    {prod.concentration.top1_pct !== null
                                        ? `${prod.concentration.top1_pct}%`
                                        : 'n/a'}
                                </dd>
                            </div>
                            <div className="rounded-md border bg-muted/25 p-3">
                                <dt className="text-xs text-muted-foreground">
                                    Top 3 concentration
                                </dt>
                                <dd className="mt-1 font-mono text-base font-semibold">
                                    {prod.concentration.top3_pct !== null
                                        ? `${prod.concentration.top3_pct}%`
                                        : 'n/a'}
                                </dd>
                            </div>
                            <div className="rounded-md border bg-muted/25 p-3">
                                <dt className="text-xs text-muted-foreground">
                                    Top 5 concentration
                                </dt>
                                <dd className="mt-1 font-mono text-base font-semibold">
                                    {prod.concentration.top5_pct !== null
                                        ? `${prod.concentration.top5_pct}%`
                                        : 'n/a'}
                                </dd>
                            </div>
                        </dl>
                    )}

                    {prod.thresholds?.methodology && (
                        <p className="rounded-md border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                            <strong className="font-semibold text-foreground">
                                Classification benchmark:{' '}
                            </strong>
                            {prod.thresholds.methodology}
                        </p>
                    )}

                    <div className="grid gap-4 lg:grid-cols-2">
                        <ProductPerformanceChart
                            products={prod.top_by_revenue ?? []}
                            currency={currency}
                        />
                        {prod.categories && prod.categories.length >= 2 && (
                            <CategoryShareChart
                                categories={prod.categories}
                                currency={currency}
                            />
                        )}
                    </div>

                    {prod.top_by_revenue && prod.top_by_revenue.length > 0 && (
                        <div
                            data-print-scroll
                            className="overflow-x-auto rounded-md border"
                        >
                            <table className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5">
                                <thead className="bg-muted/60 text-xs">
                                    <tr>
                                        <th scope="col">Product</th>
                                        <th scope="col">Category</th>
                                        <th scope="col" className="text-right">
                                            Net revenue
                                        </th>
                                        <th scope="col" className="text-right">
                                            Share
                                        </th>
                                        <th scope="col" className="text-right">
                                            Gross profit
                                        </th>
                                        <th scope="col" className="text-right">
                                            Margin
                                        </th>
                                        <th scope="col">Quadrant</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {prod.top_by_revenue.map((item) => {
                                        const qb = quadrantBadge(
                                            item.classification,
                                        );
                                        return (
                                            <tr
                                                key={`${item.id}-${item.name}`}
                                                className="border-t"
                                            >
                                                <th
                                                    scope="row"
                                                    className="font-medium"
                                                >
                                                    <div>{item.name}</div>
                                                    {item.sku && (
                                                        <span className="font-mono text-[11px] font-normal text-muted-foreground">
                                                            {item.sku}
                                                        </span>
                                                    )}
                                                </th>
                                                <td className="text-xs text-muted-foreground">
                                                    {item.category}
                                                </td>
                                                <td className="text-right whitespace-nowrap tabular-nums">
                                                    {money(
                                                        item.revenue,
                                                        currency,
                                                    )}
                                                </td>
                                                <td className="text-right font-mono text-xs tabular-nums">
                                                    {item.revenue_share_pct !==
                                                    null
                                                        ? `${item.revenue_share_pct}%`
                                                        : '—'}
                                                </td>
                                                <td className="text-right whitespace-nowrap tabular-nums">
                                                    {money(
                                                        item.gross_profit,
                                                        currency,
                                                    )}
                                                </td>
                                                <td className="text-right font-mono text-xs tabular-nums">
                                                    {item.gross_margin_pct !==
                                                    null
                                                        ? `${item.gross_margin_pct}%`
                                                        : '—'}
                                                </td>
                                                <td className="whitespace-nowrap">
                                                    <StatusBadge
                                                        label={qb.label}
                                                        tone={qb.tone}
                                                    />
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {prod.quadrants && (
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {(
                                [
                                    [
                                        'star',
                                        'Stars (High Rev · High Margin)',
                                        prod.quadrants.star,
                                    ],
                                    [
                                        'revenue_driver',
                                        'Revenue Drivers (High Rev · Lower Margin)',
                                        prod.quadrants.revenue_driver,
                                    ],
                                    [
                                        'profit_opportunity',
                                        'Profit Opportunities (High Margin · Upside)',
                                        prod.quadrants.profit_opportunity,
                                    ],
                                    [
                                        'requires_review',
                                        'Requires Review (Lower Rev & Margin)',
                                        prod.quadrants.requires_review,
                                    ],
                                ] as const
                            ).map(([key, title, list]) => (
                                <div
                                    key={key}
                                    data-print-avoid
                                    className="space-y-1.5 rounded-md border bg-background p-3 text-xs"
                                >
                                    <p className="font-semibold text-foreground">
                                        {title}
                                    </p>
                                    {list.length === 0 ? (
                                        <p className="text-muted-foreground">
                                            None in this quadrant.
                                        </p>
                                    ) : (
                                        <ul className="space-y-1 text-muted-foreground">
                                            {list.slice(0, 4).map((p) => (
                                                <li
                                                    key={`${key}-${p.id}-${p.name}`}
                                                    className="flex items-baseline justify-between gap-2"
                                                >
                                                    <span className="truncate font-medium text-foreground">
                                                        {p.name}
                                                    </span>
                                                    <span className="shrink-0 font-mono text-[11px]">
                                                        {p.gross_margin_pct !==
                                                        null
                                                            ? `${p.gross_margin_pct}%`
                                                            : money(
                                                                  p.revenue,
                                                                  currency,
                                                              )}
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </>
            )}
        </section>
    );
}

/* ============================================================================
 * SECTION 08 — MARKETING & CAMPAIGN PLAYBOOKS
 * ========================================================================== */
export function Section08MarketingStrategies({
    consultancy,
    items,
}: {
    consultancy: ConsultancyReport;
    items: Record<string, Evidence>;
}) {
    if (!consultancy.marketing_strategies.length) return null;

    return (
        <section
            id="sec-08-marketing"
            className={sectionCard}
            aria-labelledby="heading-marketing"
        >
            <SectionHeader
                number="08"
                id="heading-marketing"
                title="Marketing & Promotional Campaign Playbooks"
                subtitle="Lina's industry-adapted, gross-profit-positive experiments grounded strictly in internal sales evidence"
                icon={<Megaphone className="size-4" />}
            />

            <div className="space-y-4">
                {consultancy.marketing_strategies.map((camp) => (
                    <article
                        key={camp.id}
                        data-print-avoid
                        className="space-y-3 rounded-md border bg-background p-4 text-sm"
                    >
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-2.5">
                            <div>
                                <h3 className="text-base font-semibold">
                                    {camp.name}
                                </h3>
                                <p className="mt-0.5 text-xs text-muted-foreground">
                                    {camp.opportunity}
                                </p>
                            </div>
                            <span className="inline-flex items-center gap-1 rounded border bg-muted/40 px-2 py-0.5 font-mono text-xs">
                                <Clock className="size-3 text-primary" />
                                {camp.duration}
                            </span>
                        </div>

                        <div className="grid gap-3 text-xs md:grid-cols-2">
                            <div>
                                <p className="font-semibold text-foreground">
                                    Objective
                                </p>
                                <p className="mt-0.5 text-muted-foreground">
                                    {camp.objective}
                                </p>
                            </div>
                            <div>
                                <p className="font-semibold text-foreground">
                                    {camp.products.length > 0
                                        ? 'Target products and channels'
                                        : 'Sales channels'}
                                </p>
                                {camp.products.length > 0 && (
                                    <p className="mt-0.5 text-muted-foreground">
                                        Items · {camp.products.join(', ')}
                                    </p>
                                )}
                                <p className="mt-0.5 text-muted-foreground">
                                    <strong>Channels:</strong>{' '}
                                    {camp.channels.join(' · ')}
                                </p>
                            </div>
                        </div>

                        <p className="rounded bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
                            <strong className="text-foreground">
                                Audience hypothesis:{' '}
                            </strong>
                            {camp.audience_hypothesis}
                        </p>

                        <div className="space-y-1">
                            <p className="text-xs font-semibold text-foreground">
                                Execution steps
                            </p>
                            <ol className="list-decimal space-y-1 pl-5 text-xs text-muted-foreground">
                                {camp.steps.map((step) => (
                                    <li key={step}>{step}</li>
                                ))}
                            </ol>
                        </div>

                        <dl className="grid gap-3 border-t pt-2.5 text-xs sm:grid-cols-3">
                            <div>
                                <dt className="font-semibold text-foreground">
                                    Budget &amp; resources
                                </dt>
                                <dd className="mt-0.5 text-muted-foreground">
                                    {camp.budget} ({camp.resources})
                                </dd>
                            </div>
                            <div>
                                <dt className="font-semibold text-foreground">
                                    KPIs &amp; review
                                </dt>
                                <dd className="mt-0.5 text-muted-foreground">
                                    {camp.kpis.join(' · ')} —{' '}
                                    {camp.review_schedule}
                                </dd>
                            </div>
                            <div>
                                <dt className="font-semibold text-foreground">
                                    Risk &amp; mitigation
                                </dt>
                                <dd className="mt-0.5 text-muted-foreground">
                                    {camp.risks} Mitigation: {camp.mitigation}
                                </dd>
                            </div>
                        </dl>

                        <EvidenceChips ids={camp.evidence_ids} items={items} />
                    </article>
                ))}
            </div>
        </section>
    );
}

/* ============================================================================
 * SECTION 09 — EVIDENCE-BASED SWOT ANALYSIS
 * ========================================================================== */
export function Section09Swot({
    consultancy,
    items,
}: {
    consultancy: ConsultancyReport;
    items: Record<string, Evidence>;
}) {
    const { swot } = consultancy;
    const quadrants = [
        {
            key: 'strengths',
            title: 'Strengths (Internal Observed)',
            accent: 'border-emerald-600/40',
            rows: swot.strengths,
        },
        {
            key: 'weaknesses',
            title: 'Weaknesses & Gaps (Internal Observed)',
            accent: 'border-amber-600/40',
            rows: swot.weaknesses,
        },
        {
            key: 'opportunities',
            title: 'Opportunities (Internally Supported)',
            accent: 'border-sky-600/40',
            rows: swot.opportunities,
        },
        {
            key: 'threats',
            title: 'Threats & Risks (Observed / Hypothetical)',
            accent: 'border-rose-600/40',
            rows: swot.threats,
        },
    ] as const;

    return (
        <section
            id="sec-09-swot"
            className={sectionCard}
            aria-labelledby="heading-swot"
        >
            <SectionHeader
                number="09"
                id="heading-swot"
                title="Evidence-Based SWOT Analysis"
                subtitle="Observed internal findings clearly separated from hypothetical operational risks"
                icon={<Layers className="size-4" />}
            />

            <div className="grid gap-3 md:grid-cols-2">
                {quadrants.map((q) => (
                    <div
                        key={q.key}
                        data-print-avoid
                        className={`space-y-2.5 rounded-md border border-t-2 bg-background p-4 ${q.accent}`}
                    >
                        <h3 className="text-sm font-semibold">{q.title}</h3>
                        {q.rows.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                                No evidence-verified entries in this quadrant.
                            </p>
                        ) : (
                            <ul className="space-y-2.5 text-xs">
                                {q.rows.map((row) => (
                                    <li key={row.point} className="space-y-1">
                                        <p className="font-medium text-foreground">
                                            {row.point}
                                        </p>
                                        <p className="text-[11px] text-muted-foreground">
                                            Basis: {row.basis}
                                        </p>
                                        <EvidenceChips
                                            ids={row.evidence_ids}
                                            items={items}
                                        />
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                ))}
            </div>
        </section>
    );
}

/* ============================================================================
 * SECTION 10 — REVENUE FORECAST & OUTLOOK
 * ========================================================================== */
export function Section10ForecastOutlook({
    consultancy,
    context,
    compact = false,
}: {
    consultancy: ConsultancyReport;
    context: ReportContext;
    compact?: boolean;
}) {
    const fc = consultancy.forecast_outlook;
    const freshness = fc.freshness;
    const periodByStart = new Map(
        (freshness?.periods ?? []).map((period) => [period.from, period]),
    );
    const freshnessStatus =
        typeof freshness?.status === 'string' && freshness.status.trim()
            ? freshness.status
            : 'unavailable';
    const { forecast, currency } = context;
    const hasRange = forecast.projection.some(
        (p) => p.lower !== null && p.upper !== null,
    );

    const chartPoints = useMemo<ForecastPoint[]>(() => {
        if (!forecast.projection.length) return [];
        const hist = (forecast.history ?? []).map((h) => ({
            week: h.from,
            actual: h.revenue,
            forecast: null,
            lower: null,
            upper: null,
        }));
        const proj = forecast.projection.map((p) => ({
            week: p.from,
            actual: null,
            forecast: p.value,
            lower: p.lower,
            upper: p.upper,
        }));
        return [...hist, ...proj];
    }, [forecast.history, forecast.projection]);

    return (
        <section
            id="sec-10-forecast"
            className={sectionCard}
            aria-labelledby="heading-forecast"
        >
            <SectionHeader
                number="10"
                id="heading-forecast"
                title="Revenue Forecast & Forward Outlook"
                subtitle="Deterministic statistical baseline with holdout error metrics and plain-English interpretation"
                icon={<BarChart3 className="size-4" />}
                badge={
                    fc.reliability_label ? (
                        <StatusBadge
                            label={fc.reliability_label}
                            tone={fc.ready ? 'info' : 'neutral'}
                        />
                    ) : undefined
                }
            />

            {fc.plain_english && (
                <p className="text-sm leading-relaxed text-foreground">
                    {fc.plain_english}
                </p>
            )}
            {fc.uncertainty_disclosure?.elevated && (
                <div
                    data-print-avoid
                    className="space-y-1.5 rounded-md border border-amber-500/45 bg-amber-500/10 p-3.5 text-xs text-foreground"
                >
                    <p className="flex items-center gap-1.5 font-semibold">
                        <AlertTriangle
                            aria-hidden="true"
                            className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                        />
                        {fc.uncertainty_disclosure.headline}
                    </p>
                    <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                        {fc.uncertainty_disclosure.points.map((point) => (
                            <li key={point}>{point}</li>
                        ))}
                    </ul>
                </div>
            )}
            {fc.structural_change?.detected && (
                <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground">
                    <p className="font-semibold">
                        Causal Structural-Change Notice (
                        {fc.structural_change.direction} shift:{' '}
                        {fc.structural_change.shift_pct}%)
                    </p>
                    <p className="mt-0.5 text-muted-foreground">
                        {fc.structural_change.note}
                    </p>
                </div>
            )}
            {!compact && fc.analytical_boundaries && (
                <dl
                    data-print-avoid
                    className="grid gap-2 rounded-md border bg-muted/20 p-3 text-[11px] sm:grid-cols-2 lg:grid-cols-4"
                >
                    <div>
                        <dt className="font-semibold text-foreground">
                            1. Confirmed actuals
                        </dt>
                        <dd className="mt-0.5 text-muted-foreground">
                            {fc.analytical_boundaries.confirmed_actuals}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-foreground">
                            2. Statistical point forecast
                        </dt>
                        <dd className="mt-0.5 text-muted-foreground">
                            {
                                fc.analytical_boundaries
                                    .statistical_point_forecast
                            }
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-foreground">
                            3. Historical error range
                        </dt>
                        <dd className="mt-0.5 text-muted-foreground">
                            {fc.analytical_boundaries.historical_error_range}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-foreground">
                            4. Conditional scenarios
                        </dt>
                        <dd className="mt-0.5 text-muted-foreground">
                            {
                                fc.analytical_boundaries
                                    .conditional_operating_scenarios
                            }
                        </dd>
                    </div>
                </dl>
            )}
            {fc.baseline_mae != null && (
                <p className="text-sm">
                    Selected model MAE {money(fc.mae, currency)}.
                    Last-observation baseline MAE{' '}
                    {money(fc.baseline_mae, currency)}. MAPE{' '}
                    {percentage(fc.mape)}.
                </p>
            )}
            {!compact && fc.training_window_comparison && (
                <div className="space-y-2 text-sm">
                    <h3 className="font-semibold">
                        Weekly training window comparison
                    </h3>
                    <p>
                        Both windows use the same{' '}
                        {fc.training_window_comparison.origins} historical
                        cutoffs and {fc.training_window_comparison.horizon}-week
                        horizon.
                    </p>
                    <table className="w-full text-left text-xs">
                        <thead>
                            <tr className="border-b">
                                <th scope="col">Model</th>
                                <th scope="col">Standard window MAE</th>
                                <th scope="col">Longer window MAE</th>
                            </tr>
                        </thead>
                        <tbody>
                            {fc.training_window_comparison.standard_scores.map(
                                (score) => (
                                    <tr className="border-b" key={score.model}>
                                        <th scope="row" className="p-1">
                                            {score.label}
                                        </th>
                                        <td>{money(score.mae, currency)}</td>
                                        <td>
                                            {money(
                                                fc.training_window_comparison?.longer_scores.find(
                                                    (item) =>
                                                        item.model ===
                                                        score.model,
                                                )?.mae,
                                                currency,
                                            )}
                                        </td>
                                    </tr>
                                ),
                            )}
                        </tbody>
                    </table>
                    <p>
                        Standard history uses up to{' '}
                        {fc.training_window_comparison.standard_weeks} eligible
                        weeks. The longer comparison uses up to{' '}
                        {fc.training_window_comparison.available_weeks}.
                    </p>
                </div>
            )}

            {freshness?.as_of && (
                <p className="rounded-md border p-3 text-xs">
                    As of {freshness.as_of}, fully upcoming projected revenue is{' '}
                    {money(freshness.upcoming_total, currency)}. Next review{' '}
                    {freshness.next_review_on ??
                        'when confirmed actuals are available'}
                    . The cutoff is{' '}
                    {evidenceDisplay(freshness.cutoff_age_days, 'days')} old.
                </p>
            )}

            {!compact && freshness && typeof freshness === 'object' && (
                <div className="space-y-2 rounded-md border bg-muted/25 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-semibold text-foreground">
                            Forecast Freshness &amp; Cutoff Discipline
                        </h3>
                        <StatusBadge
                            label={`Overall freshness · ${freshnessStatus}`}
                            tone={
                                freshnessStatus === 'fresh'
                                    ? 'success'
                                    : freshnessStatus === 'aging'
                                      ? 'warning'
                                      : freshnessStatus === 'stale'
                                        ? 'danger'
                                        : 'neutral'
                            }
                        />
                    </div>
                    <dl className="grid gap-2 sm:grid-cols-3">
                        <div>
                            <dt className="text-muted-foreground">
                                Forecast generated
                            </dt>
                            <dd className="font-mono font-semibold">
                                {evidenceDisplay(freshness.generated_at)}
                                {Number.isFinite(freshness.age_days)
                                    ? ` (${freshness.age_days} days old)`
                                    : ''}
                            </dd>
                        </div>
                        {'latest_confirmed_date' in freshness && (
                            <div>
                                <dt className="text-muted-foreground">
                                    Latest confirmed date
                                </dt>
                                <dd className="font-medium">
                                    {freshness.latest_confirmed_date ??
                                        'Unavailable'}
                                </dd>
                            </div>
                        )}
                        {freshness.latest_sales_date && (
                            <div>
                                <dt className="text-muted-foreground">
                                    Latest sales in this dataset
                                </dt>
                                <dd className="font-mono font-semibold">
                                    {freshness.latest_sales_date}
                                    {Number.isFinite(freshness.dataset_age_days)
                                        ? ` (${freshness.dataset_age_days} calendar days old)`
                                        : ''}
                                </dd>
                            </div>
                        )}
                        <div>
                            <dt className="text-muted-foreground">
                                Cutoff date
                            </dt>
                            <dd className="font-mono font-semibold">
                                {evidenceDisplay(freshness.cutoff)}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-muted-foreground">
                                Cutoff lag within the dataset
                            </dt>
                            <dd className="font-mono font-semibold">
                                {Number.isFinite(freshness.cutoff_lag_days)
                                    ? `${freshness.cutoff_lag_days} days${Number.isFinite(freshness.expected_lag_days) ? ` (expected ≤ ${freshness.expected_lag_days})` : ''}`
                                    : 'Unavailable'}
                            </dd>
                        </div>
                    </dl>
                    {typeof freshness.note === 'string' && freshness.note && (
                        <p className="text-muted-foreground">
                            {freshness.note}
                        </p>
                    )}
                    {typeof freshness.refresh_recommendation === 'string' &&
                        freshness.refresh_recommendation && (
                            <p className="text-muted-foreground">
                                <strong className="text-foreground">
                                    Refresh guidance:{' '}
                                </strong>
                                {freshness.refresh_recommendation}
                            </p>
                        )}
                    <p className="text-[11px] text-muted-foreground">
                        Holdout errors describe past model performance. Read
                        them alongside the age of the underlying sales before
                        using the projections.
                    </p>
                </div>
            )}

            {!compact && fc.ready && forecast.projection.length > 0 && (
                <>
                    <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                        <div className="rounded-md border bg-muted/25 p-3">
                            <dt className="text-xs text-muted-foreground">
                                Saved horizon total ({fc.horizon_count}{' '}
                                {fc.horizon_unit})
                            </dt>
                            <dd className="mt-1 font-mono text-base font-semibold">
                                {money(fc.horizon_total ?? null, currency)}
                            </dd>
                        </div>
                        <div className="rounded-md border bg-muted/25 p-3">
                            <dt className="text-xs text-muted-foreground">
                                Holdout MAE
                            </dt>
                            <dd className="mt-1 font-mono text-base font-semibold">
                                {money(fc.mae ?? forecast.mae, currency)}
                            </dd>
                        </div>
                        <div className="rounded-md border bg-muted/25 p-3">
                            <dt className="text-xs text-muted-foreground">
                                Holdout RMSE
                            </dt>
                            <dd className="mt-1 font-mono text-base font-semibold">
                                {money(fc.rmse ?? forecast.rmse, currency)}
                            </dd>
                        </div>
                        <div className="rounded-md border bg-muted/25 p-3">
                            <dt className="text-xs text-muted-foreground">
                                Holdout MAPE
                            </dt>
                            <dd className="mt-1 font-mono text-base font-semibold">
                                {fc.mape !== null && fc.mape !== undefined
                                    ? `${fc.mape}%`
                                    : 'Unavailable'}
                            </dd>
                        </div>
                    </dl>

                    {chartPoints.length > 0 && (
                        <div
                            className="rounded-md border bg-background p-3.5"
                            data-print-avoid
                        >
                            <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                                Historical Actuals vs. Statistical Projection (
                                {forecast.model})
                            </p>
                            <ForecastChart
                                points={chartPoints}
                                currency={currency}
                                hasRange={hasRange}
                                recorded={forecast.basis === 'recorded'}
                            />
                        </div>
                    )}

                    <div
                        data-print-scroll
                        className="overflow-x-auto rounded-md border"
                    >
                        <table className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5">
                            <thead className="bg-muted/60 text-xs">
                                <tr>
                                    <th scope="col">Projected period</th>
                                    {periodByStart.size > 0 && (
                                        <th scope="col">
                                            Calendar status and review
                                        </th>
                                    )}
                                    <th scope="col" className="text-right">
                                        Projected net revenue
                                    </th>
                                    {hasRange && (
                                        <th scope="col" className="text-right">
                                            Historical error range
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {forecast.projection.map((row) => (
                                    <tr key={row.from} className="border-t">
                                        <th scope="row" className="font-medium">
                                            {row.from} to {row.to}
                                        </th>
                                        {periodByStart.size > 0 && (
                                            <td>
                                                {periodByStart
                                                    .get(row.from)
                                                    ?.status.replaceAll(
                                                        '_',
                                                        ' ',
                                                    ) ?? 'Unavailable'}
                                                {periodByStart.get(row.from)
                                                    ?.review_on && (
                                                    <>
                                                        {' '}
                                                        ·{' '}
                                                        {
                                                            periodByStart.get(
                                                                row.from,
                                                            )?.review_on
                                                        }
                                                    </>
                                                )}
                                                {periodByStart.get(row.from)
                                                    ?.actual != null && (
                                                    <>
                                                        {' '}
                                                        · Actual{' '}
                                                        {money(
                                                            periodByStart.get(
                                                                row.from,
                                                            )?.actual,
                                                            currency,
                                                        )}
                                                    </>
                                                )}
                                            </td>
                                        )}
                                        <td className="text-right whitespace-nowrap tabular-nums">
                                            {money(row.value, currency)}
                                        </td>
                                        {hasRange && (
                                            <td className="text-right whitespace-nowrap tabular-nums">
                                                {money(row.lower, currency)} to{' '}
                                                {money(row.upper, currency)}
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {fc.implications && (
                <p className="text-xs text-muted-foreground">
                    <strong className="text-foreground">
                        Planning guidance:{' '}
                    </strong>
                    {fc.implications}
                </p>
            )}
            {!compact && fc.limitations && fc.limitations.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                    {fc.limitations.map((lim) => (
                        <li key={lim}>{lim}</li>
                    ))}
                </ul>
            )}
        </section>
    );
}

/* ============================================================================
 * SECTION 11 — SCENARIO PLANNING & BREAK-EVEN CALCULATOR
 * ========================================================================== */
export function Section11Scenarios({
    consultancy,
    currency,
}: {
    consultancy: ConsultancyReport;
    currency: string;
}) {
    return (
        <section
            id="sec-11-scenarios"
            className={sectionCard}
            aria-labelledby="heading-scenarios"
        >
            <SectionHeader
                number="11"
                id="heading-scenarios"
                title="Scenario Planning & Promotional Break-Even Calculator"
                subtitle="Deterministic planning models comparing Conservative, Baseline, and Growth assumptions"
                icon={<SlidersHorizontal className="size-4" />}
            />
            <ReportScenarioPlanner
                scenarios={consultancy.scenarios}
                currency={currency}
            />
        </section>
    );
}

/* ============================================================================
 * SECTION 12 — QUALITATIVE RISK REGISTER
 * ========================================================================== */
export function Section12RiskRegister({
    consultancy,
}: {
    consultancy: ConsultancyReport;
}) {
    if (!consultancy.risk_register.length) return null;

    return (
        <section
            id="sec-12-risks"
            className={sectionCard}
            aria-labelledby="heading-risks"
        >
            <SectionHeader
                number="12"
                id="heading-risks"
                title="Qualitative Risk Register"
                subtitle="Identified operational, financial, and reporting risks with owners, mitigation, and early-warning signals"
                icon={<ShieldAlert className="size-4" />}
            />

            <div
                data-print-scroll
                className="overflow-x-auto rounded-md border"
            >
                <table
                    data-print-risk-table
                    className="w-full text-left text-xs [&_td]:p-2.5 [&_th]:p-2.5"
                >
                    <thead className="bg-muted/60">
                        <tr>
                            <th scope="col">Risk &amp; basis</th>
                            <th scope="col">Severity / Likelihood</th>
                            <th scope="col">Business impact</th>
                            <th scope="col">Mitigation &amp; early warning</th>
                            <th scope="col">Owner &amp; cadence</th>
                        </tr>
                    </thead>
                    <tbody>
                        {consultancy.risk_register.map((risk) => (
                            <tr key={risk.title} className="border-t align-top">
                                <th
                                    scope="row"
                                    className="min-w-44 font-medium"
                                >
                                    <div className="text-sm text-foreground">
                                        {risk.title}
                                    </div>
                                    <div className="mt-0.5 text-[11px] font-normal text-muted-foreground">
                                        {risk.category} · {risk.basis}
                                    </div>
                                </th>
                                <td className="space-y-1 whitespace-nowrap">
                                    <div>
                                        <StatusBadge
                                            label={risk.severity}
                                            tone={severityTone(risk.severity)}
                                        />
                                    </div>
                                    <div className="text-[11px] text-muted-foreground">
                                        {risk.likelihood}
                                    </div>
                                </td>
                                <td className="max-w-xs text-muted-foreground">
                                    {risk.impact}
                                </td>
                                <td className="max-w-xs space-y-1 text-muted-foreground">
                                    <p>{risk.mitigation}</p>
                                    <p className="text-[11px]">
                                        <strong className="text-foreground">
                                            Warning:{' '}
                                        </strong>
                                        {risk.early_warning}
                                    </p>
                                </td>
                                <td className="whitespace-nowrap text-muted-foreground">
                                    <div className="font-medium text-foreground">
                                        {risk.owner}
                                    </div>
                                    <div>{risk.review_frequency}</div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

/* ============================================================================
 * SECTION 13 — DETAILED STRATEGIC RECOMMENDATIONS (21 FIELDS)
 * ========================================================================== */
function RecommendationCard({
    rec,
    index,
    items,
    defaultExpanded,
    screenVisible,
}: {
    rec: DetailedRecommendation;
    index: number;
    items: Record<string, Evidence>;
    defaultExpanded: boolean;
    screenVisible: boolean;
}) {
    const [expanded, setExpanded] = useState(defaultExpanded);

    return (
        <li
            id={`rec-${rec.id}`}
            data-print-action
            className={cn(
                'scroll-mt-20 space-y-3 rounded-md border bg-background p-4 md:p-5',
                !screenVisible && 'hidden print:list-item',
            )}
        >
            <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3">
                <div className="flex items-start gap-2.5">
                    <span
                        aria-hidden="true"
                        className="grid size-6 shrink-0 place-items-center rounded bg-primary font-mono text-xs font-semibold text-primary-foreground"
                    >
                        {index + 1}
                    </span>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] text-muted-foreground uppercase">
                                {rec.category}
                            </span>
                        </div>
                        <h3 className="text-base font-semibold">{rec.title}</h3>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            {rec.opportunity}
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                        label={`${rec.priority} priority`}
                        tone={priorityTone(rec.priority)}
                    />
                    <StatusBadge
                        label={rec.readiness}
                        tone={readinessTone(rec.readiness)}
                    />
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="inline-flex items-center gap-1">
                        <UserCheck className="size-3.5 text-primary" />
                        <strong className="text-foreground">Owner:</strong>{' '}
                        {rec.owner}
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5 text-primary" />
                        <strong className="text-foreground">
                            Duration:
                        </strong>{' '}
                        {rec.duration}
                    </span>
                    <span>
                        <strong className="text-foreground">Budget:</strong>{' '}
                        {rec.budget}
                    </span>
                </div>
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-print-hidden
                    onClick={() => setExpanded((prev) => !prev)}
                    className="h-7 px-2 text-xs"
                >
                    {expanded ? (
                        <>
                            Compact view <ChevronUp className="ml-1 size-3.5" />
                        </>
                    ) : (
                        <>
                            Full playbook{' '}
                            <ChevronDown className="ml-1 size-3.5" />
                        </>
                    )}
                </Button>
            </div>

            <p className="text-sm text-foreground">
                <strong className="font-semibold">Objective: </strong>
                {ensurePeriod(rec.objective)}{' '}
                <span className="text-muted-foreground">
                    {rec.why_it_matters}
                </span>
            </p>

            <EvidenceChips ids={rec.evidence_ids} items={items} />

            <div className="space-y-1.5">
                <p className="text-xs font-semibold text-foreground uppercase">
                    Implementation Steps
                </p>
                <ol className="list-decimal space-y-1 pl-5 text-sm">
                    {rec.steps.map((step) => (
                        <li key={step}>{step}</li>
                    ))}
                </ol>
            </div>

            {/* Detailed consultancy fields — always visible in print, toggleable on screen */}
            <div
                className={
                    expanded
                        ? 'space-y-3 border-t pt-3'
                        : 'hidden space-y-3 border-t pt-3 print:block'
                }
            >
                <dl className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                    <div>
                        <dt className="font-semibold text-foreground">
                            Measurable objectives (KPIs)
                        </dt>
                        <dd className="mt-1 space-y-0.5 text-muted-foreground">
                            {rec.measurable_objectives.map((m) => (
                                <div key={m}>• {m}</div>
                            ))}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-foreground">
                            Potential business benefits
                        </dt>
                        <dd className="mt-1 text-muted-foreground">
                            {rec.potential_benefits}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-foreground">
                            Resources &amp; dependencies
                        </dt>
                        <dd className="mt-1 text-muted-foreground">
                            {rec.resources} <strong>Dependencies:</strong>{' '}
                            {rec.dependencies}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-foreground">
                            Risks &amp; mitigation
                        </dt>
                        <dd className="mt-1 text-muted-foreground">
                            {rec.risks} <strong>Mitigation:</strong>{' '}
                            {rec.risk_mitigation}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-foreground">
                            Review schedule
                        </dt>
                        <dd className="mt-1 text-muted-foreground">
                            {rec.review_schedule}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-semibold text-foreground">
                            Data limitations
                        </dt>
                        <dd className="mt-1 text-muted-foreground">
                            {rec.data_limitations}
                        </dd>
                    </div>
                </dl>

                <div className="rounded-md border-l-4 border-primary bg-muted/30 px-3.5 py-2.5 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-foreground">
                        <Compass
                            aria-hidden="true"
                            className="size-3.5 text-primary"
                        />
                        Decision rule
                    </p>
                    <p className="mt-0.5 text-muted-foreground">
                        {rec.decision_rule}
                    </p>
                </div>
            </div>
        </li>
    );
}

export function Section13Recommendations({
    consultancy,
    items,
    expandAllDefault = false,
}: {
    consultancy: ConsultancyReport;
    items: Record<string, Evidence>;
    expandAllDefault?: boolean;
}) {
    const [categoryFilter, setCategoryFilter] = useState<string>('All');
    const categories = useMemo(() => {
        const set = new Set(consultancy.recommendations.map((r) => r.category));
        return ['All', ...Array.from(set)];
    }, [consultancy.recommendations]);

    return (
        <section
            id="sec-13-recommendations"
            className={sectionCard}
            aria-labelledby="heading-recs"
        >
            <SectionHeader
                number="13"
                id="heading-recs"
                title="Prioritized Strategic Recommendations"
                subtitle="Comprehensive 21-field execution playbooks tied directly to verified evidence and decision rules"
                icon={<Target className="size-4" />}
                badge={
                    <span className="font-mono text-xs text-muted-foreground">
                        {consultancy.recommendations.length} recommendations
                    </span>
                }
            />

            {categories.length > 2 && (
                <div
                    data-print-hidden
                    className="flex flex-wrap gap-1.5"
                    role="tablist"
                    aria-label="Filter recommendations by category"
                >
                    {categories.map((cat) => (
                        <button
                            key={cat}
                            type="button"
                            role="tab"
                            aria-selected={categoryFilter === cat}
                            onClick={() => setCategoryFilter(cat)}
                            className={
                                categoryFilter === cat
                                    ? 'rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground'
                                    : 'rounded-md border bg-muted/30 px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground'
                            }
                        >
                            {cat}
                        </button>
                    ))}
                </div>
            )}

            {consultancy.recommendations.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                    No recommendations passed review.
                </p>
            ) : (
                <ol className="space-y-4">
                    {consultancy.recommendations.map((rec, idx) => (
                        <RecommendationCard
                            key={rec.id}
                            rec={rec}
                            index={idx}
                            items={items}
                            defaultExpanded={expandAllDefault || idx < 2}
                            screenVisible={
                                categoryFilter === 'All' ||
                                rec.category === categoryFilter
                            }
                        />
                    ))}
                </ol>
            )}
        </section>
    );
}

/* ============================================================================
 * SECTION 14 — 30-60-90 DAY IMPLEMENTATION ROADMAP
 * ========================================================================== */
export function Section14Roadmap({
    consultancy,
}: {
    consultancy: ConsultancyReport;
}) {
    if (!consultancy.roadmap_30_60_90.length) return null;

    return (
        <section
            id="sec-14-roadmap"
            className={sectionCard}
            aria-labelledby="heading-roadmap"
        >
            <SectionHeader
                number="14"
                id="heading-roadmap"
                title="30-60-90 Day Implementation Roadmap"
                subtitle="Sequenced execution phases linking approved recommendations to owners, dependencies, and checkpoints"
                icon={<CalendarClock className="size-4" />}
            />

            <div className="space-y-4">
                {consultancy.roadmap_30_60_90.map((phase) => (
                    <div
                        key={phase.phase}
                        data-print-roadmap-phase
                        className="space-y-2.5 rounded-md border bg-muted/15 p-4"
                    >
                        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-2">
                            <h3 className="text-sm font-bold text-primary">
                                {phase.phase} — {phase.theme}
                            </h3>
                            <span className="font-mono text-xs text-muted-foreground">
                                {phase.actions.length}{' '}
                                {phase.actions.length === 1
                                    ? 'initiative'
                                    : 'initiatives'}
                            </span>
                        </div>
                        {phase.actions.length === 0 && (
                            <p className="text-xs text-muted-foreground">
                                {phase.phase_note ??
                                    'No additional initiatives justified for this phase based on current dataset evidence.'}
                            </p>
                        )}
                        <div
                            data-print-roadmap-actions
                            className="grid gap-3 md:grid-cols-2"
                        >
                            {phase.actions.map((act) => (
                                <div
                                    key={`${phase.phase}-${act.title}`}
                                    data-print-avoid
                                    className="space-y-1.5 rounded-md border bg-card p-3 text-xs"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <a
                                            href={`#rec-${act.recommendation_id}`}
                                            className="text-sm font-semibold underline-offset-4 hover:underline"
                                        >
                                            {act.title}
                                        </a>
                                        <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
                                            {act.start} → {act.target}
                                        </span>
                                    </div>
                                    <p className="text-muted-foreground">
                                        {act.objective}
                                    </p>
                                    {act.justification && (
                                        <p className="text-[11px] text-muted-foreground">
                                            <strong className="text-foreground">
                                                Why now:
                                            </strong>{' '}
                                            {act.justification}
                                        </p>
                                    )}
                                    <ul className="list-disc space-y-0.5 pl-4 text-muted-foreground">
                                        {act.tasks.map((task) => (
                                            <li key={task}>{task}</li>
                                        ))}
                                    </ul>
                                    <div className="space-y-0.5 border-t pt-1.5 text-[11px] text-muted-foreground">
                                        <div>
                                            <strong className="text-foreground">
                                                Owner:
                                            </strong>{' '}
                                            {act.owner} ·{' '}
                                            <strong className="text-foreground">
                                                Success:
                                            </strong>{' '}
                                            {act.success_criteria}
                                        </div>
                                        {act.decision_criterion && (
                                            <div>
                                                <strong className="text-foreground">
                                                    Decision rule:
                                                </strong>{' '}
                                                {act.decision_criterion}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </section>
    );
}

/* ============================================================================
 * SECTION 15 — KPI MONITORING FRAMEWORK
 * ========================================================================== */
export function Section15KpiFramework({
    consultancy,
}: {
    consultancy: ConsultancyReport;
}) {
    const kpis = Array.isArray(consultancy.kpi_framework)
        ? consultancy.kpi_framework
        : [];

    if (!kpis.length) return null;

    return (
        <section
            id="sec-15-kpis"
            className={sectionCard}
            aria-labelledby="heading-kpis"
        >
            <SectionHeader
                number="15"
                id="heading-kpis"
                title="KPI Monitoring Framework"
                subtitle="Measured historical baselines explicitly separated from owner-defined targets"
                icon={<Target className="size-4" />}
            />

            <div
                data-print-scroll
                className="overflow-x-auto rounded-md border"
            >
                <table
                    data-kpi-table
                    className="w-full text-left text-xs [&_td]:p-2.5 [&_th]:p-2.5"
                >
                    <thead className="bg-muted/60">
                        <tr>
                            <th scope="col">KPI &amp; formula</th>
                            <th scope="col">Baseline &amp; target</th>
                            <th scope="col">Review &amp; evidence</th>
                        </tr>
                    </thead>
                    <tbody>
                        {kpis.map((kpi) => (
                            <tr key={kpi.name} className="border-t align-top">
                                <th
                                    scope="row"
                                    className="min-w-44 font-medium"
                                >
                                    <div className="text-sm text-foreground">
                                        {kpi.name}
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        {kpi.recommendation_id ===
                                        'company_baseline'
                                            ? 'Company-wide financial baseline'
                                            : (consultancy.recommendations.find(
                                                  (recommendation) =>
                                                      recommendation.id ===
                                                      kpi.recommendation_id,
                                              )?.title ??
                                              'Company-wide baseline')}
                                    </p>
                                    <p className="mt-0.5 font-normal text-muted-foreground">
                                        {kpi.definition}
                                    </p>
                                    <p className="mt-1 font-mono text-[11px] font-normal text-muted-foreground">
                                        {kpi.formula}
                                    </p>
                                </th>
                                <td className="min-w-36 space-y-1 text-muted-foreground">
                                    <div>
                                        <span className="font-medium text-foreground">
                                            Measured baseline
                                        </span>{' '}
                                        {kpi.baseline} ({kpi.baseline_period})
                                    </div>
                                    <div>
                                        <span className="font-medium text-foreground">
                                            Proposed target
                                        </span>{' '}
                                        {kpi.proposed_target}
                                    </div>
                                </td>
                                <td className="min-w-48 space-y-1 text-muted-foreground">
                                    <div className="font-medium text-foreground">
                                        {kpi.owner} · {kpi.frequency} ·{' '}
                                        {kpi.review_date}
                                    </div>
                                    <div>{kpi.required_data}</div>
                                    <div>{kpi.limitations}</div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

/* ============================================================================
 * SECTION 16 — BUDGET & RESOURCE PLANNING
 * ========================================================================== */
export function Section16BudgetPlanning({
    consultancy,
}: {
    consultancy: ConsultancyReport;
}) {
    const bp = consultancy.budget_planning;

    return (
        <section
            id="sec-16-budget"
            className={sectionCard}
            aria-labelledby="heading-budget"
        >
            <SectionHeader
                number="16"
                id="heading-budget"
                title="Budget & Resource Planning"
                subtitle="Owner-controlled resource guidance without fabricated cash budgets"
                icon={<Wallet className="size-4" />}
            />

            <p className="rounded-md border bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
                <strong className="font-semibold text-foreground">
                    Cash &amp; approval boundary:{' '}
                </strong>
                {bp.disclaimer}
            </p>
            <p className="text-xs text-muted-foreground">
                <strong className="font-semibold text-foreground">
                    Break-even benchmark:{' '}
                </strong>
                {bp.break_even_formula}
            </p>

            {bp.initiatives.length > 0 && (
                <div
                    data-print-scroll
                    className="overflow-x-auto rounded-md border"
                >
                    <table className="w-full text-left text-xs [&_td]:p-2.5 [&_th]:p-2.5">
                        <thead className="bg-muted/60">
                            <tr>
                                <th scope="col">Initiative</th>
                                <th scope="col">Owner</th>
                                <th scope="col">Resources</th>
                                <th scope="col">Budget guidance</th>
                                <th scope="col">Approval</th>
                            </tr>
                        </thead>
                        <tbody>
                            {bp.initiatives.map((row) => (
                                <tr
                                    key={row.recommendation_id + row.initiative}
                                    className="border-t align-top"
                                >
                                    <th scope="row" className="font-medium">
                                        {row.initiative}
                                    </th>
                                    <td className="whitespace-nowrap text-muted-foreground">
                                        {row.employee_involvement}
                                    </td>
                                    <td className="text-muted-foreground">
                                        {row.resources}
                                    </td>
                                    <td className="text-muted-foreground">
                                        {row.budget_guidance}
                                    </td>
                                    <td className="text-muted-foreground">
                                        {row.approval_requirement}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

/* ============================================================================
 * SECTION 17 — MANAGEMENT DECISION FRAMEWORK
 * ========================================================================== */
export function Section17DecisionFramework({
    consultancy,
}: {
    consultancy: ConsultancyReport;
}) {
    if (!consultancy.decision_framework.length) return null;

    return (
        <section
            id="sec-17-decisions"
            className={sectionCard}
            aria-labelledby="heading-decisions"
        >
            <SectionHeader
                number="17"
                id="heading-decisions"
                title="Management Decision Framework"
                subtitle="Clear If / Then operating rules for scaling, pausing, or recalibrating initiatives"
                icon={<Compass className="size-4" />}
            />

            <div className="grid gap-3 md:grid-cols-2">
                {consultancy.decision_framework.map((rule) => (
                    <div
                        key={rule.trigger}
                        data-print-avoid
                        className="space-y-1.5 rounded-md border bg-background p-3.5 text-xs"
                    >
                        <p className="font-semibold text-foreground">
                            IF: {rule.trigger}
                        </p>
                        <p className="text-muted-foreground">
                            <strong className="text-primary">THEN: </strong>
                            {rule.action}
                        </p>
                        <p className="font-mono text-[11px] text-muted-foreground">
                            Basis: {rule.basis}
                        </p>
                    </div>
                ))}
            </div>
        </section>
    );
}

/* ============================================================================
 * SECTION 18 — AI TEAM INTELLIGENCE SUMMARY
 * ========================================================================== */
export function Section18TeamSummary({
    consultancy,
}: {
    consultancy: ConsultancyReport;
}) {
    if (!consultancy.team_summary.length) return null;

    return (
        <section
            id="sec-18-team"
            className={sectionCard}
            aria-labelledby="heading-team"
        >
            <SectionHeader
                number="18"
                id="heading-team"
                title="BIZMIND AI Workforce Intelligence Summary"
                subtitle="Structured analytical contributions and scope boundaries from each specialist subagent"
                icon={<Users className="size-4" />}
            />

            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {consultancy.team_summary.map((agent) => (
                    <article
                        key={agent.code}
                        data-print-avoid
                        className="flex flex-col justify-between gap-2.5 rounded-md border bg-background p-3.5 text-xs"
                    >
                        <div className="space-y-2">
                            <div className="flex items-center gap-3">
                                <div className="shrink-0 overflow-hidden rounded border bg-muted/40 p-1">
                                    <PixelAgentPortrait
                                        role={agent.code as RoleCode}
                                        variant="portrait"
                                        scale={3}
                                        animated={false}
                                        alt={`${agent.name} — ${agent.role}`}
                                    />
                                </div>
                                <div>
                                    <h3 className="text-sm font-semibold">
                                        {agent.name}
                                    </h3>
                                    <p className="text-[11px] text-muted-foreground">
                                        {agent.role}
                                    </p>
                                </div>
                            </div>
                            <p className="text-muted-foreground">
                                <strong className="text-foreground">
                                    Scope:{' '}
                                </strong>
                                {agent.responsibilities}
                            </p>
                            <p className="text-foreground">
                                {agent.key_findings}
                            </p>
                        </div>
                        <p className="border-t pt-2 text-[11px] text-muted-foreground">
                            <strong className="text-foreground">
                                Boundary:{' '}
                            </strong>
                            {agent.limitations}
                        </p>
                    </article>
                ))}
            </div>
        </section>
    );
}

/* ============================================================================
 * SECTION 19 — EXECUTIVE CONCLUSION
 * ========================================================================== */
export function Section19ExecutiveConclusion({
    consultancy,
}: {
    consultancy: ConsultancyReport;
}) {
    const concl = consultancy.executive_conclusion;

    return (
        <section
            id="sec-19-conclusion"
            className={sectionCard}
            aria-labelledby="heading-conclusion"
        >
            <SectionHeader
                number="19"
                id="heading-conclusion"
                title="Executive Conclusion & Next Review Cycle"
                subtitle="Dev's synthesized closing roadmap for the next 30 to 90 days"
                icon={<FileCheck2 className="size-4" />}
            />

            <p className="rounded-md border-l-4 border-primary bg-muted/30 px-4 py-3 text-sm leading-relaxed font-medium">
                {concl.overall_direction}
            </p>

            <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2 rounded-md border bg-background p-4 text-sm">
                    <h3 className="font-semibold">What to Do Next</h3>
                    <ol className="list-decimal space-y-1.5 pl-5 text-xs text-muted-foreground">
                        {concl.what_to_do_next.map((step) => (
                            <li key={step}>{step}</li>
                        ))}
                    </ol>
                </div>
                <div className="space-y-2 rounded-md border bg-background p-4 text-xs text-muted-foreground">
                    <h3 className="text-sm font-semibold text-foreground">
                        Medium-Term Focus &amp; Governance
                    </h3>
                    <p>
                        <strong className="text-foreground">
                            60–90 Day Focus:{' '}
                        </strong>
                        {concl.medium_term_objectives}
                    </p>
                    <p>
                        <strong className="text-foreground">
                            Key Risks to Monitor:{' '}
                        </strong>
                        {concl.key_risks_to_monitor}
                    </p>
                    <p>
                        <strong className="text-foreground">
                            Next Review:{' '}
                        </strong>
                        {concl.next_review_period}
                    </p>
                </div>
            </div>

            <div className="space-y-1.5 rounded-md border bg-muted/20 p-3.5 text-xs">
                <h3 className="font-semibold text-foreground">
                    Additional Information That Will Strengthen Future Reports
                </h3>
                <ul className="grid gap-1 text-muted-foreground sm:grid-cols-2">
                    {concl.additional_data_needed.map((item) => (
                        <li key={item} className="flex items-start gap-1.5">
                            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
                            <span>{item}</span>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}

/* ============================================================================
 * SECTION 20 — APPENDICES, SOURCE EVIDENCE & VALIDATION AUDIT
 * ========================================================================== */
export function Section20Appendices({
    consultancy,
    plan,
    workflow,
    context,
}: {
    consultancy: ConsultancyReport;
    plan: Plan;
    workflow: WorkflowSummary;
    context: ReportContext;
}) {
    const items = plan.evidence?.items ?? {};
    const review = plan.review ?? { accepted: [], rejected: [] };
    const validation = consultancy.validation;

    return (
        <section
            id="sec-20-appendices"
            className={sectionCard}
            aria-labelledby="heading-appendices"
        >
            <SectionHeader
                number="20"
                id="heading-appendices"
                title="Appendices: Source Evidence Ledger & Validation Audit"
                subtitle="Complete traceable deterministic figures, source CSV imports, cross-agent review, and automated quality audit"
                icon={<ShieldCheck className="size-4" />}
                badge={
                    validation ? (
                        <StatusBadge
                            label={`Validation Passed (${validation.checks_run} checks)`}
                            tone="success"
                        />
                    ) : undefined
                }
            />

            <dl
                data-print-evidence-ledger
                className="divide-y rounded-md border px-3"
            >
                {Object.entries(items).map(([id, item]) => (
                    <div
                        key={id}
                        id={`evidence-${id}`}
                        className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-xs"
                    >
                        <dt className="font-medium text-foreground">
                            {typeof item?.label === 'string' ? item.label : id}
                            <span className="ml-2 font-mono text-[10px] font-normal text-muted-foreground">
                                [{id}]
                            </span>
                            {typeof item?.period === 'string' &&
                                item.period && (
                                    <span className="ml-2 font-normal text-muted-foreground">
                                        · {item.period}
                                    </span>
                                )}
                        </dt>
                        <dd className="font-mono font-semibold tabular-nums">
                            {evidenceValue(item)}
                        </dd>
                    </div>
                ))}
            </dl>

            <div
                data-print-evidence-audit
                className="grid gap-4 md:grid-cols-2"
            >
                {(context.sources ?? []).length > 0 && (
                    <div className="space-y-1.5 rounded-md border bg-background p-3.5 text-xs">
                        <h3 className="font-semibold text-foreground">
                            Source Imports in Analytics Snapshot
                        </h3>
                        <ul className="space-y-1">
                            {(context.sources ?? []).map((source) => (
                                <li key={source.url} className="break-words">
                                    <Link
                                        className="underline underline-offset-4"
                                        href={source.url}
                                    >
                                        {source.name}
                                    </Link>
                                    <span className="text-muted-foreground">
                                        {' '}
                                        · {source.system} · Rev{' '}
                                        {source.revision}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                <div className="space-y-1.5 rounded-md border bg-background p-3.5 text-xs">
                    <h3 className="font-semibold text-foreground">
                        Cross-Agent Review &amp; Deterministic Audit
                    </h3>
                    <p className="text-muted-foreground">
                        {review.accepted.length} findings accepted after{' '}
                        {workflow.review_round} review round(s).
                        {review.rejected.length > 0 &&
                            ` ${review.rejected.length} excluded or refined.`}
                    </p>
                    {validation && (
                        <>
                            <p className="text-muted-foreground">
                                Deterministic auditor verified:{' '}
                                {(validation.checks ?? [])
                                    .map((c) => c.replaceAll('_', ' '))
                                    .join(', ')}
                                .
                            </p>
                            {validation.recommendation_coverage && (
                                <p className="text-muted-foreground">
                                    Recommendation coverage:{' '}
                                    {
                                        validation.recommendation_coverage
                                            .roadmap_covered
                                    }
                                    /
                                    {
                                        validation.recommendation_coverage
                                            .recommendations
                                    }{' '}
                                    linked to roadmap actions and{' '}
                                    {
                                        validation.recommendation_coverage
                                            .kpi_covered
                                    }
                                    /
                                    {
                                        validation.recommendation_coverage
                                            .recommendations
                                    }{' '}
                                    to KPIs
                                    {validation.recommendation_coverage
                                        .roadmap_gaps_closed +
                                        validation.recommendation_coverage
                                            .kpi_gaps_closed >
                                        0 &&
                                        ` (${validation.recommendation_coverage.roadmap_gaps_closed} roadmap and ${validation.recommendation_coverage.kpi_gaps_closed} KPI gaps closed during validation)`}
                                    .
                                </p>
                            )}
                            {(validation.adjustments ?? []).length > 0 && (
                                <ul className="list-disc pl-4 text-[11px] text-muted-foreground">
                                    {(validation.adjustments ?? []).map(
                                        (adj) => (
                                            <li key={adj}>{adj}</li>
                                        ),
                                    )}
                                </ul>
                            )}
                            {(validation.review_warnings ?? []).length > 0 && (
                                <div>
                                    <p className="text-xs font-medium">
                                        Items for management review
                                    </p>
                                    <ul className="list-disc pl-4 text-[11px] text-muted-foreground">
                                        {validation.review_warnings?.map(
                                            (warning) => (
                                                <li key={warning}>{warning}</li>
                                            ),
                                        )}
                                    </ul>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </section>
    );
}

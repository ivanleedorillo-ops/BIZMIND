import { Link } from '@inertiajs/react';
import {
    CheckCircle2,
    Clock,
    Compass,
    Printer,
    ShieldCheck,
    UserCheck,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import DataPage from '@/components/businesses/data-page';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { exactDecimal, money } from '@/lib/sales-display';
import { workflowTime } from '@/lib/workflow-display';
import type { WorkflowBusiness, WorkflowSummary } from '@/lib/workflow-display';
import './report-print.css';

type Evidence = {
    label: string;
    value: string | number | null;
    unit: string;
    period: string | null;
};
type Plan = {
    summary: string;
    readiness?: { title: string; checks: string[] };
    actions: {
        id?: string;
        owner?: string;
        stage?: string;
        decision?: string;
        action: string;
        objective: string;
        priority: string;
        effort: string;
        timeline: string;
        steps: string[];
        kpi: string;
        risk: string;
        assumption?: string;
        hypothesis?: string;
        evidence_ids: string[];
    }[];
    evidence: {
        items: Record<string, Evidence>;
        quality: {
            confirmed_days: number;
            recorded_days?: number;
            recorded_pct?: number;
            confirmed_pct?: number;
            coverage_status?: string;
            dataset_type?: string;
            days: number;
            source_count: number;
            costed_lines: number;
            sale_lines: number;
        };
    };
    review: {
        accepted: string[];
        rejected: string[];
        unresolved_roles: string[];
    };
};

type ReportContext = {
    currency: string;
    timezone: string;
    from: string;
    to: string;
    sales: {
        revenue: string | null;
        transactions: number | null;
        average: string | null;
        grossProfit: string | null;
        grossMargin: string | null;
        growth: string | null;
        provisionalGrowth?: string | null;
        growthStatus?: string | null;
    };
    products: {
        id: number;
        name: string;
        revenue: string | null;
        quantity: string | null;
    }[];
    sources: { name: string; system: string; revision: number; url: string }[];
    forecast: {
        cutoff: string;
        model: string | null;
        eligibleWeeks: number;
        requiredWeeks: number;
        projection: {
            from: string;
            to: string;
            value: string;
            lower: string | null;
            upper: string | null;
        }[];
        mae: string | null;
        rmse: string | null;
    };
};

const panel = 'space-y-4 pixel-panel p-4 md:p-5';
const decimal = (value: string | null, suffix = '') =>
    value === null ? 'Unavailable' : exactDecimal(value) + suffix;
const findings: Record<string, string> = {
    track_sales: 'Track the weekly revenue baseline',
    review_cost_coverage: 'Audit sales and cost coverage',
    track_forecast: 'Review actual revenue against the forecast',
    track_gross_profit: 'Review gross profit alongside revenue',
    test_product_visibility: 'Initial product visibility experiment',
    compare_product_visibility: 'Revised product visibility experiment',
    measure_order_baseline: 'Record a baseline before changing promotions',
};

function evidenceValue(item: Evidence): string {
    return item.value === null
        ? 'Unavailable'
        : `${exactDecimal(String(item.value))} ${item.unit}`;
}

function priorityTone(priority: string) {
    const p = priority.toLowerCase();
    if (p === 'high' || p === 'critical') return 'warning' as const;
    if (p === 'low') return 'neutral' as const;
    return 'info' as const;
}

export default function StrategicPlan({
    business,
    workflow,
    report,
    publishedAt,
    latestRevision,
    refreshUrl,
    reportsUrl,
    context,
    analyticsUrl,
    forecastUrl,
    embedded,
}: {
    embedded?: boolean;
    business: WorkflowBusiness;
    workflow: WorkflowSummary;
    report: Plan;
    publishedAt: string;
    latestRevision?: number;
    refreshUrl?: string | null;
    reportsUrl: string;
    context: ReportContext;
    analyticsUrl: string;
    forecastUrl: string;
}) {
    const { items, quality } = report.evidence;

    return (
        <div data-strategic-report>
            <DataPage
                embedded={embedded}
                title={
                    workflow.mode === 'mock'
                        ? 'Mock strategic plan'
                        : 'Strategic plan'
                }
                description={`${business.name} · Published ${workflowTime(publishedAt)} · Dataset revision ${workflow.revision}`}
                back={{
                    href: reportsUrl,
                    label: embedded ? 'Analysis runs' : 'Strategic reports',
                }}
                actions={
                    <div data-print-hidden className="flex flex-wrap gap-2">
                        <Button variant="outline" asChild>
                            <Link href={workflow.url}>Analysis activity</Link>
                        </Button>
                        <Button variant="outline" asChild>
                            <Link href={analyticsUrl}>Source analytics</Link>
                        </Button>
                        <Button variant="outline" asChild>
                            <Link href={forecastUrl}>Source forecast</Link>
                        </Button>
                        <Button type="button" onClick={() => window.print()}>
                            <Printer aria-hidden="true" /> Print plan
                        </Button>
                    </div>
                }
            >
                <div className="hidden items-center justify-between border-b pb-3 print:flex">
                    <AppLogo variant="mono" size="sm" />
                    <span className="font-mono text-xs text-muted-foreground">
                        {business.name} · Revision {workflow.revision}
                    </span>
                </div>
                {latestRevision !== undefined &&
                    latestRevision > workflow.revision && (
                        <aside className="pixel-callout pixel-callout-warning flex flex-wrap items-center justify-between gap-3 text-sm">
                            <div>
                                <p className="font-semibold">
                                    A newer dataset revision is available
                                </p>
                                <p className="text-muted-foreground">
                                    This plan uses revision {workflow.revision}.
                                    Sales data or reporting coverage has since
                                    updated to revision {latestRevision}. Run a
                                    new analysis to regenerate recommendations
                                    on confirmed metrics.
                                </p>
                            </div>
                            {refreshUrl && (
                                <Button
                                    asChild
                                    variant="outline"
                                    size="sm"
                                    data-print-hidden
                                >
                                    <Link href={refreshUrl}>
                                        Re-run analysis on latest data
                                    </Link>
                                </Button>
                            )}
                        </aside>
                    )}
                <section className={panel} aria-labelledby="executive-summary">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                        <h2
                            className="text-lg font-semibold"
                            id="executive-summary"
                        >
                            Executive summary
                        </h2>
                        <span className="font-mono text-xs text-muted-foreground">
                            Analysis #{workflow.id} · {workflow.model} ·{' '}
                            {context.from} to {context.to} ({context.timezone})
                        </span>
                    </div>
                    <p className="text-sm leading-relaxed">{report.summary}</p>
                    {report.readiness && (
                        <div className="space-y-2.5 rounded-md border bg-muted/35 p-4 text-sm">
                            <h3 className="flex items-center gap-2 font-semibold">
                                <ShieldCheck
                                    aria-hidden="true"
                                    className="size-4 text-primary"
                                />
                                {report.readiness.title}
                            </h3>
                            {report.readiness.checks.length > 0 && (
                                <ul className="space-y-1.5 pl-1">
                                    {report.readiness.checks.map((check) => (
                                        <li
                                            key={check}
                                            className="flex items-start gap-2"
                                        >
                                            <CheckCircle2
                                                aria-hidden="true"
                                                className="mt-0.5 size-4 shrink-0 text-primary"
                                            />
                                            <span>{check}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {report.actions[0]?.id && (
                                <div
                                    className="border-t pt-2"
                                    data-print-hidden
                                >
                                    <a
                                        href={'#action-' + report.actions[0].id}
                                        className="inline-flex items-center gap-1.5 font-medium text-primary underline underline-offset-4"
                                    >
                                        First action:{' '}
                                        <span className="font-normal text-foreground">
                                            {report.actions[0].action}
                                        </span>
                                    </a>
                                </div>
                            )}
                        </div>
                    )}
                </section>
                <Performance context={context} />
                <section className={panel} aria-labelledby="strategic-actions">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                        <h2
                            id="strategic-actions"
                            className="text-lg font-semibold"
                        >
                            Prioritized actions
                        </h2>
                        <span className="font-mono text-xs text-muted-foreground">
                            {report.actions.length}{' '}
                            {report.actions.length === 1 ? 'action' : 'actions'}
                        </span>
                    </div>
                    {report.actions.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            No recommendations passed review.
                        </p>
                    ) : (
                        <ol className="space-y-4">
                            {report.actions.map((action, index) => (
                                <li
                                    key={action.id ?? action.action}
                                    id={
                                        action.id
                                            ? 'action-' + action.id
                                            : undefined
                                    }
                                    data-print-action
                                    className="scroll-mt-5 space-y-3 rounded-md border bg-card p-4 md:p-5"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3">
                                        <div className="flex items-start gap-2.5">
                                            <span
                                                aria-hidden="true"
                                                className="grid size-6 shrink-0 place-items-center rounded-sm bg-primary font-mono text-xs font-semibold text-primary-foreground"
                                            >
                                                {index + 1}
                                            </span>
                                            <div>
                                                <h3 className="text-base font-semibold">
                                                    {action.action}
                                                </h3>
                                                <p className="mt-1 text-sm text-muted-foreground">
                                                    {action.objective}.
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <StatusBadge
                                                label={
                                                    action.stage ??
                                                    action.priority +
                                                        ' priority'
                                                }
                                                tone={priorityTone(
                                                    action.priority,
                                                )}
                                            />
                                            <StatusBadge
                                                label={`${action.effort} effort`}
                                                tone="neutral"
                                            />
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                                        {action.owner && (
                                            <span className="inline-flex items-center gap-1.5">
                                                <UserCheck
                                                    aria-hidden="true"
                                                    className="size-3.5 text-primary"
                                                />
                                                <strong className="font-medium text-foreground">
                                                    Suggested owner:
                                                </strong>{' '}
                                                {action.owner}
                                            </span>
                                        )}
                                        <span className="inline-flex items-center gap-1.5">
                                            <Clock
                                                aria-hidden="true"
                                                className="size-3.5 text-primary"
                                            />
                                            {action.timeline}
                                        </span>
                                    </div>
                                    {action.decision && (
                                        <div className="space-y-1.5 rounded-sm border bg-muted/35 p-3 text-sm">
                                            <p className="font-medium">
                                                Measured baseline
                                            </p>
                                            <ul className="space-y-1">
                                                {action.evidence_ids.map(
                                                    (id) =>
                                                        items[id] && (
                                                            <li
                                                                key={id}
                                                                className="flex flex-wrap items-baseline justify-between gap-2"
                                                            >
                                                                <a
                                                                    href={
                                                                        '#evidence-' +
                                                                        id
                                                                    }
                                                                    className="underline underline-offset-4"
                                                                >
                                                                    {
                                                                        items[
                                                                            id
                                                                        ].label
                                                                    }
                                                                </a>
                                                                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                                                                    {evidenceValue(
                                                                        items[
                                                                            id
                                                                        ],
                                                                    )}
                                                                </span>
                                                            </li>
                                                        ),
                                                )}
                                            </ul>
                                        </div>
                                    )}
                                    {action.decision && (
                                        <p className="text-sm font-semibold">
                                            What to do
                                        </p>
                                    )}
                                    <ol className="list-decimal space-y-1.5 pl-5 text-sm">
                                        {action.steps.map((step) => (
                                            <li key={step}>{step}</li>
                                        ))}
                                    </ol>
                                    <dl className="grid gap-3 border-t pt-3 text-sm sm:grid-cols-2">
                                        <div>
                                            <dt className="font-medium">
                                                {action.decision
                                                    ? 'What to measure'
                                                    : 'KPI'}
                                            </dt>
                                            <dd className="mt-0.5 text-muted-foreground">
                                                {action.kpi}
                                            </dd>
                                        </div>
                                        <div>
                                            <dt className="font-medium">
                                                Risk
                                            </dt>
                                            <dd className="mt-0.5 text-muted-foreground">
                                                {action.risk}
                                            </dd>
                                        </div>
                                        {action.decision && (
                                            <div className="pixel-callout pixel-callout-info sm:col-span-2">
                                                <dt className="flex items-center gap-1.5 font-semibold">
                                                    <Compass
                                                        aria-hidden="true"
                                                        className="size-4 text-primary"
                                                    />
                                                    Decision rule
                                                </dt>
                                                <dd className="mt-1">
                                                    {action.decision}
                                                </dd>
                                            </div>
                                        )}
                                        {action.assumption && (
                                            <div>
                                                <dt className="font-medium">
                                                    Assumption
                                                </dt>
                                                <dd className="mt-0.5 text-muted-foreground">
                                                    {action.assumption}
                                                </dd>
                                            </div>
                                        )}
                                        {action.hypothesis && (
                                            <div>
                                                <dt className="font-medium">
                                                    Outcome hypothesis
                                                </dt>
                                                <dd className="mt-0.5 text-muted-foreground">
                                                    {action.hypothesis}
                                                </dd>
                                            </div>
                                        )}
                                    </dl>
                                    {!action.decision && (
                                        <ul
                                            aria-label="Evidence for this action"
                                            className="flex flex-wrap gap-2"
                                        >
                                            {action.evidence_ids.map((id) => (
                                                <li key={id}>
                                                    <a
                                                        className="text-sm underline underline-offset-4"
                                                        href={`#evidence-${id}`}
                                                    >
                                                        {items[id].label}
                                                    </a>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </li>
                            ))}
                        </ol>
                    )}
                </section>
                <section className={panel} aria-labelledby="strategic-evidence">
                    <h2
                        id="strategic-evidence"
                        className="text-lg font-semibold"
                    >
                        Source evidence and limitations
                    </h2>
                    <p className="text-sm">
                        Recorded sales cover{' '}
                        {quality.recorded_days ?? quality.confirmed_days} of{' '}
                        {quality.days} days; completeness is confirmed for{' '}
                        {quality.confirmed_days} of {quality.days} days across{' '}
                        {quality.source_count}{' '}
                        {quality.source_count === 1 ? 'source' : 'sources'}.
                        Unit cost is available for {quality.costed_lines} of{' '}
                        {quality.sale_lines} sales lines.
                    </p>
                    <dl className="divide-y rounded-md border px-3">
                        {Object.entries(items).map(([id, item]) => (
                            <div
                                key={id}
                                id={`evidence-${id}`}
                                className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2.5 text-sm"
                            >
                                <dt className="font-medium">
                                    {item.label}
                                    {item.period && (
                                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                                            {item.period}
                                        </span>
                                    )}
                                </dt>
                                <dd className="font-mono text-xs tabular-nums">
                                    {evidenceValue(item)}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    {context.sources.length > 0 && (
                        <div className="space-y-1.5 border-t pt-3">
                            <h3 className="text-sm font-medium">
                                Source imports in the analytics snapshot
                            </h3>
                            <ul className="space-y-1 text-sm">
                                {context.sources.map((source) => (
                                    <li
                                        key={source.url}
                                        className="break-words"
                                    >
                                        <Link
                                            className="underline underline-offset-4"
                                            href={source.url}
                                        >
                                            {source.name}
                                        </Link>
                                        <span className="text-muted-foreground">
                                            {' '}
                                            · {source.system} · Revision{' '}
                                            {source.revision}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </section>
                <section className={panel} aria-labelledby="strategic-review">
                    <h2 id="strategic-review" className="text-lg font-semibold">
                        Review outcome
                    </h2>
                    <p className="text-sm">
                        {report.review.accepted.length} findings accepted after{' '}
                        {workflow.review_round} revision rounds.
                    </p>
                    {report.review.unresolved_roles.length > 0 && (
                        <p className="text-sm">
                            Review remained unresolved for{' '}
                            {report.review.unresolved_roles
                                .map((role) =>
                                    role === 'A02' ? 'Sales' : 'Marketing',
                                )
                                .join(' and ')}
                            .
                        </p>
                    )}
                    {report.review.rejected.length > 0 && (
                        <ul className="list-disc pl-5 text-sm">
                            {report.review.rejected.map((id) => (
                                <li key={id}>
                                    {findings[id]} was excluded from the plan.
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </DataPage>
        </div>
    );
}

function Performance({ context }: { context: ReportContext }) {
    const { sales, forecast, currency } = context;
    const hasRange = forecast.projection.some(
        (week) => week.lower !== null && week.upper !== null,
    );
    const growthDisplay =
        sales.growth !== null
            ? `${Number(sales.growth) > 0 ? '+' : ''}${exactDecimal(sales.growth)}%`
            : sales.provisionalGrowth !== undefined &&
                sales.provisionalGrowth !== null
              ? `${Number(sales.provisionalGrowth) > 0 ? '+' : ''}${exactDecimal(sales.provisionalGrowth)}% (Provisional)`
              : sales.growthStatus === 'new_revenue'
                ? 'New revenue'
                : 'Unavailable';
    const measures = [
        ['Recorded net revenue', money(sales.revenue, currency)],
        [
            'Sales transactions',
            sales.transactions === null
                ? 'Unavailable'
                : new Intl.NumberFormat().format(sales.transactions),
        ],
        ['Average transaction', money(sales.average, currency)],
        ['Revenue growth', growthDisplay],
        ['Gross profit', money(sales.grossProfit, currency)],
        ['Gross margin', decimal(sales.grossMargin, '%')],
    ];

    return (
        <>
            <section className={panel} aria-labelledby="report-financials">
                <h2 id="report-financials" className="text-lg font-semibold">
                    Sales and financial performance
                </h2>
                <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
                    {measures.map(([label, value]) => (
                        <div
                            key={label}
                            className="rounded-md border bg-muted/25 p-3"
                        >
                            <dt className="text-xs text-muted-foreground">
                                {label}
                            </dt>
                            <dd className="mt-1 text-base font-semibold tabular-nums">
                                {value}
                            </dd>
                        </div>
                    ))}
                </dl>
                <p className="text-sm text-muted-foreground">
                    Customer insights are unavailable in this sales dataset.
                </p>
            </section>
            <section className={panel} aria-labelledby="report-products">
                <h2 id="report-products" className="text-lg font-semibold">
                    Leading products
                </h2>
                {context.products.length ? (
                    <div
                        data-print-scroll
                        className="overflow-x-auto rounded-md border"
                    >
                        <table className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5">
                            <thead className="bg-muted/60">
                                <tr>
                                    <th scope="col">Product</th>
                                    <th scope="col" className="text-right">
                                        Quantity
                                    </th>
                                    <th scope="col" className="text-right">
                                        Recorded revenue
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {context.products.map((product) => (
                                    <tr key={product.id} className="border-t">
                                        <th scope="row" className="font-medium">
                                            {product.name}
                                        </th>
                                        <td className="text-right tabular-nums">
                                            {decimal(product.quantity)}
                                        </td>
                                        <td className="text-right whitespace-nowrap tabular-nums">
                                            {money(product.revenue, currency)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <p className="text-sm text-muted-foreground">
                        Product performance is unavailable for this period.
                    </p>
                )}
            </section>
            <section className={panel} aria-labelledby="report-forecast">
                <h2 id="report-forecast" className="text-lg font-semibold">
                    Four-week revenue forecast
                </h2>
                {forecast.projection.length ? (
                    <>
                        <p className="text-sm text-muted-foreground">
                            {forecast.model} · History through {forecast.cutoff}
                        </p>
                        <div
                            data-print-scroll
                            className="overflow-x-auto rounded-md border"
                        >
                            <table className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5">
                                <thead className="bg-muted/60">
                                    <tr>
                                        <th scope="col">Week</th>
                                        <th scope="col" className="text-right">
                                            Projected revenue
                                        </th>
                                        {hasRange && (
                                            <th
                                                scope="col"
                                                className="text-right"
                                            >
                                                Historical error range
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody>
                                    {forecast.projection.map((week) => (
                                        <tr
                                            key={week.from}
                                            className="border-t"
                                        >
                                            <th
                                                scope="row"
                                                className="font-medium"
                                            >
                                                {week.from} to {week.to}
                                            </th>
                                            <td className="text-right whitespace-nowrap tabular-nums">
                                                {money(week.value, currency)}
                                            </td>
                                            {hasRange && (
                                                <td className="text-right whitespace-nowrap tabular-nums">
                                                    {money(
                                                        week.lower,
                                                        currency,
                                                    )}{' '}
                                                    to{' '}
                                                    {money(
                                                        week.upper,
                                                        currency,
                                                    )}
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            Holdout MAE {money(forecast.mae, currency)} · RMSE{' '}
                            {money(forecast.rmse, currency)}. Actual revenue may
                            vary.
                        </p>
                    </>
                ) : (
                    <p className="text-sm text-muted-foreground">
                        Insufficient forecast history. {forecast.eligibleWeeks}{' '}
                        of {forecast.requiredWeeks} required consecutive
                        confirmed weeks are available through {forecast.cutoff}.
                    </p>
                )}
            </section>
        </>
    );
}

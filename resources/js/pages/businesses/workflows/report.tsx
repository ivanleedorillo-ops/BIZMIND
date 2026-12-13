import { Link } from '@inertiajs/react';
import { Printer } from 'lucide-react';
import DataPage from '@/components/businesses/data-page';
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

const panel = 'space-y-3 rounded-xl border bg-card p-4 md:p-5';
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
                {latestRevision !== undefined &&
                    latestRevision > workflow.revision && (
                        <aside className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-amber-600/50 bg-amber-500/10 p-4 text-sm">
                            <div>
                                <p className="font-semibold">
                                    A newer dataset revision is available
                                </p>
                                <p>
                                    This plan uses revision {workflow.revision}.
                                    The business is now on revision{' '}
                                    {latestRevision}.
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
                                        Review latest data
                                    </Link>
                                </Button>
                            )}
                        </aside>
                    )}
                <section className={panel} aria-labelledby="executive-summary">
                    <h2
                        className="text-lg font-semibold"
                        id="executive-summary"
                    >
                        Executive summary
                    </h2>
                    <p className="text-sm">{report.summary}</p>
                    {report.readiness && (
                        <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm">
                            <h3 className="font-semibold">
                                {report.readiness.title}
                            </h3>
                            {report.readiness.checks.length > 0 && (
                                <ul className="list-disc space-y-2 pl-5">
                                    {report.readiness.checks.map((check) => (
                                        <li key={check}>{check}</li>
                                    ))}
                                </ul>
                            )}
                            {report.actions[0]?.id && (
                                <a
                                    href={'#action-' + report.actions[0].id}
                                    className="inline-block font-medium underline underline-offset-4"
                                    data-print-hidden
                                >
                                    First action{' '}
                                    <span className="font-normal">
                                        {report.actions[0].action}
                                    </span>
                                </a>
                            )}
                        </div>
                    )}
                    <p className="text-sm text-muted-foreground">
                        Analysis #{workflow.id} · {workflow.model} ·{' '}
                        {context.from} to {context.to} ({context.timezone})
                    </p>
                </section>
                <Performance context={context} />
                <section className={panel} aria-labelledby="strategic-actions">
                    <h2
                        id="strategic-actions"
                        className="text-lg font-semibold"
                    >
                        Prioritized actions
                    </h2>
                    {report.actions.length === 0 ? (
                        <p className="text-sm text-muted-foreground">
                            No recommendations passed review.
                        </p>
                    ) : (
                        <ol className="space-y-3">
                            {report.actions.map((action) => (
                                <li
                                    key={action.id ?? action.action}
                                    id={
                                        action.id
                                            ? 'action-' + action.id
                                            : undefined
                                    }
                                    data-print-action
                                    className="scroll-mt-5 space-y-3 rounded-md border p-4 md:p-5"
                                >
                                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                                        <h3 className="font-medium">
                                            {action.action}
                                        </h3>
                                        <span className="text-xs text-muted-foreground">
                                            {action.stage ??
                                                action.priority +
                                                    ' priority'}{' '}
                                            · {action.effort} effort
                                        </span>
                                    </div>
                                    <p className="text-sm">
                                        {action.objective}.
                                    </p>
                                    <p className="text-sm text-muted-foreground">
                                        {action.owner && (
                                            <>
                                                <span className="font-medium text-foreground">
                                                    Suggested owner
                                                </span>{' '}
                                                {action.owner} ·{' '}
                                            </>
                                        )}
                                        {action.timeline}
                                    </p>
                                    {action.decision && (
                                        <div className="space-y-1 rounded-sm border bg-muted/35 p-3 text-sm">
                                            <p className="font-medium">
                                                Measured baseline
                                            </p>
                                            <ul className="space-y-1">
                                                {action.evidence_ids.map(
                                                    (id) =>
                                                        items[id] && (
                                                            <li key={id}>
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
                                                                <span className="ml-2 text-muted-foreground tabular-nums">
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
                                    <ol className="list-decimal space-y-1 pl-5 text-sm">
                                        {action.steps.map((step) => (
                                            <li key={step}>{step}</li>
                                        ))}
                                    </ol>
                                    <dl className="grid gap-3 text-sm sm:grid-cols-2">
                                        <div>
                                            <dt className="font-medium">
                                                {action.decision
                                                    ? 'What to measure'
                                                    : 'KPI'}
                                            </dt>
                                            <dd>{action.kpi}</dd>
                                        </div>
                                        <div>
                                            <dt className="font-medium">
                                                Risk
                                            </dt>
                                            <dd>{action.risk}</dd>
                                        </div>
                                        {action.decision && (
                                            <div className="rounded-sm border bg-accent/45 p-3 sm:col-span-2">
                                                <dt className="font-semibold">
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
                                                <dd>{action.assumption}</dd>
                                            </div>
                                        )}
                                        {action.hypothesis && (
                                            <div>
                                                <dt className="font-medium">
                                                    Outcome hypothesis
                                                </dt>
                                                <dd>{action.hypothesis}</dd>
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
                        Coverage is confirmed for {quality.confirmed_days} of{' '}
                        {quality.days} days across {quality.source_count}{' '}
                        sources. Unit cost is available for{' '}
                        {quality.costed_lines} of {quality.sale_lines} sales
                        lines.
                    </p>
                    <dl className="divide-y">
                        {Object.entries(items).map(([id, item]) => (
                            <div
                                key={id}
                                id={`evidence-${id}`}
                                className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm"
                            >
                                <dt className="font-medium">
                                    {item.label}
                                    {item.period && (
                                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                                            {item.period}
                                        </span>
                                    )}
                                </dt>
                                <dd className="tabular-nums">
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
    const measures = [
        ['Recorded net revenue', money(sales.revenue, currency)],
        [
            'Sales transactions',
            sales.transactions === null
                ? 'Unavailable'
                : new Intl.NumberFormat().format(sales.transactions),
        ],
        ['Average transaction', money(sales.average, currency)],
        ['Revenue growth', decimal(sales.growth, '%')],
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
                        <div key={label} className="rounded-md border p-3">
                            <dt className="text-xs text-muted-foreground">
                                {label}
                            </dt>
                            <dd className="mt-1 font-semibold tabular-nums">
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
                    <div data-print-scroll className="overflow-x-auto">
                        <table className="w-full text-left text-sm [&_td]:p-2 [&_th]:p-2">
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
                                    <tr key={product.id} className="border-b">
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
                        <div data-print-scroll className="overflow-x-auto">
                            <table className="w-full text-left text-sm [&_td]:p-2 [&_th]:p-2">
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
                                            className="border-b"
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

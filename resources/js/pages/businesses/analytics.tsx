import { Link, useForm } from '@inertiajs/react';
import {
    CalendarDays,
    ChevronRight,
    Coins,
    Database,
    ListFilter,
    Percent,
    Receipt,
    TrendingDown,
    TrendingUp,
    Wallet,
} from 'lucide-react';
import type { FormEvent } from 'react';
import { useMemo, useState } from 'react';
import AnalyticsChart from '@/components/businesses/analytics-chart';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmptyState } from '@/components/ui/empty-state';
import { TableExport } from '@/components/table-export';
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
};
type Ranking = {
    total: number;
    entries: {
        id: number;
        name: string;
        sku: string | null;
        revenue: string;
        quantity: string;
        gross_profit: string | null;
    }[];
};
type Snapshot = {
    id: number;
    revision: number;
    latest_revision: number;
    currency: string;
    timezone: string;
    from: string;
    to: string;
    group: string;
    source: string | null;
    data: {
        summary: Metrics;
        days: number;
        current_coverage: number;
        previous: {
            from: string;
            to: string;
            confirmed_days: number;
            revenue: string | null;
        };
        growth: string | null;
        growth_reason: 'coverage' | 'baseline' | null;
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
        }[];
    };
};
type Props = {
    embedded?: boolean;
    business: { name: string; url: string };
    snapshot: Snapshot;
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
}: {
    snapshot: Snapshot;
    sources: string[];
    url: string;
    embedded?: boolean;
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

    return (
        <form
            onSubmit={apply}
            aria-label="Sales analytics filters"
            className="pixel-panel p-4 md:p-5"
        >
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
                        <option value="day">Day</option>
                        <option value="week">Week</option>
                        <option value="month">Month</option>
                        <option value="year">Year</option>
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
                return {
                    label:
                        snapshot.group === 'year'
                            ? row.from.slice(0, 4)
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
                        gaps.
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
                            Complete coverage
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span
                                aria-hidden="true"
                                className="size-2.5 rounded-sm bg-[#bd8153]"
                            />{' '}
                            Observed with incomplete coverage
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
                <div className="max-h-96 overflow-auto border-t">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-muted/60">
                            <tr>
                                {[
                                    'Period',
                                    'Net revenue',
                                    'Transactions',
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
                                { key: 'quantity', header: 'Quantity sold' },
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
                                            {exactDecimal(entry.quantity)}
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
    availableSources,
    analyticsUrl,
    snapshotUrl,
    importsUrl,
    salesUrl,
    embedded,
}: Props) {
    const { summary, previous } = snapshot.data;
    const observed = snapshot.data.current_coverage < snapshot.data.days;
    const coveragePct =
        snapshot.data.days > 0
            ? Math.min(
                  100,
                  Math.round(
                      (snapshot.data.current_coverage / snapshot.data.days) *
                          100,
                  ),
              )
            : 0;
    const growthNumber =
        snapshot.data.growth === null ? null : Number(snapshot.data.growth);

    const metrics = [
        {
            label: 'Net revenue',
            value: money(summary.revenue, snapshot.currency),
            Icon: Wallet,
            note:
                observed && summary.revenue !== null
                    ? 'Recorded sales from partial coverage'
                    : 'After line discounts',
        },
        {
            label: 'Sales transactions',
            value: count(summary.transactions),
            Icon: Receipt,
            note: 'Distinct recorded sales',
        },
        {
            label: 'Average transaction',
            value: money(summary.average_transaction_value, snapshot.currency),
            Icon: Coins,
            note: summary.transactions
                ? 'Net revenue per sale'
                : 'Requires at least one sale',
        },
        {
            label: 'Revenue growth',
            value: percentage(snapshot.data.growth, true),
            Icon:
                growthNumber !== null && growthNumber < 0
                    ? TrendingDown
                    : TrendingUp,
            tone:
                growthNumber === null
                    ? undefined
                    : growthNumber > 0
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : growthNumber < 0
                        ? 'text-rose-700 dark:text-rose-300'
                        : undefined,
            note:
                snapshot.data.growth_reason === 'coverage'
                    ? 'Requires complete coverage in both periods'
                    : snapshot.data.growth_reason === 'baseline'
                      ? 'Requires positive prior revenue'
                      : `Previous: ${money(previous.revenue, snapshot.currency)}`,
        },
        {
            label: 'Gross profit',
            value: money(summary.gross_profit, snapshot.currency),
            Icon: Wallet,
            note: `${count(summary.costed_lines)} of ${count(summary.line_count)} lines have known costs`,
        },
        {
            label: 'Gross margin',
            value: percentage(summary.gross_margin),
            Icon: Percent,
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
            />
            <div className="pixel-panel flex flex-wrap items-center justify-between gap-4 bg-muted/30 px-4 py-3.5 text-sm">
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <CalendarDays
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-primary"
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium">
                                {snapshot.data.current_coverage} of{' '}
                                {snapshot.data.days} days confirmed
                            </p>
                            <StatusBadge
                                label={`${coveragePct}% coverage`}
                                tone={
                                    coveragePct === 100
                                        ? 'success'
                                        : coveragePct > 0
                                          ? 'warning'
                                          : 'neutral'
                                }
                            />
                        </div>
                        <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-muted">
                            <div
                                className="h-full bg-primary transition-all"
                                style={{ width: `${coveragePct}%` }}
                            />
                        </div>
                        <p className="text-xs text-muted-foreground">
                            {snapshot.data.selected_sources.length
                                ? `${snapshot.data.selected_sources.length} ${snapshot.data.selected_sources.length === 1 ? 'source' : 'sources'} in scope`
                                : 'No committed sales sources yet'}
                        </p>
                    </div>
                </div>
                <div className="space-y-0.5 text-sm">
                    <Link
                        href={snapshotUrl}
                        className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline"
                    >
                        <Database aria-hidden="true" className="size-4" />{' '}
                        Dataset revision {snapshot.revision}
                    </Link>
                    {snapshot.revision !== snapshot.latest_revision && (
                        <p className="text-xs text-muted-foreground">
                            Saved snapshot. Latest data revision is{' '}
                            {snapshot.latest_revision}.
                        </p>
                    )}
                </div>
            </div>
            <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {metrics.map(({ label, value, note, Icon, tone }) => (
                    <div key={label} className="pixel-panel space-y-1.5 p-4">
                        <dt className="flex items-center justify-between gap-2 text-sm font-medium text-muted-foreground">
                            <span>{label}</span>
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
                        Previous period {previous.from} to {previous.to} ·{' '}
                        {previous.confirmed_days} of {snapshot.data.days} days
                        confirmed.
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
                                            {item.coverage_start &&
                                                ` · ${item.coverage_start} to ${item.coverage_end}`}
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

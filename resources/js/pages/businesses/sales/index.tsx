import { Link, useForm } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';
import type { FormEvent } from 'react';
import type { Paginated } from '@/components/businesses/business-pagination';
import BusinessPagination from '@/components/businesses/business-pagination';
import DataPage from '@/components/businesses/data-page';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { exactDecimal, money } from '@/lib/sales-display';

type Summary = {
    id: number;
    period_start: string | null;
    period_end: string | null;
    period_status: string;
    source: string;
    channel: string | null;
    category: string | null;
    product: string | null;
    reported_orders: number | null;
    units: string | null;
    currency: string | null;
    gross: string | null;
    discounts: string | null;
    refunds: string | null;
    net: string;
    cogs: string | null;
    profit: string | null;
    shipping?: string | null;
    marketing?: string | null;
    contribution_profit?: string | null;
    data_origin?: string;
    import_url: string;
    row: number;
};

const amountColumns = [
    ['gross', 'Gross revenue'],
    ['discounts', 'Discounts'],
    ['refunds', 'Returns and refunds'],
    ['net', 'Net revenue'],
    ['cogs', 'COGS'],
    ['profit', 'Gross profit'],
    ['shipping', 'Shipping and fulfillment'],
    ['marketing', 'Marketing'],
    ['contribution_profit', 'Contribution profit'],
] as const;

const number = new Intl.NumberFormat();

type Props = {
    embedded?: boolean;
    business: { name: string; url: string };
    importsUrl: string;
    clearFiltersUrl: string | null;
    filters: {
        from: string | null;
        to: string | null;
        source: string | null;
        revision: number | null;
        channel: string | null;
        category: string | null;
        kind: string | null;
    };
    recordKinds: { summary: boolean; detailed: boolean };
    filterOptions: {
        url: string;
        context: Record<string, string>;
        sources: string[];
        channels: string[];
        categories: string[];
        hasCredits?: boolean;
    };
    summaries:
        | (Paginated<Summary> & { total: number; export_url: string })
        | null;
    sales: Paginated<{
        id: number;
        external_id: string;
        date: string;
        source: string;
        line_count: number;
        simulated?: boolean;
        kind?: string;
        channel?: string | null;
        region?: string | null;
        url: string;
    }> & { export_url?: string };
};

export default function SalesList({
    business,
    importsUrl,
    sales,
    clearFiltersUrl,
    filters,
    embedded,
    recordKinds,
    filterOptions,
    summaries,
}: Props) {
    const form = useForm({
        ...filterOptions.context,
        from: filters.from ?? '',
        to: filters.to ?? '',
        source: filters.source ?? '',
        channel: filters.channel ?? '',
        category: filters.category ?? '',
        revision: filters.revision,
        kind: filters.kind ?? '',
    });

    function filter(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.get(filterOptions.url, { preserveScroll: true });
    }

    return (
        <DataPage
            embedded={embedded}
            title="Sales records"
            back={{ label: business.name, href: business.url }}
            actions={
                <Button asChild variant="outline">
                    <Link href={importsUrl}>CSV imports</Link>
                </Button>
            }
        >
            {(recordKinds.summary || recordKinds.detailed) && (
                <form
                    onSubmit={filter}
                    className="pixel-panel flex flex-wrap items-end gap-3 p-4"
                    aria-label="Filter sales records"
                >
                    <div className="space-y-1">
                        <Label htmlFor="records-from">From</Label>
                        <Input
                            id="records-from"
                            type="date"
                            value={form.data.from}
                            required={Boolean(form.data.to)}
                            onChange={(event) =>
                                form.setData('from', event.target.value)
                            }
                        />
                    </div>
                    <div className="space-y-1">
                        <Label htmlFor="records-to">To</Label>
                        <Input
                            id="records-to"
                            type="date"
                            value={form.data.to}
                            required={Boolean(form.data.from)}
                            min={form.data.from || undefined}
                            onChange={(event) =>
                                form.setData('to', event.target.value)
                            }
                        />
                    </div>
                    {(
                        [
                            ['source', 'Sales source', filterOptions.sources],
                            ['channel', 'Channel', filterOptions.channels],
                            ['category', 'Category', filterOptions.categories],
                        ] as const
                    )
                        .filter(([, , values]) => values.length > 0)
                        .map(([field, label, values]) => (
                            <div key={field} className="space-y-1">
                                <Label htmlFor={`records-${field}`}>
                                    {label}
                                </Label>
                                <select
                                    id={`records-${field}`}
                                    className="pixel-select"
                                    value={form.data[field]}
                                    onChange={(event) =>
                                        form.setData(field, event.target.value)
                                    }
                                >
                                    <option value="">All</option>
                                    {values.map((value) => (
                                        <option key={value} value={value}>
                                            {value}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ))}
                    {filterOptions.hasCredits && (
                        <div className="space-y-1">
                            <Label htmlFor="records-kind">Document type</Label>
                            <select
                                id="records-kind"
                                className="pixel-select"
                                value={form.data.kind}
                                onChange={(event) =>
                                    form.setData('kind', event.target.value)
                                }
                            >
                                <option value="">All documents</option>
                                <option value="sale">Sales</option>
                                <option value="credit_note">
                                    Credit notes
                                </option>
                            </select>
                        </div>
                    )}
                    <Button type="submit" disabled={form.processing}>
                        Apply filters
                    </Button>
                </form>
            )}
            {clearFiltersUrl && (
                <div className="pixel-callout pixel-callout-info flex flex-wrap items-center justify-between gap-3 text-sm">
                    <span className="font-medium">
                        {[
                            filters.from && filters.to
                                ? `${filters.from} to ${filters.to}`
                                : null,
                            filters.source,
                            filters.channel,
                            filters.category,
                            filters.kind === 'credit_note'
                                ? 'Credit notes'
                                : filters.kind === 'sale'
                                  ? 'Sales'
                                  : null,
                            filters.revision !== null
                                ? `Dataset revision ${filters.revision}`
                                : null,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                    </span>
                    <Link
                        href={clearFiltersUrl}
                        className="font-medium underline-offset-4 hover:underline"
                    >
                        Clear filters
                    </Link>
                </div>
            )}
            {summaries && (
                <section
                    aria-labelledby="summary-records-title"
                    className="space-y-3"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2
                                id="summary-records-title"
                                className="font-semibold"
                            >
                                Summary records
                            </h2>
                            <p className="text-sm text-muted-foreground">
                                {number.format(summaries.total)} matching
                                summary records. Reported orders are aggregate
                                counts. Individual receipts are unavailable for
                                these records.
                            </p>
                            {filters.from && (
                                <p className="text-sm text-muted-foreground">
                                    Date filters include overlapping reporting
                                    periods and show the full recorded amounts.
                                </p>
                            )}
                        </div>
                        {summaries.total > 0 && (
                            <Button asChild variant="outline">
                                <a href={summaries.export_url}>
                                    Export summary CSV
                                </a>
                            </Button>
                        )}
                    </div>
                    {summaries.data.length === 0 ? (
                        <EmptyState
                            variant="no-results"
                            title="No matching summary records"
                            description="Choose a different source, reporting range, channel, or category."
                        />
                    ) : (
                        <div className="pixel-panel overflow-x-auto">
                            <table className="w-full text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2">
                                <thead className="border-b bg-muted/60">
                                    <tr>
                                        {[
                                            'Reporting period',
                                            'Sales channel',
                                            'Category',
                                            'Product / SKU',
                                            'Reported orders',
                                            'Units sold',
                                        ].map((label) => (
                                            <th
                                                key={label}
                                                scope="col"
                                                className="whitespace-nowrap"
                                            >
                                                {label}
                                            </th>
                                        ))}
                                        {amountColumns.map(([key, label]) => (
                                            <th
                                                key={key}
                                                scope="col"
                                                className="text-right whitespace-nowrap"
                                            >
                                                {label}
                                            </th>
                                        ))}
                                        <th scope="col">Source</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {summaries.data.map((row) => (
                                        <tr key={row.id}>
                                            <th
                                                scope="row"
                                                className="font-medium whitespace-nowrap"
                                            >
                                                {row.period_start ?? 'Undated'}
                                                {row.period_end &&
                                                    row.period_end !==
                                                        row.period_start &&
                                                    ` to ${row.period_end}`}
                                                {row.period_status ===
                                                    'partial' && (
                                                    <span className="block text-xs text-muted-foreground">
                                                        Partial period
                                                    </span>
                                                )}
                                            </th>
                                            <td>
                                                {row.channel ?? 'Unavailable'}
                                            </td>
                                            <td>
                                                {row.category ?? 'Unavailable'}
                                            </td>
                                            <td>
                                                {row.product ?? 'Unavailable'}
                                            </td>
                                            <td className="text-right tabular-nums">
                                                {row.reported_orders === null
                                                    ? 'Unavailable'
                                                    : number.format(
                                                          row.reported_orders,
                                                      )}
                                            </td>
                                            <td className="text-right tabular-nums">
                                                {row.units === null
                                                    ? 'Unavailable'
                                                    : exactDecimal(row.units)}
                                            </td>
                                            {amountColumns.map(([key]) => (
                                                <td
                                                    key={key}
                                                    className="text-right whitespace-nowrap tabular-nums"
                                                >
                                                    {row.currency
                                                        ? money(
                                                              row[key],
                                                              row.currency,
                                                          ).replace(
                                                              /(\.\d{2})00$/,
                                                              '$1',
                                                          )
                                                        : 'Unavailable'}
                                                </td>
                                            ))}
                                            <td>
                                                <Link
                                                    href={row.import_url}
                                                    className="underline-offset-4 hover:underline"
                                                >
                                                    {row.source}
                                                    {row.data_origin ===
                                                        'Simulated' &&
                                                        ' · Simulated'}
                                                    <span className="block text-xs text-muted-foreground">
                                                        CSV row {row.row}
                                                    </span>
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <BusinessPagination page={summaries} />
                </section>
            )}
            {recordKinds.detailed && summaries && (
                <h2 className="font-semibold">Receipt records</h2>
            )}
            {sales.data.length === 0 ? (
                (recordKinds.detailed || !recordKinds.summary) && (
                    <EmptyState
                        variant={clearFiltersUrl ? 'no-results' : 'no-data'}
                        title={
                            clearFiltersUrl
                                ? 'No matching sales'
                                : 'No sales yet'
                        }
                        description={
                            clearFiltersUrl
                                ? 'No sales documents match these filters.'
                                : 'Sales appear here after a CSV import is committed.'
                        }
                        action={
                            clearFiltersUrl
                                ? {
                                      label: 'Clear filters',
                                      href: clearFiltersUrl,
                                  }
                                : { label: 'CSV imports', href: importsUrl }
                        }
                    />
                )
            ) : (
                <div className="pixel-panel overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/60">
                            <tr>
                                <th
                                    scope="col"
                                    className="px-4 py-3 font-medium whitespace-nowrap"
                                >
                                    Document ID
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-3 font-medium whitespace-nowrap"
                                >
                                    Document date
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-3 font-medium whitespace-nowrap"
                                >
                                    Source
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-3 text-right font-medium whitespace-nowrap"
                                >
                                    Lines
                                </th>
                                <th scope="col" className="w-8 px-4 py-3">
                                    <span className="sr-only">Open</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {sales.data.map((sale) => (
                                <tr key={sale.id}>
                                    <td className="px-4 py-3">
                                        <Link
                                            href={sale.url}
                                            className="font-medium underline-offset-4 hover:underline"
                                        >
                                            {sale.external_id}
                                        </Link>
                                        {sale.kind === 'credit_note' && (
                                            <span className="ml-2 rounded-sm border px-1.5 py-0.5 text-xs">
                                                Credit note
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                                        {sale.date}
                                    </td>
                                    <td className="px-4 py-3">
                                        {sale.source}
                                        {sale.simulated && ' · Simulated'}
                                        {(sale.channel || sale.region) && (
                                            <span className="block text-xs text-muted-foreground">
                                                {[sale.channel, sale.region]
                                                    .filter(Boolean)
                                                    .join(' · ')}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-right tabular-nums">
                                        {sale.line_count}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <Link
                                            href={sale.url}
                                            aria-label={`Inspect sale ${sale.external_id}`}
                                            className="inline-flex text-muted-foreground hover:text-foreground"
                                        >
                                            <ChevronRight
                                                aria-hidden="true"
                                                className="size-4"
                                            />
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {recordKinds.detailed && (
                <div className="flex flex-wrap items-center gap-3">
                    {sales.export_url && (
                        <Button variant="outline" asChild>
                            <a href={sales.export_url}>
                                Export sales documents CSV
                            </a>
                        </Button>
                    )}
                    <BusinessPagination page={sales} />
                </div>
            )}
        </DataPage>
    );
}

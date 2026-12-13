import { Link } from '@inertiajs/react';
import type { Paginated } from '@/components/businesses/business-pagination';
import BusinessPagination from '@/components/businesses/business-pagination';
import DataPage from '@/components/businesses/data-page';
import { Button } from '@/components/ui/button';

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
    };
    sales: Paginated<{
        id: number;
        external_id: string;
        date: string;
        source: string;
        line_count: number;
        url: string;
    }>;
};

export default function SalesList({
    business,
    importsUrl,
    sales,
    clearFiltersUrl,
    filters,
    embedded,
}: Props) {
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
            {clearFiltersUrl && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 text-sm">
                    <span>
                        {[
                            filters.from && filters.to
                                ? `${filters.from} to ${filters.to}`
                                : null,
                            filters.source,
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
            {sales.data.length === 0 ? (
                <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
                    {clearFiltersUrl
                        ? 'No sales match these filters.'
                        : 'Sales appear here after a CSV import is committed.'}
                </p>
            ) : (
                <div className="pixel-panel overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/60">
                            <tr>
                                {[
                                    'Sale ID',
                                    'Sale date',
                                    'Source',
                                    'Lines',
                                ].map((label) => (
                                    <th
                                        key={label}
                                        scope="col"
                                        className="px-4 py-3 font-medium whitespace-nowrap"
                                    >
                                        {label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {sales.data.map((sale) => (
                                <tr key={sale.id}>
                                    <td className="p-4">
                                        <Link
                                            href={sale.url}
                                            className="font-medium underline-offset-4 hover:underline"
                                        >
                                            {sale.external_id}
                                        </Link>
                                    </td>
                                    <td className="p-4 whitespace-nowrap tabular-nums">
                                        {sale.date}
                                    </td>
                                    <td className="p-4">{sale.source}</td>
                                    <td className="p-4 tabular-nums">
                                        {sale.line_count}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <BusinessPagination page={sales} />
        </DataPage>
    );
}

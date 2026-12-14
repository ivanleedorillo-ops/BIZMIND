import { Link } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';
import type { Paginated } from '@/components/businesses/business-pagination';
import BusinessPagination from '@/components/businesses/business-pagination';
import DataPage from '@/components/businesses/data-page';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';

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
                <div className="pixel-callout pixel-callout-info flex flex-wrap items-center justify-between gap-3 text-sm">
                    <span className="font-medium">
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
                <EmptyState
                    variant={clearFiltersUrl ? 'no-results' : 'no-data'}
                    title={
                        clearFiltersUrl ? 'No matching sales' : 'No sales yet'
                    }
                    description={
                        clearFiltersUrl
                            ? 'No sales match these filters.'
                            : 'Sales appear here after a CSV import is committed.'
                    }
                    action={
                        clearFiltersUrl
                            ? { label: 'Clear filters', href: clearFiltersUrl }
                            : { label: 'CSV imports', href: importsUrl }
                    }
                />
            ) : (
                <div className="pixel-panel overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="border-b bg-muted/60">
                            <tr>
                                <th
                                    scope="col"
                                    className="px-4 py-3 font-medium whitespace-nowrap"
                                >
                                    Sale ID
                                </th>
                                <th
                                    scope="col"
                                    className="px-4 py-3 font-medium whitespace-nowrap"
                                >
                                    Sale date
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
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                                        {sale.date}
                                    </td>
                                    <td className="px-4 py-3">{sale.source}</td>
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
            <BusinessPagination page={sales} />
        </DataPage>
    );
}

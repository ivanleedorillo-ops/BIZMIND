import { Link } from '@inertiajs/react';
import type { Paginated } from '@/components/businesses/business-pagination';
import BusinessPagination from '@/components/businesses/business-pagination';
import DataPage from '@/components/businesses/data-page';
import { Button } from '@/components/ui/button';

type Props = {
    embedded?: boolean;
    sale: {
        external_id: string;
        date: string;
        source: string;
        simulated?: boolean;
        currency: string;
        importName: string;
        revision: number;
        kind?: string;
        status?: string | null;
        originalDocument?: string | null;
        fiscalPeriod?: string | null;
        channel?: string | null;
        region?: string | null;
    };
    lines: Paginated<{
        id: number;
        external_id: string;
        sku: string;
        product: string;
        row: number;
        quantity: string;
        unit_price: string;
        line_discount: string;
        unit_cost: string | null;
        reportedCogs?: string | null;
        shipping?: string | null;
    }>;
    importUrl: string;
    salesUrl: string;
};

export default function SaleDetail({
    sale,
    lines,
    importUrl,
    salesUrl,
    embedded,
}: Props) {
    return (
        <DataPage
            embedded={embedded}
            title={`${sale.kind === 'credit_note' ? 'Credit note' : 'Sale'} ${sale.external_id}`}
            description={`${sale.date} · ${sale.source} · ${sale.currency}${sale.simulated ? ' · Simulated data' : ''}`}
            back={{ label: 'Sales records', href: salesUrl }}
            actions={
                <Button asChild variant="outline">
                    <Link href={importUrl}>View source import</Link>
                </Button>
            }
        >
            <dl className="pixel-panel grid gap-3 p-4 text-sm sm:grid-cols-3">
                <div>
                    <dt className="text-xs text-muted-foreground">
                        Source import
                    </dt>
                    <dd className="mt-0.5 font-medium break-words">
                        {sale.importName}
                    </dd>
                </div>
                <div>
                    <dt className="text-xs text-muted-foreground">
                        Sales source
                    </dt>
                    <dd className="mt-0.5 font-medium">{sale.source}</dd>
                </div>
                <div>
                    <dt className="text-xs text-muted-foreground">
                        Dataset revision
                    </dt>
                    <dd className="mt-0.5 font-mono text-xs font-medium">
                        Revision {sale.revision}
                    </dd>
                </div>
                {(
                    [
                        ['Source status', sale.status],
                        ['Fiscal period', sale.fiscalPeriod],
                        ['Channel', sale.channel],
                        ['Region', sale.region],
                        ['Original invoice reference', sale.originalDocument],
                    ] as const
                )
                    .filter(([, value]) => value)
                    .map(([label, value]) => (
                        <div key={label}>
                            <dt className="text-xs text-muted-foreground">
                                {label}
                            </dt>
                            <dd className="mt-0.5 font-medium">{value}</dd>
                        </div>
                    ))}
            </dl>
            <div className="pixel-panel overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/60">
                        <tr>
                            {[
                                { label: 'Product', right: false },
                                { label: 'Line ID', right: false },
                                { label: 'Quantity', right: true },
                                { label: 'Unit price', right: true },
                                { label: 'Discount', right: true },
                                { label: 'Unit cost', right: true },
                                { label: 'Reported COGS', right: true },
                                { label: 'Shipping', right: true },
                                { label: 'CSV row', right: true },
                            ].map(({ label, right }) => (
                                <th
                                    key={label}
                                    scope="col"
                                    className={
                                        'px-4 py-3 font-medium whitespace-nowrap ' +
                                        (right ? 'text-right' : '')
                                    }
                                >
                                    {label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y">
                        {lines.data.map((line) => (
                            <tr key={line.id} className="tabular-nums">
                                <td className="px-4 py-3">
                                    <span className="block font-medium">
                                        {line.product}
                                    </span>
                                    <span className="font-mono text-xs text-muted-foreground">
                                        {line.sku}
                                    </span>
                                </td>
                                <td className="px-4 py-3 font-mono text-xs">
                                    {line.external_id}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    {line.quantity}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    {line.unit_price}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    {line.line_discount}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    {line.unit_cost ?? 'Unknown'}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    {line.reportedCogs ?? '—'}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    {line.shipping ?? '—'}
                                </td>
                                <td className="px-4 py-3 text-right">
                                    {line.row}
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <BusinessPagination page={lines} />
        </DataPage>
    );
}

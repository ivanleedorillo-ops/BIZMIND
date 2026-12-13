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
        currency: string;
        importName: string;
        revision: number;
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
            title={`Sale ${sale.external_id}`}
            description={`${sale.date} · ${sale.source} · ${sale.currency}`}
            back={{ label: 'Sales records', href: salesUrl }}
            actions={
                <Button asChild variant="outline">
                    <Link href={importUrl}>View source import</Link>
                </Button>
            }
        >
            <p className="text-sm text-muted-foreground">
                Imported from {sale.importName} · Dataset revision{' '}
                {sale.revision}
            </p>
            <div className="pixel-panel overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="border-b bg-muted/60">
                        <tr>
                            {[
                                'Product',
                                'Line ID',
                                'Quantity',
                                'Unit price',
                                'Discount',
                                'Unit cost',
                                'CSV row',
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
                        {lines.data.map((line) => (
                            <tr key={line.id} className="tabular-nums">
                                <td className="p-4">
                                    <span className="block font-medium">
                                        {line.product}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        {line.sku}
                                    </span>
                                </td>
                                <td className="p-4">{line.external_id}</td>
                                <td className="p-4">{line.quantity}</td>
                                <td className="p-4">{line.unit_price}</td>
                                <td className="p-4">{line.line_discount}</td>
                                <td className="p-4">
                                    {line.unit_cost ?? 'Unknown'}
                                </td>
                                <td className="p-4">{line.row}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <BusinessPagination page={lines} />
        </DataPage>
    );
}

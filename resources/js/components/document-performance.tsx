import { money } from '@/lib/sales-display';

export type DocumentDimensions = Partial<
    Record<
        'channel' | 'region',
        {
            name: string;
            revenue: string | null;
            gross_profit: string | null;
            shipping: string | null;
        }[]
    >
>;

export function DocumentPerformance({
    dimensions,
    currency,
    creditNotes,
    signedCreditNet,
}: {
    dimensions?: DocumentDimensions;
    currency: string;
    creditNotes?: number | null;
    signedCreditNet?: string | null;
}) {
    const tables = (
        [
            ['Sales channel', dimensions?.channel],
            ['Region', dimensions?.region],
        ] as const
    ).filter(([, rows]) => rows?.length);
    if (!creditNotes && tables.length === 0) return null;
    return (
        <section
            className="pixel-panel space-y-4 p-4"
            aria-label="Sales document performance"
        >
            <h2 className="font-semibold">Sales document performance</h2>
            {!!creditNotes && (
                <p className="text-sm">
                    {creditNotes.toLocaleString()} credit notes contributed{' '}
                    {money(signedCreditNet, currency)} to net sales. Purchase
                    counts and average sale value use sales documents.
                </p>
            )}
            {tables.map(([label, rows]) => (
                <div key={label} className="overflow-x-auto">
                    <table className="w-full text-left text-sm [&_td]:p-2 [&_th]:p-2">
                        <caption className="pb-2 text-left font-medium">
                            {label}
                        </caption>
                        <thead>
                            <tr className="border-b">
                                {[
                                    'Group',
                                    'Net sales',
                                    'Gross profit',
                                    'Shipping',
                                ].map((field) => (
                                    <th key={field} scope="col">
                                        {field}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {rows?.map((row) => (
                                <tr key={row.name} className="border-b">
                                    <th scope="row">{row.name}</th>
                                    <td>{money(row.revenue, currency)}</td>
                                    <td>{money(row.gross_profit, currency)}</td>
                                    <td>{money(row.shipping, currency)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ))}
        </section>
    );
}

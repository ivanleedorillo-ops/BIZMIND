import { money } from '@/lib/sales-display';

type Entry = {
    label: string;
    partial: boolean;
    months: number;
    net_revenue: string;
    gross_profit: string | null;
    gross_margin_pct: string | null;
    shipping: string | null;
    marketing: string | null;
    contribution_profit: string | null;
    order_counts: string | null;
    reported_order_value: string | null;
    refund_rate: string | null;
    recorded_growth_pct?: string | null;
    revenue_share: string | null;
};

export type SummaryPerformanceData = Partial<
    Record<
        | 'total'
        | 'year'
        | 'channel'
        | 'category'
        | 'channel_year'
        | 'store'
        | 'region',
        Entry[]
    >
>;

export function SummaryPerformance({
    data,
    currency,
    compact = false,
}: {
    data?: SummaryPerformanceData | null;
    currency: string;
    compact?: boolean;
}) {
    const total = data?.total?.[0];
    if (!total) return null;
    return (
        <section
            aria-label="Reported summary performance"
            className="pixel-panel space-y-4 p-4"
        >
            <h2 className="font-semibold">Reported summary performance</h2>
            <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {[
                    ['Net revenue', money(total.net_revenue, currency)],
                    [
                        'Contribution profit',
                        money(total.contribution_profit, currency),
                    ],
                    [
                        'Shipping and fulfillment',
                        money(total.shipping, currency),
                    ],
                    ['Marketing expenditure', money(total.marketing, currency)],
                    [
                        'Sum of reported orders',
                        total.order_counts == null
                            ? 'Unavailable'
                            : new Intl.NumberFormat().format(
                                  Number(total.order_counts),
                              ),
                    ],
                    [
                        'Net revenue per reported order',
                        money(total.reported_order_value, currency),
                    ],
                ].map(([label, value]) => (
                    <div key={label}>
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-medium">{value}</dd>
                    </div>
                ))}
            </dl>
            <p className="text-xs text-muted-foreground">
                Contribution covers the expenses supplied in the export.
                Reported order counts can overlap across groups.{' '}
                {total.partial &&
                    'Totals include amounts reported for an incomplete period.'}
            </p>
            {!compact &&
                (
                    [
                        ['year', 'Calendar years'],
                        ['channel', 'Sales channels'],
                        ['channel_year', 'Channels by calendar year'],
                        ['category', 'Product categories'],
                        ['store', 'Stores and branches'],
                        ['region', 'Regions'],
                    ] as const
                ).map(([dimension, title]) => {
                    const rows = data?.[dimension];
                    if (!rows?.length) return null;
                    return (
                        <div className="overflow-x-auto" key={dimension}>
                            <table className="w-full text-left text-xs">
                                <caption className="pb-2 text-left text-sm font-medium">
                                    {title}
                                </caption>
                                <thead>
                                    <tr className="border-b">
                                        {[
                                            'Group',
                                            'Net revenue',
                                            'Revenue share',
                                            ...(dimension === 'year' ||
                                            dimension === 'channel_year'
                                                ? ['Recorded YoY change']
                                                : []),
                                            'Gross margin',
                                            'Refund rate',
                                            'Contribution profit',
                                        ].map((label) => (
                                            <th
                                                className="p-2"
                                                scope="col"
                                                key={label}
                                            >
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row) => (
                                        <tr
                                            key={row.label}
                                            className="border-b"
                                        >
                                            <th
                                                scope="row"
                                                className="p-2 font-medium"
                                            >
                                                {row.label.replaceAll('_', ' ')}
                                                {row.partial
                                                    ? ' · Partial'
                                                    : ''}
                                            </th>
                                            <td className="p-2">
                                                {money(
                                                    row.net_revenue,
                                                    currency,
                                                )}
                                            </td>
                                            <td className="p-2">
                                                {row.revenue_share == null
                                                    ? 'Unavailable'
                                                    : `${row.revenue_share}%`}
                                            </td>
                                            {(dimension === 'year' ||
                                                dimension ===
                                                    'channel_year') && (
                                                <td className="p-2">
                                                    {row.recorded_growth_pct ==
                                                    null
                                                        ? 'Unavailable'
                                                        : `${row.recorded_growth_pct}%`}
                                                </td>
                                            )}
                                            <td className="p-2">
                                                {row.gross_margin_pct == null
                                                    ? 'Unavailable'
                                                    : `${row.gross_margin_pct}%`}
                                            </td>
                                            <td className="p-2">
                                                {row.refund_rate == null
                                                    ? 'Unavailable'
                                                    : `${row.refund_rate}%`}
                                            </td>
                                            <td className="p-2">
                                                {money(
                                                    row.contribution_profit,
                                                    currency,
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    );
                })}
        </section>
    );
}

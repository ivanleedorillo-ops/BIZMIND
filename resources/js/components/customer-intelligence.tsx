import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { csrfHeaders } from '@/lib/csrf';
import { money as formatMoney, percentage } from '@/lib/sales-display';

type Metrics = {
    net_revenue: string;
    gross_revenue: string;
    discounts: string;
    discount_rate: string | null;
    credit_net: string;
    cogs: string | null;
    gross_profit: string | null;
    gross_margin: string | null;
    shipping: string | null;
    after_shipping: string | null;
    after_shipping_margin: string | null;
    purchases: number;
};

type Period = Metrics & {
    period: string;
    complete_span?: boolean;
    actual_start?: string | null;
    actual_end?: string | null;
    calendar_start?: string | null;
    calendar_end?: string | null;
    selected_days?: number | null;
    calendar_days?: number | null;
    aggregation_level?: string;
    period_completeness?: string;
    coverage_status?: string;
};
type AnnualRevenue = { period: string; net_revenue: string | null } & Partial<
    Omit<Metrics, 'net_revenue'>
>;
type Account = Metrics & {
    label: string;
    first_purchase: string | null;
    last_purchase: string | null;
    last_activity: string | null;
    days_since_purchase_at_scope_end: number | null;
    annual_revenue: AnnualRevenue[];
};
type Driver = { label: string; prior: string; current: string; change: string };
type Dimension = {
    declines: Driver[];
    gains: Driver[];
    other_change: string;
};
export type CustomerScenario = {
    label: string;
    assumption: string;
    baseline: string;
    change: string;
    measure: string;
    baseline_label?: string;
    baseline_period?: string;
    method?: string;
    limitations?: string;
    seasonal_warning?: string;
};
export type CustomerIntelligenceData = {
    availability: string;
    identifier_sources: { source: string; state: string }[];
    observed_customers: number | null;
    repeat_customers: number | null;
    identified_documents: number;
    detailed_documents: number;
    concentration: Record<string, string | null>;
    accounts: Account[];
    years: Period[];
    quarters: Period[];
    months: Period[];
    dimensions: Record<
        string,
        (Metrics & { label: string; annual_revenue: AnnualRevenue[] })[]
    >;
    scope: { from: string; to: string; detailed_only: boolean };
    comparison: {
        from_year: number;
        to_year: number;
        status: string;
        change: string;
        change_pct: string | null;
        drivers: Record<string, Dimension>;
        first_observed_buyers: number;
        previously_observed_buyers: number;
        purchase_frequency_effect: string | null;
        purchase_value_effect: string | null;
        credit_effect: string;
        largest_account_decline:
            | (Driver &
                  Partial<Account> & {
                      prior_share: string | null;
                      other_accounts_change: string;
                      prior_profitability?: Period | null;
                      current_profitability?: Period | null;
                  })
            | null;
    } | null;
};

const states: Record<string, string> = {
    available: 'Customer IDs are mapped for the selected invoices.',
    partial:
        'Customer IDs are available for some invoices. Counts include identified accounts only.',
    absent: 'No supported customer identifier column was found in these imports.',
    present_unprocessed:
        'A customer identifier column exists in a saved import and still needs local mapping.',
    present_excluded:
        'A customer identifier column was excluded from the import mapping.',
    present_unmapped:
        'More than one customer ID column was detected. Choose the intended column in the import mapping.',
    present_unsupported:
        'Customer-related columns exist. A supported customer ID has not been mapped.',
    mapped_without_observations:
        'A customer ID column was mapped but there are no observed IDs in this selection.',
};

const periodColumns = [
    ['gross_revenue', 'Gross sales'],
    ['discounts', 'Discounts'],
    ['discount_rate', 'Discount %'],
    ['credit_net', 'Net credits'],
    ['net_revenue', 'Net revenue'],
    ['cogs', 'COGS'],
    ['gross_profit', 'Gross profit'],
    ['gross_margin', 'Gross margin %'],
    ['shipping', 'Shipping'],
    ['after_shipping', 'Gross profit after shipping'],
    ['after_shipping_margin', 'After-shipping margin %'],
] as const;

function calendarBoundsForPeriod(
    period: string,
    grain: 'years' | 'quarters' | 'months',
): [string, string] | null {
    const monthMatch = /^(\d{4})-(\d{2})$/.exec(period);
    if (grain === 'months' && monthMatch) {
        const y = Number(monthMatch[1]);
        const m = Number(monthMatch[2]);
        const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
        return [
            `${monthMatch[1]}-${monthMatch[2]}-01`,
            `${monthMatch[1]}-${monthMatch[2]}-${String(lastDay).padStart(2, '0')}`,
        ];
    }
    const quarterMatch = /^(\d{4})-Q([1-4])$/.exec(period);
    if (grain === 'quarters' && quarterMatch) {
        const y = Number(quarterMatch[1]);
        const q = Number(quarterMatch[2]);
        const startM = (q - 1) * 3 + 1;
        const endM = startM + 2;
        const lastDay = new Date(Date.UTC(y, endM, 0)).getUTCDate();
        return [
            `${quarterMatch[1]}-${String(startM).padStart(2, '0')}-01`,
            `${quarterMatch[1]}-${String(endM).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
        ];
    }
    if (/^\d{4}$/.test(period)) {
        return [`${period}-01-01`, `${period}-12-31`];
    }
    return null;
}

function inclusiveDays(
    start: string | null,
    end: string | null,
): number | null {
    if (!start || !end) return null;
    const s = Date.parse(`${start}T00:00:00Z`);
    const e = Date.parse(`${end}T00:00:00Z`);
    if (Number.isNaN(s) || Number.isNaN(e) || e < s) return null;
    return Math.round((e - s) / 86_400_000) + 1;
}

export function buildPeriodProfitabilityExport(
    data: CustomerIntelligenceData,
    grain: 'years' | 'quarters' | 'months',
    currency: string,
): { filename: string; rows: (string | number | null)[][] } {
    const periodRows = data[grain];
    const levelLabel =
        grain === 'years' ? 'year' : grain === 'quarters' ? 'quarter' : 'month';
    let hasPartial = false;

    const body = periodRows.map((row) => {
        const fallbackBounds = calendarBoundsForPeriod(row.period, grain);
        const calendarStart = row.calendar_start ?? fallbackBounds?.[0] ?? '';
        const calendarEnd = row.calendar_end ?? fallbackBounds?.[1] ?? '';
        const actualStart =
            row.actual_start ??
            (calendarStart && data.scope.from > calendarStart
                ? data.scope.from
                : calendarStart);
        const actualEnd =
            row.actual_end ??
            (calendarEnd && data.scope.to < calendarEnd
                ? data.scope.to
                : calendarEnd);
        const selectedDays =
            row.selected_days ?? inclusiveDays(actualStart, actualEnd);
        const calendarDays =
            row.calendar_days ?? inclusiveDays(calendarStart, calendarEnd);
        const isPartial =
            row.period_completeness === 'partial_period' ||
            row.complete_span === false ||
            (calendarStart !== '' && actualStart > calendarStart) ||
            (calendarEnd !== '' && actualEnd < calendarEnd);
        if (isPartial) hasPartial = true;

        const completeness = isPartial ? 'partial_period' : 'full_period';
        const periodDisplay = isPartial
            ? `${row.period} (Partial ${levelLabel}: ${actualStart} to ${actualEnd}${selectedDays !== null && calendarDays !== null ? `, ${selectedDays} of ${calendarDays} days` : ''})`
            : `${row.period} (Full calendar ${levelLabel})`;

        return [
            row.period,
            periodDisplay,
            data.scope.from,
            data.scope.to,
            actualStart,
            actualEnd,
            calendarStart,
            calendarEnd,
            selectedDays ?? '',
            calendarDays ?? '',
            row.aggregation_level ?? levelLabel,
            completeness,
            row.coverage_status ?? '',
            currency,
            ...periodColumns.map(([key]) => row[key]),
        ];
    });

    const filename = `bizmind-period-profitability-${grain}-${data.scope.from}-to-${data.scope.to}${hasPartial ? '-partial' : ''}.csv`;

    return {
        filename,
        rows: [
            [
                'Period',
                'Period display',
                'Selected range start',
                'Selected range end',
                'Actual start',
                'Actual end',
                'Calendar period start',
                'Calendar period end',
                'Selected days in period',
                'Calendar days in period',
                'Aggregation level',
                'Period completeness',
                'Coverage status',
                'Currency',
                ...periodColumns.map(([, label]) => label),
            ],
            ...body,
        ],
    };
}

function exportRows(filename: string, rows: (string | number | null)[][]) {
    const csv = rows
        .map((row) =>
            row
                .map((value) => {
                    const cell = String(value ?? '');
                    const dangerous =
                        /^[\s]*[=+@-]/.test(cell) &&
                        !/^-?\d+(\.\d+)?$/.test(cell);
                    return (
                        '"' +
                        (dangerous ? "'" : '') +
                        cell.replaceAll('"', '""') +
                        '"'
                    );
                })
                .join(','),
        )
        .join('\r\n');
    const url = URL.createObjectURL(
        new Blob([csv], { type: 'text/csv;charset=utf-8' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CustomerIntelligence({
    data,
    currency,
    compact = false,
    model,
    scenarios = [],
    historical = false,
    defaultCollapsed = false,
    accountResolutionUrl,
}: {
    data?: CustomerIntelligenceData | null;
    currency: string;
    compact?: boolean;
    model?: { label: string; basis: string } | null;
    scenarios?: CustomerScenario[];
    historical?: boolean;
    defaultCollapsed?: boolean;
    accountResolutionUrl?: string | null;
}) {
    const [grain, setGrain] = useState<'years' | 'quarters' | 'months'>(
        'years',
    );
    const [drilldown, setDrilldown] = useState('');
    const [lookupAccount, setLookupAccount] = useState('');
    const [expanded, setExpanded] = useState(!defaultCollapsed);
    if (!data || data.years.length === 0) return null;

    const money = (value: string | null | undefined) =>
        formatMoney(value, currency);
    const percent = (value: string | null) => percentage(value);
    const comparison = data.comparison;
    const major = comparison?.largest_account_decline;
    const profitability = [
        major?.prior_profitability,
        major?.current_profitability,
    ].filter((row) => row != null);
    const dimension =
        drilldown || (data.observed_customers === null ? 'channel' : 'account');
    const drivers = comparison?.drivers[dimension];
    const periodRows = data[grain];
    const printColumns = [
        'net_revenue',
        'gross_profit',
        'shipping',
        'after_shipping',
    ];
    const activeGroups = data.dimensions[dimension] ?? [];
    const cellClass = 'p-2 text-right whitespace-nowrap';

    return (
        <section
            className="space-y-4 rounded-md border bg-card p-4"
            aria-label="Revenue and customer intelligence"
        >
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                    <h2 className="font-semibold">
                        {historical
                            ? 'Historical revenue and customer intelligence'
                            : 'Revenue and customer intelligence'}
                    </h2>
                    {historical && (
                        <p className="text-sm">
                            Historical context · {data.scope.from} to{' '}
                            {data.scope.to}. The primary report totals use the
                            selected dates.
                        </p>
                    )}
                    {model && (
                        <p className="text-sm">
                            Operating model · {model.label}
                        </p>
                    )}
                    <p className="text-sm text-muted-foreground">
                        {states[data.availability]}
                    </p>
                    {data.scope.detailed_only && (
                        <p className="text-sm">
                            This section covers detailed invoices only. Summary
                            sales are shown separately.
                        </p>
                    )}
                </div>
                {defaultCollapsed && (
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        data-print-hidden
                        aria-expanded={expanded}
                        onClick={() => setExpanded((prev) => !prev)}
                        className="shrink-0 text-xs print:hidden"
                    >
                        {expanded
                            ? 'Collapse historical context'
                            : 'Expand full multi-year context'}
                    </Button>
                )}
            </div>
            <div
                className={
                    expanded ? 'space-y-4' : 'hidden space-y-4 print:block'
                }
            >
                {comparison && (
                    <div className="space-y-1 text-sm">
                        <p>
                            <strong>
                                {comparison.from_year} to {comparison.to_year}
                            </strong>{' '}
                            · Net revenue change {money(comparison.change)} (
                            {percent(comparison.change_pct)})
                        </p>
                        <p className="text-muted-foreground">
                            {comparison.status === 'confirmed'
                                ? 'Both years have confirmed reporting coverage.'
                                : 'Both years contain 12 recorded months. Source completeness is unconfirmed.'}
                        </p>
                        {major && Number(major.prior_share) >= 10 && (
                            <p>
                                <strong>{major.label}</strong> changed from{' '}
                                {money(major.prior)} to {money(major.current)}{' '}
                                and accounted for {percent(major.prior_share)}{' '}
                                of prior-year net revenue. Remaining sales
                                changed by {money(major.other_accounts_change)}.
                                Last recorded activity{' '}
                                {major.last_activity ?? 'unavailable'}.
                            </p>
                        )}
                    </div>
                )}
                {major && !compact && profitability.length > 0 && (
                    <section
                        className="space-y-2"
                        aria-label="Declining account profitability"
                    >
                        <h3 className="font-medium">
                            Profitability for {major.label}
                        </h3>
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b text-left">
                                    <th scope="col">Measure</th>
                                    {profitability.map((row) => (
                                        <th
                                            scope="col"
                                            key={row.period}
                                            className="text-right"
                                        >
                                            {row.period}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {periodColumns.map(([key, label]) => (
                                    <tr key={key} className="border-b">
                                        <th
                                            scope="row"
                                            className="py-1 text-left font-normal"
                                        >
                                            {label}
                                        </th>
                                        {profitability.map((row) => (
                                            <td
                                                className="py-1 text-right"
                                                key={row.period}
                                            >
                                                {key.endsWith('margin') ||
                                                key.endsWith('rate')
                                                    ? percent(row[key])
                                                    : money(row[key])}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                                <tr>
                                    <th
                                        scope="row"
                                        className="text-left font-normal"
                                    >
                                        Recorded purchases
                                    </th>
                                    {profitability.map((row) => (
                                        <td
                                            className="text-right"
                                            key={row.period}
                                        >
                                            {row.purchases}
                                        </td>
                                    ))}
                                </tr>
                            </tbody>
                        </table>
                        <p className="text-xs text-muted-foreground">
                            Discount rate uses gross sales as its denominator.
                            Both margins use net revenue. Net credits describe
                            recorded adjustments. The reason for a credit or
                            purchasing change requires separate evidence.
                        </p>
                    </section>
                )}
                {!compact && (
                    <>
                        {data.observed_customers !== null && (
                            <div className="space-y-1 text-sm">
                                <p>
                                    Observed accounts{' '}
                                    <strong>{data.observed_customers}</strong> ·
                                    Repeat buyers{' '}
                                    <strong>{data.repeat_customers}</strong> ·
                                    Identified documents{' '}
                                    {data.identified_documents} of{' '}
                                    {data.detailed_documents}
                                </p>
                                <p>
                                    Top 1 share{' '}
                                    {percent(data.concentration['1'])} · Top 5
                                    share {percent(data.concentration['5'])} ·
                                    Top 10 share{' '}
                                    {percent(data.concentration['10'])}
                                </p>
                                <p className="text-muted-foreground">
                                    Account labels are local to each sales
                                    source. First purchases and inactivity
                                    describe the selected records.
                                </p>
                            </div>
                        )}
                        {
                            <div className="flex flex-wrap items-center gap-2 print:hidden">
                                <label
                                    htmlFor="customer-periods"
                                    className="text-sm"
                                >
                                    Reporting periods
                                </label>
                                <select
                                    id="customer-periods"
                                    className="rounded border bg-background p-1 text-sm"
                                    value={grain}
                                    onChange={(event) =>
                                        setGrain(
                                            event.target.value as typeof grain,
                                        )
                                    }
                                >
                                    <option value="years">Annual</option>
                                    <option value="quarters">Quarterly</option>
                                    <option value="months">Monthly</option>
                                </select>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                        const exp =
                                            buildPeriodProfitabilityExport(
                                                data,
                                                grain,
                                                currency,
                                            );
                                        exportRows(exp.filename, exp.rows);
                                    }}
                                >
                                    Export periods
                                </Button>
                            </div>
                        }
                        <div className="overflow-auto print:overflow-visible">
                            <table className="w-full text-xs">
                                <caption className="sr-only">
                                    Period profitability
                                </caption>
                                <thead>
                                    <tr className="border-b text-left">
                                        <th className="p-2">Period</th>
                                        {periodColumns.map(([key, label]) => (
                                            <th
                                                key={key}
                                                className={
                                                    printColumns.includes(key)
                                                        ? 'p-2 text-right'
                                                        : 'p-2 text-right print:hidden'
                                                }
                                            >
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {periodRows.map((row) => (
                                        <tr
                                            className="border-b"
                                            key={row.period}
                                        >
                                            <th
                                                scope="row"
                                                className="p-2 text-left"
                                            >
                                                {row.period}
                                                {(row.period_completeness ===
                                                    'partial_period' ||
                                                    row.complete_span ===
                                                        false) && (
                                                    <span className="ml-1.5 inline-block rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-200">
                                                        Partial:{' '}
                                                        {row.actual_start &&
                                                        row.actual_end
                                                            ? `${row.actual_start} to ${row.actual_end}`
                                                            : `${data.scope.from} to ${data.scope.to}`}
                                                        {row.selected_days !=
                                                            null &&
                                                        row.calendar_days !=
                                                            null
                                                            ? ` (${row.selected_days}/${row.calendar_days}d)`
                                                            : ''}
                                                    </span>
                                                )}
                                            </th>
                                            {periodColumns.map(([key]) => (
                                                <td
                                                    key={key}
                                                    className={
                                                        printColumns.includes(
                                                            key,
                                                        )
                                                            ? cellClass
                                                            : cellClass +
                                                              ' print:hidden'
                                                    }
                                                >
                                                    {key.endsWith('margin') ||
                                                    key.endsWith('rate')
                                                        ? percent(row[key])
                                                        : money(row[key])}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                        <p className="text-xs text-muted-foreground">
                            Gross profit after shipping deducts mapped
                            fulfillment expenses from gross profit. Other
                            operating expenses may be excluded.
                        </p>
                        {comparison && (
                            <div className="space-y-2 text-sm">
                                <h3 className="font-medium">
                                    What moved revenue
                                </h3>
                                <p>
                                    Purchase frequency{' '}
                                    {money(
                                        comparison.purchase_frequency_effect,
                                    )}{' '}
                                    · Average purchase value{' '}
                                    {money(comparison.purchase_value_effect)} ·
                                    Net credits{' '}
                                    {money(comparison.credit_effect)}
                                </p>
                                {data.observed_customers !== null && (
                                    <p>
                                        First observed buyers{' '}
                                        {comparison.first_observed_buyers} ·
                                        Previously observed buyers{' '}
                                        {comparison.previously_observed_buyers}
                                    </p>
                                )}
                                <p className="text-muted-foreground">
                                    Each dimension explains the same change.
                                    Read each view separately. The figures
                                    measure financial changes and do not
                                    establish their causes.
                                </p>
                            </div>
                        )}
                        {(comparison ||
                            data.observed_customers !== null ||
                            activeGroups.length > 0) && (
                            <div className="space-y-3">
                                <label className="flex w-fit flex-wrap items-center gap-2 text-sm print:hidden">
                                    Break down by
                                    <select
                                        value={dimension}
                                        className="rounded border bg-background p-1"
                                        onChange={(event) =>
                                            setDrilldown(event.target.value)
                                        }
                                    >
                                        {Object.entries({
                                            account: 'Account',
                                            channel: 'Sales channel',
                                            segment: 'Customer segment',
                                            category: 'Category',
                                            product: 'Product',
                                            region: 'Region',
                                        }).map(([key, label]) => (
                                            <option value={key} key={key}>
                                                {label}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                {drivers && (
                                    <div className="overflow-auto">
                                        <table className="w-full text-xs">
                                            <caption className="sr-only">
                                                Largest gains and declines
                                            </caption>
                                            <thead>
                                                <tr className="border-b text-left">
                                                    <th className="p-2">
                                                        Largest recorded drivers
                                                    </th>
                                                    <th className={cellClass}>
                                                        {comparison?.from_year}
                                                    </th>
                                                    <th className={cellClass}>
                                                        {comparison?.to_year}
                                                    </th>
                                                    <th className={cellClass}>
                                                        Change
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {[
                                                    ...drivers.declines,
                                                    ...drivers.gains,
                                                ].map((row) => (
                                                    <tr
                                                        className="border-b"
                                                        key={row.label}
                                                    >
                                                        <th
                                                            className="p-2 text-left"
                                                            scope="row"
                                                        >
                                                            {row.label}
                                                        </th>
                                                        <td
                                                            className={
                                                                cellClass
                                                            }
                                                        >
                                                            {money(row.prior)}
                                                        </td>
                                                        <td
                                                            className={
                                                                cellClass
                                                            }
                                                        >
                                                            {money(row.current)}
                                                        </td>
                                                        <td
                                                            className={
                                                                cellClass
                                                            }
                                                        >
                                                            {money(row.change)}
                                                        </td>
                                                    </tr>
                                                ))}
                                                <tr>
                                                    <th
                                                        scope="row"
                                                        className="p-2 text-left"
                                                    >
                                                        Remaining change
                                                    </th>
                                                    <td
                                                        colSpan={3}
                                                        className={cellClass}
                                                    >
                                                        {money(
                                                            drivers.other_change,
                                                        )}
                                                    </td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                                {dimension === 'account' &&
                                    data.accounts.length > 0 && (
                                        <details className="rounded border p-3">
                                            <summary className="cursor-pointer text-sm font-medium">
                                                Top {data.accounts.length}{' '}
                                                observed accounts
                                            </summary>
                                            <div className="overflow-auto">
                                                <table className="w-full text-xs">
                                                    <thead>
                                                        <tr className="border-b">
                                                            {[
                                                                'Account',
                                                                'Net revenue',
                                                                'Purchases',
                                                                'First purchase',
                                                                'Last purchase',
                                                                'Days since purchase at cutoff',
                                                                'Discount %',
                                                                'Gross margin',
                                                                'After-shipping margin',
                                                                ...data.years.map(
                                                                    (year) =>
                                                                        year.period,
                                                                ),
                                                            ].map((label) => (
                                                                <th
                                                                    key={label}
                                                                    className="p-2"
                                                                >
                                                                    {label}
                                                                </th>
                                                            ))}
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {data.accounts.map(
                                                            (account) => (
                                                                <tr
                                                                    key={
                                                                        account.label
                                                                    }
                                                                    className="border-b text-center"
                                                                >
                                                                    <th
                                                                        scope="row"
                                                                        className="p-2"
                                                                    >
                                                                        {
                                                                            account.label
                                                                        }
                                                                    </th>
                                                                    <td>
                                                                        {money(
                                                                            account.net_revenue,
                                                                        )}
                                                                    </td>
                                                                    <td>
                                                                        {
                                                                            account.purchases
                                                                        }
                                                                    </td>
                                                                    <td>
                                                                        {account.first_purchase ??
                                                                            'Unavailable'}
                                                                    </td>
                                                                    <td>
                                                                        {account.last_purchase ??
                                                                            'Unavailable'}
                                                                    </td>
                                                                    <td>
                                                                        {account.days_since_purchase_at_scope_end ??
                                                                            'Unavailable'}
                                                                    </td>
                                                                    <td>
                                                                        {percent(
                                                                            account.discount_rate,
                                                                        )}
                                                                    </td>
                                                                    <td>
                                                                        {percent(
                                                                            account.gross_margin,
                                                                        )}
                                                                    </td>
                                                                    <td>
                                                                        {percent(
                                                                            account.after_shipping_margin,
                                                                        )}
                                                                    </td>
                                                                    {account.annual_revenue.map(
                                                                        (
                                                                            year,
                                                                        ) => (
                                                                            <td
                                                                                key={
                                                                                    year.period
                                                                                }
                                                                            >
                                                                                {money(
                                                                                    year.net_revenue,
                                                                                )}
                                                                            </td>
                                                                        ),
                                                                    )}
                                                                </tr>
                                                            ),
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                            {accountResolutionUrl && (
                                                <div
                                                    data-print-hidden
                                                    className="space-y-2 print:hidden"
                                                >
                                                    <label className="flex flex-wrap items-center gap-2 text-sm">
                                                        Private account lookup
                                                        <select
                                                            value={
                                                                lookupAccount ||
                                                                major?.label ||
                                                                data.accounts[0]
                                                                    ?.label
                                                            }
                                                            onChange={(event) =>
                                                                setLookupAccount(
                                                                    event.target
                                                                        .value,
                                                                )
                                                            }
                                                            className="rounded border bg-background p-1"
                                                        >
                                                            {[
                                                                ...new Set([
                                                                    ...(major
                                                                        ? [
                                                                              major.label,
                                                                          ]
                                                                        : []),
                                                                    ...data.accounts.map(
                                                                        (
                                                                            account,
                                                                        ) =>
                                                                            account.label,
                                                                    ),
                                                                ]),
                                                            ].map((label) => (
                                                                <option
                                                                    key={label}
                                                                >
                                                                    {label}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </label>
                                                    <AccountIdentity
                                                        key={
                                                            lookupAccount ||
                                                            major?.label ||
                                                            data.accounts[0]
                                                                .label
                                                        }
                                                        label={
                                                            lookupAccount ||
                                                            major?.label ||
                                                            data.accounts[0]
                                                                .label
                                                        }
                                                        url={
                                                            accountResolutionUrl
                                                        }
                                                    />
                                                </div>
                                            )}
                                        </details>
                                    )}
                                {activeGroups.length > 0 && (
                                    <details className="rounded border p-3">
                                        <summary className="cursor-pointer text-sm font-medium">
                                            Sales and fulfillment breakdown
                                        </summary>
                                        <div className="space-y-1 text-xs">
                                            {activeGroups.map((row) => (
                                                <div
                                                    key={row.label}
                                                    className="border-b p-2"
                                                >
                                                    <p>
                                                        <strong>
                                                            {row.label}
                                                        </strong>{' '}
                                                        · Net revenue{' '}
                                                        {money(row.net_revenue)}{' '}
                                                        · Shipping{' '}
                                                        {money(row.shipping)} ·
                                                        Gross profit after
                                                        shipping{' '}
                                                        {money(
                                                            row.after_shipping,
                                                        )}{' '}
                                                        (
                                                        {percent(
                                                            row.after_shipping_margin,
                                                        )}
                                                        )
                                                    </p>
                                                    <p>
                                                        {row.annual_revenue
                                                            .map(
                                                                (year) =>
                                                                    year.period +
                                                                    ' · net ' +
                                                                    money(
                                                                        year.net_revenue,
                                                                    ) +
                                                                    (year.gross_margin !==
                                                                    undefined
                                                                        ? ' · gross margin ' +
                                                                          percentage(
                                                                              year.gross_margin,
                                                                          ) +
                                                                          ' · discounts ' +
                                                                          percentage(
                                                                              year.discount_rate,
                                                                          ) +
                                                                          ' · after shipping ' +
                                                                          money(
                                                                              year.after_shipping,
                                                                          ) +
                                                                          ' · net credits ' +
                                                                          money(
                                                                              year.credit_net,
                                                                          )
                                                                        : ''),
                                                            )
                                                            .join(' · ')}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    </details>
                                )}
                            </div>
                        )}
                        {scenarios.length > 0 && (
                            <div className="space-y-2 text-sm">
                                <h3 className="font-medium">
                                    Conditional operating scenarios (separate
                                    from statistical forecasts)
                                </h3>
                                {scenarios.map((scenario) => (
                                    <div
                                        key={scenario.label}
                                        className="space-y-1"
                                    >
                                        <p>
                                            <strong>{scenario.label}.</strong>{' '}
                                            {scenario.assumption} Calculated
                                            change {money(scenario.change)} in{' '}
                                            {scenario.measure} using a{' '}
                                            {money(scenario.baseline)}{' '}
                                            {scenario.baseline_label ??
                                                'baseline'}
                                            .
                                            {scenario.baseline_period && (
                                                <>
                                                    {' '}
                                                    Baseline period{' '}
                                                    {scenario.baseline_period}.
                                                </>
                                            )}
                                            {scenario.method && (
                                                <> {scenario.method}</>
                                            )}
                                        </p>
                                        {scenario.seasonal_warning && (
                                            <p className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs text-foreground">
                                                {scenario.seasonal_warning}
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}

function AccountIdentity({ label, url }: { label: string; url: string }) {
    const [identity, setIdentity] = useState<{
        identifier: string;
        source: string;
    } | null>(null);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState(false);

    async function reveal() {
        setPending(true);
        setError(false);
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    ...csrfHeaders(),
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ account: label }),
                cache: 'no-store',
            });
            if (!response.ok) throw new Error();
            setIdentity(await response.json());
        } catch {
            setError(true);
        } finally {
            setPending(false);
        }
    }

    return (
        <div data-print-hidden className="space-y-1 print:hidden">
            {identity ? (
                <>
                    <p role="status" className="text-sm">
                        Private source ID <strong>{identity.identifier}</strong>{' '}
                        · {identity.source}
                    </p>
                    <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setIdentity(null)}
                    >
                        Hide source ID
                    </Button>
                </>
            ) : (
                <Button
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() => void reveal()}
                >
                    Reveal source account ID
                </Button>
            )}
            {error && (
                <p role="status" className="text-sm">
                    The source identifier could not be verified.
                </p>
            )}
        </div>
    );
}

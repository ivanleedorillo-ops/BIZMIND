<?php

namespace App\Services\DataImport;

final class DatasetClassifier
{
    public const TYPE_DETAILED = 'detailed';

    public const TYPE_LINES_NO_ID = 'lines_no_id';

    public const TYPE_DAILY_SUMMARY = 'daily_summary';

    public const TYPE_MONTHLY_SUMMARY = 'monthly_summary';

    public const TYPE_PRODUCT_SUMMARY = 'product_summary';

    public const TYPE_WIDE_FORMAT = 'wide_format';

    public const TYPE_UNSUPPORTED = 'unsupported';

    public const LABELS = [
        self::TYPE_DETAILED => 'Detailed sales transactions',
        self::TYPE_LINES_NO_ID => 'Sales lines (auto-generated IDs)',
        self::TYPE_DAILY_SUMMARY => 'Daily sales summary',
        self::TYPE_MONTHLY_SUMMARY => 'Calendar-period sales summary',
        self::TYPE_PRODUCT_SUMMARY => 'Product sales summary',
        self::TYPE_WIDE_FORMAT => 'Wide-format sales report',
        self::TYPE_UNSUPPORTED => 'Unsupported non-sales file',
    ];

    /**
     * Deterministically classify a profiled CSV + semantic column mapping into Types A–G.
     * Supports both dated and undated Product Sales Summaries (Type E) regardless of row count.
     *
     * @param  array<string, mixed>  $profile  Output from CsvFileInspector::inspect()
     * @param  array<string, int|null>  $mapping  Proposed column mapping
     * @return array{type: string, label: string, supported: bool, chronological: bool, reason: string, capabilities: list<string>, limitations: list<string>}
     */
    public function classify(array $profile, array $mapping): array
    {
        $headersLower = array_map(
            static fn (array $col) => strtolower(trim((string) $col['header'])),
            $profile['columns'],
        );

        $hasSaleId = ($mapping['sale_id'] ?? null) !== null;
        $hasDate = ($mapping['sale_date'] ?? null) !== null;
        $hasPeriod = ($mapping['period'] ?? null) !== null;
        $hasSku = ($mapping['sku'] ?? null) !== null;
        $hasProduct = ($mapping['product_name'] ?? null) !== null;
        $hasQty = ($mapping['quantity'] ?? null) !== null;
        $hasPrice = ($mapping['unit_price'] ?? null) !== null;
        $hasRevenue = ($mapping['revenue'] ?? $mapping['gross_revenue'] ?? null) !== null;
        $hasUnitCost = ($mapping['unit_cost'] ?? null) !== null;
        $hasTotalCost = ($mapping['total_cost'] ?? null) !== null;
        $hasGrossProfit = ($mapping['gross_profit'] ?? null) !== null;
        $hasCost = $hasUnitCost || $hasTotalCost || $hasGrossProfit;
        $wideMonths = $profile['wide_month_columns'] ?? [];

        // Detect clearly unsupported non-sales files (inventory, payroll, expenses, contacts/suppliers)
        $unsupportedReason = $this->detectUnsupportedReason($headersLower, $hasDate || $hasPeriod, $hasPrice || $hasRevenue, count($wideMonths));
        if ($unsupportedReason !== null) {
            return [
                'type' => self::TYPE_UNSUPPORTED,
                'label' => self::LABELS[self::TYPE_UNSUPPORTED],
                'supported' => false,
                'chronological' => false,
                'reason' => $unsupportedReason,
                'capabilities' => [],
                'limitations' => [$unsupportedReason],
            ];
        }

        // Type F — Wide-format sales report (Product + 2+ month columns with numeric values)
        if (count($wideMonths) >= 2 && ($hasProduct || $hasSku) && ! $hasDate && ! $hasPeriod) {
            return $this->describeType(self::TYPE_WIDE_FORMAT, $profile, $mapping);
        }

        // A document ID and an exact date identify transactions even when a fiscal period accompanies them.
        if ($hasSaleId && $hasDate && ($hasSku || $hasProduct) && ($hasQty || $hasPrice || $hasRevenue)) {
            return $this->describeType(self::TYPE_DETAILED, $profile, $mapping);
        }

        // Type E (Dated) — Product Sales Summary with Month/Period column
        if ($hasPeriod && ($hasProduct || $hasSku) && ($hasRevenue || ($hasQty && $hasPrice))) {
            return $this->describeType(self::TYPE_PRODUCT_SUMMARY, $profile, $mapping);
        }

        // Type D — Monthly Sales Summary (Month/Period + Revenue, no product/SKU)
        if ($hasPeriod && ! $hasProduct && ! $hasSku && $hasRevenue) {
            return $this->describeType(self::TYPE_MONTHLY_SUMMARY, $profile, $mapping);
        }

        // Type C — Daily Sales Summary (Date + Revenue, no product/SKU and no sale ID)
        if ($hasDate && ! $hasProduct && ! $hasSku && ! $hasSaleId && $hasRevenue) {
            return $this->describeType(self::TYPE_DAILY_SUMMARY, $profile, $mapping);
        }

        // Type B — Sales Lines Without Identifiers (Date + Product/SKU + Qty/Price/Revenue, missing Sale ID)
        if (! $hasSaleId && $hasDate && ($hasSku || $hasProduct) && ($hasQty || $hasPrice || $hasRevenue)) {
            return $this->describeType(self::TYPE_LINES_NO_ID, $profile, $mapping);
        }

        // Type E (Undated) — Aggregated Product Sales Summary without transaction dates or receipt IDs.
        // Works for 2 rows or 100,000 rows: evaluates semantic aggregate signals (units sold, net/total revenue,
        // COGS/total cost, gross profit, or product-grouped uniqueness) rather than row count.
        if (! $hasSaleId && ! $hasDate && ! $hasPeriod && ($hasProduct || $hasSku) && ($hasRevenue || ($hasQty && $hasPrice))) {
            $hasAggregateSignals = $hasRevenue
                || $hasTotalCost
                || $hasGrossProfit
                || $this->hasAggregateHeaderSignals($headersLower)
                || $this->hasProductUniquenessSignal($profile, $mapping);

            if ($hasAggregateSignals) {
                return $this->describeType(self::TYPE_PRODUCT_SUMMARY, $profile, $mapping);
            }
        }

        // Fallback if sales signals are partially present (needs clarification rather than outright unsupported)
        if ($hasDate || $hasPeriod || $hasPrice || $hasRevenue || ($hasQty && ($hasProduct || $hasSku))) {
            return [
                'type' => $hasSaleId ? self::TYPE_DETAILED : self::TYPE_LINES_NO_ID,
                'label' => self::LABELS[$hasSaleId ? self::TYPE_DETAILED : self::TYPE_LINES_NO_ID],
                'supported' => true,
                'chronological' => true,
                'reason' => 'Partial sales signals detected; additional column clarification is required before importing.',
                'capabilities' => $hasCost ? ['gross_profit_and_margin'] : [],
                'limitations' => ['Required sales fields could not all be identified automatically.'],
            ];
        }

        return [
            'type' => self::TYPE_UNSUPPORTED,
            'label' => self::LABELS[self::TYPE_UNSUPPORTED],
            'supported' => false,
            'chronological' => false,
            'reason' => 'This file does not appear to contain sales dates, periods, prices, or revenue columns needed for business sales analysis.',
            'capabilities' => [],
            'limitations' => ['No recognizable sales metrics or date/period columns were detected.'],
        ];
    }

    /**
     * Build accurate capabilities, limitations, chronological status, and human-friendly summary
     * for any supported dataset type (used by both auto-classification and manual user overrides).
     *
     * @param  array<string, mixed>  $profile
     * @param  array<string, int|null>  $mapping
     * @return array{type: string, label: string, supported: bool, chronological: bool, reason: string, capabilities: list<string>, limitations: list<string>}
     */
    public function describeType(string $type, array $profile, array $mapping): array
    {
        $hasDate = ($mapping['sale_date'] ?? null) !== null;
        $hasPeriod = ($mapping['period'] ?? null) !== null;
        $hasSku = ($mapping['sku'] ?? null) !== null;
        $hasCost = ($mapping['unit_cost'] ?? null) !== null
            || ($mapping['total_cost'] ?? null) !== null
            || ($mapping['gross_profit'] ?? null) !== null;
        $wideMonths = $profile['wide_month_columns'] ?? [];

        return match ($type) {
            self::TYPE_WIDE_FORMAT => [
                'type' => self::TYPE_WIDE_FORMAT,
                'label' => self::LABELS[self::TYPE_WIDE_FORMAT],
                'supported' => true,
                'chronological' => true,
                'reason' => 'Detected product rows with '.count($wideMonths).' monthly revenue columns; will normalize into long-format monthly product summaries.',
                'capabilities' => ['monthly_revenue_trends', 'product_performance', 'summary_reporting'],
                'limitations' => [
                    'Aggregated monthly report: individual receipt transactions and daily breakdowns are not available.',
                    'Product costs are absent — gross profit and margin analysis are unavailable.',
                ],
            ],
            self::TYPE_PRODUCT_SUMMARY => $this->describeProductSummary($hasDate || $hasPeriod, $hasCost),
            self::TYPE_MONTHLY_SUMMARY => [
                'type' => self::TYPE_MONTHLY_SUMMARY,
                'label' => self::LABELS[self::TYPE_MONTHLY_SUMMARY],
                'supported' => true,
                'chronological' => true,
                'reason' => 'Detected calendar-period sales aggregates without individual products or receipts.',
                'capabilities' => array_values(array_filter([
                    'monthly_revenue_trends',
                    'summary_reporting',
                    'time_series_forecasting',
                    $hasCost ? 'gross_profit_and_margin' : null,
                ])),
                'limitations' => array_values(array_filter([
                    ($mapping['category'] ?? null) !== null
                        ? 'Category totals are reported. Product-level rankings and individual receipts are unavailable.'
                        : 'Product and category rankings and individual receipts are unavailable.',
                    ! $hasCost ? 'Product costs are absent — gross profit and margin analysis are unavailable.' : null,
                ])),
            ],
            self::TYPE_DAILY_SUMMARY => [
                'type' => self::TYPE_DAILY_SUMMARY,
                'label' => self::LABELS[self::TYPE_DAILY_SUMMARY],
                'supported' => true,
                'chronological' => true,
                'reason' => 'Detected daily total sales summary without product breakdown.',
                'capabilities' => array_values(array_filter([
                    'daily_revenue_trends',
                    'time_series_forecasting',
                    'summary_reporting',
                    $hasCost ? 'gross_profit_and_margin' : null,
                ])),
                'limitations' => array_values(array_filter([
                    'Aggregate daily sales only: product-level performance, category rankings, and basket size metrics are unavailable.',
                    ! $hasCost ? 'Product costs are absent — gross profit and margin analysis are unavailable.' : null,
                ])),
            ],
            self::TYPE_DETAILED => [
                'type' => self::TYPE_DETAILED,
                'label' => self::LABELS[self::TYPE_DETAILED],
                'supported' => true,
                'chronological' => true,
                'reason' => 'Detected detailed transaction-level sales records.',
                'capabilities' => array_values(array_filter([
                    'daily_revenue_trends',
                    'product_performance',
                    'transaction_analysis',
                    'time_series_forecasting',
                    $hasCost ? 'gross_profit_and_margin' : null,
                ])),
                'limitations' => array_values(array_filter([
                    ! $hasCost ? 'Unit costs are absent — gross profit and margin analysis are unavailable.' : null,
                    ! $hasSku ? 'Product SKUs are missing — deterministic internal SKUs (BIZ-SKU-...) will be matched or assigned.' : null,
                ])),
            ],
            self::TYPE_LINES_NO_ID => [
                'type' => self::TYPE_LINES_NO_ID,
                'label' => self::LABELS[self::TYPE_LINES_NO_ID],
                'supported' => true,
                'chronological' => true,
                'reason' => 'Detected line-level sales records without receipt/sale IDs; stable synthetic internal IDs will be generated.',
                'capabilities' => array_values(array_filter([
                    'daily_revenue_trends',
                    'product_performance',
                    'time_series_forecasting',
                    $hasCost ? 'gross_profit_and_margin' : null,
                ])),
                'limitations' => array_values(array_filter([
                    'Sale IDs are generated synthetically — actual receipt counts and average basket size per transaction are not supported.',
                    ! $hasCost ? 'Unit costs are absent — gross profit and margin analysis are unavailable.' : null,
                    ! $hasSku ? 'Product SKUs are missing — deterministic internal SKUs (BIZ-SKU-...) will be matched or assigned.' : null,
                ])),
            ],
            default => [
                'type' => self::TYPE_UNSUPPORTED,
                'label' => self::LABELS[self::TYPE_UNSUPPORTED],
                'supported' => false,
                'chronological' => false,
                'reason' => 'Unsupported dataset type.',
                'capabilities' => [],
                'limitations' => ['Unsupported dataset type.'],
            ],
        };
    }

    /** @return array{type: string, label: string, supported: bool, chronological: bool, reason: string, capabilities: list<string>, limitations: list<string>} */
    private function describeProductSummary(bool $hasChronology, bool $hasCost): array
    {
        if ($hasChronology) {
            return [
                'type' => self::TYPE_PRODUCT_SUMMARY,
                'label' => self::LABELS[self::TYPE_PRODUCT_SUMMARY],
                'supported' => true,
                'chronological' => true,
                'reason' => 'Mira detected a period-grouped product sales summary containing aggregated product quantities, revenue'.($hasCost ? ', and product costs' : '').'.',
                'capabilities' => array_values(array_filter([
                    'monthly_revenue_trends',
                    'product_performance',
                    'summary_reporting',
                    $hasCost ? 'gross_profit_and_margin' : null,
                ])),
                'limitations' => array_values(array_filter([
                    'Summarized period records: individual receipts and daily transaction baskets are not reconstructed.',
                    ! $hasCost ? 'Product costs are absent — gross profit and margin analysis are unavailable.' : null,
                ])),
            ];
        }

        return [
            'type' => self::TYPE_PRODUCT_SUMMARY,
            'label' => self::LABELS[self::TYPE_PRODUCT_SUMMARY],
            'supported' => true,
            'chronological' => false,
            'reason' => 'Mira detected a product-level sales report containing aggregated product quantities, revenue'.($hasCost ? ', and costs' : '').'. Individual transaction dates are not included; this dataset supports product performance, revenue, profitability, and strategic business recommendations. Revenue growth and time-series forecasting are unavailable until chronological sales information is provided.',
            'capabilities' => array_values(array_filter([
                'product_performance',
                'summary_reporting',
                $hasCost ? 'gross_profit_and_margin' : null,
            ])),
            'limitations' => array_values(array_filter([
                'Reporting dates are not included — revenue trends, period growth, weekday patterns, and time-series forecasting are unavailable.',
                'Aggregated product totals: individual receipts and basket sizes are not reconstructed.',
                ! $hasCost ? 'Product costs are absent — gross profit and margin analysis are unavailable.' : null,
            ])),
        ];
    }

    /** @param list<string> $headersLower */
    private function hasAggregateHeaderSignals(array $headersLower): bool
    {
        $joined = implode(' ', $headersLower);

        return preg_match('/\b(units[\s_-]*sold|qty[\s_-]*sold|quantity[\s_-]*sold|net[\s_-]*revenue|gross[\s_-]*revenue|total[\s_-]*revenue|total[\s_-]*sales|net[\s_-]*sales|cost[\s_-]*of[\s_-]*goods|cogs|total[\s_-]*cost|cost[\s_-]*of[\s_-]*sales|gross[\s_-]*profit|gross[\s_-]*margin|summary)\b/i', $joined) === 1;
    }

    /**
     * Check whether the product column exhibits high uniqueness (typical of product-grouped summaries
     * regardless of whether there are 4 products or 5,000 products).
     *
     * @param  array<string, mixed>  $profile
     * @param  array<string, int|null>  $mapping
     */
    private function hasProductUniquenessSignal(array $profile, array $mapping): bool
    {
        $idx = $mapping['product_name'] ?? $mapping['sku'] ?? null;
        if ($idx === null || ! isset($profile['columns'][$idx])) {
            return false;
        }
        $ratio = (float) ($profile['columns'][$idx]['uniqueness_ratio'] ?? 0.0);

        return $ratio >= 0.85;
    }

    /** @param list<string> $headers */
    private function detectUnsupportedReason(array $headers, bool $hasTime, bool $hasMoney, int $wideMonths): ?string
    {
        $joined = implode(' ', $headers);
        $hasSalesSignal = preg_match('/\b(sale|sales|revenue|price|selling|sold|receipt|invoice|order|benta|presyo)\b/i', $joined) === 1;

        if (! $hasSalesSignal && $wideMonths < 2) {
            if (preg_match('/\b(stock_on_hand|on_hand|reorder_level|warehouse|bin_location|stock_qty|stock_level|inventory_count)\b/i', $joined) === 1) {
                return 'This file appears to be an inventory stock list rather than a sales export. BIZMIND currently analyzes historical sales transactions or sales summaries.';
            }
            if (preg_match('/\b(salary|payroll|employee_id|overtime|net_pay|gross_pay|sss|philhealth|pagibig|hourly_rate)\b/i', $joined) === 1) {
                return 'This file appears to be a payroll or HR sheet rather than sales data. Payroll records cannot be imported into sales analytics.';
            }
            if (preg_match('/\b(expense_category|vendor|payee|utility_bill|rent_expense|disbursement|voucher_no)\b/i', $joined) === 1) {
                return 'This file appears to be an expense ledger rather than customer sales data. Expense-only files are not yet supported for sales forecasting.';
            }
            if (! $hasTime && ! $hasMoney && preg_match('/\b(email|phone|mobile|address|contact_person|supplier_name|customer_name)\b/i', $joined) === 1) {
                return 'This file appears to be a customer or supplier contact directory without sales records.';
            }
        }

        return null;
    }
}

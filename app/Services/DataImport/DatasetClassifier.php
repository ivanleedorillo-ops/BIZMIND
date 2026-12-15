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
        self::TYPE_MONTHLY_SUMMARY => 'Monthly sales summary',
        self::TYPE_PRODUCT_SUMMARY => 'Product sales summary',
        self::TYPE_WIDE_FORMAT => 'Wide-format sales report',
        self::TYPE_UNSUPPORTED => 'Unsupported non-sales file',
    ];

    /**
     * @param  array<string, mixed>  $profile  Output from CsvFileInspector::inspect()
     * @param  array<string, int|null>  $mapping  Proposed column mapping (including revenue, period, discount_percent)
     * @return array{type: string, label: string, supported: bool, reason: string, capabilities: list<string>, limitations: list<string>}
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
        $hasRevenue = ($mapping['revenue'] ?? null) !== null;
        $hasCost = ($mapping['unit_cost'] ?? null) !== null;
        $wideMonths = $profile['wide_month_columns'] ?? [];

        // Detect clearly unsupported non-sales files (inventory, payroll, expenses, contacts/suppliers)
        $unsupportedReason = $this->detectUnsupportedReason($headersLower, $hasDate || $hasPeriod, $hasPrice || $hasRevenue, count($wideMonths));
        if ($unsupportedReason !== null) {
            return [
                'type' => self::TYPE_UNSUPPORTED,
                'label' => self::LABELS[self::TYPE_UNSUPPORTED],
                'supported' => false,
                'reason' => $unsupportedReason,
                'capabilities' => [],
                'limitations' => [$unsupportedReason],
            ];
        }

        // Type F — Wide-format sales report (Product + 2+ month columns with numeric values)
        if (count($wideMonths) >= 2 && ($hasProduct || $hasSku) && ! $hasDate && ! $hasPeriod) {
            return [
                'type' => self::TYPE_WIDE_FORMAT,
                'label' => self::LABELS[self::TYPE_WIDE_FORMAT],
                'supported' => true,
                'reason' => 'Detected product rows with '.count($wideMonths).' monthly revenue columns; will normalize into long-format monthly product summaries.',
                'capabilities' => ['monthly_revenue_trends', 'product_performance', 'summary_reporting'],
                'limitations' => [
                    'Aggregated monthly report: individual receipt transactions and daily breakdowns are not available.',
                    'Unit costs are absent — gross profit and margin analysis are unavailable.',
                ],
            ];
        }

        // Type E — Product Sales Summary (Month/Period + Product + Revenue or Units+Price)
        if ($hasPeriod && ($hasProduct || $hasSku) && ($hasRevenue || ($hasQty && $hasPrice))) {
            return [
                'type' => self::TYPE_PRODUCT_SUMMARY,
                'label' => self::LABELS[self::TYPE_PRODUCT_SUMMARY],
                'supported' => true,
                'reason' => 'Detected monthly product-level summary records.',
                'capabilities' => ['monthly_revenue_trends', 'product_performance', 'summary_reporting'],
                'limitations' => array_values(array_filter([
                    'Summarized period records: individual receipts and daily sales are not reconstructed.',
                    ! $hasCost ? 'Unit costs are absent — gross profit and margin analysis are unavailable.' : null,
                ])),
            ];
        }

        // Type D — Monthly Sales Summary (Month/Period + Revenue, no product/SKU)
        if ($hasPeriod && ! $hasProduct && ! $hasSku && $hasRevenue) {
            return [
                'type' => self::TYPE_MONTHLY_SUMMARY,
                'label' => self::LABELS[self::TYPE_MONTHLY_SUMMARY],
                'supported' => true,
                'reason' => 'Detected monthly total revenue summary without product breakdown.',
                'capabilities' => array_values(array_filter([
                    'monthly_revenue_trends',
                    'summary_reporting',
                    'time_series_forecasting',
                    $hasCost ? 'gross_profit_and_margin' : null,
                ])),
                'limitations' => array_values(array_filter([
                    'Aggregate monthly revenue only: product-level rankings, category analysis, and daily transactions are unavailable.',
                    ! $hasCost ? 'Unit costs are absent — gross profit and margin analysis are unavailable.' : null,
                ])),
            ];
        }

        // Type C — Daily Sales Summary (Date + Revenue, no product/SKU and no sale ID; optional units/cost)
        if ($hasDate && ! $hasProduct && ! $hasSku && ! $hasSaleId && $hasRevenue) {
            return [
                'type' => self::TYPE_DAILY_SUMMARY,
                'label' => self::LABELS[self::TYPE_DAILY_SUMMARY],
                'supported' => true,
                'reason' => 'Detected daily total sales summary without product breakdown.',
                'capabilities' => array_values(array_filter([
                    'daily_revenue_trends',
                    'time_series_forecasting',
                    'summary_reporting',
                    $hasCost ? 'gross_profit_and_margin' : null,
                ])),
                'limitations' => array_values(array_filter([
                    'Aggregate daily sales only: product-level performance, category rankings, and basket size metrics are unavailable.',
                    ! $hasCost ? 'Unit costs are absent — gross profit and margin analysis are unavailable.' : null,
                ])),
            ];
        }

        // Type A — Detailed Sales Transactions (has Sale ID + Date + Product/SKU + numeric sales columns)
        if ($hasSaleId && $hasDate && ($hasSku || $hasProduct) && ($hasQty || $hasPrice || $hasRevenue)) {
            return [
                'type' => self::TYPE_DETAILED,
                'label' => self::LABELS[self::TYPE_DETAILED],
                'supported' => true,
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
            ];
        }

        // Type B — Sales Lines Without Identifiers (Date + Product/SKU + Qty/Price/Revenue, missing Sale ID)
        if (! $hasSaleId && $hasDate && ($hasSku || $hasProduct) && ($hasQty || $hasPrice || $hasRevenue)) {
            return [
                'type' => self::TYPE_LINES_NO_ID,
                'label' => self::LABELS[self::TYPE_LINES_NO_ID],
                'supported' => true,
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
            ];
        }

        // Fallback if sales signals are partially present (needs clarification rather than outright unsupported)
        if ($hasDate || $hasPeriod || $hasPrice || $hasRevenue || ($hasQty && ($hasProduct || $hasSku))) {
            return [
                'type' => $hasSaleId ? self::TYPE_DETAILED : self::TYPE_LINES_NO_ID,
                'label' => self::LABELS[$hasSaleId ? self::TYPE_DETAILED : self::TYPE_LINES_NO_ID],
                'supported' => true,
                'reason' => 'Partial sales signals detected; additional column clarification is required before importing.',
                'capabilities' => [],
                'limitations' => ['Required sales fields could not all be identified automatically.'],
            ];
        }

        return [
            'type' => self::TYPE_UNSUPPORTED,
            'label' => self::LABELS[self::TYPE_UNSUPPORTED],
            'supported' => false,
            'reason' => 'This file does not appear to contain sales dates, periods, prices, or revenue columns needed for business sales analysis.',
            'capabilities' => [],
            'limitations' => ['No recognizable sales metrics or date/period columns were detected.'],
        ];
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

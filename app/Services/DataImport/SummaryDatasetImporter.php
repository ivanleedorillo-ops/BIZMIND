<?php

namespace App\Services\DataImport;

use App\Models\Business;
use App\Models\DataImport;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use InvalidArgumentException;

final class SummaryDatasetImporter
{
    public const SUMMARY_TYPES = [
        DatasetClassifier::TYPE_DAILY_SUMMARY,
        DatasetClassifier::TYPE_MONTHLY_SUMMARY,
        DatasetClassifier::TYPE_PRODUCT_SUMMARY,
        DatasetClassifier::TYPE_WIDE_FORMAT,
    ];

    public static function isSummaryType(string $type): bool
    {
        return in_array($type, self::SUMMARY_TYPES, true);
    }

    /**
     * Inspect (and optionally commit) aggregated sales datasets (Types C, D, E, F) into `sales_summaries`
     * without ever creating fictitious transaction records or inventing dates on undated product summaries.
     *
     * @param  array<string, int|null>  $mapping
     * @param  array<string, mixed>  $profile
     * @return array<string, mixed>
     */
    public function process(
        Business $business,
        CsvFile $csv,
        string $datasetType,
        string $source,
        array $mapping,
        array $profile,
        string $dateFormat = 'Y-m-d',
        string $decimalMark = '.',
        ?int $wideYear = null,
        ?DataImport $commitImport = null,
        ?int $replacingImport = null,
    ): array {
        $errors = [];
        $errorCount = 0;
        $addError = static function (int $row, string $message) use (&$errors, &$errorCount): void {
            $errorCount++;
            if (count($errors) < 60) {
                $errors[] = ['row' => $row, 'message' => $message];
            }
        };

        $records = [];
        $rowCount = 0;
        $skippedSummaryRows = 0;
        $totalNetRevenue = BigDecimal::zero();
        $totalCostSum = BigDecimal::zero();
        $costedRows = 0;
        $minDate = null;
        $maxDate = null;
        $hasUndatedRows = false;
        $currency = $business->currency_code;
        $asOf = now($business->timezone)->toDateString();

        $wideMonths = $profile['wide_month_columns'] ?? [];
        $resolvedYear = $wideYear ?? (int) now()->year;

        foreach ($csv->rows() as $row => $cells) {
            if ($cells === null) {
                $rowCount++;
                $addError($row, 'Check the column count and CSV quoting on this record.');

                continue;
            }
            if (CsvFile::isRepeatedHeader($cells, $csv->headers)) {
                continue;
            }
            if (CsvFile::isSummaryRow($cells)) {
                $skippedSummaryRows++;

                continue;
            }
            $rowCount++;

            try {
                if ($datasetType === DatasetClassifier::TYPE_WIDE_FORMAT) {
                    $unpivoted = $this->extractWideRow($row, $cells, $mapping, $wideMonths, $resolvedYear, $decimalMark, $source, $currency, $asOf);
                    foreach ($unpivoted as $item) {
                        $records[] = $item;
                        $totalNetRevenue = $totalNetRevenue->plus(BigDecimal::of($item['net_revenue']));
                        if ($item['total_cost'] !== null) {
                            $costedRows++;
                            $totalCostSum = $totalCostSum->plus(BigDecimal::of($item['total_cost']));
                        }
                        if ($item['period_start'] !== null && $item['period_end'] !== null) {
                            $minDate = $minDate === null || $item['period_start'] < $minDate ? $item['period_start'] : $minDate;
                            $maxDate = $maxDate === null || $item['period_end'] > $maxDate ? $item['period_end'] : $maxDate;
                        }
                    }
                } else {
                    $item = $this->extractSummaryRow($row, $cells, $datasetType, $mapping, $dateFormat, $decimalMark, $source, $currency, $asOf);
                    $records[] = $item;
                    $totalNetRevenue = $totalNetRevenue->plus(BigDecimal::of($item['net_revenue']));
                    if ($item['total_cost'] !== null) {
                        $costedRows++;
                        $totalCostSum = $totalCostSum->plus(BigDecimal::of($item['total_cost']));
                    }
                    if ($item['period_start'] !== null && $item['period_end'] !== null) {
                        $minDate = $minDate === null || $item['period_start'] < $minDate ? $item['period_start'] : $minDate;
                        $maxDate = $maxDate === null || $item['period_end'] > $maxDate ? $item['period_end'] : $maxDate;
                    } else {
                        $hasUndatedRows = true;
                    }
                }
            } catch (InvalidArgumentException $e) {
                $addError($row, $e->getMessage());
            }
        }

        $this->validateReportingGrain($records, $addError);
        if ($minDate !== null && $maxDate !== null && $business->salesSummaries()
            ->where('source_system', strtolower($source))
            ->where('period_start', '<=', $maxDate)->where('period_end', '>=', $minDate)
            ->whereNotIn('granularity', array_unique(array_column($records, 'granularity')))
            ->when($replacingImport !== null, fn ($query) => $query->where('data_import_id', '!=', $replacingImport))
            ->whereHas('dataImport', fn ($query) => $query->whereNull('superseded_revision'))
            ->exists()) {
            $addError(1, 'The selected source has overlapping sales at another reporting grain. Use nonoverlapping periods or identify an independently reported source.');
        }

        // Deduplicate against existing business summaries for this source using canonical fingerprints
        // (independent of column order or row order!)
        $fingerprints = array_column($records, 'record_fingerprint');
        $existing = [];
        foreach (array_chunk($fingerprints, 250) as $chunk) {
            foreach ($business->salesSummaries()->where('source_system', strtolower($source))->whereIn('record_fingerprint', $chunk)
                ->when($replacingImport !== null, fn ($query) => $query->where('data_import_id', '!=', $replacingImport))
                ->whereHas('dataImport', fn ($query) => $query->whereNull('superseded_revision'))->pluck('record_fingerprint') as $fp) {
                $existing[(string) $fp] = true;
            }
        }
        $occupiedGrains = [];
        $grains = array_values(array_unique(array_filter(array_column($records, 'grain_fingerprint'))));
        foreach (array_chunk($grains, 250) as $chunk) {
            foreach ($business->salesSummaries()->whereIn('grain_fingerprint', $chunk)
                ->when($replacingImport !== null, fn ($query) => $query->where('data_import_id', '!=', $replacingImport))
                ->whereHas('dataImport', fn ($query) => $query->whereNull('superseded_revision'))->pluck('grain_fingerprint') as $grain) {
                $occupiedGrains[$grain] = true;
            }
        }

        $seenInFile = [];
        $newRecords = [];
        $duplicateCount = 0;
        $sample = [];
        $firstPartialPeriod = null;

        foreach ($records as $record) {
            if ($record['reporting_period_status'] === 'partial') {
                $start = $record['period_start'];
                $firstPartialPeriod = $firstPartialPeriod === null ? $start : min($firstPartialPeriod, $start);
            }
            $fp = $record['record_fingerprint'];
            if (isset($existing[$fp]) || isset($seenInFile[$fp])) {
                $duplicateCount++;

                continue;
            }
            $seenInFile[$fp] = true;
            $grain = $record['grain_fingerprint'] ?? null;
            if ($grain !== null && isset($occupiedGrains[$grain])) {
                $addError($record['source_row_number'], 'This source already has different figures at the same reporting period and dimensions. Use a corrected revision or a genuinely independent source.');

                continue;
            }
            if ($grain !== null) {
                $occupiedGrains[$grain] = true;
            }
            $newRecords[] = $record;
            if (count($sample) < 12) {
                $periodDisplay = $record['period_start'] !== null
                    ? $record['period_start'].($record['period_end'] !== $record['period_start'] ? '..'.$record['period_end'] : '')
                    : 'Undated summary';
                $sample[] = [
                    'row' => $record['source_row_number'],
                    'sale_id' => $periodDisplay,
                    'sku' => $record['product_label'] ?? strtoupper($record['granularity']),
                    'quantity' => $record['units_sold'] ?? '—',
                    'unit_price' => $record['net_revenue'],
                    'line_discount' => $record['discount_amount'] ?? '0.0000',
                    'unit_cost' => $record['total_cost'],
                ];
            }
        }

        // Overlap & double-counting protection (Phase 11)
        $overlapWarning = null;
        if ($hasUndatedRows) {
            $hasExistingUndatedSameSource = $business->salesSummaries()
                ->where('source_system', strtolower($source))
                ->whereNull('period_start')
                ->exists();
            $hasExistingDetailed = $business->sales()->exists();
            if ($hasExistingUndatedSameSource && count($newRecords) > 0) {
                $overlapWarning = 'Another undated product summary already exists under source "'.strtolower($source).'". Because undated summaries have no reporting dates to compare chronologically, confirm whether these records belong to a separate period or use a distinct sales source name to avoid combining overlapping totals.';
            } elseif ($hasExistingDetailed) {
                $overlapWarning = 'Dated sales transactions already exist in this business. Undated product summaries are stored separately and excluded from dated reporting windows to prevent double-counting revenue.';
            }
        } elseif ($minDate !== null && $maxDate !== null) {
            $hasDetailedOverlap = $business->sales()
                ->whereBetween('business_date', [$minDate, $maxDate])
                ->exists();
            if ($hasDetailedOverlap) {
                $overlapWarning = 'Detailed sales transactions already exist between '.$minDate.' and '.$maxDate.'. Summary datasets are stored separately in sales_summaries and excluded from transaction totals to prevent double-counting.';
            }
        }

        if ($errorCount === 0 && $commitImport !== null && $newRecords !== []) {
            $now = now();
            foreach (array_chunk($newRecords, 100) as $chunk) {
                $rowsToInsert = array_map(static fn (array $r) => [
                    ...$r,
                    'business_id' => $business->id,
                    'data_import_id' => $commitImport->id,
                    'created_at' => $now,
                    'updated_at' => $now,
                ], $chunk);
                $business->salesSummaries()->insert($rowsToInsert);
            }
        }

        $totalGrossProfit = ($records !== [] && $costedRows === count($records))
            ? $totalNetRevenue->minus($totalCostSum)->toScale(2, RoundingMode::HalfUp)->__toString()
            : null;
        $totalGrossMargin = ($totalGrossProfit !== null && $totalNetRevenue->isPositive())
            ? BigDecimal::of($totalGrossProfit)->multipliedBy(100)->dividedBy($totalNetRevenue, 2, RoundingMode::HalfUp)->__toString()
            : null;

        return [
            'rows' => $rowCount,
            'new_sales' => count($newRecords),
            'new_lines' => count($newRecords),
            'duplicate_sales' => $duplicateCount,
            'duplicate_lines' => $duplicateCount,
            'repeated_rows' => 0,
            'skipped_summary_rows' => $skippedSummaryRows,
            'error_count' => $errorCount,
            'errors' => $errors,
            'sample' => $sample,
            'total_net_revenue' => $totalNetRevenue->toScale(2, RoundingMode::HalfUp)->__toString(),
            'total_cost' => $costedRows === count($records) && $records !== []
                ? $totalCostSum->toScale(2, RoundingMode::HalfUp)->__toString()
                : null,
            'total_gross_profit' => $totalGrossProfit,
            'total_gross_margin_pct' => $totalGrossMargin,
            'date_min' => $minDate,
            'date_max' => $maxDate,
            'first_partial_period' => $firstPartialPeriod,
            'is_undated' => $hasUndatedRows && $minDate === null,
            'overlap_warning' => $overlapWarning,
            'dataset_type' => $datasetType,
        ];
    }

    /**
     * Extract and validate a single summary row using dataset-specific rules:
     * - Type C (daily_summary): requires valid daily date + revenue
     * - Type D (monthly_summary): requires valid monthly period + revenue
     * - Type E (product_summary): requires product/SKU + revenue (or qty × price); period/date OPTIONAL!
     * - Distinguishes aggregate total_cost (COGS) from per-unit unit_cost (never multiplying aggregate COGS by qty!).
     *
     * @param  list<string>  $cells
     * @param  array<string, int|null>  $mapping
     * @return array<string, mixed>
     */
    private function extractSummaryRow(
        int $row,
        array $cells,
        string $datasetType,
        array $mapping,
        string $dateFormat,
        string $decimalMark,
        string $source,
        string $businessCurrency,
        string $asOf,
    ): array {
        $get = static fn (string $f) => ($mapping[$f] ?? null) === null ? '' : trim((string) ($cells[$mapping[$f]] ?? ''));

        // Optional currency validation when present in file
        if ($get('currency') !== '') {
            $rowCur = ValueNormalizer::normalizeCurrencyCode($get('currency')) ?? strtoupper($get('currency'));
            if ($rowCur !== $businessCurrency) {
                throw new InvalidArgumentException('Row currency "'.$rowCur.'" does not match business base currency ('.$businessCurrency.').');
            }
        }

        // Dataset-specific chronological validation (NEVER force monthly periods on undated product summaries!)
        $periodStart = null;
        $periodEnd = null;
        $reportingStatus = 'dated';

        if ($datasetType === DatasetClassifier::TYPE_DAILY_SUMMARY) {
            if ($get('sale_date') === '') {
                throw new InvalidArgumentException('Daily sales summary row is missing a valid sale date.');
            }
            $date = ValueNormalizer::parseDate($get('sale_date'), $dateFormat, true);
            $periodStart = $date;
            $periodEnd = $date;
            $granularity = 'daily';
        } elseif ($datasetType === DatasetClassifier::TYPE_MONTHLY_SUMMARY) {
            $rawPeriod = $get('period') !== '' ? $get('period') : $get('sale_date');
            $period = ValueNormalizer::parseReportingPeriod($rawPeriod);
            if ($period === null) {
                throw new InvalidArgumentException('Use YYYY-Www, YYYY-MM, YYYY-Qn or YYYY for reporting period "'.$rawPeriod.'".');
            }
            $periodStart = $period['start'];
            $periodEnd = $period['end'];
            $granularity = $period['grain'];
        } else {
            // TYPE_PRODUCT_SUMMARY: dates & monthly periods are strictly OPTIONAL
            $rawPeriod = $get('period');
            $rawDate = $get('sale_date');
            if ($rawPeriod !== '') {
                $period = ValueNormalizer::parseReportingPeriod($rawPeriod);
                if ($period === null) {
                    throw new InvalidArgumentException('Could not recognize the period value "'.$rawPeriod.'".');
                }
                $periodStart = $period['start'];
                $periodEnd = $period['end'];
                $granularity = $period['grain'];
            } elseif ($rawDate !== '') {
                $date = ValueNormalizer::parseDate($rawDate, $dateFormat, true);
                $periodStart = $date;
                $periodEnd = $date;
                $granularity = 'daily';
            } else {
                $periodStart = null;
                $periodEnd = null;
                $granularity = 'product';
                $reportingStatus = 'undated';
            }
        }

        $productLabel = $get('product_name') !== ''
            ? mb_substr(preg_replace('/\s+/u', ' ', $get('product_name')) ?? '', 0, 120)
            : ($get('sku') !== '' ? mb_substr($get('sku'), 0, 120) : null);

        if ($datasetType === DatasetClassifier::TYPE_PRODUCT_SUMMARY && ($productLabel === null || $productLabel === '')) {
            throw new InvalidArgumentException('Product sales summary row is missing a product name or SKU.');
        }

        $categoryLabel = $get('category') !== ''
            ? mb_substr(preg_replace('/\s+/u', ' ', $get('category')) ?? '', 0, 120)
            : null;

        $units = $get('quantity') !== ''
            ? ValueNormalizer::parseDecimal($get('quantity'), 'Units sold', 10, 3, $decimalMark, false)
            : null;
        $channel = $get('sales_channel') !== '' ? mb_substr($get('sales_channel'), 0, 120) : null;
        $orders = $get('reported_orders');
        if ($orders !== '' && preg_match('/\A\d{1,12}\z/', $orders) !== 1) {
            throw new InvalidArgumentException('Reported order count must be a non-negative whole number.');
        }
        $orders = $orders === '' ? null : (int) $orders;

        $money = function (string $field, string $label, bool $signed = false) use ($get, $decimalMark, $businessCurrency): ?string {
            $raw = $get($field);

            return $raw === '' ? null : $this->parseMoney($raw, $label, $decimalMark, $businessCurrency, $signed);
        };
        $discount = $money('line_discount', 'Discount');
        $refunds = $money('returns_refunds', 'Returns and refunds');
        $grossRevenue = $money('gross_revenue', 'Gross revenue');
        $netRevenue = $money('revenue', 'Net revenue', true);
        if ($get('discount_percent') !== '') {
            if ($grossRevenue === null) {
                throw new InvalidArgumentException('A percentage discount needs an explicit gross revenue amount.');
            }
            $rate = ValueNormalizer::parsePercent($get('discount_percent'), $decimalMark);
            $derived = BigDecimal::of($grossRevenue)->multipliedBy($rate)->dividedBy(100, 4, RoundingMode::HalfUp);
            if ($discount !== null && $derived->minus($discount)->abs()->isGreaterThan('0.01')) {
                throw new InvalidArgumentException('The discount amount and percentage do not reconcile.');
            }
            $discount ??= (string) $derived;
        }
        $deductions = BigDecimal::of($discount ?? '0')->plus($refunds ?? '0');

        if ($netRevenue === null) {
            if ($grossRevenue !== null && ($discount === null || $refunds === null)) {
                throw new InvalidArgumentException('Supply net revenue or both discounts and returns/refunds to calculate it from gross revenue. Use zero only for deductions reported as zero.');
            }
            if ($grossRevenue === null && $units !== null && $get('unit_price') !== '') {
                $grossRevenue = (string) BigDecimal::of($units)->multipliedBy($money('unit_price', 'Unit price'))->toScale(4, RoundingMode::HalfUp);
            }
            if ($grossRevenue === null) {
                throw new InvalidArgumentException('Summary row is missing a revenue amount or quantity and unit price.');
            }
            $netRevenue = (string) BigDecimal::of($grossRevenue)->minus($deductions)->toScale(4);
        } elseif ($grossRevenue !== null && $discount !== null && $refunds !== null
            && ! BigDecimal::of($grossRevenue)->minus($deductions)->isEqualTo($netRevenue)) {
            throw new InvalidArgumentException('Gross revenue less discounts and refunds does not reconcile to the reported net revenue.');
        }

        $parsedTotalCost = $money('total_cost', 'Total cost / COGS');
        $parsedUnitCost = $money('unit_cost', 'Unit cost');
        $parsedGrossProfit = $money('gross_profit', 'Gross profit', true);

        $resolvedTotalCost = null;
        if ($parsedTotalCost !== null && $parsedUnitCost !== null && $units !== null && BigDecimal::of($units)->isPositive()) {
            // Reconcile aggregate COGS vs (units × unit_cost) with clear rounding tolerance
            $expectedTotal = BigDecimal::of($units)->multipliedBy(BigDecimal::of($parsedUnitCost));
            $diff = BigDecimal::of($parsedTotalCost)->minus($expectedTotal)->abs();
            $tolerance = BigDecimal::max(BigDecimal::of('1.00'), BigDecimal::of($parsedTotalCost)->multipliedBy(BigDecimal::of('0.02')));
            if ($diff->isGreaterThan($tolerance)) {
                throw new InvalidArgumentException(
                    'Total cost ('.$parsedTotalCost.') conflicts with Units Sold ('.$units.') × Unit Cost ('.$parsedUnitCost.') = '.$expectedTotal->toScale(2, RoundingMode::HalfUp).'. Map only the accurate cost column or correct the source row.'
                );
            }
            $resolvedTotalCost = $parsedTotalCost;
        } elseif ($parsedTotalCost !== null) {
            // Aggregate COGS is used AS-IS — NEVER multiplied by quantity!
            $resolvedTotalCost = $parsedTotalCost;
        } elseif ($parsedUnitCost !== null) {
            if ($datasetType === DatasetClassifier::TYPE_PRODUCT_SUMMARY && $units !== null && BigDecimal::of($units)->isPositive()) {
                // Per-unit cost in a product summary multiplies cleanly by units sold to get aggregate COGS
                $resolvedTotalCost = BigDecimal::of($units)
                    ->multipliedBy(BigDecimal::of($parsedUnitCost))
                    ->toScale(4, RoundingMode::HalfUp)
                    ->__toString();
            } elseif ($datasetType === DatasetClassifier::TYPE_PRODUCT_SUMMARY && ($units === null || BigDecimal::of($units)->isZero())) {
                throw new InvalidArgumentException('Unit cost requires a positive Units Sold quantity to calculate total cost; map Total Cost / COGS instead if the column contains aggregate cost.');
            } else {
                // Legacy compatibility for daily/monthly summaries mapped via unit_cost column without qty
                $resolvedTotalCost = $parsedUnitCost;
            }
        } elseif ($parsedGrossProfit !== null) {
            $netDec = BigDecimal::of($netRevenue);
            $gpDec = BigDecimal::of($parsedGrossProfit);
            if ($gpDec->isGreaterThan($netDec)) {
                throw new InvalidArgumentException('Gross profit cannot exceed net revenue.');
            }
            $resolvedTotalCost = $netDec->minus($gpDec)->toScale(4, RoundingMode::HalfUp)->__toString();
        }

        if ($parsedGrossProfit !== null && $resolvedTotalCost !== null
            && ! BigDecimal::of($netRevenue)->minus($resolvedTotalCost)->isEqualTo($parsedGrossProfit)) {
            throw new InvalidArgumentException('Net revenue less COGS does not reconcile to reported gross profit.');
        }

        // Compute deterministic BigDecimal profitability & per-unit averages
        $netDec = BigDecimal::of($netRevenue);
        $grossProfit = null;
        $grossMarginPct = null;
        if ($resolvedTotalCost !== null) {
            $gpDec = $netDec->minus(BigDecimal::of($resolvedTotalCost));
            $grossProfit = $gpDec->toScale(4, RoundingMode::HalfUp)->__toString();
            if ($netDec->isPositive()) {
                $grossMarginPct = $gpDec->multipliedBy(100)->dividedBy($netDec, 2, RoundingMode::HalfUp)->__toString();
            }
        }

        $reported = [];
        foreach (SummaryFinancialFields::MONEY as $field) {
            $reported[$field] = $money($field, SummaryFinancialFields::LABELS[$field], true);
        }
        foreach (['reported_gross_pct', 'contribution_pct'] as $field) {
            $raw = $get($field);
            $reported[$field] = $raw === '' ? null : ValueNormalizer::parseDecimal(
                rtrim($raw, ' %'), SummaryFinancialFields::LABELS[$field], 8, 4, $decimalMark, true,
            );
        }
        foreach (['store', 'region'] as $field) {
            $reported[$field] = $get($field) === '' ? null : mb_substr($get($field), 0, 120);
        }
        $reported = array_filter($reported, static fn ($value) => $value !== null);
        if ($grossProfit !== null && isset($reported['shipping'], $reported['marketing'])) {
            $contribution = BigDecimal::of($grossProfit)->minus($reported['shipping'])->minus($reported['marketing']);
            if (isset($reported['contribution_profit']) && ! $contribution->isEqualTo($reported['contribution_profit'])) {
                throw new InvalidArgumentException('Gross profit less shipping and marketing does not reconcile to contribution profit. Check whether the source uses other expenses in its definition.');
            }
            $reported['contribution_profit'] ??= (string) $contribution;
        }
        if ($netDec->isPositive()) {
            foreach (['reported_gross_pct' => $grossProfit, 'contribution_pct' => $reported['contribution_profit'] ?? null] as $field => $profit) {
                if (! isset($reported[$field]) || $profit === null) {
                    continue;
                }
                $rate = BigDecimal::of($profit)->multipliedBy(100)->dividedBy($netDec, 6, RoundingMode::HalfUp);
                if ($rate->minus($reported[$field])->abs()->isGreaterThan('0.01')) {
                    throw new InvalidArgumentException(SummaryFinancialFields::LABELS[$field].' does not reconcile to profit divided by net revenue.');
                }
            }
        }

        $avgUnitRevenue = null;
        $avgUnitCost = null;
        if ($units !== null && BigDecimal::of($units)->isPositive()) {
            $unitsDec = BigDecimal::of($units);
            $avgUnitRevenue = $netDec->dividedBy($unitsDec, 4, RoundingMode::HalfUp)->__toString();
            if ($resolvedTotalCost !== null) {
                $avgUnitCost = BigDecimal::of($resolvedTotalCost)->dividedBy($unitsDec, 4, RoundingMode::HalfUp)->__toString();
            }
        }

        // Keep the old fingerprint for legacy shapes and distinguish the full grain of dimensional reports.
        $identity = [
            $datasetType,
            $granularity,
            $periodStart ?? 'undated',
            $periodEnd ?? 'undated',
            mb_strtolower($productLabel ?? ''),
            $units ?? '',
            $netRevenue,
            $resolvedTotalCost ?? '',
        ];
        if ($channel !== null || $orders !== null || $refunds !== null || isset($mapping['gross_revenue'])) {
            $identity[] = [$categoryLabel, $channel, $orders, $grossRevenue, $discount, $refunds];
        }
        if ($reported !== []) {
            $identity[] = $reported;
        }
        $fingerprint = hash('sha256', json_encode($identity, JSON_THROW_ON_ERROR));
        $dimensions = [$channel, $categoryLabel, $productLabel, $reported['store'] ?? null, $reported['region'] ?? null];
        $grain = $periodStart !== null && array_filter($dimensions, static fn ($value) => $value !== null) !== []
            ? hash('sha256', json_encode([strtolower($source), $periodStart, $periodEnd, array_map(static fn ($value) => mb_strtolower(trim($value ?? '')), $dimensions)], JSON_THROW_ON_ERROR))
            : null;
        if (in_array($granularity, ['weekly', 'monthly', 'quarterly', 'annual'], true) && $periodEnd >= $asOf) {
            $reportingStatus = 'partial';
        }

        return [
            'source_system' => strtolower($source),
            'dataset_type' => $datasetType,
            'granularity' => $granularity,
            'reporting_period_status' => $reportingStatus,
            'period_start' => $periodStart,
            'period_end' => $periodEnd,
            'product_id' => null,
            'product_label' => $productLabel,
            'category_label' => $categoryLabel,
            'sales_channel' => $channel,
            'reported_orders' => $orders,
            'returns_refunds' => $refunds,
            'reported_financials' => $reported === [] ? null : json_encode($reported, JSON_THROW_ON_ERROR),
            'currency_code' => $businessCurrency,
            'units_sold' => $units,
            'gross_revenue' => $grossRevenue,
            'discount_amount' => $discount,
            'net_revenue' => $netRevenue,
            'total_cost' => $resolvedTotalCost,
            'gross_profit' => $grossProfit,
            'gross_margin_pct' => $grossMarginPct,
            'avg_unit_revenue' => $avgUnitRevenue,
            'avg_unit_cost' => $avgUnitCost,
            'source_row_number' => $row,
            'record_fingerprint' => $fingerprint,
            'grain_fingerprint' => $grain,
        ];
    }

    private function validateReportingGrain(array $records, callable $addError): void
    {
        $grains = [];
        $periods = [];
        foreach ($records as $record) {
            if ($record['period_start'] === null) {
                continue;
            }
            $grains[$record['granularity']] = true;
            $reported = $record['reported_financials'] === null ? [] : json_decode($record['reported_financials'], true, flags: JSON_THROW_ON_ERROR);
            $dimensions = array_map(static function ($value): ?string {
                $key = mb_strtolower(trim($value ?? ''));

                return $key === '' || preg_match('/\A(?:total|subtotal|grand total|all(?: channels| categories| products| stores| regions)?)\z/', $key) === 1 ? null : $key;
            }, [$record['sales_channel'] ?? null, $record['category_label'], $record['product_label'], $reported['store'] ?? null, $reported['region'] ?? null]);
            $key = $record['period_start'].'/'.$record['period_end'];
            $periods[$key][json_encode($dimensions, JSON_THROW_ON_ERROR)] = [$dimensions, $record['source_row_number']];
        }
        if (count($grains) > 1) {
            $addError(1, 'The file mixes reporting grains. Export one reporting grain per source to prevent overlapping totals.');

            return;
        }
        foreach ($periods as $groups) {
            $shapes = [];
            foreach ($groups as [$dimensions, $row]) {
                $shape = 0;
                foreach ($dimensions as $bit => $label) {
                    if ($label !== null) {
                        $shape |= 1 << $bit;
                    }
                }
                $shapes[$shape] ??= $row;
            }
            foreach ($shapes as $shape => $row) {
                foreach (array_keys($shapes) as $other) {
                    $common = $shape & $other;
                    if ($common !== $shape && $common !== $other) {
                        $addError($row, 'This period mixes different dimensional views, such as separate channel and category totals. Export one breakdown without overlapping group totals.');
                        break 2;
                    }
                }
            }
            foreach ($groups as [$dimensions, $row]) {
                $keys = array_keys(array_filter($dimensions, static fn ($value) => $value !== null));
                for ($mask = 0; $mask < (1 << count($keys)) - 1; $mask++) {
                    $coarser = array_fill(0, count($dimensions), null);
                    foreach ($keys as $bit => $index) {
                        if ($mask & (1 << $bit)) {
                            $coarser[$index] = $dimensions[$index];
                        }
                    }
                    if (isset($groups[json_encode($coarser, JSON_THROW_ON_ERROR)])) {
                        $addError($row, 'This row overlaps a subtotal or coarser row in the same period. Export a single set of nonoverlapping detail groups.');
                        break;
                    }
                }
            }
        }
    }

    /**
     * Unpivot a wide-format sales row (Product, January, February, March...) into long-format monthly summary records.
     *
     * @param  list<string>  $cells
     * @param  array<string, int|null>  $mapping
     * @param  list<array{index: int, header: string, month: int, year: int|null}>  $wideMonths
     * @return list<array<string, mixed>>
     */
    private function extractWideRow(
        int $row,
        array $cells,
        array $mapping,
        array $wideMonths,
        int $defaultYear,
        string $decimalMark,
        string $source,
        string $businessCurrency,
        string $asOf,
    ): array {
        $prodIdx = $mapping['product_name'] ?? $mapping['sku'] ?? 0;
        $productLabel = mb_substr(preg_replace('/\s+/u', ' ', trim((string) ($cells[$prodIdx] ?? ''))) ?? '', 0, 120);
        if ($productLabel === '') {
            throw new InvalidArgumentException('Wide-format row is missing a product label.');
        }
        $categoryIdx = $mapping['category'] ?? null;
        $categoryLabel = $categoryIdx !== null && trim((string) ($cells[$categoryIdx] ?? '')) !== ''
            ? mb_substr(trim((string) $cells[$categoryIdx]), 0, 120)
            : null;

        $out = [];
        foreach ($wideMonths as $mCol) {
            $rawVal = trim((string) ($cells[$mCol['index']] ?? ''));
            if ($rawVal === '') {
                continue;
            }
            $netRevenue = $this->parseMoney($rawVal, $mCol['header'], $decimalMark, $businessCurrency, true);
            $year = $mCol['year'] ?? $defaultYear;
            $start = CarbonImmutable::create($year, (int) $mCol['month'], 1, 0, 0, 0, 'UTC');
            $periodStart = $start->toDateString();
            $periodEnd = $start->endOfMonth()->toDateString();

            $fingerprint = hash('sha256', json_encode([
                DatasetClassifier::TYPE_WIDE_FORMAT, 'monthly', $periodStart, $periodEnd, mb_strtolower($productLabel), $netRevenue,
            ], JSON_THROW_ON_ERROR));

            $out[] = [
                'source_system' => strtolower($source),
                'dataset_type' => DatasetClassifier::TYPE_WIDE_FORMAT,
                'granularity' => 'monthly',
                'reporting_period_status' => $periodEnd >= $asOf ? 'partial' : 'dated',
                'period_start' => $periodStart,
                'period_end' => $periodEnd,
                'product_id' => null,
                'product_label' => $productLabel,
                'category_label' => $categoryLabel,
                'currency_code' => $businessCurrency,
                'units_sold' => null,
                'gross_revenue' => null,
                'discount_amount' => null,
                'net_revenue' => $netRevenue,
                'total_cost' => null,
                'gross_profit' => null,
                'gross_margin_pct' => null,
                'avg_unit_revenue' => null,
                'avg_unit_cost' => null,
                'reported_financials' => null,
                'grain_fingerprint' => null,
                'source_row_number' => $row,
                'record_fingerprint' => $fingerprint,
            ];
        }

        return $out;
    }

    private function parseMoney(string $raw, string $label, string $decimalMark, string $currency, bool $signed = false): string
    {
        $amount = ValueNormalizer::stripCurrency($raw);
        if ($amount['currency'] !== null && $amount['currency'] !== $currency) {
            throw new InvalidArgumentException($label.' must use the business currency '.$currency.'.');
        }
        $value = $amount['value'];
        if ($signed && str_starts_with($value, '-')) {
            return (string) BigDecimal::of(ValueNormalizer::parseDecimal(substr($value, 1), $label, 12, 4, $decimalMark))->negated();
        }

        return ValueNormalizer::parseDecimal($value, $label, 12, 4, $decimalMark);
    }
}

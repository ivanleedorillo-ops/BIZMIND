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
                    $unpivoted = $this->extractWideRow($row, $cells, $mapping, $wideMonths, $resolvedYear, $decimalMark, $source, $currency);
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
                    $item = $this->extractSummaryRow($row, $cells, $datasetType, $mapping, $dateFormat, $decimalMark, $source, $currency);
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

        // Deduplicate against existing business summaries for this source using canonical fingerprints
        // (independent of column order or row order!)
        $fingerprints = array_column($records, 'record_fingerprint');
        $existing = [];
        foreach (array_chunk($fingerprints, 250) as $chunk) {
            foreach ($business->salesSummaries()->where('source_system', strtolower($source))->whereIn('record_fingerprint', $chunk)->pluck('record_fingerprint') as $fp) {
                $existing[(string) $fp] = true;
            }
        }

        $seenInFile = [];
        $newRecords = [];
        $duplicateCount = 0;
        $sample = [];

        foreach ($records as $record) {
            $fp = $record['record_fingerprint'];
            if (isset($existing[$fp]) || isset($seenInFile[$fp])) {
                $duplicateCount++;

                continue;
            }
            $seenInFile[$fp] = true;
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
            $period = ValueNormalizer::parseMonthPeriod($rawPeriod);
            if ($period === null) {
                throw new InvalidArgumentException('Could not recognize the monthly period value "'.$rawPeriod.'".');
            }
            $periodStart = $period['start'];
            $periodEnd = $period['end'];
            $granularity = 'monthly';
        } else {
            // TYPE_PRODUCT_SUMMARY: dates & monthly periods are strictly OPTIONAL
            $rawPeriod = $get('period');
            $rawDate = $get('sale_date');
            if ($rawPeriod !== '') {
                $period = ValueNormalizer::parseMonthPeriod($rawPeriod);
                if ($period === null) {
                    throw new InvalidArgumentException('Could not recognize the period value "'.$rawPeriod.'".');
                }
                $periodStart = $period['start'];
                $periodEnd = $period['end'];
                $granularity = 'monthly';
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
        $discount = $get('line_discount') !== ''
            ? ValueNormalizer::parseDecimal($get('line_discount'), 'Discount', 12, 4, $decimalMark, true)
            : null;

        // Parse revenue (net revenue directly, or derived from units × unit_price - discount)
        if ($get('revenue') !== '') {
            $netRevenue = ValueNormalizer::parseDecimal($get('revenue'), 'Revenue', 12, 4, $decimalMark, true);
            $grossRevenue = $discount !== null
                ? BigDecimal::of($netRevenue)->plus(BigDecimal::of($discount))->toScale(4, RoundingMode::HalfUp)->__toString()
                : $netRevenue;
        } elseif ($units !== null && $get('unit_price') !== '') {
            $price = ValueNormalizer::parseDecimal($get('unit_price'), 'Unit price', 10, 4, $decimalMark, true);
            $gross = BigDecimal::of($units)->multipliedBy(BigDecimal::of($price));
            $grossRevenue = $gross->toScale(4, RoundingMode::HalfUp)->__toString();
            if ($discount !== null && BigDecimal::of($discount)->isGreaterThan($gross)) {
                throw new InvalidArgumentException('Discount cannot exceed gross revenue.');
            }
            $netRevenue = $discount !== null
                ? $gross->minus(BigDecimal::of($discount))->toScale(4, RoundingMode::HalfUp)->__toString()
                : $grossRevenue;
        } else {
            throw new InvalidArgumentException('Summary row is missing a valid revenue or quantity × price amount.');
        }

        // Financial cost resolution: strictly separate aggregate total_cost (COGS) from per-unit unit_cost!
        $rawTotalCost = $get('total_cost');
        $rawUnitCost = $get('unit_cost');
        $rawGrossProfit = $get('gross_profit');

        $parsedTotalCost = $rawTotalCost !== ''
            ? ValueNormalizer::parseDecimal($rawTotalCost, 'Total cost / COGS', 12, 4, $decimalMark, true)
            : null;
        $parsedUnitCost = $rawUnitCost !== ''
            ? ValueNormalizer::parseDecimal($rawUnitCost, 'Unit cost', 12, 4, $decimalMark, true)
            : null;
        $parsedGrossProfit = $rawGrossProfit !== ''
            ? ValueNormalizer::parseDecimal($rawGrossProfit, 'Gross profit', 12, 4, $decimalMark, true)
            : null;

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

        $avgUnitRevenue = null;
        $avgUnitCost = null;
        if ($units !== null && BigDecimal::of($units)->isPositive()) {
            $unitsDec = BigDecimal::of($units);
            $avgUnitRevenue = $netDec->dividedBy($unitsDec, 4, RoundingMode::HalfUp)->__toString();
            if ($resolvedTotalCost !== null) {
                $avgUnitCost = BigDecimal::of($resolvedTotalCost)->dividedBy($unitsDec, 4, RoundingMode::HalfUp)->__toString();
            }
        }

        // Canonical row-order and column-order independent fingerprint for deduplication
        $fingerprint = hash('sha256', json_encode([
            $datasetType,
            $granularity,
            $periodStart ?? 'undated',
            $periodEnd ?? 'undated',
            mb_strtolower($productLabel ?? ''),
            $units ?? '',
            $netRevenue,
            $resolvedTotalCost ?? '',
        ], JSON_THROW_ON_ERROR));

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
        ];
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
            $netRevenue = ValueNormalizer::parseDecimal($rawVal, $mCol['header'], 12, 4, $decimalMark, true);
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
                'reporting_period_status' => 'dated',
                'period_start' => $periodStart,
                'period_end' => $periodEnd,
                'product_id' => null,
                'product_label' => $productLabel,
                'category_label' => $categoryLabel,
                'currency_code' => $businessCurrency,
                'units_sold' => null,
                'gross_revenue' => $netRevenue,
                'discount_amount' => null,
                'net_revenue' => $netRevenue,
                'total_cost' => null,
                'gross_profit' => null,
                'gross_margin_pct' => null,
                'avg_unit_revenue' => null,
                'avg_unit_cost' => null,
                'source_row_number' => $row,
                'record_fingerprint' => $fingerprint,
            ];
        }

        return $out;
    }
}

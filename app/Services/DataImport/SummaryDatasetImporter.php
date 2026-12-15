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
     * without ever creating fictitious transaction records.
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
        $minDate = null;
        $maxDate = null;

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
                    $unpivoted = $this->extractWideRow($row, $cells, $mapping, $wideMonths, $resolvedYear, $decimalMark, $source);
                    foreach ($unpivoted as $item) {
                        $records[] = $item;
                        $totalNetRevenue = $totalNetRevenue->plus(BigDecimal::of($item['net_revenue']));
                        $minDate = $minDate === null || $item['period_start'] < $minDate ? $item['period_start'] : $minDate;
                        $maxDate = $maxDate === null || $item['period_end'] > $maxDate ? $item['period_end'] : $maxDate;
                    }
                } else {
                    $item = $this->extractSummaryRow($row, $cells, $datasetType, $mapping, $dateFormat, $decimalMark, $source);
                    $records[] = $item;
                    $totalNetRevenue = $totalNetRevenue->plus(BigDecimal::of($item['net_revenue']));
                    $minDate = $minDate === null || $item['period_start'] < $minDate ? $item['period_start'] : $minDate;
                    $maxDate = $maxDate === null || $item['period_end'] > $maxDate ? $item['period_end'] : $maxDate;
                }
            } catch (InvalidArgumentException $e) {
                $addError($row, $e->getMessage());
            }
        }

        // Deduplicate against existing business summaries for this source
        $fingerprints = array_column($records, 'record_fingerprint');
        $existing = [];
        foreach (array_chunk($fingerprints, 250) as $chunk) {
            foreach ($business->salesSummaries()->where('source_system', $source)->whereIn('record_fingerprint', $chunk)->pluck('record_fingerprint') as $fp) {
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
                $sample[] = [
                    'row' => $record['source_row_number'],
                    'sale_id' => $record['period_start'].($record['period_end'] !== $record['period_start'] ? '..'.$record['period_end'] : ''),
                    'sku' => $record['product_label'] ?? strtoupper($record['granularity']),
                    'quantity' => $record['units_sold'] ?? '1.000',
                    'unit_price' => $record['net_revenue'],
                    'line_discount' => $record['discount_amount'] ?? '0.0000',
                    'unit_cost' => $record['total_cost'],
                ];
            }
        }

        // Warn if detailed transactions already exist in this period range to prevent double-counting
        $overlapWarning = null;
        if ($minDate !== null && $maxDate !== null) {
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
            'date_min' => $minDate,
            'date_max' => $maxDate,
            'overlap_warning' => $overlapWarning,
            'dataset_type' => $datasetType,
        ];
    }

    /**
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
    ): array {
        $get = static fn (string $f) => ($mapping[$f] ?? null) === null ? '' : trim((string) ($cells[$mapping[$f]] ?? ''));

        if ($datasetType === DatasetClassifier::TYPE_DAILY_SUMMARY) {
            $date = ValueNormalizer::parseDate($get('sale_date'), $dateFormat, true);
            $periodStart = $date;
            $periodEnd = $date;
            $granularity = 'daily';
        } else {
            $rawPeriod = $get('period') !== '' ? $get('period') : $get('sale_date');
            $period = ValueNormalizer::parseMonthPeriod($rawPeriod);
            if ($period === null) {
                throw new InvalidArgumentException('Could not recognize the monthly period value "'.$rawPeriod.'".');
            }
            $periodStart = $period['start'];
            $periodEnd = $period['end'];
            $granularity = 'monthly';
        }

        $productLabel = $get('product_name') !== '' ? mb_substr(preg_replace('/\s+/u', ' ', $get('product_name')) ?? '', 0, 120) : ($get('sku') !== '' ? mb_substr($get('sku'), 0, 120) : null);
        $categoryLabel = $get('category') !== '' ? mb_substr(preg_replace('/\s+/u', ' ', $get('category')) ?? '', 0, 120) : null;
        $units = $get('quantity') !== '' ? ValueNormalizer::parseDecimal($get('quantity'), 'Units sold', 10, 3, $decimalMark, false) : null;
        $discount = $get('line_discount') !== '' ? ValueNormalizer::parseDecimal($get('line_discount'), 'Discount', 12, 4, $decimalMark, true) : null;
        $cost = $get('unit_cost') !== '' ? ValueNormalizer::parseDecimal($get('unit_cost'), 'Cost', 12, 4, $decimalMark, true) : null;

        if ($get('revenue') !== '') {
            $netRevenue = ValueNormalizer::parseDecimal($get('revenue'), 'Revenue', 12, 4, $decimalMark, true);
            $grossRevenue = $discount !== null ? BigDecimal::of($netRevenue)->plus(BigDecimal::of($discount))->toScale(4, RoundingMode::HalfUp)->__toString() : $netRevenue;
        } elseif ($units !== null && $get('unit_price') !== '') {
            $price = ValueNormalizer::parseDecimal($get('unit_price'), 'Unit price', 10, 4, $decimalMark, true);
            $gross = BigDecimal::of($units)->multipliedBy(BigDecimal::of($price));
            $grossRevenue = $gross->toScale(4, RoundingMode::HalfUp)->__toString();
            $netRevenue = $discount !== null
                ? $gross->minus(BigDecimal::of($discount))->toScale(4, RoundingMode::HalfUp)->__toString()
                : $grossRevenue;
        } else {
            throw new InvalidArgumentException('Summary row is missing a valid revenue or quantity × price amount.');
        }

        $fingerprint = hash('sha256', json_encode([
            $datasetType, $granularity, $periodStart, $periodEnd, $productLabel ?? '', $units ?? '', $netRevenue,
        ], JSON_THROW_ON_ERROR));

        return [
            'source_system' => strtolower($source),
            'dataset_type' => $datasetType,
            'granularity' => $granularity,
            'period_start' => $periodStart,
            'period_end' => $periodEnd,
            'product_id' => null,
            'product_label' => $productLabel,
            'category_label' => $categoryLabel,
            'units_sold' => $units,
            'gross_revenue' => $grossRevenue,
            'discount_amount' => $discount,
            'net_revenue' => $netRevenue,
            'total_cost' => $cost,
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
                DatasetClassifier::TYPE_WIDE_FORMAT, 'monthly', $periodStart, $periodEnd, $productLabel, $netRevenue,
            ], JSON_THROW_ON_ERROR));

            $out[] = [
                'source_system' => strtolower($source),
                'dataset_type' => DatasetClassifier::TYPE_WIDE_FORMAT,
                'granularity' => 'monthly',
                'period_start' => $periodStart,
                'period_end' => $periodEnd,
                'product_id' => null,
                'product_label' => $productLabel,
                'category_label' => $categoryLabel,
                'units_sold' => null,
                'gross_revenue' => $netRevenue,
                'discount_amount' => null,
                'net_revenue' => $netRevenue,
                'total_cost' => null,
                'source_row_number' => $row,
                'record_fingerprint' => $fingerprint,
            ];
        }

        return $out;
    }
}

<?php

namespace App\Services\DataImport;

final class CsvFileInspector
{
    private const SAMPLE_LIMIT = 200;

    /**
     * Stream-profile the CSV without loading large files into memory.
     *
     * @return array{
     *   row_count: int,
     *   sampled_rows: int,
     *   malformed_rows: int,
     *   summary_rows: int,
     *   repeated_header_rows: int,
     *   columns: list<array<string, mixed>>,
     *   date_detection: array{format: string, ambiguous: bool, sample_ambiguous: list<string>, evidence: string},
     *   decimal_mark: string,
     *   detected_currencies: list<string>,
     *   wide_month_columns: list<array{index: int, header: string, month: int, year: int|null}>,
     * }
     */
    public function inspect(CsvFile $csv): array
    {
        $headers = $csv->headers;
        $colCount = count($headers);
        $privateColumns = array_map(CustomerFields::personalColumn(...), $headers);

        $stats = [];
        for ($i = 0; $i < $colCount; $i++) {
            $stats[$i] = [
                'index' => $i,
                'header' => $headers[$i],
                'non_empty' => 0,
                'empty' => 0,
                'unique' => [],
                'iso_dates' => 0,
                'slash_mdy_only' => 0,
                'slash_dmy_only' => 0,
                'slash_ambiguous' => 0,
                'dot_dmy' => 0,
                'ymd_slash' => 0,
                'written_dates' => 0,
                'month_periods' => 0,
                'numeric_dot' => 0,
                'numeric_comma' => 0,
                'integer_like' => 0,
                'currency_hits' => [],
                'percent_hits' => 0,
                'identifier_like' => 0,
                'samples' => [],
                'ambiguous_dates' => [],
                'numeric_values' => [],
            ];
        }

        $rowCount = 0;
        $sampledRows = 0;
        $malformedRows = 0;
        $summaryRows = 0;
        $repeatedHeaderRows = 0;
        $allCurrencies = [];

        foreach ($csv->rows() as $cells) {
            $rowCount++;
            if ($cells === null) {
                $malformedRows++;

                continue;
            }
            if (CsvFile::isRepeatedHeader($cells, $headers)) {
                $repeatedHeaderRows++;

                continue;
            }
            if (CsvFile::isSummaryRow($cells)) {
                $summaryRows++;

                continue;
            }
            if ($sampledRows >= self::SAMPLE_LIMIT) {
                continue;
            }
            $sampledRows++;

            for ($i = 0; $i < $colCount; $i++) {
                $raw = $cells[$i] ?? '';
                if ($raw === '') {
                    $stats[$i]['empty']++;

                    continue;
                }
                $stats[$i]['non_empty']++;
                if (count($stats[$i]['unique']) < 300) {
                    $stats[$i]['unique'][$raw] = true;
                }
                if ($privateColumns[$i]) {
                    continue;
                }
                if (count($stats[$i]['samples']) < 5) {
                    $safe = ValueNormalizer::sanitizeSampleForAi($raw);
                    if ($safe !== '' && ! in_array($safe, $stats[$i]['samples'], true)) {
                        $stats[$i]['samples'][] = $safe;
                    }
                }

                $this->profileCell($stats[$i], $raw, $allCurrencies);
            }
        }

        $columns = [];
        $bestDateFormat = 'Y-m-d';
        $dateAmbiguous = false;
        $sampleAmbiguous = [];
        $dateEvidence = 'Default ISO YYYY-MM-DD format.';
        $bestDateScore = 0;
        $dotNumericTotal = 0;
        $commaNumericTotal = 0;
        $wideMonthColumns = [];

        foreach ($stats as $i => $s) {
            $nonEmpty = max(1, $s['non_empty']);
            $dateTotal = $s['iso_dates'] + $s['ymd_slash'] + $s['slash_mdy_only'] + $s['slash_dmy_only']
                + $s['slash_ambiguous'] + $s['dot_dmy'] + $s['written_dates'];
            $numericTotal = max($s['numeric_dot'], $s['numeric_comma']);

            $dotNumericTotal += $s['numeric_dot'];
            $commaNumericTotal += $s['numeric_comma'];

            $inferredType = match (true) {
                $s['non_empty'] === 0 => 'empty',
                $dateTotal / $nonEmpty >= 0.7 => 'date',
                $s['month_periods'] / $nonEmpty >= 0.7 => 'month',
                $s['percent_hits'] / $nonEmpty >= 0.7 => 'percent',
                $numericTotal / $nonEmpty >= 0.7 => $s['integer_like'] / $nonEmpty >= 0.8 ? 'integer' : 'decimal',
                default => 'text',
            };

            if ($inferredType === 'date' && $dateTotal > $bestDateScore) {
                $bestDateScore = $dateTotal;
                [$bestDateFormat, $dateAmbiguous, $dateEvidence] = $this->resolveDateFormat($s);
                $sampleAmbiguous = array_slice($s['ambiguous_dates'], 0, 4);
            }

            $monthHeader = $this->parseWideMonthHeader($s['header']);
            if ($monthHeader !== null && ($inferredType === 'decimal' || $inferredType === 'integer')) {
                $wideMonthColumns[] = [
                    'index' => $i,
                    'header' => $s['header'],
                    'month' => $monthHeader['month'],
                    'year' => $monthHeader['year'],
                ];
            }

            $numericAvg = $s['numeric_values'] !== []
                ? round(array_sum($s['numeric_values']) / count($s['numeric_values']), 2)
                : null;
            $numericMax = $s['numeric_values'] !== [] ? max($s['numeric_values']) : null;

            $columns[] = [
                'index' => $i,
                'header' => $s['header'],
                'inferred_type' => $inferredType,
                'non_empty_count' => $s['non_empty'],
                'empty_count' => $s['empty'],
                'unique_count' => count($s['unique']),
                'uniqueness_ratio' => $s['non_empty'] > 0 ? round(count($s['unique']) / $s['non_empty'], 3) : 0.0,
                'has_currency_symbols' => $s['currency_hits'] !== [],
                'currencies' => array_keys($s['currency_hits']),
                'has_percent' => $s['percent_hits'] > 0,
                'all_percent' => $s['percent_hits'] > 0 && $s['percent_hits'] === $s['non_empty'],
                'identifier_ratio' => $s['non_empty'] > 0 ? round($s['identifier_like'] / $s['non_empty'], 3) : 0.0,
                'numeric_avg' => $numericAvg,
                'numeric_max' => $numericMax,
                'samples' => $s['samples'],
            ];
        }

        $decimalMark = $commaNumericTotal > $dotNumericTotal ? ',' : '.';

        return [
            'row_count' => $rowCount,
            'sampled_rows' => $sampledRows,
            'malformed_rows' => $malformedRows,
            'summary_rows' => $summaryRows,
            'repeated_header_rows' => $repeatedHeaderRows,
            'columns' => $columns,
            'date_detection' => [
                'format' => $bestDateFormat,
                'ambiguous' => $dateAmbiguous,
                'sample_ambiguous' => $sampleAmbiguous,
                'evidence' => $dateEvidence,
            ],
            'decimal_mark' => $decimalMark,
            'detected_currencies' => array_values(array_unique(array_keys($allCurrencies))),
            'wide_month_columns' => $wideMonthColumns,
        ];
    }

    /**
     * @param  array<string, mixed>  $col
     * @param  array<string, bool>  $allCurrencies
     */
    private function profileCell(array &$col, string $raw, array &$allCurrencies): void
    {
        $trimmed = trim($raw);

        if (preg_match(ImportOptions::IDENTIFIER, $trimmed) === 1) {
            $col['identifier_like']++;
        }

        // Date pattern checks
        $dateProbe = preg_replace('/[T\s]+\d{1,2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?\z/', '', $trimmed) ?? $trimmed;
        if (preg_match('/\A\d{4}-\d{2}-\d{2}\z/', $dateProbe) === 1) {
            $col['iso_dates']++;
        } elseif (preg_match('/\A\d{4}\/\d{1,2}\/\d{1,2}\z/', $dateProbe) === 1) {
            $col['ymd_slash']++;
        } elseif (preg_match('/\A(\d{1,2})\/(\d{1,2})\/(\d{4})\z/', $dateProbe, $m) === 1) {
            $a = (int) $m[1];
            $b = (int) $m[2];
            if ($a > 12 && $b <= 12) {
                $col['slash_dmy_only']++;
            } elseif ($b > 12 && $a <= 12) {
                $col['slash_mdy_only']++;
            } elseif ($a >= 1 && $a <= 12 && $b >= 1 && $b <= 12) {
                $col['slash_ambiguous']++;
                if ($a !== $b && count($col['ambiguous_dates']) < 4) {
                    $col['ambiguous_dates'][] = $dateProbe;
                }
            }
        } elseif (preg_match('/\A\d{1,2}\.\d{1,2}\.\d{4}\z/', $dateProbe) === 1) {
            $col['dot_dmy']++;
        } elseif ($this->isWrittenDate($dateProbe)) {
            $col['written_dates']++;
        } elseif (ValueNormalizer::parseMonthPeriod($trimmed) !== null) {
            $col['month_periods']++;
        }

        // Percent check
        if (preg_match('/\A\d{1,3}(?:[\.,]\d{1,4})?\s*%\z/', $trimmed) === 1) {
            $col['percent_hits']++;

            return;
        }

        // Currency + numeric check
        $negative = str_starts_with($trimmed, '-');
        $stripped = ValueNormalizer::stripCurrency($negative ? ltrim(substr($trimmed, 1)) : $trimmed);
        if ($stripped['currency'] !== null) {
            $col['currency_hits'][$stripped['currency']] = true;
            $allCurrencies[$stripped['currency']] = true;
        } elseif (ValueNormalizer::normalizeCurrencyCode($trimmed) !== null && strlen($trimmed) <= 4) {
            $code = ValueNormalizer::normalizeCurrencyCode($trimmed);
            if ($code !== null && preg_match('/\A[A-Z]{3}\z/', $trimmed) === 1) {
                $allCurrencies[$code] = true;
            }
        }

        $num = $negative ? '-'.$stripped['value'] : $stripped['value'];
        if (preg_match('/\A-?\d+(?:,\d{3})*(?:\.\d+)?\z/', $num) === 1) {
            $col['numeric_dot']++;
            if (preg_match('/\A-?\d+(?:,\d{3})*\z/', $num) === 1) {
                $col['integer_like']++;
            }
            if (count($col['numeric_values']) < 50) {
                $col['numeric_values'][] = (float) str_replace(',', '', $num);
            }
        } elseif (preg_match('/\A-?\d+(?:\.\d{3})+(?:,\d+)?\z/', $num) === 1 || preg_match('/\A-?\d+,\d{1,4}\z/', $num) === 1) {
            $col['numeric_comma']++;
            if (count($col['numeric_values']) < 50) {
                $col['numeric_values'][] = (float) str_replace(['.', ','], ['', '.'], $num);
            }
        }
    }

    private function isWrittenDate(string $value): bool
    {
        if (preg_match('/[A-Za-z]/', $value) !== 1 || preg_match('/\d{4}/', $value) !== 1) {
            return false;
        }
        foreach (ValueNormalizer::WRITTEN_DATE_FORMATS as $fmt) {
            $parsed = \DateTimeImmutable::createFromFormat('!'.$fmt, $value);
            if ($parsed !== false && \DateTimeImmutable::getLastErrors() === false) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array<string, mixed>  $s
     * @return array{0: string, 1: bool, 2: string}
     */
    private function resolveDateFormat(array $s): array
    {
        $unambiguousVariety = (int) ($s['iso_dates'] > 0) + (int) ($s['ymd_slash'] > 0)
            + (int) ($s['dot_dmy'] > 0) + (int) ($s['written_dates'] > 0);
        if ($s['written_dates'] > 0 && $s['slash_ambiguous'] === 0 && $s['slash_mdy_only'] === 0 && $s['slash_dmy_only'] === 0) {
            return ['auto', false, 'Detected written/mixed unambiguous dates (normalized automatically to YYYY-MM-DD).'];
        }
        if ($unambiguousVariety >= 2 && $s['slash_ambiguous'] === 0 && $s['slash_mdy_only'] === 0 && $s['slash_dmy_only'] === 0) {
            return ['auto', false, 'Detected mixed unambiguous date formats (normalized automatically to YYYY-MM-DD).'];
        }
        if ($s['iso_dates'] > 0 && $s['slash_mdy_only'] === 0 && $s['slash_dmy_only'] === 0 && $s['slash_ambiguous'] === 0) {
            return ['Y-m-d', false, 'Detected standard ISO YYYY-MM-DD dates.'];
        }
        if ($s['ymd_slash'] > 0 && $s['slash_mdy_only'] === 0 && $s['slash_dmy_only'] === 0) {
            return ['Y/m/d', false, 'Detected YYYY/MM/DD dates.'];
        }
        if ($s['dot_dmy'] > 0 && $s['slash_mdy_only'] === 0) {
            return ['d.m.Y', false, 'Detected DD.MM.YYYY dot-separated dates.'];
        }
        if ($s['slash_mdy_only'] > 0 && $s['slash_dmy_only'] === 0) {
            return ['m/d/Y', false, 'Detected MM/DD/YYYY dates (day values > 12 in middle position).'];
        }
        if ($s['slash_dmy_only'] > 0 && $s['slash_mdy_only'] === 0) {
            return ['d/m/Y', false, 'Detected DD/MM/YYYY dates (day values > 12 in first position).'];
        }
        if ($s['slash_ambiguous'] > 0) {
            if ($s['ambiguous_dates'] === []) {
                // Only symmetric dates like 05/05/2026
                return ['m/d/Y', false, 'Detected slash dates with matching month/day digits.'];
            }

            return [
                'm/d/Y',
                true,
                'Slash dates such as '.$s['ambiguous_dates'][0].' could be MM/DD/YYYY or DD/MM/YYYY. Please confirm the intended date format.',
            ];
        }

        return ['Y-m-d', false, 'Using default ISO YYYY-MM-DD date format.'];
    }

    /** @return array{month: int, year: int|null}|null */
    private function parseWideMonthHeader(string $header): ?array
    {
        $clean = trim(preg_replace('/\s+/u', ' ', $header) ?? $header);
        $lower = strtolower($clean);
        if (isset(ValueNormalizer::MONTH_NAMES[$lower])) {
            return ['month' => ValueNormalizer::MONTH_NAMES[$lower], 'year' => null];
        }
        if (preg_match('/\A(\d{4})[-\/](\d{1,2})\z/', $clean, $m) === 1) {
            $month = (int) $m[2];
            if ($month >= 1 && $month <= 12) {
                return ['month' => $month, 'year' => (int) $m[1]];
            }
        }
        if (preg_match('/\A([A-Za-z]+)[-\s]+(\d{4})\z/', $clean, $m) === 1) {
            $key = strtolower($m[1]);
            if (isset(ValueNormalizer::MONTH_NAMES[$key])) {
                return ['month' => ValueNormalizer::MONTH_NAMES[$key], 'year' => (int) $m[2]];
            }
        }

        return null;
    }
}

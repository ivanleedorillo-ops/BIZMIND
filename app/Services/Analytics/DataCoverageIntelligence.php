<?php

namespace App\Services\Analytics;

use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\DataImport;
use App\Models\User;
use App\Services\DataImport\DatasetClassifier;
use App\Services\DataImport\SummaryDatasetImporter;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class DataCoverageIntelligence
{
    public const COMPLETENESS_UNCONFIRMED = 'unconfirmed';

    public const COMPLETENESS_COMPLETE = 'confirmed_complete';

    public const COMPLETENESS_PARTIAL = 'partial';

    public const COMPLETENESS_UNSURE = 'unsure';

    public const COMPLETENESS_UNDATED = 'undated_summary';

    public const FREQUENCIES = [
        'transaction',
        'daily',
        'weekly',
        'monthly',
        'quarterly',
        'annual',
        'irregular',
        'undated',
    ];

    public const STATUS_LABELS = [
        'confirmed' => 'Confirmed complete coverage',
        'awaiting_confirmation' => 'Awaiting completeness confirmation',
        'partial' => 'Partial coverage',
        'conflicting' => 'Overlapping sources detected',
        'missing' => 'Missing coverage',
        'undated' => 'Product summary — reporting period not provided',
    ];

    /**
     * Deterministically detect reporting frequency from sorted distinct dates and dataset type.
     * Never misclassifies monthly summary exports as daily transaction series.
     *
     * @param  list<string>  $distinctDates  Sorted unique YYYY-MM-DD dates
     */
    public static function detectFrequency(array $distinctDates, string $datasetType, int $recordCount = 0): string
    {
        if ($datasetType === DatasetClassifier::TYPE_PRODUCT_SUMMARY && $distinctDates === []) {
            return 'undated';
        }
        if (in_array($datasetType, [
            DatasetClassifier::TYPE_MONTHLY_SUMMARY,
            DatasetClassifier::TYPE_PRODUCT_SUMMARY,
            DatasetClassifier::TYPE_WIDE_FORMAT,
        ], true)) {
            return 'monthly';
        }
        if ($datasetType === DatasetClassifier::TYPE_DAILY_SUMMARY) {
            return 'daily';
        }
        $n = count($distinctDates);
        if ($n === 0) {
            return 'irregular';
        }
        if ($n === 1) {
            return $recordCount > 1 ? 'transaction' : 'daily';
        }

        $gaps = [];
        for ($i = 1; $i < $n; $i++) {
            $diff = SalesWindow::dayNumber($distinctDates[$i]) - SalesWindow::dayNumber($distinctDates[$i - 1]);
            if ($diff > 0) {
                $gaps[] = $diff;
            }
        }
        if ($gaps === []) {
            return $recordCount > $n ? 'transaction' : 'daily';
        }
        sort($gaps);
        $median = $gaps[intdiv(count($gaps), 2)];

        return match (true) {
            $median <= 2 => $recordCount > $n ? 'transaction' : 'daily',
            $median >= 6 && $median <= 8 => 'weekly',
            $median >= 27 && $median <= 32 => 'monthly',
            $median >= 85 && $median <= 95 => 'quarterly',
            $median >= 350 && $median <= 370 => 'annual',
            default => 'irregular',
        };
    }

    /**
     * Retroactively confirm, correct, or qualify reporting completeness on an existing committed import
     * without re-uploading, deleting, or duplicating transactions. Increments business data_revision
     * so cached analytics/forecasts automatically refresh and older strategic plans flag as outdated.
     *
     * @param  list<string>  $confirmedZeroDates
     */
    public function confirmCoverage(
        Business $business,
        DataImport $import,
        User $actor,
        string $decision,
        ?string $coverageStart = null,
        ?string $coverageEnd = null,
        array $confirmedZeroDates = [],
        ?string $reportingFrequency = null,
    ): DataImport {
        if (! in_array($decision, ['complete', 'partial', 'unsure'], true)) {
            throw ValidationException::withMessages(['decision' => 'Select complete, partial, or unsure.']);
        }

        $cleanZeroDates = [];
        foreach ($confirmedZeroDates as $date) {
            $trimmed = trim((string) $date);
            if ($trimmed === '') {
                continue;
            }
            if (preg_match('/\A\d{4}-\d{2}-\d{2}\z/', $trimmed) !== 1) {
                throw ValidationException::withMessages(['confirmed_zero_dates' => 'Zero-sales dates must use YYYY-MM-DD format.']);
            }
            $cleanZeroDates[$trimmed] = $trimmed;
        }
        $cleanZeroDates = array_values($cleanZeroDates);
        sort($cleanZeroDates);

        return DB::transaction(function () use ($business, $import, $actor, $decision, $coverageStart, $coverageEnd, $cleanZeroDates, $reportingFrequency) {
            $lockedBusiness = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::forUser($actor)->authorize('update', $lockedBusiness);

            $current = $lockedBusiness->imports()->lockForUpdate()->findOrFail($import->id);
            if ($current->superseded_revision !== null) {
                throw ValidationException::withMessages(['decision' => 'Confirm coverage on the corrected import instead.']);
            }
            if ($current->status !== ImportStatus::Committed) {
                throw ValidationException::withMessages(['coverage' => 'Commit the import before confirming its reporting coverage.']);
            }

            [$observedStart, $observedEnd, $observedCount] = $this->observedBounds($lockedBusiness, $current);

            if ($decision === 'complete') {
                $latestConfirmableDay = $this->coverageEndBeforePartial($current);
                $requiredEnd = $observedEnd;
                if ($latestConfirmableDay !== null) {
                    [, $requiredEnd] = $this->observedBounds($lockedBusiness, $current, $latestConfirmableDay);
                    if ($requiredEnd === null) {
                        throw ValidationException::withMessages(['decision' => 'This export contains only incomplete periods. Choose partial or unsure.']);
                    }
                    if ($coverageEnd !== null && $coverageEnd > $latestConfirmableDay) {
                        throw ValidationException::withMessages(['coverage_end' => 'Complete coverage can only be confirmed through '.$latestConfirmableDay.'.']);
                    }
                }
                $start = $coverageStart ?? $current->recorded_start ?? $observedStart;
                $end = $coverageEnd ?? ($latestConfirmableDay !== null ? $requiredEnd : ($current->recorded_end ?? $observedEnd));
                if ($start === null || $end === null || $start > $end) {
                    throw ValidationException::withMessages(['coverage_start' => 'Provide a valid reporting start and end date to confirm completeness.']);
                }
                if ($observedStart !== null && $requiredEnd !== null && ($start > $observedStart || $end < $requiredEnd)) {
                    throw ValidationException::withMessages([
                        'coverage_start' => 'Confirmed coverage must include the recorded range through '.$requiredEnd.' (starting '.$observedStart.').',
                    ]);
                }

                $current->update([
                    'coverage_start' => $start,
                    'coverage_end' => $end,
                    'recorded_start' => $current->recorded_start ?? $observedStart,
                    'recorded_end' => $current->recorded_end ?? $observedEnd,
                    'recorded_periods' => $current->recorded_periods ?? $observedCount,
                    'completeness_status' => self::COMPLETENESS_COMPLETE,
                    'reporting_frequency' => $reportingFrequency ?? $current->reporting_frequency,
                    'confirmed_zero_dates' => $cleanZeroDates !== [] ? $cleanZeroDates : $current->confirmed_zero_dates,
                    'coverage_confirmed_at' => now(),
                    'coverage_confirmed_by' => $actor->id,
                    'coverage_confirmation_method' => 'retroactive_confirmation',
                    'processing_stage' => 'committed',
                ]);
            } else {
                $status = $decision === 'partial' ? self::COMPLETENESS_PARTIAL : self::COMPLETENESS_UNSURE;
                $current->update([
                    'coverage_start' => null,
                    'coverage_end' => null,
                    'recorded_start' => $current->recorded_start ?? $observedStart,
                    'recorded_end' => $current->recorded_end ?? $observedEnd,
                    'recorded_periods' => $current->recorded_periods ?? $observedCount,
                    'completeness_status' => $status,
                    'reporting_frequency' => $reportingFrequency ?? $current->reporting_frequency,
                    'confirmed_zero_dates' => $cleanZeroDates !== [] ? $cleanZeroDates : null,
                    'coverage_confirmed_at' => now(),
                    'coverage_confirmed_by' => $actor->id,
                    'coverage_confirmation_method' => 'retroactive_confirmation',
                    'processing_stage' => 'committed',
                ]);
            }

            // Increment data_revision so analytics/forecast snapshots refresh deterministically
            // and previously published strategic plans are visibly marked outdated.
            $lockedBusiness->increment('data_revision');
            $lockedBusiness->auditLogs()->create([
                'actor_user_id' => $actor->id,
                'action' => 'sales_import.coverage_updated',
                'occurred_at' => now(),
                'safe_metadata' => [
                    'import_id' => $current->id,
                    'decision' => $decision,
                    'coverage_start' => $current->coverage_start,
                    'coverage_end' => $current->coverage_end,
                    'confirmed_zero_dates' => count($cleanZeroDates),
                    'new_revision' => $lockedBusiness->data_revision,
                ],
            ]);

            return $current->fresh() ?? $current;
        }, 3);
    }

    /**
     * Build a structured coverage intelligence breakdown for an analytics window.
     *
     * @param  array<string, SalesTotals>  $daily
     * @param  array<int, true>  $confirmed
     * @param  array<string, true>  $conflictingDates
     * @param  iterable<DataImport>  $committedImports
     * @param  array<string, true>  $recordedDates
     * @return array<string, mixed>
     */
    public function assessWindow(
        Business $business,
        SalesWindow $window,
        array $daily,
        array $confirmed,
        array $conflictingDates,
        iterable $committedImports,
        array $recordedDates = [],
        bool $isUndatedOnly = false,
    ): array {
        if ($isUndatedOnly) {
            return [
                'status' => 'undated',
                'status_label' => self::STATUS_LABELS['undated'],
                'dataset_type' => DatasetClassifier::TYPE_PRODUCT_SUMMARY,
                'reporting_frequency' => 'undated',
                'total_days' => 0,
                'recorded_days' => 0,
                'recorded_pct' => 0.0,
                'confirmed_days' => 0,
                'confirmed_pct' => 0.0,
                'confirmed_zero_days' => 0,
                'inferred_days' => 0,
                'missing_days' => 0,
                'missing_pct' => 0.0,
                'partial_days' => 0,
                'conflicting_days' => 0,
                'previous_recorded_days' => 0,
                'previous_confirmed_days' => 0,
                'synthetic_transactions' => false,
                'undated_summary' => true,
                'warnings' => [
                    'Reporting dates were not included in this product summary. Chronological trends, period growth, and time-series forecasting are unavailable.',
                ],
                'unconfirmed_imports' => [],
            ];
        }
        $recordedCurrent = 0;
        $recordedPrevious = 0;
        $confirmedCurrent = 0;
        $confirmedPrevious = 0;
        $confirmedZeroCurrent = 0;
        $inferredCurrent = 0;
        $missingCurrent = 0;
        $conflictingCurrent = 0;

        for ($day = $window->previousFirstDay; $day <= $window->lastDay; $day++) {
            $iso = SalesWindow::date($day)->toDateString();
            $hasRecorded = isset($recordedDates[$iso]) || (isset($daily[$iso]) && ($daily[$iso]->hasActivity()));
            $isConfirmed = isset($confirmed[$day]);

            if ($day < $window->firstDay) {
                if ($day > $window->previousLastDay) {
                    continue;
                }
                $recordedPrevious += (int) $hasRecorded;
                $confirmedPrevious += (int) $isConfirmed;

                continue;
            }

            if ($hasRecorded) {
                $recordedCurrent++;
                if (! $isConfirmed) {
                    $inferredCurrent++;
                }
            }
            if ($isConfirmed) {
                $confirmedCurrent++;
                if (! $hasRecorded) {
                    $confirmedZeroCurrent++;
                }
            }
            if (! $hasRecorded && ! $isConfirmed) {
                $missingCurrent++;
            }
            if (isset($conflictingDates[$iso])) {
                $conflictingCurrent++;
            }
        }

        $totalDays = max(1, $window->days);
        $recordedPct = round(($recordedCurrent / $totalDays) * 100, 1);
        $confirmedPct = round(($confirmedCurrent / $totalDays) * 100, 1);
        $missingPct = round(($missingCurrent / $totalDays) * 100, 1);

        $unconfirmedImports = [];
        $partialImports = 0;
        $frequencies = [];
        $datasetTypes = [];
        $warnings = [];
        $syntheticTransactionCount = 0;

        foreach ($committedImports as $import) {
            $recStart = $import->recorded_start ?? $import->coverage_start;
            $recEnd = $import->recorded_end ?? $import->coverage_end;
            $overlapsWindow = $recStart === null || $recEnd === null
                || ($recStart <= $window->to && $recEnd >= SalesWindow::date($window->previousFirstDay)->toDateString());

            if ($import->reporting_frequency !== null && $overlapsWindow) {
                $frequencies[$import->reporting_frequency] = ($frequencies[$import->reporting_frequency] ?? 0) + 1;
            }
            if ($overlapsWindow) {
                $type = $import->dataset_type ?? DatasetClassifier::TYPE_DETAILED;
                $datasetTypes[$type] = ($datasetTypes[$type] ?? 0) + 1;
                if ($type === DatasetClassifier::TYPE_LINES_NO_ID) {
                    $syntheticTransactionCount++;
                }
            }

            if ($overlapsWindow && $import->completeness_status === self::COMPLETENESS_PARTIAL) {
                $partialImports++;
            }
            $isImportUndated = $import->reporting_frequency === 'undated'
                || $import->completeness_status === self::COMPLETENESS_UNDATED;
            if ($isImportUndated) {
                continue;
            }
            if ($overlapsWindow && ($import->coverage_start === null || $import->coverage_end === null)) {
                $unconfirmedImports[] = [
                    'id' => $import->id,
                    'name' => $import->original_name,
                    'source' => $import->source_system,
                    'dataset_type' => $import->dataset_type ?? DatasetClassifier::TYPE_DETAILED,
                    'completeness_status' => $import->completeness_status ?? self::COMPLETENESS_UNCONFIRMED,
                    'reporting_frequency' => $import->reporting_frequency,
                    'recorded_start' => $recStart,
                    'recorded_end' => $recEnd,
                    'coverage_end_before_partial' => $this->coverageEndBeforePartial($import),
                    'recorded_periods' => $import->recorded_periods,
                    'confirm_url' => route('businesses.imports.coverage', [$business, $import]),
                ];
            }
        }

        if ($conflictingCurrent > 0) {
            $warnings[] = 'Detected '.$conflictingCurrent.' day(s) where both detailed transactions and aggregated summaries exist. Detailed transactions were prioritized to prevent double-counting.';
        }
        if ($syntheticTransactionCount > 0) {
            $warnings[] = 'Line-level sales without original receipt IDs were included; transaction counts and average order values are line-level estimates.';
        }

        arsort($frequencies);
        $primaryFrequency = $frequencies !== [] ? (string) array_key_first($frequencies) : 'daily';
        arsort($datasetTypes);
        $primaryDatasetType = count($datasetTypes) > 1
            ? 'mixed'
            : ($datasetTypes !== [] ? (string) array_key_first($datasetTypes) : DatasetClassifier::TYPE_DETAILED);

        $status = match (true) {
            $conflictingCurrent > 0 => 'conflicting',
            $confirmedCurrent === $window->days => 'confirmed',
            $partialImports > 0 => 'partial',
            $recordedCurrent > 0 => 'awaiting_confirmation',
            $confirmedCurrent > 0 => 'partial',
            default => 'missing',
        };

        return [
            'status' => $status,
            'status_label' => self::STATUS_LABELS[$status],
            'dataset_type' => $primaryDatasetType,
            'reporting_frequency' => $primaryFrequency,
            'total_days' => $window->days,
            'recorded_days' => $recordedCurrent,
            'recorded_pct' => $recordedPct,
            'confirmed_days' => $confirmedCurrent,
            'confirmed_pct' => $confirmedPct,
            'confirmed_zero_days' => $confirmedZeroCurrent,
            'inferred_days' => $inferredCurrent,
            'missing_days' => $missingCurrent,
            'missing_pct' => $missingPct,
            'partial_days' => $partialImports > 0 ? $inferredCurrent : 0,
            'conflicting_days' => $conflictingCurrent,
            'previous_recorded_days' => $recordedPrevious,
            'previous_confirmed_days' => $confirmedPrevious,
            'synthetic_transactions' => $syntheticTransactionCount > 0,
            'warnings' => $warnings,
            'unconfirmed_imports' => $unconfirmedImports,
        ];
    }

    public function coverageEndBeforePartial(DataImport $import): ?string
    {
        if (! SummaryDatasetImporter::isSummaryType((string) $import->dataset_type)) {
            return null;
        }

        $meta = $import->ingestion_metadata ?? [];
        $firstPartial = array_key_exists('first_partial_period', $meta)
            ? $meta['first_partial_period']
            : $import->salesSummaries()->where('reporting_period_status', 'partial')->min('period_start');

        return $firstPartial === null ? null : self::dayBefore($firstPartial);
    }

    public static function dayBefore(string $date): string
    {
        return CarbonImmutable::parse($date, 'UTC')->subDay()->toDateString();
    }

    /** @return array{0: string|null, 1: string|null, 2: int} */
    private function observedBounds(Business $business, DataImport $import, ?string $through = null): array
    {
        if (SummaryDatasetImporter::isSummaryType((string) $import->dataset_type)) {
            $row = $business->salesSummaries()
                ->where('data_import_id', $import->id)
                ->when($through !== null, fn ($query) => $query->where('period_end', '<=', $through))
                ->selectRaw('MIN(period_start) AS min_date, MAX(period_end) AS max_date, COUNT(DISTINCT period_start) AS period_count')
                ->first();

            return [
                $row?->min_date !== null ? (string) $row->min_date : null,
                $row?->max_date !== null ? (string) $row->max_date : null,
                (int) ($row?->period_count ?? 0),
            ];
        }

        $row = $business->sales()
            ->where('data_import_id', $import->id)
            ->selectRaw('MIN(business_date) AS min_date, MAX(business_date) AS max_date, COUNT(DISTINCT business_date) AS day_count')
            ->first();

        return [
            $row?->min_date !== null ? (string) $row->min_date : null,
            $row?->max_date !== null ? (string) $row->max_date : null,
            (int) ($row?->day_count ?? 0),
        ];
    }

    public static function expandDateBounds(string $start, string $end): int
    {
        return max(1, (int) CarbonImmutable::parse($start, 'UTC')->diffInDays(CarbonImmutable::parse($end, 'UTC')) + 1);
    }
}

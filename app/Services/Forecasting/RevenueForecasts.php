<?php

namespace App\Services\Forecasting;

use App\Enums\ForecastStatus;
use App\Models\AnalyticsResult;
use App\Models\Business;
use App\Models\Forecast;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use Carbon\CarbonImmutable;

final class RevenueForecasts
{
    private const SPEC = 'weekly-net-revenue-v1';

    public const RECORDED_SPEC = 'weekly-recorded-sales-v1';

    private const HISTORY_WEEKS = 104;

    public function __construct(private AnalyticsSnapshots $snapshots, private RevenueForecastEngine $engine, private SalesAnalytics $analytics) {}

    public function latestClosedWeek(Business $business): string
    {
        return CarbonImmutable::today($business->timezone)->startOfWeek(CarbonImmutable::MONDAY)->subDay()->toDateString();
    }

    /**
     * Suggest a completed Sunday using declared coverage. The forecast still verifies each week.
     *
     * @param  list<string>  $sources
     * @return array<string, string>
     */
    public function suggestedCutoffs(Business $business, array $sources): array
    {
        $latest = $this->latestClosedWeek($business);
        $ends = $this->analytics->committedImports($business)
            ->whereNotNull('coverage_start')->whereNotNull('coverage_end')
            ->selectRaw('source_system, MAX(coverage_end) AS last_covered_day')
            ->groupBy('source_system')->pluck('last_covered_day', 'source_system');
        $cutoffs = [];
        foreach ($sources as $source) {
            $end = $ends->get($source);
            if (is_string($end)) {
                $cutoffs[$source] = CarbonImmutable::parse(min($end, $latest), 'UTC')
                    ->startOfWeek(CarbonImmutable::SUNDAY)->toDateString();
            }
        }
        if ($sources !== [] && count($cutoffs) === count($sources)) {
            $cutoffs[''] = min($cutoffs);
        }

        return $cutoffs;
    }

    /** @param list<string> $availableSources */
    public function load(Business $business, string $through, ?string $source, array $availableSources): Forecast
    {
        $snapshot = $this->snapshot($business, $through, $source, $availableSources);

        return $this->save($business, $snapshot, $through, self::SPEC);
    }

    /**
     * Find the most recent complete run of recorded weeks on or before the requested date.
     *
     * @param  list<string>  $availableSources
     */
    public function loadRecorded(Business $business, string $through, string $source, array $availableSources): Forecast
    {
        $bounds = $this->analytics->committedSales($business, $source)
            ->selectRaw('MIN(business_date) AS first_sale, MAX(business_date) AS last_sale')->first();

        if ($bounds?->last_sale !== null) {
            $lastSunday = CarbonImmutable::parse(min($through, $bounds->last_sale), 'UTC')
                ->startOfWeek(CarbonImmutable::SUNDAY)->toDateString();
            if ($lastSunday >= SalesWindow::FIRST_DATE) {
                $through = $lastSunday;
            }
        }
        $firstObservedDay = $bounds?->first_sale !== null && $bounds->first_sale <= $through ? $bounds->first_sale : null;
        $snapshot = $this->snapshot($business, $through, $source, $availableSources, $firstObservedDay);
        $available = $this->latestUsableCutoff($snapshot, true);
        if ($available !== null && $available !== $through) {
            $through = $available;
            $snapshot = $this->snapshot($business, $through, $source, $availableSources, $firstObservedDay);
        }

        return $this->save($business, $snapshot, $through, self::RECORDED_SPEC);
    }

    /** @param list<string> $availableSources */
    public function loadLatestConfirmed(Business $business, string $through, ?string $source, array $availableSources): Forecast
    {
        $snapshot = $this->snapshot($business, $through, $source, $availableSources);
        $available = $this->latestUsableCutoff($snapshot, false);
        if ($available !== null && $available !== $through) {
            return $this->load($business, $available, $source, $availableSources);
        }

        return $this->save($business, $snapshot, $through, self::SPEC);
    }

    /** @param list<string> $sources */
    private function snapshot(Business $business, string $through, ?string $source, array $sources, ?string $firstObservedDay = null): AnalyticsResult
    {
        $cutoff = SalesWindow::dayNumber($through);
        $from = max(
            $firstObservedDay ?? SalesWindow::FIRST_DATE,
            SalesWindow::date($cutoff - (self::HISTORY_WEEKS * 7) + 1)->toDateString(),
        );

        return $this->snapshots->load($business, new SalesWindow($from, $through, 'week', $source), $sources);
    }

    private function latestUsableCutoff(AnalyticsResult $snapshot, bool $recorded): ?string
    {
        $consecutive = 0;
        $latest = null;
        foreach ($snapshot->metrics_and_provenance['trend'] as $bucket) {
            $consecutive = $this->weeklyRevenue($bucket, $recorded) === null ? 0 : $consecutive + 1;
            if ($consecutive >= RevenueForecastEngine::REQUIRED_WEEKS) {
                $latest = $bucket['to'];
            }
        }

        return $latest;
    }

    private function save(Business $business, AnalyticsResult $snapshot, string $through, string $spec): Forecast
    {
        return $business->forecasts()->firstOrCreate([
            'analytics_result_id' => $snapshot->id,
            'forecast_spec_key' => $spec,
        ], function () use ($snapshot, $through, $spec) {
            $data = $this->evaluate($snapshot, SalesWindow::dayNumber($through), $spec === self::RECORDED_SPEC);

            return [
                'cutoff_date' => $through,
                'horizon_weeks' => RevenueForecastEngine::HORIZON,
                'status' => $data['reason'] === null ? ForecastStatus::Ready : ForecastStatus::InsufficientHistory,
                'forecast_and_evaluation' => $data,
            ];
        });
    }

    /** @param array<string, mixed> $bucket */
    private function weeklyRevenue(array $bucket, bool $recorded): ?string
    {
        $usable = $recorded ? ($bucket['transactions'] ?? 0) > 0 : $bucket['confirmed_days'] === 7;

        return $bucket['days'] === 7 && $usable ? $bucket['revenue'] : null;
    }

    /** @return array<string, mixed> */
    private function evaluate(AnalyticsResult $snapshot, int $cutoff, bool $recorded): array
    {
        $history = [];
        $eligible = [];
        foreach ($snapshot->metrics_and_provenance['trend'] as $bucket) {
            $revenue = $this->weeklyRevenue($bucket, $recorded);
            $week = [
                'from' => $bucket['from'], 'to' => $bucket['to'],
                'confirmed_days' => $bucket['confirmed_days'], 'revenue' => $revenue,
            ];
            $history[] = $week;
            if ($revenue === null) {
                $eligible = [];
            } else {
                $eligible[] = $week;
            }
        }

        $eligibleWeeks = count($eligible);
        $requiredWeeks = RevenueForecastEngine::REQUIRED_WEEKS;
        $context = ['history' => $history, 'eligible_weeks' => $eligibleWeeks, 'required_weeks' => $requiredWeeks];

        if ($eligibleWeeks < $requiredWeeks) {
            $reason = match (true) {
                $snapshot->metrics_and_provenance['selected_sources'] === [] => 'no_sources',
                $recorded => 'recorded_history_short',
                $eligibleWeeks === 0 => 'cutoff_unconfirmed',
                default => 'short_history',
            };

            return [
                ...$context, 'reason' => $reason, 'model' => null, 'model_label' => null,
                'training_weeks' => 0, 'holdout' => [], 'models' => [], 'projection' => [], 'range_blocks' => 0,
            ];
        }

        $scale = in_array($snapshot->currency_code, ['JPY', 'VND'], true) ? 0 : 2;
        $results = $this->engine->fit(array_column($eligible, 'revenue'), $scale);
        $holdout = [];
        foreach (array_slice($eligible, -RevenueForecastEngine::HORIZON) as $week) {
            $holdout[] = [
                'from' => $week['from'], 'to' => $week['to'],
                'actual' => $week['revenue'], 'predicted' => $results['holdout_prediction'],
            ];
        }
        $projection = [];
        foreach ($results['projection'] as $step => $prediction) {
            $projection[] = [
                'from' => SalesWindow::date($cutoff + $step * 7 + 1)->toDateString(),
                'to' => SalesWindow::date($cutoff + ($step + 1) * 7)->toDateString(),
                ...$prediction,
            ];
        }

        return [
            ...$context, 'reason' => null, 'model' => $results['model'], 'model_label' => $results['label'],
            'training_weeks' => $eligibleWeeks - RevenueForecastEngine::HORIZON, 'holdout' => $holdout,
            'models' => $results['models'], 'projection' => $projection, 'range_blocks' => $results['range_blocks'],
        ];
    }
}

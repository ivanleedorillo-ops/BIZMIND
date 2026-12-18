<?php

namespace App\Services\Forecasting;

use App\Enums\ForecastStatus;
use App\Models\AnalyticsResult;
use App\Models\Business;
use App\Models\Forecast;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;

final class RevenueForecasts
{
    private const SPEC = 'weekly-net-revenue-v2';

    public const RECORDED_SPEC = 'weekly-recorded-sales-v2';

    public const MONTHLY_SPEC = 'monthly-summary-v2';

    public static function isRecorded(string $spec): bool
    {
        return in_array($spec, [self::RECORDED_SPEC, 'weekly-recorded-sales-v1'], true);
    }

    public static function isMonthly(string $spec): bool
    {
        return in_array($spec, [self::MONTHLY_SPEC, 'monthly-summary-v1'], true);
    }

    public const UNDATED_SPEC = 'undated-product-summary-v1';

    private const HISTORY_WEEKS = 260;

    private const MONTHLY_REQUIRED = 6;

    private const MONTHLY_HOLDOUT = 2;

    private const MONTHLY_HORIZON = 3;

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
     * Supports both detailed transactions and daily summary datasets.
     *
     * @param  list<string>  $availableSources
     */
    public function loadRecorded(Business $business, string $through, string $source, array $availableSources): Forecast
    {
        $range = $this->analytics->availableDateRange($business, $source);
        $firstSale = $range['min'];
        $lastSale = $range['max'];

        if ($lastSale !== null) {
            $lastSunday = CarbonImmutable::parse(min($through, $lastSale), 'UTC')
                ->startOfWeek(CarbonImmutable::SUNDAY)->toDateString();
            if ($lastSunday >= SalesWindow::FIRST_DATE) {
                $through = $lastSunday;
            }
        }
        $firstObservedDay = $firstSale !== null && $firstSale <= $through ? $firstSale : null;
        $snapshot = $this->snapshot($business, $through, $source, $availableSources, $firstObservedDay);
        $available = $this->latestUsableCutoff($snapshot, true);
        if ($available !== null && $available !== $through) {
            $through = $available;
            $snapshot = $this->snapshot($business, $through, $source, $availableSources, $firstObservedDay);
        }

        return $this->save($business, $snapshot, $through, self::RECORDED_SPEC);
    }

    /**
     * Adaptive monthly forecasting for monthly summary, product summary, and wide-format datasets (Types D, E, F).
     * Requires at least 6 consecutive calendar months (4 training + 2 holdout) and projects 3 months ahead.
     *
     * @param  list<string>  $availableSources
     */
    public function loadMonthlySummary(Business $business, ?string $source, array $availableSources, ?string $through = null): Forecast
    {
        $range = $this->analytics->availableDateRange($business, $source);
        $today = CarbonImmutable::today($business->timezone)->toDateString();
        $closed = CarbonImmutable::parse($today, 'UTC')->startOfMonth()->subDay()->toDateString();
        if ($through !== null) {
            $limit = CarbonImmutable::parse($through, 'UTC');
            $closed = min($closed, ($limit->day === $limit->daysInMonth ? $limit : $limit->startOfMonth()->subDay())->toDateString());
        }
        $latestClosed = $this->analytics->committedSummaries($business, $source)->where('period_end', '<=', $closed)
            ->where('reporting_period_status', '!=', 'partial')->max('period_end');
        $to = $latestClosed ?? $closed;
        $from = $range['min'] ?? CarbonImmutable::parse($to, 'UTC')->startOfMonth()->toDateString();
        $from = max(SalesWindow::FIRST_DATE, $from);
        if ($from > $to) {
            $from = $to;
        }
        // Align to calendar month boundaries within the 10-year SalesWindow limit
        $toEnd = CarbonImmutable::parse($to, 'UTC')->endOfMonth()->toDateString();
        $fromStart = max(
            SalesWindow::FIRST_DATE,
            CarbonImmutable::parse($from, 'UTC')->startOfMonth()->toDateString(),
            SalesWindow::date(SalesWindow::dayNumber($toEnd) - 3600)->startOfMonth()->toDateString(),
        );

        $snapshot = $this->snapshots->load($business, new SalesWindow($fromStart, $toEnd, 'month', $source), $availableSources);

        return $business->forecasts()->firstOrCreate([
            'analytics_result_id' => $snapshot->id,
            'forecast_spec_key' => self::MONTHLY_SPEC,
        ], function () use ($snapshot, $toEnd) {
            $data = $this->evaluateMonthly($snapshot);

            return [
                'cutoff_date' => $toEnd,
                'horizon_weeks' => self::MONTHLY_HORIZON,
                'status' => $data['reason'] === null ? ForecastStatus::Ready : ForecastStatus::InsufficientHistory,
                'forecast_and_evaluation' => $data,
            ];
        });
    }

    /**
     * Explicit unavailable forecast for undated Product Sales Summaries (never fabricates time-series points
     * and never blocks the 5-agent workflow from generating a product-focused strategic report).
     *
     * @param  list<string>  $availableSources
     */
    public function loadUnavailable(Business $business, ?string $source, array $availableSources, bool $undated = true): Forecast
    {
        $today = CarbonImmutable::today($business->timezone)->toDateString();
        $snapshot = $this->snapshots->load($business, new SalesWindow($today, $today, 'day', $source), $availableSources);

        return $business->forecasts()->firstOrCreate([
            'analytics_result_id' => $snapshot->id,
            'forecast_spec_key' => $undated ? self::UNDATED_SPEC : 'aggregate-grain-unavailable-v1',
        ], fn () => [
            'cutoff_date' => $today,
            'horizon_weeks' => 0,
            'status' => ForecastStatus::InsufficientHistory,
            'forecast_and_evaluation' => [
                'granularity' => 'undated',
                'reason' => $undated ? 'undated_product_summary' : 'unsupported_forecast_grain',
                'message' => $undated
                    ? 'Revenue forecasting is unavailable because this report contains aggregated product sales without historical reporting dates.'
                    : 'Select a consistent weekly or monthly sales source to forecast. This selection contains mixed or coarser reporting periods.',
                'eligible_weeks' => 0,
                'required_weeks' => RevenueForecastEngine::REQUIRED_WEEKS,
                'training_weeks' => 0,
                'model' => null,
                'model_label' => null,
                'range_blocks' => 0,
                'history' => [],
                'projection' => [],
                'holdout' => [],
                'models' => [],
            ],
        ]);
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
        $usable = $recorded
            ? (($bucket['transactions'] ?? 0) > 0 || ($bucket['recorded_days'] ?? 0) > 0)
            : $bucket['confirmed_days'] === 7;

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

        $extended = $eligible;
        $eligible = array_slice($eligible, -RevenueForecastEngine::STANDARD_LOOKBACK);
        $eligibleWeeks = count($eligible);
        $requiredWeeks = RevenueForecastEngine::REQUIRED_WEEKS;
        $context = [
            'granularity' => 'week',
            'history' => array_slice($history, -RevenueForecastEngine::STANDARD_LOOKBACK),
            'training_start' => $eligible[0]['from'] ?? null,
            'eligible_weeks' => $eligibleWeeks,
            'required_weeks' => $requiredWeeks,
        ];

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
        foreach (array_slice($eligible, -RevenueForecastEngine::HORIZON) as $step => $week) {
            $holdout[] = [
                'from' => $week['from'], 'to' => $week['to'],
                'actual' => $week['revenue'], 'predicted' => $results['holdout_predictions'][$step] ?? $results['holdout_prediction'],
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
            'evaluation' => $results['evaluation'] ?? null,
            'structural_change' => $results['structural_change'] ?? null,
            'training_window_comparison' => $this->engine->compareTrainingWindows(array_column($extended, 'revenue'), $scale),
        ];
    }

    /**
     * Evaluate monthly summary datasets deterministically across 4 models
     * (Naive, 3-Month Moving Average, Exponential Smoothing, and Linear Trend).
     *
     * @return array<string, mixed>
     */
    private function evaluateMonthly(AnalyticsResult $snapshot): array
    {
        $history = [];
        $eligible = [];
        $allConfirmed = true;

        foreach ($snapshot->metrics_and_provenance['trend'] as $bucket) {
            $hasRevenue = $bucket['revenue'] !== null && (($bucket['recorded_days'] ?? 0) > 0 || $bucket['confirmed_days'] === $bucket['days']);
            $hasRevenue = $hasRevenue && ! in_array(substr($bucket['from'], 0, 7), $snapshot->metrics_and_provenance['partial_summary_months'] ?? [], true);
            $month = [
                'from' => $bucket['from'],
                'to' => $bucket['to'],
                'days' => $bucket['days'],
                'confirmed_days' => $bucket['confirmed_days'],
                'revenue' => $hasRevenue ? $bucket['revenue'] : null,
            ];
            $history[] = $month;
            if ($month['revenue'] === null) {
                $eligible = [];
                $allConfirmed = true;
            } else {
                $eligible[] = $month;
                if ($bucket['confirmed_days'] < $bucket['days']) {
                    $allConfirmed = false;
                }
            }
        }

        $eligibleCount = count($eligible);
        $context = [
            'granularity' => 'month',
            'training_start' => $eligible[0]['from'] ?? null,
            'confirmed_complete' => $eligibleCount >= self::MONTHLY_REQUIRED && $allConfirmed,
            'history' => $history,
            'eligible_weeks' => $eligibleCount,
            'required_weeks' => self::MONTHLY_REQUIRED,
        ];

        if ($eligibleCount < self::MONTHLY_REQUIRED) {
            $reason = $snapshot->metrics_and_provenance['selected_sources'] === [] ? 'no_sources' : 'monthly_history_short';

            return [
                ...$context, 'reason' => $reason, 'model' => null, 'model_label' => null,
                'training_weeks' => 0, 'holdout' => [], 'models' => [], 'projection' => [], 'range_blocks' => 0,
            ];
        }

        $scale = in_array($snapshot->currency_code, ['JPY', 'VND'], true) ? 0 : 2;
        $series = array_map(static fn (array $m) => BigDecimal::of((string) $m['revenue']), $eligible);
        $candidates = [
            'naive' => 'Naive (last month)',
            'moving_average' => 'Three-month moving average',
            'exponential_smoothing' => 'Exponential smoothing',
            'linear_trend' => 'Linear trend',
        ];
        if ($eligibleCount >= 15) {
            $candidates['holt'] = 'Holt trend';
        }
        $seasonal = $eligibleCount >= 30;
        if ($seasonal) {
            $candidates['seasonal_naive'] = 'Seasonal naive (same month last year)';
            $candidates['seasonal_drift'] = 'Seasonal naive with annual drift';
        }
        $horizon = self::MONTHLY_HORIZON;
        $firstOrigin = $seasonal ? 24 : min(6, $eligibleCount - $horizon);
        $origins = range($firstOrigin, $eligibleCount - $horizon);
        $training = array_slice($series, 0, -self::MONTHLY_HOLDOUT);

        $bestKey = 'naive';
        $bestLabel = $candidates['naive'];
        $lowestError = null;
        $bestHoldoutPreds = [];
        $bestResiduals = [];
        $scores = [];

        foreach ($candidates as $key => $label) {
            $absTotal = BigDecimal::zero();
            $sqTotal = BigDecimal::zero();
            $pctTotal = BigDecimal::zero();
            $actualTotal = BigDecimal::zero();
            $signedError = BigDecimal::zero();
            $residuals = [];
            $cases = count($origins) * $horizon;
            foreach ($origins as $origin) {
                $preds = $this->predictMonthly($key, array_slice($series, 0, $origin), $horizon, $scale);
                foreach ($preds as $step => $prediction) {
                    $actual = $series[$origin + $step];
                    $residual = $actual->minus($prediction);
                    $residuals[$step][] = $residual;
                    $error = $residual->abs();
                    $absTotal = $absTotal->plus($error);
                    $sqTotal = $sqTotal->plus($error->power(2));
                    $actualTotal = $actualTotal->plus($actual->abs());
                    $signedError = $signedError->minus($residual);
                    $pctTotal = $actual->isZero() || $pctTotal === null ? null : $pctTotal->plus($error->dividedBy($actual->abs(), 12, RoundingMode::HalfUp));
                }
            }

            $holdoutPreds = $this->predictMonthly($key, $training, self::MONTHLY_HOLDOUT, $scale);
            $mae = (string) $absTotal->dividedBy($cases, $scale, RoundingMode::HalfUp);
            $rmse = (string) $sqTotal->dividedBy($cases, 12, RoundingMode::HalfUp)->sqrt($scale, RoundingMode::HalfUp);
            $mape = $pctTotal === null ? null : (string) $pctTotal->multipliedBy(100)->dividedBy($cases, 2, RoundingMode::HalfUp);

            $scores[] = [
                'model' => $key,
                'label' => $label,
                'mae' => $mae,
                'rmse' => $rmse,
                'mape' => $mape,
                'wape' => $actualTotal->isZero() ? null : (string) $absTotal->multipliedBy(100)->dividedBy($actualTotal, 2, RoundingMode::HalfUp),
                'bias_pct' => $actualTotal->isZero() ? null : (string) $signedError->multipliedBy(100)->dividedBy($actualTotal, 2, RoundingMode::HalfUp),
                'holdout_prediction' => (string) $holdoutPreds[0],
            ];

            if ($lowestError === null || $absTotal->isLessThan($lowestError)) {
                $bestKey = $key;
                $bestLabel = $label;
                $lowestError = $absTotal;
                $bestHoldoutPreds = $holdoutPreds;
                $bestResiduals = $residuals;
            }
        }

        $holdout = [];
        foreach (array_slice($eligible, -self::MONTHLY_HOLDOUT) as $idx => $month) {
            $holdout[] = [
                'from' => $month['from'],
                'to' => $month['to'],
                'actual' => $month['revenue'],
                'predicted' => (string) $bestHoldoutPreds[$idx],
            ];
        }

        $futureValues = $this->predictMonthly($bestKey, $series, self::MONTHLY_HORIZON, $scale);
        $lastEnd = CarbonImmutable::parse((string) end($eligible)['to'], 'UTC')->startOfMonth();
        $projection = [];
        foreach ($futureValues as $step => $value) {
            $monthStart = $lastEnd->addMonths($step + 1)->startOfMonth();
            $enoughErrors = count($origins) >= 8;
            $projection[] = [
                'from' => $monthStart->toDateString(),
                'to' => $monthStart->endOfMonth()->toDateString(),
                'value' => (string) $value,
                'lower' => $enoughErrors ? (string) $value->plus(BigDecimal::min(BigDecimal::zero(), ...$bestResiduals[$step])) : null,
                'upper' => $enoughErrors ? (string) $value->plus(BigDecimal::max(BigDecimal::zero(), ...$bestResiduals[$step])) : null,
            ];
        }

        return [
            ...$context,
            'reason' => null,
            'model' => $bestKey,
            'model_label' => $bestLabel,
            'training_weeks' => $eligibleCount - self::MONTHLY_HOLDOUT,
            'holdout' => $holdout,
            'models' => $scores,
            'projection' => $projection,
            'range_blocks' => count($origins) >= 8 ? count($origins) : 0,
            'evaluation' => ['method' => 'rolling_origin', 'origins' => count($origins), 'horizon' => $horizon],
        ];
    }

    /**
     * @param  list<BigDecimal>  $series
     * @param  non-negative-int  $scale
     * @return list<BigDecimal>
     */
    private function predictMonthly(string $model, array $series, int $steps, int $scale): array
    {
        $n = count($series);
        if ($model === 'seasonal_naive' || $model === 'seasonal_drift') {
            $drift = BigDecimal::zero();
            if ($model === 'seasonal_drift') {
                for ($i = $n - 12; $i < $n; $i++) {
                    $drift = $drift->plus($series[$i]->minus($series[$i - 12]));
                }
                $drift = $drift->dividedBy(12, 8, RoundingMode::HalfUp);
            }

            return array_map(fn (int $step) => $series[$n - 12 + $step]->plus($drift)->toScale($scale, RoundingMode::HalfUp), range(0, $steps - 1));
        }
        if ($model === 'holt') {
            $level = $series[0];
            $trend = $series[1]->minus($level);
            foreach (array_slice($series, 1) as $value) {
                $newLevel = $value->multipliedBy('0.4')->plus($level->plus($trend)->multipliedBy('0.6'))->toScale(10, RoundingMode::HalfUp);
                $trend = $newLevel->minus($level)->multipliedBy('0.2')->plus($trend->multipliedBy('0.8'))->toScale(10, RoundingMode::HalfUp);
                $level = $newLevel;
            }

            return array_map(fn (int $step) => $level->plus($trend->multipliedBy($step))->toScale($scale, RoundingMode::HalfUp), range(1, $steps));
        }
        if ($model === 'naive') {
            $val = $series[$n - 1]->toScale($scale, RoundingMode::HalfUp);

            return array_fill(0, $steps, $val);
        }
        if ($model === 'moving_average') {
            $slice = array_slice($series, -min(3, $n));
            $sum = BigDecimal::zero();
            foreach ($slice as $v) {
                $sum = $sum->plus($v);
            }
            $val = $sum->dividedBy(count($slice), $scale, RoundingMode::HalfUp);

            return array_fill(0, $steps, $val);
        }
        if ($model === 'exponential_smoothing') {
            $alpha = BigDecimal::of('0.4');
            $oneMinus = BigDecimal::of('0.6');
            $level = $series[0];
            for ($i = 1; $i < $n; $i++) {
                $level = $alpha->multipliedBy($series[$i])->plus($oneMinus->multipliedBy($level));
            }
            $val = $level->toScale($scale, RoundingMode::HalfUp);

            return array_fill(0, $steps, $val);
        }

        // Ordinary least-squares linear trend on t = 0..n-1
        $sumT = BigDecimal::zero();
        $sumY = BigDecimal::zero();
        $sumTT = BigDecimal::zero();
        $sumTY = BigDecimal::zero();
        foreach ($series as $t => $y) {
            $bt = BigDecimal::of($t);
            $sumT = $sumT->plus($bt);
            $sumY = $sumY->plus($y);
            $sumTT = $sumTT->plus($bt->multipliedBy($bt));
            $sumTY = $sumTY->plus($bt->multipliedBy($y));
        }
        $bn = BigDecimal::of($n);
        $denom = $bn->multipliedBy($sumTT)->minus($sumT->multipliedBy($sumT));
        if ($denom->isZero()) {
            $val = $series[$n - 1]->toScale($scale, RoundingMode::HalfUp);

            return array_fill(0, $steps, $val);
        }
        $slope = $bn->multipliedBy($sumTY)->minus($sumT->multipliedBy($sumY))->dividedBy($denom, 12, RoundingMode::HalfUp);
        $intercept = $sumY->minus($slope->multipliedBy($sumT))->dividedBy($bn, 12, RoundingMode::HalfUp);

        $out = [];
        for ($s = 0; $s < $steps; $s++) {
            $pred = $intercept->plus($slope->multipliedBy(BigDecimal::of($n + $s)));
            $out[] = $pred->isNegative() ? BigDecimal::zero()->toScale($scale) : $pred->toScale($scale, RoundingMode::HalfUp);
        }

        return $out;
    }
}

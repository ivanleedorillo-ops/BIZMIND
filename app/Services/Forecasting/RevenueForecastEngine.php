<?php

namespace App\Services\Forecasting;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use InvalidArgumentException;

/**
 * @phpstan-type Score array{mae: string, rmse: string, mape: string|null}
 * @phpstan-type ModelScore array{model: string, label: string, mae: string, rmse: string, mape: string|null, holdout_prediction: string}
 * @phpstan-type Projection array{value: string, lower: string|null, upper: string|null}
 */
final class RevenueForecastEngine
{
    public const HORIZON = 4;

    public const MIN_TRAINING_WEEKS = 12;

    public const REQUIRED_WEEKS = self::MIN_TRAINING_WEEKS + self::HORIZON;

    public const MIN_RANGE_BLOCKS = 8;

    public const STANDARD_LOOKBACK = 156;

    public function compareTrainingWindows(array $revenue, int $scale): ?array
    {
        if (count($revenue) < self::STANDARD_LOOKBACK + 26) {
            return null;
        }
        $series = array_map(BigDecimal::of(...), $revenue);
        $standard = array_slice($series, -self::STANDARD_LOOKBACK);
        $baseline = $this->rollingFit($standard, $scale);
        $longer = $this->rollingFit($series, $scale, count($series) - count($standard) + 104);

        return [
            'origins' => $baseline['evaluation']['origins'], 'horizon' => self::HORIZON,
            'standard_weeks' => count($standard), 'available_weeks' => count($series),
            'standard_winner' => $baseline['model'], 'longer_winner' => $longer['model'],
            'standard_scores' => $baseline['models'], 'longer_scores' => $longer['models'],
        ];
    }

    /**
     * @param  list<string>  $weeklyRevenue
     * @param  non-negative-int  $scale
     * @return array{model: string, label: string, models: list<ModelScore>, holdout_prediction: string, projection: list<Projection>, range_blocks: int}
     */
    public function fit(array $weeklyRevenue, int $scale): array
    {
        $series = array_map(static fn (string $value) => BigDecimal::of($value), $weeklyRevenue);
        if (count($series) >= 112) {
            return $this->rollingFit($series, $scale);
        }
        $training = array_slice($series, 0, -self::HORIZON);
        if (count($training) < self::MIN_TRAINING_WEEKS) {
            throw new InvalidArgumentException('A weekly forecast needs at least sixteen complete observations.');
        }

        $holdout = array_slice($series, -self::HORIZON);

        $best = RevenueModel::Naive;
        $lowestError = null;
        $holdoutPrediction = null;
        $scores = [];

        foreach (RevenueModel::cases() as $model) {
            $predicted = $model->predict($training, $scale);
            [$score, $absoluteError] = $this->score($holdout, $predicted, $scale);
            $scores[] = ['model' => $model->value, 'label' => $model->label(), ...$score, 'holdout_prediction' => (string) $predicted];
            if ($lowestError === null || $absoluteError->isLessThan($lowestError)) {
                $best = $model;
                $lowestError = $absoluteError;
                $holdoutPrediction = $predicted;
            }
        }

        [$residuals, $blocks] = $this->earlierErrors($training, $best, $scale);
        $forecast = $best->predict([...$training, ...$holdout], $scale);
        $projection = [];

        for ($step = 0; $step < self::HORIZON; $step++) {
            $lower = $upper = null;
            if ($blocks >= self::MIN_RANGE_BLOCKS) {
                $low = $forecast->plus($residuals[$step]['low']);
                $lower = (string) ($low->isNegative() ? BigDecimal::zero()->toScale($scale) : $low);
                $upper = (string) $forecast->plus($residuals[$step]['high']);
            }
            $projection[] = ['value' => (string) $forecast, 'lower' => $lower, 'upper' => $upper];
        }

        return [
            'model' => $best->value, 'label' => $best->label(), 'models' => $scores,
            'holdout_prediction' => (string) $holdoutPrediction, 'projection' => $projection, 'range_blocks' => $blocks,
            'structural_change' => $this->detectStructuralChange($series, $scale),
        ];
    }

    private function rollingFit(array $series, int $scale, int $firstOrigin = 104): array
    {
        $candidates = array_column(RevenueModel::cases(), null, 'value') + [
            'recent_moving_average' => 'Twelve-week moving average',
            'damped_trend' => 'Damped Holt trend',
            'regime_aware_ses' => 'Regime-aware exponential smoothing',
            'trend_drift' => 'Recent trend with drift',
            'seasonal_naive' => 'Seasonal naive (52-week lag)',
        ];
        $origins = range($firstOrigin, count($series) - self::HORIZON);
        $scores = [];
        $best = null;
        $lowest = null;
        $errors = [];
        foreach ($candidates as $key => $candidate) {
            $error = $squares = $actualTotal = $bias = $mape = BigDecimal::zero();
            $byStep = [];
            foreach ($origins as $origin) {
                foreach ($this->weeklyPrediction($candidate, array_slice($series, 0, $origin), $scale) as $step => $predicted) {
                    $actual = $series[$origin + $step];
                    $residual = $actual->minus($predicted);
                    $byStep[$step][] = $residual;
                    $error = $error->plus($residual->abs());
                    $squares = $squares->plus($residual->power(2));
                    $actualTotal = $actualTotal->plus($actual->abs());
                    $bias = $bias->minus($residual);
                    $mape = $actual->isZero() || $mape === null ? null : $mape->plus($residual->abs()->dividedBy($actual->abs(), 10, RoundingMode::HalfUp));
                }
            }
            $cases = count($origins) * self::HORIZON;
            $last = $this->weeklyPrediction($candidate, array_slice($series, 0, -self::HORIZON), $scale);
            $score = [
                'model' => $key, 'label' => $candidate instanceof RevenueModel ? $candidate->label() : $candidate,
                'mae' => (string) $error->dividedBy($cases, $scale, RoundingMode::HalfUp),
                'rmse' => (string) $squares->dividedBy($cases, 12, RoundingMode::HalfUp)->sqrt($scale, RoundingMode::HalfUp),
                'mape' => $mape === null ? null : (string) $mape->multipliedBy(100)->dividedBy($cases, 2, RoundingMode::HalfUp),
                'wape' => $actualTotal->isZero() ? null : (string) $error->multipliedBy(100)->dividedBy($actualTotal, 2, RoundingMode::HalfUp),
                'bias_pct' => $actualTotal->isZero() ? null : (string) $bias->multipliedBy(100)->dividedBy($actualTotal, 2, RoundingMode::HalfUp),
                'holdout_prediction' => (string) $last[0],
            ];
            $scores[] = $score;
            if ($lowest === null || $error->isLessThan($lowest)) {
                $lowest = $error;
                $best = $score;
                $errors = $byStep;
                $latest = $last;
            }
        }
        $enough = count($origins) >= self::MIN_RANGE_BLOCKS;
        $projection = [];
        foreach ($this->weeklyPrediction($candidates[$best['model']], $series, $scale) as $step => $value) {
            $projection[] = ['value' => (string) $value,
                'lower' => $enough ? (string) $value->plus(BigDecimal::min(BigDecimal::zero(), ...$errors[$step])) : null,
                'upper' => $enough ? (string) $value->plus(BigDecimal::max(BigDecimal::zero(), ...$errors[$step])) : null];
        }

        return ['model' => $best['model'], 'label' => $best['label'], 'models' => $scores,
            'holdout_prediction' => $best['holdout_prediction'], 'holdout_predictions' => array_map(strval(...), $latest),
            'projection' => $projection, 'range_blocks' => $enough ? count($origins) : 0,
            'evaluation' => ['method' => 'rolling_origin', 'origins' => count($origins), 'horizon' => self::HORIZON],
            'structural_change' => $this->detectStructuralChange($series, $scale)];
    }

    /**
     * @param  list<BigDecimal>  $series
     * @param  non-negative-int  $scale
     * @return list<BigDecimal>
     */
    private function weeklyPrediction(RevenueModel|string $candidate, array $series, int $scale): array
    {
        if ($candidate instanceof RevenueModel) {
            return array_fill(0, self::HORIZON, $candidate->predict($series, $scale));
        }
        $count = count($series);
        $last = $count - 1;
        if ($candidate === 'Twelve-week moving average') {
            $window = array_slice($series, -min(12, $count));
            $mean = array_reduce($window, static fn (BigDecimal $sum, BigDecimal $v) => $sum->plus($v), BigDecimal::zero())
                ->dividedBy(count($window), $scale, RoundingMode::HalfUp);

            return array_fill(0, self::HORIZON, $mean);
        }
        if ($candidate === 'Damped Holt trend') {
            $alpha = BigDecimal::of('0.25');
            $beta = BigDecimal::of('0.10');
            $phi = BigDecimal::of('0.80');
            $level = $series[0];
            $trend = $count > 1 ? $series[1]->minus($series[0]) : BigDecimal::zero();
            $hasNegative = $series[0]->isNegative();
            for ($i = 1; $i < $count; $i++) {
                if ($series[$i]->isNegative()) {
                    $hasNegative = true;
                }
                $damped = $trend->multipliedBy($phi);
                $prevLevel = $level;
                $level = $alpha->multipliedBy($series[$i])->plus(BigDecimal::one()->minus($alpha)->multipliedBy($prevLevel->plus($damped)));
                $trend = $beta->multipliedBy($level->minus($prevLevel))->plus(BigDecimal::one()->minus($beta)->multipliedBy($damped));
            }
            $phiSum = BigDecimal::zero();
            $phiPow = BigDecimal::one();
            $out = [];
            for ($step = 1; $step <= self::HORIZON; $step++) {
                $phiPow = $phiPow->multipliedBy($phi);
                $phiSum = $phiSum->plus($phiPow);
                $val = $level->plus($trend->multipliedBy($phiSum))->toScale($scale, RoundingMode::HalfUp);
                if (! $hasNegative && $val->isNegative()) {
                    $val = BigDecimal::zero()->toScale($scale);
                }
                $out[] = $val;
            }

            return $out;
        }
        if ($candidate === 'Regime-aware exponential smoothing') {
            $shifted = false;
            if ($count >= 52) {
                $recent = array_slice($series, -12);
                $prior = array_slice($series, -52, 40);
                $recentMean = array_reduce($recent, static fn (BigDecimal $s, BigDecimal $v) => $s->plus($v), BigDecimal::zero())
                    ->dividedBy(12, 8, RoundingMode::HalfUp);
                $priorMean = array_reduce($prior, static fn (BigDecimal $s, BigDecimal $v) => $s->plus($v), BigDecimal::zero())
                    ->dividedBy(40, 8, RoundingMode::HalfUp);
                if (! $priorMean->isZero()) {
                    $relShift = $recentMean->minus($priorMean)->abs()->dividedBy($priorMean->abs(), 6, RoundingMode::HalfUp);
                    $shifted = $relShift->isGreaterThanOrEqualTo('0.20');
                }
            }
            $sub = $shifted ? array_slice($series, -16) : $series;
            $alpha = BigDecimal::of($shifted ? '0.35' : '0.30');
            $level = $sub[0];
            for ($i = 1; $i < count($sub); $i++) {
                $level = $alpha->multipliedBy($sub[$i])->plus(BigDecimal::one()->minus($alpha)->multipliedBy($level));
            }

            return array_fill(0, self::HORIZON, $level->toScale($scale, RoundingMode::HalfUp));
        }
        if ($candidate === 'Seasonal naive (52-week lag)') {
            return array_map(static fn (BigDecimal $value) => $value->toScale($scale, RoundingMode::HalfUp),
                array_slice($series, $last + 1 - 52, self::HORIZON));
        }
        $recentDrift = $series[$last]->minus($series[$last - 12])->dividedBy(12, 8, RoundingMode::HalfUp);

        return array_map(fn (int $step) => $series[$last]->plus($recentDrift->multipliedBy($step))->toScale($scale, RoundingMode::HalfUp), range(1, self::HORIZON));
    }

    /**
     * Strictly causal structural-change indicator comparing trailing 12 complete weeks against
     * the preceding 40 complete weeks (both strictly inside the training series, zero future leakage).
     *
     * @param  list<BigDecimal>  $series
     * @param  non-negative-int  $scale
     * @return array{detected: bool, direction: string, trailing_12w_mean: string|null, prior_40w_mean: string|null, shift_pct: string|null, note: string}
     */
    private function detectStructuralChange(array $series, int $scale): array
    {
        $count = count($series);
        if ($count < 52) {
            return [
                'detected' => false,
                'direction' => 'insufficient_history',
                'trailing_12w_mean' => null,
                'prior_40w_mean' => null,
                'shift_pct' => null,
                'note' => 'At least 52 consecutive weeks are required to evaluate trailing operating-level shifts.',
            ];
        }
        $avg = static fn (array $slice): BigDecimal => array_reduce($slice, static fn (BigDecimal $s, BigDecimal $v) => $s->plus($v), BigDecimal::zero())
            ->dividedBy(count($slice), $scale, RoundingMode::HalfUp);

        $recentMean = $avg(array_slice($series, -12));
        $priorMean = $avg(array_slice($series, -52, 40));
        $shortShift = $priorMean->isZero()
            ? null
            : $recentMean->minus($priorMean)->multipliedBy(100)->dividedBy($priorMean->abs(), 2, RoundingMode::HalfUp);

        $candidates = [];
        if ($shortShift !== null) {
            $candidates[] = [
                'window' => 'trailing_12w_vs_prior_40w',
                'recent_label' => 'trailing 12-week mean',
                'prior_label' => 'preceding 40-week mean',
                'recent' => $recentMean,
                'prior' => $priorMean,
                'shift' => $shortShift,
            ];
        }
        if ($count >= 78) {
            $medRecent = $avg(array_slice($series, -26));
            $medPrior = $avg(array_slice($series, -78, 52));
            if (! $medPrior->isZero()) {
                $candidates[] = [
                    'window' => 'trailing_26w_vs_prior_52w',
                    'recent_label' => 'trailing 26-week mean',
                    'prior_label' => 'preceding 52-week mean',
                    'recent' => $medRecent,
                    'prior' => $medPrior,
                    'shift' => $medRecent->minus($medPrior)->multipliedBy(100)->dividedBy($medPrior->abs(), 2, RoundingMode::HalfUp),
                ];
            }
        }
        if ($count >= 104) {
            $yrRecent = $avg(array_slice($series, -52));
            $yrPrior = $avg(array_slice($series, -104, 52));
            if (! $yrPrior->isZero()) {
                $candidates[] = [
                    'window' => 'trailing_52w_vs_prior_52w',
                    'recent_label' => 'trailing 52-week mean',
                    'prior_label' => 'preceding 52-week mean',
                    'recent' => $yrRecent,
                    'prior' => $yrPrior,
                    'shift' => $yrRecent->minus($yrPrior)->multipliedBy(100)->dividedBy($yrPrior->abs(), 2, RoundingMode::HalfUp),
                ];
            }
        }

        if ($candidates === []) {
            return [
                'detected' => false,
                'direction' => 'unavailable',
                'trailing_12w_mean' => (string) $recentMean,
                'prior_40w_mean' => (string) $priorMean,
                'shift_pct' => null,
                'note' => 'Prior baseline mean is zero, so percentage regime shift cannot be computed.',
            ];
        }

        usort($candidates, static fn (array $a, array $b) => $b['shift']->abs()->compareTo($a['shift']->abs()));
        $selected = $candidates[0];
        $shiftPct = $selected['shift'];
        $detected = $shiftPct->abs()->isGreaterThanOrEqualTo('20.00');
        $direction = $detected ? ($shiftPct->isNegative() ? 'downward' : 'upward') : 'stable';

        return [
            'detected' => $detected,
            'direction' => $direction,
            'window' => $selected['window'],
            'trailing_12w_mean' => (string) $recentMean,
            'prior_40w_mean' => (string) $priorMean,
            'shift_pct' => (string) $shiftPct,
            'note' => $detected
                ? sprintf(
                    'Causal regime check detected a %s%% %s shift between the %s (%s) and %s (%s). Pair this statistical point forecast with conditional operating scenarios.',
                    $shiftPct, $direction, $selected['recent_label'], $selected['recent'], $selected['prior_label'], $selected['prior'],
                )
                : sprintf(
                    'Trailing 12-week mean (%s) is within %s%% of the preceding baseline (%s); no major recent regime shift exceeded the 20%% threshold.',
                    $recentMean, $shiftPct, $priorMean,
                ),
        ];
    }

    /**
     * @param  list<BigDecimal>  $actuals
     * @param  non-negative-int  $scale
     * @return array{Score, BigDecimal}
     */
    private function score(array $actuals, BigDecimal $prediction, int $scale): array
    {
        $absolute = $squared = $percentage = BigDecimal::zero();
        foreach ($actuals as $actual) {
            $error = $actual->minus($prediction)->abs();
            $absolute = $absolute->plus($error);
            $squared = $squared->plus($error->power(2));
            if ($actual->isZero()) {
                $percentage = null;
            } elseif ($percentage !== null) {
                $percentage = $percentage->plus($error->dividedBy($actual, 12, RoundingMode::HalfUp));
            }
        }

        return [[
            'mae' => (string) $absolute->dividedBy(self::HORIZON, $scale, RoundingMode::HalfUp),
            'rmse' => (string) $squared->dividedByExact(self::HORIZON)->sqrt($scale, RoundingMode::HalfUp),
            'mape' => $percentage === null ? null : (string) $percentage->multipliedBy(100)->dividedBy(self::HORIZON, 2, RoundingMode::HalfUp),
        ], $absolute];
    }

    /**
     * @param  list<BigDecimal>  $training
     * @param  non-negative-int  $scale
     * @return array{list<array{low: BigDecimal, high: BigDecimal}>, int}
     */
    private function earlierErrors(array $training, RevenueModel $model, int $scale): array
    {
        $range = array_fill(0, self::HORIZON, ['low' => BigDecimal::zero(), 'high' => BigDecimal::zero()]);
        $blocks = 0;
        for ($origin = self::MIN_TRAINING_WEEKS; $origin + self::HORIZON <= count($training); $origin += self::HORIZON) {
            $predicted = $model->predict(array_slice($training, 0, $origin), $scale);
            for ($step = 0; $step < self::HORIZON; $step++) {
                $error = $training[$origin + $step]->minus($predicted);
                $range[$step]['low'] = BigDecimal::min($range[$step]['low'], $error);
                $range[$step]['high'] = BigDecimal::max($range[$step]['high'], $error);
            }
            $blocks++;
        }

        return [$range, $blocks];
    }
}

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

    /**
     * @param  list<string>  $weeklyRevenue
     * @param  non-negative-int  $scale
     * @return array{model: string, label: string, models: list<ModelScore>, holdout_prediction: string, projection: list<Projection>, range_blocks: int}
     */
    public function fit(array $weeklyRevenue, int $scale): array
    {
        $series = array_map(static fn (string $value) => BigDecimal::of($value), $weeklyRevenue);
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

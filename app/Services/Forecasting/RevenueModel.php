<?php

namespace App\Services\Forecasting;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

enum RevenueModel: string
{
    case Naive = 'naive';
    case MovingAverage = 'moving_average';
    case ExponentialSmoothing = 'exponential_smoothing';

    public function label(): string
    {
        return match ($this) {
            self::Naive => 'Naive (last week)',
            self::MovingAverage => 'Four-week moving average',
            self::ExponentialSmoothing => 'Simple exponential smoothing',
        };
    }

    /**
     * @param  non-empty-list<BigDecimal>  $training
     * @param  non-negative-int  $scale
     */
    public function predict(array $training, int $scale): BigDecimal
    {
        return match ($this) {
            self::Naive => $training[array_key_last($training)]->toScale($scale, RoundingMode::HalfUp),
            self::MovingAverage => $this->movingAverage($training, $scale),
            self::ExponentialSmoothing => $this->smooth($training)->toScale($scale, RoundingMode::HalfUp),
        };
    }

    /**
     * @param  non-empty-list<BigDecimal>  $training
     * @param  non-negative-int  $scale
     */
    private function movingAverage(array $training, int $scale): BigDecimal
    {
        $recent = array_slice($training, -4);
        $sum = BigDecimal::zero();
        foreach ($recent as $actual) {
            $sum = $sum->plus($actual);
        }

        return $sum->dividedBy(count($recent), $scale, RoundingMode::HalfUp);
    }

    /** @param non-empty-list<BigDecimal> $training */
    private function smooth(array $training): BigDecimal
    {
        $level = $training[0];
        foreach (array_slice($training, 1) as $actual) {
            $level = $actual->multipliedBy('0.3')->plus($level->multipliedBy('0.7'));
        }

        return $level;
    }
}

<?php

namespace Tests\Unit;

use App\Services\Forecasting\RevenueForecastEngine;
use App\Services\Forecasting\RevenueModel;
use Brick\Math\BigDecimal;
use InvalidArgumentException;
use PHPUnit\Framework\TestCase;

class RevenueForecastEngineTest extends TestCase
{
    public function test_latest_four_are_held_out_and_exact_ties_prefer_naive(): void
    {
        $result = (new RevenueForecastEngine)->fit([...array_fill(0, 12, '10'), '10', '13', '14', '10'], 2);

        $this->assertSame('naive', $result['model']);
        $this->assertSame(['naive', 'moving_average', 'exponential_smoothing'], array_column($result['models'], 'model'));
        $this->assertSame(['1.75', '1.75', '1.75'], array_column($result['models'], 'mae'));
        $this->assertSame('2.50', $result['models'][0]['rmse']);
        $this->assertSame('12.91', $result['models'][0]['mape']);
        $this->assertSame(array_fill(0, 4, ['value' => '10.00', 'lower' => null, 'upper' => null]), $result['projection']);
    }

    public function test_the_winning_model_is_refit_after_evaluation(): void
    {
        $result = (new RevenueForecastEngine)->fit([...array_fill(0, 8, '1'), '1', '4', '5', '10', ...array_fill(0, 4, '6')], 2);

        $this->assertSame('moving_average', $result['model']);
        $this->assertSame(['10.00', '5.00', '4.98'], array_column($result['models'], 'holdout_prediction'));
        $this->assertSame('5.00', $result['holdout_prediction']);
        $this->assertSame(array_fill(0, 4, '6.00'), array_column($result['projection'], 'value'));
        $this->assertSame('3.62', (string) RevenueModel::ExponentialSmoothing->predict(
            [BigDecimal::of(2), BigDecimal::of(4), BigDecimal::of(6)], 2,
        ));
    }

    public function test_zero_actual_suppresses_mape_and_minor_units_are_respected(): void
    {
        $result = (new RevenueForecastEngine)->fit([...array_fill(0, 12, '10'), '0', '10', '10', '10'], 0);

        $this->assertSame([null, null, null], array_column($result['models'], 'mape'));
        $this->assertSame('3', $result['models'][0]['mae']);
        $this->assertSame('5', $result['models'][0]['rmse']);
        $this->assertSame('10', $result['projection'][0]['value']);
    }

    public function test_range_requires_earlier_disjoint_tests_and_clamps_negative_revenue(): void
    {
        $series = array_fill(0, 48, '10');
        $series[12] = '0';
        $series[47] = '1';

        $tooShort = (new RevenueForecastEngine)->fit(array_slice($series, 1), 2);
        $this->assertSame(7, $tooShort['range_blocks']);
        $this->assertNull($tooShort['projection'][0]['lower']);

        $result = (new RevenueForecastEngine)->fit($series, 2);
        $this->assertSame(8, $result['range_blocks']);
        $this->assertSame(['value' => '1.00', 'lower' => '0.00', 'upper' => '1.00'], $result['projection'][0]);
        $this->assertSame(['value' => '1.00', 'lower' => '1.00', 'upper' => '1.00'], $result['projection'][1]);
    }

    public function test_short_training_series_is_rejected(): void
    {
        $this->expectException(InvalidArgumentException::class);
        (new RevenueForecastEngine)->fit(array_fill(0, 15, '10'), 2);
    }

    public function test_long_history_compares_same_four_weeks_across_origins_and_does_not_force_seasonality(): void
    {
        $engine = new RevenueForecastEngine;
        $seasonal = array_map(static fn (int $week) => (string) (100 + $week % 52), range(0, 129));
        $seasonalResult = $engine->fit($seasonal, 2);
        $this->assertSame(['method' => 'rolling_origin', 'origins' => 23, 'horizon' => 4], $seasonalResult['evaluation']);
        $this->assertSame('seasonal_naive', $seasonalResult['model']);
        $this->assertSame(['126.00', '127.00', '128.00', '129.00'], array_column($seasonalResult['projection'], 'value'));
        $this->assertSame('0.00', collect($seasonalResult['models'])->firstWhere('model', 'seasonal_naive')['mae']);

        $trend = array_map(strval(...), range(100, 229));
        $trendResult = $engine->fit($trend, 2);
        $this->assertSame($seasonalResult['evaluation'], $trendResult['evaluation']);
        $this->assertSame('trend_drift', $trendResult['model']);
        $this->assertSame(['230.00', '231.00', '232.00', '233.00'], array_column($trendResult['projection'], 'value'));
    }
}

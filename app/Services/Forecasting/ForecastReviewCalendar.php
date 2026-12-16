<?php

namespace App\Services\Forecasting;

use App\Enums\ForecastStatus;
use App\Models\Business;
use App\Models\Forecast;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;

final class ForecastReviewCalendar
{
    public function __construct(private SalesAnalytics $analytics) {}

    /** @return array<string, mixed> */
    public function describe(Business $business, Forecast $forecast, ?string $asOf = null): array
    {
        $asOf ??= now($business->timezone)->toDateString();
        $data = $forecast->forecast_and_evaluation;
        $projection = $data['projection'] ?? [];
        $elapsed = array_values(array_filter($projection, fn ($row) => $row['to'] < $asOf));
        $actuals = [];
        $source = $forecast->analyticsResult?->source_system;
        $latestSales = $this->analytics->latestRecordedDate($business, $source);
        $coverageEnd = $elapsed === [] ? null : $this->analytics->availableDateRange($business, $source)['max'];
        if ($elapsed !== [] && $coverageEnd !== null && $coverageEnd >= $elapsed[0]['from']) {
            $window = new SalesWindow($elapsed[0]['from'], $elapsed[array_key_last($elapsed)]['to'], ($data['granularity'] ?? 'week') === 'month' ? 'month' : 'week', $source);
            foreach ($this->analytics->build($business, $window, $this->analytics->sources($business))['trend'] as $bucket) {
                if ($bucket['confirmed_days'] === $bucket['days']) {
                    $actuals[$bucket['from'].'/'.$bucket['to']] = $bucket['revenue'];
                }
            }
        }

        $periods = [];
        $upcoming = $ongoing = 0;
        $total = BigDecimal::zero();
        $nextReview = null;
        foreach ($projection as $row) {
            $actual = $actuals[$row['from'].'/'.$row['to']] ?? null;
            $status = match (true) {
                $row['from'] > $asOf => 'upcoming',
                $row['to'] >= $asOf => 'ongoing',
                $actual !== null => 'elapsed_actuals_available',
                default => 'elapsed_actuals_unavailable',
            };
            $reviewOn = match ($status) {
                'elapsed_actuals_available' => $asOf,
                'elapsed_actuals_unavailable' => null,
                default => CarbonImmutable::parse($row['to'], 'UTC')->addDay()->toDateString(),
            };
            if ($reviewOn !== null) {
                $nextReview = min($nextReview ?? $reviewOn, $reviewOn);
            }
            if ($status === 'upcoming') {
                $upcoming++;
                $total = $total->plus((string) $row['value']);
            } elseif ($status === 'ongoing') {
                $ongoing++;
            }
            $periods[] = [
                'from' => $row['from'], 'to' => $row['to'],
                'value' => $row['value'], 'actual' => $actual,
                'status' => $status, 'review_on' => $reviewOn,
            ];
        }

        return [
            ...$this->freshness($forecast, $latestSales, $asOf, $business->timezone),
            'as_of' => $asOf,
            'cutoff_age_days' => $this->calendarAge($asOf, $forecast->cutoff_date),
            'calendar_status' => match (true) {
                $projection === [] => 'unavailable',
                $upcoming === 0 && $ongoing === 0 => 'expired',
                $upcoming < count($projection) => 'partly_elapsed',
                default => 'upcoming',
            },
            'elapsed_periods' => count($elapsed), 'ongoing_periods' => $ongoing, 'upcoming_periods' => $upcoming,
            'upcoming_total' => $upcoming > 0 ? (string) $total : null,
            'next_review_on' => $nextReview,
            'periods' => $periods,
        ];
    }

    /** @return array<string, mixed> */
    private function freshness(Forecast $forecast, ?string $latest, string $asOf, string $timezone): array
    {
        $data = $forecast->forecast_and_evaluation;
        $granularity = (string) ($data['granularity'] ?? 'week');
        $expectedLag = $granularity === 'month' ? 31 : 7;
        $cutoff = $forecast->cutoff_date !== null ? (string) $forecast->cutoff_date : null;
        $lag = $cutoff !== null && $latest !== null
            ? max(0, SalesWindow::dayNumber($latest) - SalesWindow::dayNumber($cutoff))
            : null;
        $generatedAt = $forecast->created_at?->toIso8601String();
        $generatedDate = $forecast->created_at?->copy()->setTimezone($timezone)->toDateString();
        $age = $this->calendarAge($asOf, $generatedDate);

        $cutoffStatus = match (true) {
            $lag === null => 'unavailable',
            $lag <= $expectedLag => 'aligned',
            $lag <= ($expectedLag * 2) => 'lagging',
            default => 'stale',
        };
        $generationStatus = match (true) {
            $age === null => 'unavailable',
            $age <= 7 => 'fresh',
            $age <= 30 => 'acceptable',
            $age <= 90 => 'aging',
            default => 'stale',
        };

        $ready = $forecast->status === ForecastStatus::Ready;
        $status = match (true) {
            ! $ready || $cutoffStatus === 'unavailable' => 'unavailable',
            $cutoffStatus === 'stale' || $generationStatus === 'stale' => 'stale',
            $cutoffStatus === 'lagging' || $generationStatus === 'aging' => 'aging',
            default => 'fresh',
        };

        return [
            'ready' => $ready,
            'status' => $status,
            'generated_at' => $generatedAt,
            'generated_date' => $generatedDate,
            'latest_sales_date' => $latest,
            'dataset_age_days' => $this->calendarAge($asOf, $latest),
            'age_days' => $age,
            'cutoff' => $cutoff,
            'cutoff_lag_days' => $lag,
            'expected_lag_days' => $expectedLag,
            'cutoff_status' => $cutoffStatus,
            'generation_status' => $generationStatus,
            'basis' => (string) ($forecast->forecast_spec_key ?? 'unavailable'),
            'granularity' => $granularity,
            'note' => match ($status) {
                'fresh' => 'Forecast cutoff aligns with the latest recorded sales for this source.',
                'unavailable' => 'Current forecast freshness could not be established for this source and cutoff.',
                default => 'The forecast is usable only with explicit freshness disclosure; confirm that later sales have not changed the operating picture.',
            },
            'refresh_recommendation' => match ($status) {
                'fresh' => 'Refresh at the next closed-period boundary before committing purchasing or campaign spend.',
                'unavailable' => 'Establish the required consecutive periods and verify the source sale dates before relying on a forward projection.',
                default => 'Regenerate the forecast from the latest confirmed close before making inventory or campaign commitments.',
            },
        ];
    }

    private function calendarAge(string $asOf, ?string $eventDate): ?int
    {
        return $eventDate === null ? null : max(0, SalesWindow::dayNumber($asOf) - SalesWindow::dayNumber($eventDate));
    }
}

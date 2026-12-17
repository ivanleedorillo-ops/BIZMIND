<?php

namespace App\Services\Analytics;

use App\Models\AnalyticsResult;
use App\Models\Business;
use Carbon\CarbonImmutable;

final class AnalyticsSnapshots
{
    public function __construct(private SalesAnalytics $analytics) {}

    public function defaultWindow(Business $business, ?string $group, ?string $source): SalesWindow
    {
        $latestSale = $this->analytics->committedSales($business, $source)->max('business_date');
        $latestSummary = $this->analytics->committedSummaries($business, $source)->max('period_end');
        $latestCoverage = $this->analytics->committedImports($business, $source)->max('coverage_end');
        $to = max((string) $latestSale, (string) $latestSummary, (string) $latestCoverage)
            ?: CarbonImmutable::today($business->timezone)->toDateString();

        if ($this->analytics->isMonthlySummaryOnly($business, $source)) {
            $resolvedGroup = $group ?? 'month';
            $range = $this->analytics->availableDateRange($business, $source);
            $toDate = CarbonImmutable::parse($to, 'UTC');
            $twelveMonthsBack = $toDate->startOfMonth()->subMonths(11)->toDateString();
            $from = max(SalesWindow::FIRST_DATE, $range['min'] !== null ? max($range['min'], $twelveMonthsBack) : $toDate->startOfMonth()->toDateString());
            if ($from > $to) {
                $from = $toDate->startOfMonth()->toDateString();
            }

            return new SalesWindow($from, $to, $resolvedGroup, $source);
        }

        $minimum = $this->analytics->minimumSummaryGroup($business, $source);
        $resolvedGroup = $group ?? $minimum ?? 'day';
        $from = $minimum !== null ? ($this->analytics->availableDateRange($business, $source)['min'] ?? $to)
            : SalesWindow::date(SalesWindow::dayNumber($to) - 29)->toDateString();
        $from = max($from, SalesWindow::date(SalesWindow::dayNumber($to) - 3659)->toDateString(), SalesWindow::FIRST_DATE);

        return new SalesWindow($from, $to, $resolvedGroup, $source);
    }

    /** @param list<string> $availableSources */
    public function load(Business $business, SalesWindow $window, array $availableSources): AnalyticsResult
    {
        $version = SalesAnalytics::VERSION;
        $key = hash('sha256', json_encode([
            $version, $business->data_revision, $business->currency_code, $business->timezone,
            $window->from, $window->to, $window->group, $window->source,
            $window->previousFirstDay, $window->previousLastDay, $window->comparisonBasis,
        ], JSON_THROW_ON_ERROR));

        return $business->analyticsResults()->firstOrCreate(['snapshot_key' => $key], fn () => [
            'data_revision' => $business->data_revision,
            'calculation_version' => $version,
            'currency_code' => $business->currency_code,
            'business_timezone' => $business->timezone,
            'date_from' => $window->from,
            'date_to' => $window->to,
            'granularity' => $window->group,
            'source_system' => $window->source,
            'metrics_and_provenance' => $this->analytics->build($business, $window, $window->source === null ? $availableSources : [$window->source]),
        ]);
    }
}

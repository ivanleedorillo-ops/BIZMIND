<?php

namespace App\Services\Analytics;

use App\Models\AnalyticsResult;
use App\Models\Business;
use Carbon\CarbonImmutable;

final class AnalyticsSnapshots
{
    public function __construct(private SalesAnalytics $analytics) {}

    public function defaultWindow(Business $business, string $group, ?string $source): SalesWindow
    {
        $latestSale = $this->analytics->committedSales($business, $source)->max('business_date');
        $latestCoverage = $this->analytics->committedImports($business, $source)->max('coverage_end');
        $to = max((string) $latestSale, (string) $latestCoverage) ?: CarbonImmutable::today($business->timezone)->toDateString();
        $from = max(SalesWindow::FIRST_DATE, SalesWindow::date(SalesWindow::dayNumber($to) - 29)->toDateString());

        return new SalesWindow($from, $to, $group, $source);
    }

    /** @param list<string> $availableSources */
    public function load(Business $business, SalesWindow $window, array $availableSources): AnalyticsResult
    {
        $version = SalesAnalytics::VERSION;
        $key = hash('sha256', json_encode([
            $version, $business->data_revision, $business->currency_code, $business->timezone,
            $window->from, $window->to, $window->group, $window->source,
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

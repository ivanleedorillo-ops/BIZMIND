<?php

namespace App\Services\Analytics;

use App\Models\AnalyticsResult;
use App\Models\Business;
use App\Models\Forecast;
use App\Services\Forecasting\ForecastReviewCalendar;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;

/**
 * Centralized, deterministic multi-horizon diagnostics for strategic reports.
 *
 * Horizons use explicit comparison windows, explicit coverage evidence, and the same
 * withheld-growth rules as SalesAnalytics. Nothing is annualized, extrapolated, or invented.
 */
final class StrategicDiagnostics
{
    public const VERSION = 'strategic-diagnostics-v2';

    public function __construct(
        private GrowthComparison $growthComparison,
        private ForecastReviewCalendar $forecastReview,
    ) {}

    public function analyze(
        Business $business,
        AnalyticsResult $snapshot,
        Forecast $forecast,
        array $raw,
        array $financials,
        int $scale,
        bool $isUndated = false,
    ): array {
        $metrics = $snapshot->metrics_and_provenance;

        return [
            'version' => self::VERSION,
            'is_undated' => $isUndated,
            'horizons' => $this->horizons($snapshot, $raw, $scale, $isUndated),
            'revenue_drivers' => $this->revenueDrivers($metrics, $raw, $scale, $isUndated),
            'profit_leakage' => $this->profitLeakage($financials, $raw, $scale, $isUndated),
            'forecast_freshness' => $this->forecastReview->describe($business, $forecast),
            'partial_period' => $this->partialPeriod($snapshot),
        ];
    }

    /**
     * @return array{supported: bool, basis: string, items: list<array<string, mixed>>, note: string}
     */
    private function horizons(AnalyticsResult $snapshot, array $raw, int $scale, bool $isUndated): array
    {
        if ($isUndated) {
            return [
                'supported' => false,
                'basis' => 'undated',
                'items' => [],
                'note' => 'Reporting dates are not included in this product summary. Multi-horizon revenue comparisons are unavailable by design.',
            ];
        }

        $metrics = $snapshot->metrics_and_provenance;
        $from = (string) $snapshot->date_from;
        $to = (string) $snapshot->date_to;
        $frequency = (string) ($metrics['coverage']['reporting_frequency'] ?? 'daily');
        $daily = $this->mergedDaily($raw);
        $recorded = (array) ($raw['recorded_dates'] ?? []);
        $confirmed = (array) ($raw['confirmed_dates'] ?? []);

        if (! empty($metrics['aggregate_periods_present']) && $frequency !== 'monthly') {
            return [
                'supported' => true, 'basis' => $frequency,
                'items' => [$this->fullWindowHorizon($metrics, $scale, $from, $to)],
                'note' => 'Comparisons use supported reporting periods. Daily comparisons require daily or receipt-level records.',
            ];
        }
        if (! $this->hasDailyCoverage($daily, $raw, $frequency)) {
            return $this->monthlyHorizons($metrics, $raw, $from, $to, $scale);
        }

        $items = [$this->fullWindowHorizon($metrics, $scale, $from, $to)];

        $toNumber = SalesWindow::dayNumber($to);
        $windowDays = SalesWindow::dayNumber($to) - SalesWindow::dayNumber($from) + 1;
        $horizons = [
            '7d' => [7, 'Last 7 days vs prior 7 days', 'short_term', 'Week-to-week operational movement; never annualize this rate.'],
            '30d' => [30, 'Last 30 days vs prior 30 days', 'monthly', 'Recent 30-day run-rate versus the immediately preceding 30 days; this is not a calendar-month comparison.'],
            '90d' => [90, 'Last 90 days vs prior 90 days', 'quarterly', 'Quarterly operating movement with a like-for-like preceding quarter.'],
        ];

        foreach ($horizons as $key => [$days, $label, $relevance, $note]) {
            if ($windowDays < $days * 2) {
                continue;
            }
            $curStart = SalesWindow::date($toNumber - $days + 1)->toDateString();
            $prevEnd = SalesWindow::date($toNumber - $days)->toDateString();
            $prevStart = SalesWindow::date($toNumber - ($days * 2) + 1)->toDateString();
            $items[] = $this->dailyHorizon(
                $key,
                $label,
                $relevance,
                $curStart,
                $to,
                $prevStart,
                $prevEnd,
                $daily,
                $recorded,
                $confirmed,
                $scale,
                $note,
            );
        }

        foreach (['6m' => [6, 'half_year'], '12m' => [12, 'annual']] as $preset => [$months, $relevance]) {
            $start = CarbonImmutable::parse($to, 'UTC')->startOfMonth()->subMonthsNoOverflow($months - 1)->toDateString();
            if ($start < $from) {
                continue;
            }
            $window = new SalesWindow($start, $to, 'month', $snapshot->source_system, $preset);
            $items[] = $this->dailyHorizon(
                $preset,
                "Last {$months} calendar months vs previous {$months}",
                $relevance,
                $start,
                $to,
                SalesWindow::date($window->previousFirstDay)->toDateString(),
                SalesWindow::date($window->previousLastDay)->toDateString(),
                $daily,
                $recorded,
                $confirmed,
                $scale,
                'Calendar-month comparison. Calendar lengths can differ.',
            );
        }

        $latestCompleteMonth = $this->latestCompleteMonth($to);
        $earliestRecorded = array_key_first($daily);
        if ($latestCompleteMonth !== null && $latestCompleteMonth >= $from) {
            $curStart = CarbonImmutable::parse($latestCompleteMonth, 'UTC')->startOfMonth()->toDateString();
            $prevStart = CarbonImmutable::parse($curStart, 'UTC')->subMonthNoOverflow()->startOfMonth()->toDateString();
            $prevEnd = CarbonImmutable::parse($curStart, 'UTC')->subDay()->toDateString();
            if ($curStart >= $from && $earliestRecorded !== null && $prevStart >= $earliestRecorded) {
                $items[] = $this->dailyHorizon(
                    'month_over_month',
                    'Latest complete month vs preceding month',
                    'monthly',
                    $curStart,
                    $latestCompleteMonth,
                    $prevStart,
                    $prevEnd,
                    $daily,
                    $recorded,
                    $confirmed,
                    $scale,
                    'Month-over-month comparison using complete calendar months only.',
                );
            }
        }

        if ($windowDays >= 60) {
            $halfDays = intdiv($windowDays, 2);
            $curStart = SalesWindow::date($toNumber - $halfDays + 1)->toDateString();
            $prevStart = SalesWindow::date($toNumber - ($halfDays * 2) + 1)->toDateString();
            $items[] = $this->dailyHorizon(
                'half_window',
                'Second half vs first half of selected window',
                'trajectory',
                $curStart,
                $to,
                $prevStart,
                SalesWindow::date($toNumber - $halfDays)->toDateString(),
                $daily,
                $recorded,
                $confirmed,
                $scale,
                'Within-window trajectory; both halves contain the same number of calendar days.',
            );
        }

        return [
            'supported' => true,
            'basis' => 'daily',
            'items' => $items,
            'note' => 'Each horizon discloses its comparison dates and withholds growth when coverage differs materially or either window is below half covered.',
        ];
    }

    /**
     * Monthly summaries cannot support daily horizons, but complete-month comparisons remain valid.
     *
     * @return array{supported: bool, basis: string, items: list<array<string, mixed>>, note: string}
     */
    private function monthlyHorizons(array $metrics, array $raw, string $from, string $to, int $scale): array
    {
        $items = [$this->fullWindowHorizon($metrics, $scale, $from, $to)];
        $confirmedCoverage = (string) ($metrics['coverage']['status'] ?? '') === 'confirmed';
        $months = [];
        foreach ($raw['previous_monthly'] ?? [] as $ym => $row) {
            $months[(string) $ym] = $this->decimal($row['revenue']);
        }
        foreach ($raw['monthly'] ?? [] as $ym => $row) {
            $months[(string) $ym] = $this->decimal($row['revenue']);
        }
        $partialMonths = $metrics['partial_summary_months'] ?? [];
        foreach ($partialMonths as $month) {
            unset($months[$month]);
        }
        ksort($months);

        $latestComplete = $this->latestCompleteMonth($to);
        while ($latestComplete !== null && in_array(substr($latestComplete, 0, 7), $partialMonths, true)) {
            $latestComplete = CarbonImmutable::parse($latestComplete, 'UTC')->startOfMonth()->subDay()->toDateString();
        }
        if ($latestComplete !== null && count($months) >= 2) {
            $currentMonth = substr($latestComplete, 0, 7);
            $monthKeys = array_keys($months);
            $currentIndex = array_search($currentMonth, $monthKeys, true);
            if ($currentIndex !== false && $currentIndex >= 1 && $currentMonth >= substr($from, 0, 7)
                && $monthKeys[$currentIndex - 1] === CarbonImmutable::parse($currentMonth.'-01', 'UTC')->subMonth()->format('Y-m')) {
                $previousMonth = $monthKeys[$currentIndex - 1];
                $growth = $this->growthBetweenValues(
                    $months[$currentMonth],
                    $months[$previousMonth],
                    $confirmedCoverage,
                    'Monthly summary buckets are complete calendar months.',
                );
                $items[] = [
                    'key' => 'month_over_month',
                    'label' => 'Latest complete month vs preceding month',
                    'relevance' => 'monthly',
                    'current_period' => $currentMonth,
                    'previous_period' => $previousMonth,
                    'current_revenue' => $this->money($months[$currentMonth], $scale),
                    'previous_revenue' => $this->money($months[$previousMonth], $scale),
                    'growth_pct' => $growth['growth_pct'],
                    'status' => $growth['status'],
                    'note' => $growth['note'],
                    'basis' => 'monthly',
                    'coverage' => null,
                    'partial' => $this->partialFlags($currentMonth.'-01', $latestComplete),
                ];
            }
        }

        $currentMonths = array_filter(
            array_keys($raw['monthly'] ?? []),
            static fn (string $ym): bool => $ym >= substr($from, 0, 7) && $ym <= substr($to, 0, 7),
        );
        if (count($currentMonths) >= 6 && $partialMonths === []) {
            $half = intdiv(count($currentMonths), 2);
            $first = array_slice($currentMonths, 0, $half);
            $second = array_slice($currentMonths, -$half);
            $firstRevenue = BigDecimal::zero();
            $secondRevenue = BigDecimal::zero();
            foreach ($first as $ym) {
                $firstRevenue = $firstRevenue->plus($this->decimal($raw['monthly'][$ym]['revenue']));
            }
            foreach ($second as $ym) {
                $secondRevenue = $secondRevenue->plus($this->decimal($raw['monthly'][$ym]['revenue']));
            }
            $growth = $this->growthBetweenValues($secondRevenue, $firstRevenue, $confirmedCoverage && $this->partialFlags($from, $to)['label'] === null, 'Monthly summary buckets are complete calendar months; partial selected windows remain provisional.');
            $items[] = [
                'key' => 'half_window',
                'label' => "Second {$half} months vs first {$half} months",
                'relevance' => 'trajectory',
                'current_period' => $second[0].' to '.$second[$half - 1],
                'previous_period' => $first[0].' to '.$first[$half - 1],
                'current_revenue' => $this->money($secondRevenue, $scale),
                'previous_revenue' => $this->money($firstRevenue, $scale),
                'growth_pct' => $growth['growth_pct'],
                'status' => $growth['status'],
                'note' => $growth['note'],
                'basis' => 'monthly',
                'coverage' => null,
                'partial' => null,
            ];
        }

        return [
            'supported' => true,
            'basis' => 'monthly',
            'items' => $items,
            'note' => 'This dataset reports in monthly buckets. Daily 7/30/90-day horizons are unavailable; monthly and selected-window comparisons remain supported.',
        ];
    }

    private function fullWindowHorizon(array $metrics, int $scale, string $from, string $to): array
    {
        $growth = $metrics['growth'] ?? ($metrics['provisional_growth'] ?? null);
        $status = (string) ($metrics['growth_status'] ?? 'unavailable');
        $coverage = $metrics['growth_coverage'] ?? null;

        return [
            'key' => 'full_window',
            'label' => match ($metrics['previous']['basis'] ?? 'preceding_days') {
                'prior_year_to_date' => 'This year to date vs prior year to date',
                'calendar_months' => 'Selected calendar months vs previous calendar months',
                default => 'Selected analysis window vs prior equal window',
            },
            'comparison_method' => match ($metrics['previous']['basis'] ?? 'preceding_days') {
                'prior_year_to_date' => 'prior_year_to_date',
                'calendar_months' => ($metrics['days'] ?? 0) >= 360 && ($metrics['days'] ?? 0) <= 366 ? 'annual_calendar_year' : 'calendar_months',
                default => 'equal_preceding_days',
            },
            'relevance' => 'selected_scope',
            'current_from' => $from,
            'current_to' => $to,
            'previous_from' => $metrics['previous']['from'] ?? null,
            'previous_to' => $metrics['previous']['to'] ?? null,
            'current_period' => $from.' to '.$to,
            'previous_period' => (string) ($metrics['previous']['from'] ?? '').' to '.(string) ($metrics['previous']['to'] ?? ''),
            'current_revenue' => $metrics['summary']['revenue'] ?? null,
            'previous_revenue' => $metrics['previous']['revenue'] ?? null,
            'growth_pct' => $growth,
            'status' => $status,
            'note' => (string) ($metrics['growth_detail'] ?? ($status === 'unavailable' ? 'No comparable prior reporting window exists in committed data.' : '')),
            'basis' => 'selected_window',
            'calendar_length_note' => isset($metrics['days'], $metrics['previous']['days']) && (int) $metrics['days'] !== (int) $metrics['previous']['days']
                ? sprintf('Full calendar comparison (%d days vs %d days).', (int) $metrics['days'], (int) $metrics['previous']['days'])
                : null,
            'coverage' => $coverage === null ? null : [
                'current_recorded_days' => $coverage['current_recorded_days'] ?? null,
                'previous_recorded_days' => $coverage['previous_recorded_days'] ?? null,
                'current_recorded_pct' => $coverage['current_recorded_pct'] ?? null,
                'previous_recorded_pct' => $coverage['previous_recorded_pct'] ?? null,
                'window_days' => $coverage['window_days'] ?? null,
                'previous_window_days' => $coverage['previous_window_days'] ?? ($metrics['previous']['days'] ?? null),
                'equal_calendar_length' => ($coverage['window_days'] ?? null) === ($coverage['previous_window_days'] ?? ($metrics['previous']['days'] ?? null)),
                'comparable' => (bool) ($coverage['comparable'] ?? false),
            ],
            'partial' => $this->partialFlags($from, $to),
        ];
    }

    private function dailyHorizon(
        string $key,
        string $label,
        string $relevance,
        string $curStart,
        string $curEnd,
        string $prevStart,
        string $prevEnd,
        array $daily,
        array $recorded,
        array $confirmed,
        int $scale,
        string $contextNote,
    ): array {
        $current = $this->windowStats($curStart, $curEnd, $daily, $recorded, $confirmed);
        $previous = $this->windowStats($prevStart, $prevEnd, $daily, $recorded, $confirmed);
        $growth = $this->growthBetweenStats($current, $previous);

        $method = match ($key) {
            '7d', '30d', '90d' => 'equal_preceding_days',
            '6m' => 'calendar_half_year',
            '12m' => 'annual_calendar_year',
            'month_over_month' => 'calendar_month_over_month',
            'half_window' => 'within_window_half_split',
            default => 'equal_preceding_days',
        };

        return [
            'key' => $key,
            'label' => $label,
            'comparison_method' => $method,
            'relevance' => $relevance,
            'current_from' => $curStart,
            'current_to' => $curEnd,
            'previous_from' => $prevStart,
            'previous_to' => $prevEnd,
            'current_period' => $curStart.' to '.$curEnd,
            'previous_period' => $prevStart.' to '.$prevEnd,
            'current_revenue' => $current['active_days'] > 0 || $current['fully_confirmed']
                ? $this->money($current['revenue'], $scale) : null,
            'previous_revenue' => $previous['active_days'] > 0 || $previous['fully_confirmed']
                ? $this->money($previous['revenue'], $scale) : null,
            'growth_pct' => $growth['growth_pct'],
            'status' => $growth['status'],
            'note' => $growth['note'].' '.$contextNote,
            'basis' => 'daily',
            'calendar_length_note' => $current['days'] !== $previous['days']
                ? sprintf('Full calendar comparison (%d days vs %d days).', $current['days'], $previous['days'])
                : null,
            'coverage' => [
                'current_recorded_days' => $current['recorded_days'],
                'previous_recorded_days' => $previous['recorded_days'],
                'current_confirmed_days' => $current['confirmed_days'],
                'previous_confirmed_days' => $previous['confirmed_days'],
                'current_recorded_pct' => $current['covered_pct'],
                'previous_recorded_pct' => $previous['covered_pct'],
                'window_days' => $current['days'],
                'previous_window_days' => $previous['days'],
                'equal_calendar_length' => $current['days'] === $previous['days'],
                'comparable' => ! in_array($growth['status'], ['incomparable', 'insufficient', 'unavailable'], true),
            ],
            'partial' => $this->partialFlags($curStart, $curEnd),
        ];
    }

    /**
     * @return array{revenue: BigDecimal, days: int, active_days: int, recorded_days: int, confirmed_days: int, covered_days: int, covered_pct: float, fully_confirmed: bool}
     */
    private function windowStats(string $start, string $end, array $daily, array $recorded, array $confirmed): array
    {
        $startNumber = SalesWindow::dayNumber($start);
        $endNumber = SalesWindow::dayNumber($end);
        $revenue = BigDecimal::zero();
        $active = 0;
        $recordedDays = 0;
        $confirmedDays = 0;
        $coveredDays = 0;

        for ($number = $startNumber; $number <= $endNumber; $number++) {
            $iso = SalesWindow::date($number)->toDateString();
            if (isset($daily[$iso])) {
                $active++;
                $revenue = $revenue->plus($this->decimal($daily[$iso]));
            }
            $isRecorded = isset($recorded[$iso]);
            $isConfirmed = isset($confirmed[$iso]);
            if ($isRecorded) {
                $recordedDays++;
            }
            if ($isConfirmed) {
                $confirmedDays++;
            }
            if ($isRecorded || $isConfirmed) {
                $coveredDays++;
            }
        }

        $days = max(0, $endNumber - $startNumber + 1);

        return [
            'revenue' => $revenue,
            'days' => $days,
            'active_days' => $active,
            'recorded_days' => $recordedDays,
            'confirmed_days' => $confirmedDays,
            'covered_days' => $coveredDays,
            'covered_pct' => $days > 0 ? round(($coveredDays / $days) * 100, 1) : 0.0,
            'fully_confirmed' => $days > 0 && $confirmedDays >= $days,
        ];
    }

    /**
     * @return array{growth_pct: string|null, status: string, note: string}
     */
    private function growthBetweenStats(array $current, array $previous): array
    {
        $result = $this->growthComparison->evaluate(
            $current['revenue'], $previous['revenue'],
            $current['days'], $previous['days'],
            $current['covered_days'], $previous['covered_days'],
            $current['fully_confirmed'], $previous['fully_confirmed'],
        );
        // Diagnostics historically distinguish a confirmed flat result by its explicit percentage.
        if ($result['status'] === 'no_change' && $result['growth_pct'] !== null) {
            $result['status'] = 'confirmed';
        }

        return $result;
    }

    /** @return array{growth_pct: string|null, status: string, note: string} */
    private function growthBetweenValues(BigDecimal $current, BigDecimal $previous, bool $confirmed, string $note): array
    {
        $result = $this->growthComparison->evaluate($current, $previous, 1, 1, 1, 1, $confirmed, $confirmed);
        if ($result['growth_pct'] !== null) {
            $result['note'] = $note;
        }

        return $result;
    }

    private function revenueDrivers(array $metrics, array $raw, int $scale, bool $isUndated): array
    {
        if ($isUndated) {
            return [
                'supported' => false,
                'status' => 'unavailable',
                'basis' => 'undated',
                'window' => null,
                'product_momentum' => ['supported' => false, 'gainers' => [], 'decliners' => [], 'note' => 'No reporting dates are available.'],
                'note' => 'Revenue driver decomposition requires dated periods and units sold.',
            ];
        }

        $currentRevenue = $this->decimal($metrics['summary']['revenue'] ?? null);
        $previousRevenue = $this->decimal($metrics['previous']['revenue'] ?? null);
        $currentQuantity = $this->optionalDecimal($metrics['summary']['quantity'] ?? null);
        $previousQuantity = $this->optionalDecimal($metrics['previous']['quantity'] ?? null);
        $growthStatus = (string) ($metrics['growth_status'] ?? 'unavailable');

        $window = null;
        if ($currentQuantity !== null && $previousQuantity !== null
            && $currentQuantity->isPositive() && $previousQuantity->isPositive()
            && $previousRevenue->isPositive()
            && ! in_array($growthStatus, ['incomparable', 'insufficient', 'unavailable'], true)) {
            $previousAverage = $previousRevenue->dividedBy($previousQuantity, $scale + 2, RoundingMode::HalfUp);
            $currentAverage = $currentRevenue->dividedBy($currentQuantity, $scale + 2, RoundingMode::HalfUp);
            $volumeEffect = $currentQuantity->minus($previousQuantity)->multipliedBy($previousAverage)->toScale($scale, RoundingMode::HalfUp);
            $priceEffect = $currentAverage->minus($previousAverage)->multipliedBy($currentQuantity)->toScale($scale, RoundingMode::HalfUp);
            $totalChange = $currentRevenue->minus($previousRevenue)->toScale($scale, RoundingMode::HalfUp);
            $residual = $totalChange->minus($volumeEffect)->minus($priceEffect)->toScale($scale, RoundingMode::HalfUp);

            $window = [
                'current_revenue' => $this->money($currentRevenue, $scale),
                'previous_revenue' => $this->money($previousRevenue, $scale),
                'current_units' => (string) $currentQuantity->toScale(3),
                'previous_units' => (string) $previousQuantity->toScale(3),
                'current_average_net_price' => $this->money($currentAverage, $scale),
                'previous_average_net_price' => $this->money($previousAverage, $scale),
                'volume_effect' => $this->money($volumeEffect, $scale),
                'price_mix_effect' => $this->money($priceEffect, $scale),
                'rounding_residual' => $this->money($residual, $scale),
                'total_change' => $this->money($totalChange, $scale),
                'interpretation' => $this->driverInterpretation($volumeEffect, $priceEffect, $totalChange),
                'note' => 'Volume is measured in units sold. Average net price includes discounts and product mix; the price/mix effect is therefore not a pure list-price change.',
            ];
        }

        return [
            'supported' => $window !== null,
            'status' => $window !== null ? 'supported' : 'unavailable',
            'basis' => 'quantity_and_revenue',
            'window' => $window,
            'product_momentum' => $this->productMomentum($raw, $scale),
            'note' => $window !== null
                ? 'Deterministic volume and average-net-price decomposition of the selected window versus its prior equal window.'
                : (in_array($growthStatus, ['incomparable', 'insufficient', 'unavailable'], true)
                    ? 'Driver decomposition is withheld because the underlying period comparison is not comparable.'
                    : 'Driver decomposition requires units sold and recorded revenue in both comparison windows.'),
        ];
    }

    private function driverInterpretation(BigDecimal $volume, BigDecimal $price, BigDecimal $total): string
    {
        $parts = [];
        if ($volume->isPositive()) {
            $parts[] = 'higher unit volume added revenue';
        } elseif ($volume->isNegative()) {
            $parts[] = 'lower unit volume reduced revenue';
        }
        if ($price->isPositive()) {
            $parts[] = 'higher average net price or a richer product mix added revenue';
        } elseif ($price->isNegative()) {
            $parts[] = 'lower average net price or a cheaper mix reduced revenue';
        }

        if ($parts === []) {
            return 'Revenue was broadly unchanged after rounding.';
        }

        return ucfirst(implode(', while ', $parts)).sprintf('. The net change was %s before rounding.', $this->money($total, 2));
    }

    /**
     * @return array{supported: bool, gainers: list<array<string, mixed>>, decliners: list<array<string, mixed>>, total_change: string|null, note: string}
     */
    private function productMomentum(array $raw, int $scale): array
    {
        $monthly = (array) ($raw['monthly'] ?? []);
        $products = (array) ($raw['products'] ?? []);
        if (count($monthly) < 4 || $products === []) {
            return [
                'supported' => false,
                'gainers' => [],
                'decliners' => [],
                'total_change' => null,
                'note' => 'Product momentum requires at least four monthly buckets and product-level sales.',
            ];
        }

        $months = array_keys($monthly);
        sort($months);
        $half = intdiv(count($months), 2);
        $first = array_slice($months, 0, $half);
        $second = array_slice($months, -$half);
        $firstSet = array_fill_keys($first, true);
        $secondSet = array_fill_keys($second, true);

        $firstTotal = BigDecimal::zero();
        $secondTotal = BigDecimal::zero();
        foreach ($first as $month) {
            $firstTotal = $firstTotal->plus($this->decimal($monthly[$month]['revenue']));
        }
        foreach ($second as $month) {
            $secondTotal = $secondTotal->plus($this->decimal($monthly[$month]['revenue']));
        }
        $totalChange = $secondTotal->minus($firstTotal);
        $drivers = [];

        foreach ($products as $product) {
            $firstRevenue = BigDecimal::zero();
            $secondRevenue = BigDecimal::zero();
            foreach ((array) ($product['months'] ?? []) as $month => $revenue) {
                if (isset($firstSet[$month])) {
                    $firstRevenue = $firstRevenue->plus($this->decimal($revenue));
                }
                if (isset($secondSet[$month])) {
                    $secondRevenue = $secondRevenue->plus($this->decimal($revenue));
                }
            }
            $delta = $secondRevenue->minus($firstRevenue);
            if ($delta->isZero()) {
                continue;
            }
            $contribution = ! $totalChange->isZero()
                ? (string) $delta->multipliedBy(100)->dividedBy($totalChange, 1, RoundingMode::HalfUp)
                : null;
            $drivers[] = [
                'name' => (string) ($product['name'] ?? 'Product'),
                'category' => (string) ($product['category'] ?? 'Uncategorized'),
                'first_half_revenue' => $this->money($firstRevenue, $scale),
                'second_half_revenue' => $this->money($secondRevenue, $scale),
                'change' => $this->money($delta, $scale),
                'contribution_pct' => $contribution,
            ];
        }

        usort($drivers, static fn (array $a, array $b): int => (float) $b['change'] <=> (float) $a['change']);
        $gainers = array_slice(array_values(array_filter($drivers, static fn (array $d): bool => (float) $d['change'] > 0)), 0, 5);
        $decliners = array_slice(array_values(array_filter($drivers, static fn (array $d): bool => (float) $d['change'] < 0)), 0, 5);

        return [
            'supported' => true,
            'comparison_method' => 'within_window_half_split',
            'comparison_label' => sprintf(
                'Within-window half-year split (%s to %s vs %s to %s)',
                $second[0],
                $second[$half - 1],
                $first[0],
                $first[$half - 1],
            ),
            'first_half_from' => $first[0],
            'first_half_to' => $first[$half - 1],
            'second_half_from' => $second[0],
            'second_half_to' => $second[$half - 1],
            'gainers' => $gainers,
            'decliners' => $decliners,
            'total_change' => $this->money($totalChange, $scale),
            'note' => sprintf(
                'Compares the latter %d complete monthly buckets (%s to %s) against the earlier %d (%s to %s). This measures within-window momentum only — not annual year-over-year growth.',
                $half,
                $second[0],
                $second[$half - 1],
                $half,
                $first[0],
                $first[$half - 1],
            ),
        ];
    }

    /**
     * @return array{supported: bool, discount_cost: string|null, discount_rate_pct: string|null, margin_gap_products: list<array<string, mixed>>, negative_margin_products: list<array<string, mixed>>, top_discount_products: list<array<string, mixed>>, top_discount_categories: list<array<string, mixed>>, uncosted_revenue_share_pct: string|null, recovery: array<string, string|null>, note: string}
     */
    private function profitLeakage(array $financials, array $raw, int $scale, bool $isUndated): array
    {
        $discounts = $this->optionalDecimal($financials['discounts'] ?? null);
        $grossSales = $this->optionalDecimal($financials['gross_sales'] ?? null);
        $overallMargin = $this->optionalDecimal($financials['gross_margin_pct'] ?? null);
        $totalRevenue = $this->decimal($financials['net_revenue'] ?? null);
        $products = (array) ($raw['products'] ?? []);
        $categories = (array) ($raw['categories'] ?? []);

        $topDiscounts = [];
        $negative = [];
        $marginGaps = [];
        $uncostedRevenue = BigDecimal::zero();

        foreach ($products as $product) {
            $revenue = $this->decimal($product['revenue'] ?? null);
            $cost = $this->optionalDecimal($product['cost'] ?? null);
            $lines = (int) ($product['lines'] ?? 0);
            $costed = (int) ($product['costed'] ?? 0);
            $discount = $this->decimal($product['discounts'] ?? null);
            $gross = $this->decimal($product['gross_sales'] ?? null);
            $name = (string) ($product['name'] ?? 'Product');
            $category = (string) ($product['category'] ?? 'Uncategorized');

            if ($discount->isPositive()) {
                $topDiscounts[] = [
                    'name' => $name,
                    'category' => $category,
                    'gross_sales' => $this->money($gross, $scale),
                    'discounts' => $this->money($discount, $scale),
                    'discount_rate_pct' => $gross->isPositive()
                        ? (string) $discount->multipliedBy(100)->dividedBy($gross, 2, RoundingMode::HalfUp)
                        : null,
                    'revenue' => $this->money($revenue, $scale),
                ];
            }

            if ($lines > 0 && $costed < $lines) {
                $uncostedRevenue = $uncostedRevenue->plus($revenue);
            }

            if ($lines > 0 && $costed === $lines && $cost !== null && $revenue->isPositive()) {
                $profit = $revenue->minus($cost);
                $margin = $revenue->isPositive()
                    ? $profit->multipliedBy(100)->dividedBy($revenue, 2, RoundingMode::HalfUp)
                    : BigDecimal::zero();
                if ($profit->isNegative()) {
                    $negative[] = [
                        'name' => $name,
                        'category' => $category,
                        'revenue' => $this->money($revenue, $scale),
                        'gross_profit' => $this->money($profit, $scale),
                        'gross_margin_pct' => (string) $margin,
                    ];
                }
                if ($overallMargin !== null && $margin->isLessThan($overallMargin)) {
                    $gap = $margin->minus($overallMargin);
                    $benchmarkDifference = $gap->negated()->multipliedBy($revenue)->dividedBy(100, $scale, RoundingMode::HalfUp);
                    $marginGaps[] = [
                        'name' => $name,
                        'category' => $category,
                        'revenue' => $this->money($revenue, $scale),
                        'gross_margin_pct' => (string) $margin,
                        'company_margin_pct' => (string) $overallMargin,
                        'margin_gap_pp' => (string) $gap,
                        'benchmark_profit_difference' => $this->money($benchmarkDifference, $scale),
                    ];
                }
            }
        }

        usort($topDiscounts, static fn (array $a, array $b): int => (float) $b['discounts'] <=> (float) $a['discounts']);
        usort($negative, static fn (array $a, array $b): int => (float) $a['gross_profit'] <=> (float) $b['gross_profit']);
        usort($marginGaps, static fn (array $a, array $b): int => BigDecimal::of($b['benchmark_profit_difference'])->compareTo($a['benchmark_profit_difference']));

        $categoryDiscounts = [];
        foreach ($categories as $category) {
            $discount = $this->decimal($category['discounts'] ?? null);
            if ($discount->isPositive()) {
                $categoryDiscounts[] = [
                    'name' => (string) ($category['name'] ?? 'Uncategorized'),
                    'discounts' => $this->money($discount, $scale),
                    'revenue' => $this->money($this->decimal($category['revenue'] ?? null), $scale),
                ];
            }
        }
        usort($categoryDiscounts, static fn (array $a, array $b): int => (float) $b['discounts'] <=> (float) $a['discounts']);

        return [
            'supported' => $discounts !== null || $negative !== [],
            'discount_cost' => $discounts !== null ? $this->money($discounts, $scale) : null,
            'discount_rate_pct' => $financials['discount_rate_pct'] ?? null,
            'margin_gap_products' => array_slice($marginGaps, 0, 5),
            'negative_margin_products' => array_slice($negative, 0, 5),
            'top_discount_products' => array_slice($topDiscounts, 0, 5),
            'top_discount_categories' => array_slice($categoryDiscounts, 0, 5),
            'uncosted_revenue_share_pct' => $totalRevenue->isPositive() && $uncostedRevenue->isPositive()
                ? (string) $uncostedRevenue->multipliedBy(100)->dividedBy($totalRevenue, 1, RoundingMode::HalfUp)
                : '0.0',
            'recovery' => [
                'one_point_of_gross_sales' => $grossSales !== null && $grossSales->isPositive()
                    ? $this->money($grossSales->multipliedBy(1)->dividedBy(100, $scale, RoundingMode::HalfUp), $scale)
                    : null,
                'ten_percent_of_discounts' => $discounts !== null && $discounts->isPositive()
                    ? $this->money($discounts->multipliedBy(10)->dividedBy(100, $scale, RoundingMode::HalfUp), $scale)
                    : null,
            ],
            'note' => $isUndated
                ? 'Aggregate product totals support discount and margin review, but no chronological leakage trend is implied.'
                : 'Discount cost and margin gaps are measured from recorded sales. Recovery figures are hypothetical and hold volume constant; they are not forecasts.',
        ];
    }

    /**
     * @return array{starts_mid_month: bool, ends_mid_month: bool, label: string|null}
     */
    private function partialPeriod(AnalyticsResult $snapshot): array
    {
        if ($snapshot->date_from === null || $snapshot->date_to === null) {
            return ['starts_mid_month' => false, 'ends_mid_month' => false, 'label' => null];
        }

        return $this->partialFlags((string) $snapshot->date_from, (string) $snapshot->date_to);
    }

    /**
     * @return array{starts_mid_month: bool, ends_mid_month: bool, label: string|null}
     */
    private function partialFlags(string $start, string $end): array
    {
        $startDate = CarbonImmutable::parse($start, 'UTC');
        $endDate = CarbonImmutable::parse($end, 'UTC');
        $starts = $startDate->day !== 1;
        $ends = $endDate->day !== $endDate->daysInMonth;

        return [
            'starts_mid_month' => $starts,
            'ends_mid_month' => $ends,
            'label' => match (true) {
                $starts && $ends => 'Starts and ends mid-month; treated as a custom period, not a full calendar month.',
                $starts => 'Starts mid-month; the first calendar month is partial.',
                $ends => 'Ends mid-month; the final calendar month is partial.',
                default => null,
            },
        ];
    }

    private function latestCompleteMonth(string $to): ?string
    {
        $date = CarbonImmutable::parse($to, 'UTC');

        return $date->day === $date->daysInMonth ? $date->toDateString() : $date->subMonthNoOverflow()->endOfMonth()->toDateString();
    }

    private function hasDailyCoverage(array $daily, array $raw, string $frequency): bool
    {
        if ($frequency === 'monthly' || $frequency === 'undated') {
            return false;
        }

        return $daily !== [] && (array) ($raw['monthly'] ?? []) !== [];
    }

    /**
     * @return array<string, BigDecimal>
     */
    private function mergedDaily(array $raw): array
    {
        $daily = [];
        foreach ($raw['previous_daily'] ?? [] as $date => $row) {
            $daily[(string) $date] = $this->decimal($row['revenue'] ?? null);
        }
        foreach ($raw['daily'] ?? [] as $date => $row) {
            $daily[(string) $date] = $this->decimal($row['revenue'] ?? null);
        }
        ksort($daily);

        return $daily;
    }

    private function optionalDecimal(mixed $value): ?BigDecimal
    {
        if ($value === null || $value === '') {
            return null;
        }

        return $this->decimal($value);
    }

    private function decimal(mixed $value): BigDecimal
    {
        if ($value instanceof BigDecimal) {
            return $value;
        }
        if ($value === null || $value === '') {
            return BigDecimal::zero();
        }

        return BigDecimal::of((string) $value);
    }

    private function money(BigDecimal $value, int $scale): string
    {
        return (string) $value->toScale($scale, RoundingMode::HalfUp);
    }
}

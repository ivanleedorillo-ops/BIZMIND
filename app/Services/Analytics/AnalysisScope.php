<?php

namespace App\Services\Analytics;

use App\Models\Business;
use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;

/**
 * Resolve, validate and describe the strategic analysis period selected for a workflow.
 *
 * The scope is resolved once at workflow start, persisted on the workflow, and reused verbatim
 * when the evidence snapshot is built. This keeps historical reports immutable even when new
 * sales data arrives later.
 */
final class AnalysisScope
{
    public const PRESETS = ['auto', '7d', '30d', '90d', '6m', '12m', 'ytd', 'all', 'custom'];

    public const LABELS = [
        'auto' => 'Automatic',
        '7d' => 'Last 7 days',
        '30d' => 'Last 30 days',
        '90d' => 'Last 90 days',
        '6m' => 'Last 6 months',
        '12m' => 'Last 12 months',
        'ytd' => 'This year to date',
        'all' => 'All available data',
        'custom' => 'Custom date range',
    ];

    public const DESCRIPTIONS = [
        'auto' => 'Uses up to 12 months of committed history, or all available data when shorter.',
        '7d' => 'Very short-term momentum; not an annual growth rate.',
        '30d' => 'Current trading month; useful for operational checks, not annual strategy.',
        '90d' => 'Quarterly operating view with a like-for-like preceding quarter.',
        '6m' => 'Half-year view that captures within-year seasonality.',
        '12m' => 'Recommended annual strategic view with a full like-for-like prior year.',
        'ytd' => 'Calendar year to the latest committed date; prior coverage may be partial.',
        'all' => 'Every committed date, capped at ten years.',
        'custom' => 'Exact start and end dates; comparisons use an equal preceding window.',
    ];

    public function __construct(private SalesAnalytics $analytics) {}

    /**
     * @return array{preset: string, label: string, from: string|null, to: string|null, days: int, group: string|null, range_label: string|null, basis: string, warnings: list<string>}
     */
    public function resolve(Business $business, ?string $preset, ?string $from, ?string $to, ?string $source = null): array
    {
        $preset = $preset === null || $preset === '' ? 'auto' : $preset;
        if (! in_array($preset, self::PRESETS, true)) {
            throw ValidationException::withMessages(['period' => 'Choose a supported analysis period.']);
        }

        $range = $this->analytics->availableDateRange($business, $source);
        if ($this->analytics->isUndatedProductSummaryOnly($business, $source)) {
            return $this->scope(
                $preset,
                'All recorded product totals (undated summary)',
                null,
                null,
                0,
                null,
                'undated',
                $range,
            );
        }

        $latest = $range['max'];
        if ($latest === null) {
            throw ValidationException::withMessages(['period' => 'No committed sales data exists for the selected sales source.']);
        }
        $earliest = $range['min'] ?? $latest;
        $monthly = $this->analytics->isMonthlySummaryOnly($business, $source);
        $minimum = $this->analytics->minimumSummaryGroup($business, $source);
        $anchor = CarbonImmutable::parse($latest, 'UTC');

        if ($preset === 'custom') {
            return $this->custom($preset, $from, $to, $earliest, $latest, $monthly, $range);
        }

        $warnings = [];
        $basis = $preset === 'auto' ? 'automatic' : 'preset';
        if (! $monthly && in_array($minimum, ['quarter', 'year'], true)) {
            return $this->scope(
                $preset, 'Available reporting periods', $earliest, $latest,
                SalesWindow::dayNumber($latest) - SalesWindow::dayNumber($earliest) + 1,
                $minimum, $basis, $range,
                ['The source reports '.$minimum.' totals. Shorter presets cannot resolve sales inside a reported period.'],
            );
        }

        if ($monthly) {
            $months = match ($preset) {
                '7d', '30d' => 1,
                '90d' => 3,
                '6m' => 6,
                '12m', 'auto' => 12,
                default => null,
            };

            if ($preset === 'ytd') {
                $start = $anchor->startOfYear();
            } elseif ($preset === 'all') {
                $start = CarbonImmutable::parse($earliest, 'UTC');
            } else {
                $start = $anchor->startOfMonth()->subMonthsNoOverflow(($months ?? 12) - 1);
            }

            $startIso = $start->toDateString();
            if ($startIso < $earliest) {
                $startIso = $earliest;
                $warnings[] = 'The requested window was limited to the earliest committed summary period.';
            }
            if ($preset === '7d' || $preset === '30d') {
                $warnings[] = 'Monthly summary data cannot resolve a daily window; the latest recorded month is shown.';
            }

            $days = SalesWindow::dayNumber($latest) - SalesWindow::dayNumber($startIso) + 1;
            $label = $preset === '7d' || $preset === '30d'
                ? 'Latest recorded month (monthly data)'
                : self::LABELS[$preset];

            return $this->scope($preset, $label, $startIso, $latest, $days, 'month', $basis, $range, $warnings);
        }

        $latestDay = SalesWindow::dayNumber($latest);
        $earliestDay = SalesWindow::dayNumber($earliest);

        $startDay = match ($preset) {
            '7d' => $latestDay - 6,
            '30d' => $latestDay - 29,
            '90d' => $latestDay - 89,
            '6m', '12m', 'auto' => SalesWindow::dayNumber($anchor->startOfMonth()->subMonthsNoOverflow((SalesWindow::calendarMonths($preset) ?? 12) - 1)->toDateString()),
            'ytd' => SalesWindow::dayNumber($anchor->startOfYear()->toDateString()),
            'all' => $earliestDay,
            default => max($earliestDay, $latestDay - 364),
        };
        $startDay = max($startDay, $earliestDay, SalesWindow::dayNumber(SalesWindow::FIRST_DATE));

        if ($preset === 'all' && $latestDay - $startDay + 1 > 3660) {
            $startDay = $latestDay - 3659;
            $warnings[] = 'All-data analysis is capped at ten years.';
        }
        if ($preset !== 'all' && $preset !== 'auto' && $startDay === $earliestDay && SalesWindow::dayNumber($latest) - $startDay + 1 < $this->requestedDays($preset)) {
            $warnings[] = 'The requested window was limited to the earliest committed sale.';
        }
        if ($preset === 'auto') {
            $warnings[] = $latestDay - $startDay + 1 >= 365
                ? 'Automatic mode used the latest 12 months of committed history.'
                : 'Automatic mode used all available committed history.';
        }

        $startIso = SalesWindow::date($startDay)->toDateString();
        $days = $latestDay - $startDay + 1;
        $label = $preset === 'auto'
            ? ($days >= 365 ? 'Automatic (latest 12 months)' : 'Automatic (all available data)')
            : self::LABELS[$preset];

        return $this->scope($preset, $label, $startIso, $latest, $days, $this->groupForDays($days), $basis, $range, $warnings);
    }

    /**
     * @param  array{min: string|null, max: string|null}  $range
     * @return array{preset: string, label: string, from: string, to: string, days: int, group: string, range_label: string, basis: string, warnings: list<string>}
     */
    private function custom(string $preset, ?string $from, ?string $to, string $earliest, string $latest, bool $monthly, array $range): array
    {
        $start = $this->parseDate($from, 'from', 'Choose a start date for the custom analysis period.');
        $end = $this->parseDate($to, 'to', 'Choose an end date for the custom analysis period.');
        if ($start->greaterThan($end)) {
            throw ValidationException::withMessages(['to' => 'The end date must be on or after the start date.']);
        }

        $days = SalesWindow::dayNumber($end->toDateString()) - SalesWindow::dayNumber($start->toDateString()) + 1;
        if ($days > 3660) {
            throw ValidationException::withMessages(['to' => 'Choose a range of up to 3,660 days (ten years).']);
        }

        $warnings = [];
        if ($end->toDateString() < $earliest || $start->toDateString() > $latest) {
            throw ValidationException::withMessages(['period' => 'The selected analysis period has no committed sales data.']);
        }
        if ($start->toDateString() < $earliest) {
            $warnings[] = 'The period starts before the earliest committed sale; prior coverage is incomplete.';
        }
        if ($end->toDateString() > $latest) {
            $warnings[] = 'The period ends after the latest committed sale; the tail is empty.';
        }
        if ($start->toDateString() < $earliest || $end->toDateString() > $latest) {
            $warnings[] = 'Growth is withheld when the comparison windows have materially unequal recorded coverage.';
        }

        return $this->scope(
            $preset,
            self::LABELS[$preset],
            $start->toDateString(),
            $end->toDateString(),
            $days,
            $monthly ? 'month' : $this->groupForDays($days),
            'custom',
            $range,
            $warnings,
        );
    }

    /**
     * @param  array{min: string|null, max: string|null}  $range
     * @param  list<string>  $warnings
     * @return array{preset: string, label: string, from: string|null, to: string|null, days: int, group: string|null, range_label: string|null, basis: string, warnings: list<string>}
     */
    private function scope(
        string $preset,
        string $label,
        ?string $from,
        ?string $to,
        int $days,
        ?string $group,
        string $basis,
        array $range,
        array $warnings = [],
    ): array {
        return [
            'preset' => $preset,
            'label' => $label,
            'from' => $from,
            'to' => $to,
            'days' => $days,
            'group' => $group,
            'range_label' => $from !== null && $to !== null ? $from.' to '.$to : null,
            'basis' => $basis,
            'warnings' => $warnings,
            'available_from' => $range['min'],
            'available_to' => $range['max'],
        ];
    }

    private function parseDate(?string $value, string $field, string $message): CarbonImmutable
    {
        if ($value === null || $value === '') {
            throw ValidationException::withMessages([$field => $message]);
        }
        $date = CarbonImmutable::createFromFormat('!Y-m-d', $value);
        if ($date === false || $date->format('Y-m-d') !== $value) {
            throw ValidationException::withMessages([$field => 'Use a valid date in YYYY-MM-DD format.']);
        }

        return $date;
    }

    private function groupForDays(int $days): string
    {
        return match (true) {
            $days <= 45 => 'day',
            $days <= 400 => 'week',
            default => 'month',
        };
    }

    public function window(Business $business, string $from, string $to, string $group, ?string $source, ?string $preset): SalesWindow
    {
        $minimum = $this->analytics->minimumSummaryGroup($business, $source);
        if ($minimum !== null && array_search($group, SalesWindow::GROUPS, true) < array_search($minimum, SalesWindow::GROUPS, true)) {
            $group = $minimum;
        }
        $comparison = $this->analytics->isMonthlySummaryOnly($business, $source)
            ? match ($preset) {
                '7d', '30d' => 'monthly_1',
                '90d' => 'monthly_3',
                default => $preset,
            }
        : $preset;

        return new SalesWindow($from, $to, $group, $source, $comparison);
    }

    private function requestedDays(string $preset): int
    {
        return match ($preset) {
            '7d' => 7,
            '30d' => 30,
            '90d' => 90,
            '6m' => 183,
            '12m' => 365,
            default => 0,
        };
    }

    /**
     * Confirm that committed sales or summaries overlap the resolved scope.
     *
     * @param  array{preset: string, from: string|null, to: string|null, days: int, group: string|null}  $scope
     */
    public function hasData(Business $business, array $scope, ?string $source = null): bool
    {
        if (($scope['from'] ?? null) === null || ($scope['to'] ?? null) === null) {
            return $this->analytics->hasCommittedData($business, $source);
        }

        return $this->analytics->committedSales($business, $source)
            ->whereBetween('business_date', [$scope['from'], $scope['to']])
            ->exists()
            || $this->analytics->committedSummaries($business, $source)
                ->whereNotNull('period_start')
                ->whereNotNull('period_end')
                ->where('period_start', '<=', $scope['to'])
                ->where('period_end', '>=', $scope['from'])
                ->exists()
            || $this->analytics->isUndatedProductSummaryOnly($business, $source);
    }

    /** @return list<array{value: string, label: string, description: string}> */
    public static function options(): array
    {
        return array_map(static fn (string $preset): array => [
            'value' => $preset,
            'label' => self::LABELS[$preset],
            'description' => self::DESCRIPTIONS[$preset],
        ], self::PRESETS);
    }
}

<?php

namespace App\Services\Analytics;

use Carbon\CarbonImmutable;
use Illuminate\Validation\ValidationException;

final readonly class SalesWindow
{
    public const FIRST_DATE = '1000-01-01';

    public const GROUPS = ['day', 'week', 'month', 'quarter', 'year'];

    public int $firstDay;

    public int $lastDay;

    public int $previousFirstDay;

    public int $previousLastDay;

    public int $previousDays;

    public string $comparisonBasis;

    public int $days;

    public function __construct(public string $from, public string $to, public string $group, public ?string $source, ?string $preset = null)
    {
        $this->firstDay = self::dayNumber($from);
        $this->lastDay = self::dayNumber($to);
        $this->days = $this->lastDay - $this->firstDay + 1;
        $start = self::date($this->firstDay);
        $end = self::date($this->lastDay);
        $months = self::calendarMonths($preset);
        if ($preset === 'ytd') {
            $priorStart = $start->subYearNoOverflow();
            $priorEnd = $end->subYearNoOverflow();
            $this->comparisonBasis = 'prior_year_to_date';
        } elseif ($months !== null) {
            $priorStart = $start->subMonthsNoOverflow($months);
            $priorEnd = $end->subMonthsNoOverflow($months);
            if ($end->day === $end->daysInMonth) {
                $priorEnd = $priorEnd->endOfMonth();
            }
            $this->comparisonBasis = 'calendar_months';
        } else {
            $priorStart = self::date($this->firstDay - $this->days);
            $priorEnd = self::date($this->firstDay - 1);
            $this->comparisonBasis = 'preceding_days';
        }
        $this->previousFirstDay = self::dayNumber($priorStart->toDateString());
        $this->previousLastDay = self::dayNumber($priorEnd->toDateString());
        $this->previousDays = $this->previousLastDay - $this->previousFirstDay + 1;

        if ($this->days < 1 || $this->days > 3660) {
            throw ValidationException::withMessages(['to' => 'Choose an end date on or after the start date and a range of up to 3,660 days.']);
        }
        if ($group === 'day' && $this->days > 366) {
            throw ValidationException::withMessages(['group' => 'Choose week, month or year for a range longer than 366 days.']);
        }
    }

    public static function calendarMonths(?string $preset): ?int
    {
        return match ($preset) {
            '6m' => 6,
            '12m', 'auto' => 12,
            'monthly_1' => 1,
            'monthly_3' => 3,
            default => null,
        };
    }

    public static function date(int $number): CarbonImmutable
    {
        return CarbonImmutable::createFromTimestampUTC($number * 86400);
    }

    public static function dayNumber(string $date): int
    {
        return intdiv(CarbonImmutable::parse($date, 'UTC')->getTimestamp(), 86400);
    }

    public function bucket(CarbonImmutable $date): string
    {
        return match ($this->group) {
            'week' => $date->startOfWeek(CarbonImmutable::MONDAY)->toDateString(),
            'month' => $date->startOfMonth()->toDateString(),
            'quarter' => $date->firstOfQuarter()->toDateString(),
            'year' => $date->startOfYear()->toDateString(),
            default => $date->toDateString(),
        };
    }
}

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

    public int $days;

    public function __construct(public string $from, public string $to, public string $group, public ?string $source)
    {
        $this->firstDay = self::dayNumber($from);
        $this->lastDay = self::dayNumber($to);
        $this->days = $this->lastDay - $this->firstDay + 1;
        $this->previousFirstDay = $this->firstDay - $this->days;

        if ($this->days < 1 || $this->days > 3660) {
            throw ValidationException::withMessages(['to' => 'Choose an end date on or after the start date and a range of up to 3,660 days.']);
        }
        if ($group === 'day' && $this->days > 366) {
            throw ValidationException::withMessages(['group' => 'Choose week, month or year for a range longer than 366 days.']);
        }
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

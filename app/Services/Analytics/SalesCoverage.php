<?php

namespace App\Services\Analytics;

use App\Models\DataImport;

final class SalesCoverage
{
    /**
     * @param  iterable<DataImport>  $imports
     * @return array<int, true>
     */
    public function confirmedDays(SalesWindow $window, int $sourceCount, iterable $imports): array
    {
        if ($sourceCount === 0) {
            return [];
        }

        $intervals = [];
        foreach ($imports as $import) {
            if ($import->source_system === null || $import->coverage_start === null || $import->coverage_end === null) {
                continue;
            }
            $from = max($window->previousFirstDay, SalesWindow::dayNumber($import->coverage_start));
            $to = min($window->lastDay, SalesWindow::dayNumber($import->coverage_end));
            if ($from <= $to) {
                $intervals[$import->source_system][] = [$from, $to];
            }
        }

        $changes = [];
        foreach ($intervals as $sourceIntervals) {
            sort($sourceIntervals);
            [$start, $end] = array_shift($sourceIntervals);
            foreach ($sourceIntervals as [$from, $to]) {
                if ($from <= $end + 1) {
                    $end = max($end, $to);

                    continue;
                }
                $changes[$start] = ($changes[$start] ?? 0) + 1;
                $changes[$end + 1] = ($changes[$end + 1] ?? 0) - 1;
                $start = $from;
                $end = $to;
            }
            $changes[$start] = ($changes[$start] ?? 0) + 1;
            $changes[$end + 1] = ($changes[$end + 1] ?? 0) - 1;
        }

        $confirmed = [];
        $active = 0;
        for ($day = $window->previousFirstDay; $day <= $window->lastDay; $day++) {
            $active += $changes[$day] ?? 0;
            if ($active === $sourceCount) {
                $confirmed[$day] = true;
            }
        }

        return $confirmed;
    }
}

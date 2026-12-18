<?php

namespace App\Services\Analytics;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

final class GrowthComparison
{
    /**
     * Covered days include recorded activity and confirmed zero-sales dates.
     *
     * @return array{growth_pct: string|null, status: string, reason: string|null, note: string, equal_calendar_length: bool, calendar_day_difference: int}
     */
    public function evaluate(
        BigDecimal $current,
        BigDecimal $previous,
        int $currentDays,
        int $previousDays,
        int $currentCovered,
        int $previousCovered,
        bool $currentConfirmed,
        bool $previousConfirmed,
        bool $yearToDate = false,
    ): array {
        $dayDifference = $currentDays - $previousDays;
        $equalLength = $dayDifference === 0;
        $lengthDisclosure = $equalLength
            ? ''
            : sprintf(' Calendar lengths differ (%d days vs %d days).', $currentDays, $previousDays);

        $coverage = sprintf('%d/%d days versus %d/%d days', $currentCovered, $currentDays, $previousCovered, $previousDays);
        if ($currentDays < 1 || $previousDays < 1) {
            return $this->result('unavailable', 'coverage', 'One or both comparison periods have no calendar days.', null, $equalLength, $dayDifference);
        }
        if ($currentCovered === 0 || $previousCovered === 0) {
            $missingYtdBaseline = $yearToDate && $currentCovered > 0;

            return $this->result(
                $missingYtdBaseline ? 'incomparable' : 'unavailable',
                $missingYtdBaseline ? 'comparability' : 'coverage',
                "One or both periods have no recorded or confirmed coverage ({$coverage}).",
                null,
                $equalLength,
                $dayDifference,
            );
        }

        // Compare the coverage fractions exactly at the threshold.
        $denominator = $currentDays * $previousDays;
        $difference = abs($currentCovered * $previousDays - $previousCovered * $currentDays);
        if ($difference * 5 > $denominator) {
            return $this->result('incomparable', 'comparability', "Growth withheld: recorded coverage is materially unequal when confirmed zero-sales days are included ({$coverage}).", null, $equalLength, $dayDifference);
        }
        if ($currentCovered * 2 < $currentDays || $previousCovered * 2 < $previousDays) {
            return $this->result('insufficient', 'coverage', "Growth withheld: less than half of at least one period has recorded or confirmed coverage ({$coverage}).", null, $equalLength, $dayDifference);
        }

        $confirmed = $currentConfirmed && $previousConfirmed;
        if (! $previous->isPositive()) {
            if ($previous->isZero() && $previousConfirmed && $current->isPositive()) {
                return $this->result('new_revenue', 'baseline', 'The prior period had confirmed zero revenue. Percentage growth is undefined.'.$lengthDisclosure, null, $equalLength, $dayDifference);
            }
            if ($confirmed && $previous->isZero() && $current->isZero()) {
                return $this->result('no_change', 'baseline', 'Both confirmed periods had zero revenue. Percentage growth is undefined.'.$lengthDisclosure, null, $equalLength, $dayDifference);
            }

            return $this->result('unavailable', 'baseline', 'Percentage growth requires a positive prior revenue baseline.', null, $equalLength, $dayDifference);
        }

        $pct = (string) $current->minus($previous)->multipliedBy(100)->dividedBy($previous, 2, RoundingMode::HalfUp);
        $status = $confirmed ? ($current->isEqualTo($previous) ? 'no_change' : 'confirmed') : 'provisional';

        return $this->result(
            $status,
            $confirmed ? null : 'coverage',
            ($confirmed
                ? 'Both periods have confirmed complete coverage.'
                : "Provisional growth uses recorded and confirmed coverage ({$coverage}).").$lengthDisclosure,
            $pct,
            $equalLength,
            $dayDifference,
        );
    }

    /** @return array{growth_pct: string|null, status: string, reason: string|null, note: string, equal_calendar_length: bool, calendar_day_difference: int} */
    private function result(
        string $status,
        ?string $reason,
        string $note,
        ?string $pct = null,
        bool $equalLength = true,
        int $dayDifference = 0,
    ): array {
        return [
            'growth_pct' => $pct,
            'status' => $status,
            'reason' => $reason,
            'note' => $note,
            'equal_calendar_length' => $equalLength,
            'calendar_day_difference' => $dayDifference,
        ];
    }
}

<?php

namespace App\Services\Analytics;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

/**
 * @phpstan-type Metrics array{revenue: string|null, transactions: int|null, average_transaction_value: string|null, gross_profit: string|null, gross_margin: string|null, quantity: string|null, line_count: int, costed_lines: int}
 */
final class SalesTotals
{
    public int $transactions = 0;

    private int $lines = 0;

    private int $summaryRows = 0;

    private bool $hasQuantity = false;

    private int $costedLines = 0;

    private BigDecimal $revenue;

    private BigDecimal $cost;

    private BigDecimal $quantity;

    public function __construct()
    {
        $this->revenue = BigDecimal::zero();
        $this->cost = BigDecimal::zero();
        $this->quantity = BigDecimal::zero();
    }

    public function record(BigDecimal $amount, ?BigDecimal $cost, BigDecimal $quantity): void
    {
        $this->lines++;
        $this->hasQuantity = true;
        $this->revenue = $this->revenue->plus($amount);
        $this->quantity = $this->quantity->plus($quantity);
        if ($cost !== null) {
            $this->costedLines++;
            $this->cost = $this->cost->plus($cost);
        }
    }

    public function recordSummary(BigDecimal $amount, ?BigDecimal $cost, ?BigDecimal $quantity): void
    {
        $this->lines++;
        $this->summaryRows++;
        $this->revenue = $this->revenue->plus($amount);
        if ($quantity !== null) {
            $this->hasQuantity = true;
            $this->quantity = $this->quantity->plus($quantity);
        }
        if ($cost !== null) {
            $this->costedLines++;
            $this->cost = $this->cost->plus($cost);
        }
    }

    public function add(self $other): void
    {
        $this->transactions += $other->transactions;
        $this->lines += $other->lines;
        $this->summaryRows += $other->summaryRows;
        $this->hasQuantity = $this->hasQuantity || $other->hasQuantity;
        $this->costedLines += $other->costedLines;
        $this->revenue = $this->revenue->plus($other->revenue);
        $this->cost = $this->cost->plus($other->cost);
        $this->quantity = $this->quantity->plus($other->quantity);
    }

    public function revenue(): BigDecimal
    {
        return $this->revenue;
    }

    public function hasActivity(): bool
    {
        return $this->lines > 0 || $this->transactions > 0;
    }

    public function isSummaryOnly(): bool
    {
        return $this->summaryRows > 0 && $this->transactions === 0;
    }

    /**
     * @param  non-negative-int  $scale
     * @return Metrics
     */
    public function metrics(int $scale, bool $complete): array
    {
        $known = $this->lines > 0 || ($complete && $this->transactions === 0);
        $summaryOnly = $this->isSummaryOnly();
        $profit = $known && $this->lines === $this->costedLines ? $this->revenue->minus($this->cost) : null;

        return [
            'revenue' => $known ? (string) $this->revenue->toScale($scale) : null,
            'transactions' => $summaryOnly ? null : ($this->transactions > 0 || $complete ? $this->transactions : null),
            'average_transaction_value' => $known && $this->transactions > 0
                ? (string) $this->revenue->dividedBy($this->transactions, $scale, RoundingMode::HalfUp) : null,
            'gross_profit' => $profit === null ? null : (string) $profit->toScale($scale),
            'gross_margin' => $profit !== null && $this->revenue->isPositive()
                ? (string) $profit->multipliedBy(100)->dividedBy($this->revenue, 2, RoundingMode::HalfUp) : null,
            'quantity' => $known && (! $summaryOnly || $this->hasQuantity) ? (string) $this->quantity->toScale(3) : null,
            'line_count' => $this->lines,
            'costed_lines' => $this->costedLines,
        ];
    }
}

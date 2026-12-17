<?php

namespace App\Services\Analytics;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

final class TransactionAmounts
{
    /** @return array{gross: BigDecimal, net: BigDecimal, discount: BigDecimal, cost: BigDecimal|null} */
    public static function calculate(object $line, int $scale): array
    {
        $quantity = self::decimal($line->quantity, 3);
        $sourceGross = isset($line->reported_gross)
            ? self::decimal($line->reported_gross, 4)
            : $quantity->multipliedBy(self::decimal($line->unit_price, 4));
        $gross = $sourceGross->toScale($scale, RoundingMode::HalfUp);
        $net = $sourceGross->minus(self::decimal($line->line_discount, 4))->toScale($scale, RoundingMode::HalfUp);
        $cost = isset($line->reported_cogs) ? self::decimal($line->reported_cogs, 4)
            : ($line->unit_cost === null ? null : $quantity->multipliedBy(self::decimal($line->unit_cost, 4)));

        return ['gross' => $gross, 'net' => $net, 'discount' => $gross->minus($net), 'cost' => $cost?->toScale($scale, RoundingMode::HalfUp)];
    }

    private static function decimal(mixed $value, int $scale): BigDecimal
    {
        return BigDecimal::of(is_float($value) ? number_format($value, $scale, '.', '') : (string) $value);
    }
}

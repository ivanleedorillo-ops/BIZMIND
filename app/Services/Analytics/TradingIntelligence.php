<?php

namespace App\Services\Analytics;

use App\Models\AnalyticsResult;
use App\Models\Business;
use App\Models\Sale;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class TradingIntelligence
{
    public function __construct(private SalesAnalytics $analytics) {}

    /** @return array<string, mixed> */
    public function analyze(Business $business, AnalyticsResult $snapshot, array $horizons, int $scale, ?string $historyFrom = null): array
    {
        $metrics = $snapshot->metrics_and_provenance;
        $coverage = $metrics['coverage'] ?? [];
        if (! in_array($coverage['dataset_type'] ?? null, ['detailed', 'lines_no_id'], true)) {
            return ['supported' => false, 'note' => 'Comparable dated sales lines are required for unit cost, line losses and receipt analysis.'];
        }

        $from = (string) $snapshot->date_from;
        $to = (string) $snapshot->date_to;
        $effectiveHistoryFrom = $historyFrom !== null && $historyFrom < $from ? $historyFrom : null;
        $recentStart = CarbonImmutable::parse($to, 'UTC')->startOfMonth()->subMonthsNoOverflow(2)->toDateString();
        $quarter = array_column($horizons, null, 'key')['90d'] ?? null;
        $hasReceiptIds = ! ($coverage['synthetic_transactions'] ?? false)
            && ! ($coverage['invoice_export_without_line_ids'] ?? false)
            && $coverage['dataset_type'] === 'detailed';
        $receiptComparison = $hasReceiptIds && in_array($quarter['status'] ?? null, ['confirmed', 'provisional', 'no_change'], true);
        $priorFrom = $receiptComparison ? substr($quarter['previous_period'], 0, 10) : $from;
        $latestFrom = $receiptComparison ? substr($quarter['current_period'], 0, 10) : $from;
        $queryStart = min($priorFrom, $from, $effectiveHistoryFrom ?? $from);

        $sales = $this->analytics->committedSales($business, $snapshot->source_system, $snapshot->data_revision)
            ->where('document_kind', Sale::SALE)
            ->whereBetween('business_date', [$queryStart, $to]);
        $lines = DB::table('transaction_items as item')
            ->joinSub($sales->select(['id', 'business_date'])->toBase(), 'sale', 'sale.id', '=', 'item.transaction_id')
            ->join('products as product', fn ($join) => $join->on('product.id', '=', 'item.product_id')->on('product.business_id', '=', 'item.business_id'))
            ->leftJoin('categories as category', fn ($join) => $join->on('category.id', '=', 'product.category_id')->on('category.business_id', '=', 'product.business_id'))
            ->where('item.business_id', $business->id)
            ->select([
                'item.id as item_id', 'item.transaction_id', 'sale.business_date', 'item.product_id',
                'product.sku', 'product.name', 'category.name as category_name', 'item.quantity', 'item.unit_price', 'item.unit_cost', 'item.line_discount',
                'item.reported_gross', 'item.reported_cogs',
            ])->lazyById(500, 'item.id', 'item_id');

        $products = [];
        $historicalProducts = [];
        $receipts = ['recent' => [], 'prior' => []];
        $knownCostLines = 0;
        foreach ($lines as $line) {
            $date = (string) $line->business_date;
            $quantity = $this->decimal($line->quantity, 3);
            if (! $quantity->isPositive()) {
                continue;
            }
            ['gross' => $gross, 'net' => $net, 'cost' => $cost] = TransactionAmounts::calculate($line, $scale);

            if ($effectiveHistoryFrom !== null && $cost !== null) {
                $hp = &$historicalProducts[$line->product_id];
                $hp ??= [
                    'name' => (string) $line->name, 'sku' => (string) $line->sku,
                    'category' => (string) ($line->category_name ?? 'Uncategorized'),
                    'all' => $this->emptyTotals(), 'cost_groups' => [], 'by_year' => [],
                ];
                $this->add($hp['all'], $date, $quantity, $gross, $net, $cost);
                $derivedUnitCost = $line->unit_cost !== null
                    ? $this->decimal($line->unit_cost, 4)->toScale(4, RoundingMode::HalfUp)
                    : $cost->dividedBy($quantity, 4, RoundingMode::HalfUp);
                $costKey = (string) $derivedUnitCost;
                $hp['cost_groups'][$costKey] ??= $this->emptyTotals();
                $this->add($hp['cost_groups'][$costKey], $date, $quantity, $gross, $net, $cost);
                $yr = substr($date, 0, 4);
                $hp['by_year'][$yr] ??= $this->emptyTotals();
                $this->add($hp['by_year'][$yr], $date, $quantity, $gross, $net, $cost);
                unset($hp);
            }

            if ($receiptComparison && $date >= $priorFrom) {
                $side = $date >= $latestFrom ? 'recent' : 'prior';
                $receipt = &$receipts[$side][$line->transaction_id];
                $receipt ??= ['totals' => $this->emptyTotals(), 'skus' => []];
                $this->add($receipt['totals'], $date, $quantity, $gross, $net, $cost);
                $receipt['skus'][$line->product_id] = (string) $line->name;
                unset($receipt);
            }

            if ($date < $from) {
                continue;
            }

            $product = &$products[$line->product_id];
            $product ??= [
                'name' => (string) $line->name, 'sku' => (string) $line->sku,
                'category' => (string) ($line->category_name ?? 'Uncategorized'),
                'recent' => $this->emptyTotals(), 'baseline' => $this->emptyTotals(), 'all' => $this->emptyTotals(),
                'cost_groups' => [], 'by_year' => [], 'losses' => $this->emptyTotals(), 'affected_receipts' => [], 'zero_profit_lines' => 0,
            ];
            $side = $date >= $recentStart ? 'recent' : 'baseline';
            $this->add($product[$side], $date, $quantity, $gross, $net, $cost);
            $this->add($product['all'], $date, $quantity, $gross, $net, $cost);
            if ($cost !== null && $quantity->isPositive()) {
                $knownCostLines++;
                $derivedUnitCost = $line->unit_cost !== null
                    ? $this->decimal($line->unit_cost, 4)->toScale(4, RoundingMode::HalfUp)
                    : $cost->dividedBy($quantity, 4, RoundingMode::HalfUp);
                $costKey = (string) $derivedUnitCost;
                $product['cost_groups'][$costKey] ??= $this->emptyTotals();
                $this->add($product['cost_groups'][$costKey], $date, $quantity, $gross, $net, $cost);
                $yr = substr($date, 0, 4);
                $product['by_year'][$yr] ??= $this->emptyTotals();
                $this->add($product['by_year'][$yr], $date, $quantity, $gross, $net, $cost);
                if ($side === 'recent' && $net->isLessThan($cost)) {
                    $this->add($product['losses'], $date, $quantity, $gross, $net, $cost);
                    $product['affected_receipts'][$line->transaction_id] = true;
                } elseif ($side === 'recent' && $net->isEqualTo($cost)) {
                    $product['zero_profit_lines']++;
                }
            }
            unset($product);
        }

        $changes = $losses = [];
        foreach ($products as $product) {
            $change = $this->costChange($product, $scale);
            if ($change !== null) {
                $changes[] = $change;
            }
            if ($product['losses']['lines'] > 0 || $product['zero_profit_lines'] > 0) {
                $losses[] = [
                    'name' => $product['name'], 'sku' => $product['sku'],
                    'loss' => $this->metrics($product['losses'], $scale),
                    'affected_receipts' => $hasReceiptIds ? count($product['affected_receipts']) : null,
                    'zero_profit_lines' => $product['zero_profit_lines'],
                    'historical_margin_pct' => $this->margin($product['baseline']),
                    'recent_margin_pct' => $this->margin($product['recent']),
                    'annual_margin_pct' => $this->margin($product['all']),
                    'recent_net_revenue' => (string) $product['recent']['net'],
                    'share_of_recent_sales_pct' => $this->percent($product['losses']['net'], $product['recent']['net']),
                ];
            }
        }
        usort($changes, fn ($a, $b) => BigDecimal::of($b['product_revenue'])->compareTo($a['product_revenue']));
        usort($losses, fn ($a, $b) => BigDecimal::of($a['loss']['gross_profit'] ?? '0')->compareTo($b['loss']['gross_profit'] ?? '0'));

        $historicalChanges = [];
        $historicalPool = $effectiveHistoryFrom !== null ? $historicalProducts : $products;
        foreach ($historicalPool as $hp) {
            $hChange = $this->historicalCostChange($hp, $scale);
            if ($hChange !== null) {
                $historicalChanges[] = $hChange;
            }
        }
        usort($historicalChanges, static function (array $a, array $b): int {
            $aImpact = BigDecimal::of($a['estimated_cost_impact']);
            $bImpact = BigDecimal::of($b['estimated_cost_impact']);
            $aPos = $aImpact->isPositive() ? 1 : 0;
            $bPos = $bImpact->isPositive() ? 1 : 0;
            if ($aPos !== $bPos) {
                return $bPos <=> $aPos;
            }
            $cmp = $bImpact->abs()->compareTo($aImpact->abs());
            if ($cmp !== 0) {
                return $cmp;
            }

            return BigDecimal::of($b['product_revenue'])->compareTo($a['product_revenue']);
        });

        $categoryRollups = $this->historicalCostCategoryRollups($historicalChanges, $scale);

        return [
            'supported' => true,
            'known_cost_lines' => $knownCostLines,
            'recent_from' => max($from, $recentStart), 'recent_to' => $to,
            'baseline_from' => $from, 'baseline_to' => $recentStart > $from ? CarbonImmutable::parse($recentStart)->subDay()->toDateString() : null,
            'cost_changes' => array_slice($changes, 0, 10),
            'historical_cost_scope' => ['from' => $effectiveHistoryFrom ?? $from, 'to' => $to],
            'historical_cost_method' => 'weighted_annual_unit_cost',
            'historical_cost_method_label' => 'Annual quantity-weighted unit cost (Total Eligible COGS ÷ Total Eligible Positive Quantity)',
            'historical_cost_changes' => array_slice($historicalChanges, 0, 10),
            'historical_cost_pressure_by_category' => $categoryRollups,
            'historical_cost_note' => 'Multi-year unit-cost analysis uses one standardized methodology across all eligible products: Annual Weighted Unit Cost (Total Eligible COGS ÷ Total Eligible Positive Quantity) across non-overlapping earliest and latest eligible calendar years capped at the analysis cutoff. Estimated cost impacts multiply observed unit-cost change by latest-year comparable units and are estimates, not realized accounting losses. Recorded COGS shifts do not independently prove supplier price inflation without invoice and pack-size verification.',
            'loss_making_sales' => array_slice($losses, 0, 10),
            'receipts' => $receiptComparison ? $this->receiptReport($receipts, $quarter, $scale) : null,
            'note' => 'Loss analysis counts recorded sales lines with known costs in the last three calendar months of the selection. Confirm consistent pack sizes and cost definitions before acting. Receipt counts represent orders.',
        ];
    }

    private function decimal(mixed $value, int $scale): BigDecimal
    {
        return BigDecimal::of(is_float($value) ? number_format($value, $scale, '.', '') : (string) $value);
    }

    private function emptyTotals(): array
    {
        $zero = BigDecimal::zero();

        return ['lines' => 0, 'costed' => 0, 'units' => $zero, 'gross' => $zero, 'net' => $zero, 'cost' => $zero, 'first' => null, 'last' => null];
    }

    private function add(array &$totals, string $date, BigDecimal $units, BigDecimal $gross, BigDecimal $net, ?BigDecimal $cost): void
    {
        $totals['lines']++;
        $totals['units'] = $totals['units']->plus($units);
        $totals['gross'] = $totals['gross']->plus($gross);
        $totals['net'] = $totals['net']->plus($net);
        $totals['first'] = min($date, $totals['first'] ?? $date);
        $totals['last'] = max($date, $totals['last'] ?? $date);
        if ($cost !== null) {
            $totals['costed']++;
            $totals['cost'] = $totals['cost']->plus($cost);
        }
    }

    private function profit(array $totals): ?BigDecimal
    {
        return $totals['lines'] > 0 && $totals['lines'] === $totals['costed']
            ? $totals['net']->minus($totals['cost']) : null;
    }

    private function margin(array $totals): ?string
    {
        $profit = $this->profit($totals);

        return $profit === null ? null : $this->percent($profit, $totals['net']);
    }

    private function percent(BigDecimal $numerator, BigDecimal $denominator): ?string
    {
        return $denominator->isPositive() ? (string) $numerator->multipliedBy(100)->dividedBy($denominator, 2, RoundingMode::HalfUp) : null;
    }

    private function average(BigDecimal $numerator, BigDecimal $denominator, int $scale): ?string
    {
        return $denominator->isPositive() ? (string) $numerator->dividedBy($denominator, $scale, RoundingMode::HalfUp) : null;
    }

    private function metrics(array $totals, int $scale): array
    {
        $profit = $this->profit($totals);

        return [
            'from' => $totals['first'], 'to' => $totals['last'], 'lines' => $totals['lines'],
            'units' => (string) $totals['units'], 'net_revenue' => (string) $totals['net']->toScale($scale),
            'product_cost' => $profit === null ? null : (string) $totals['cost']->toScale($scale),
            'discounts' => (string) $totals['gross']->minus($totals['net'])->toScale($scale),
            'gross_profit' => $profit === null ? null : (string) $profit->toScale($scale),
            'gross_margin_pct' => $this->margin($totals),
            'gross_profit_per_unit' => $profit === null ? null : $this->average($profit, $totals['units'], $scale),
            'list_price_weighted' => $this->average($totals['gross'], $totals['units'], $scale),
            'realized_price_weighted' => $this->average($totals['net'], $totals['units'], $scale),
            'unit_cost_weighted' => $profit === null ? null : $this->average($totals['cost'], $totals['units'], 4),
        ];
    }

    private function costChange(array $product, int $scale): ?array
    {
        $groups = $product['cost_groups'];
        if (count($groups) < 2) {
            return null;
        }

        uasort($groups, fn ($a, $b) => strcmp($a['first'], $b['first']));
        $before = $groups[array_key_first($groups)];
        $beforeCost = BigDecimal::of(array_key_first($groups));
        uasort($groups, fn ($a, $b) => strcmp($b['last'], $a['last']));
        $after = $groups[array_key_first($groups)];
        $afterCost = BigDecimal::of(array_key_first($groups));
        if ($before['last'] >= $after['first'] || $beforeCost->isEqualTo($afterCost)) {
            return null;
        }

        $change = $afterCost->minus($beforeCost);

        return [
            'name' => $product['name'], 'sku' => $product['sku'], 'product_revenue' => (string) $product['all']['net'],
            'earliest_unit_cost' => (string) $beforeCost, 'latest_unit_cost' => (string) $afterCost,
            'unit_cost_change' => (string) $change, 'unit_cost_change_pct' => $this->percent($change, $beforeCost),
            'weighted_unit_cost' => $this->metrics($product['all'], $scale)['unit_cost_weighted'],
            'before' => $this->metrics($before, $scale), 'after' => $this->metrics($after, $scale),
            'prior_period' => $this->metrics($product['baseline'], $scale),
            'recent_period' => $this->metrics($product['recent'], $scale),
            'higher_cost_at_observed_units' => (string) $change->multipliedBy($after['units'])->toScale($scale, RoundingMode::HalfUp),
        ];
    }

    private function historicalCostChange(array $product, int $scale): ?array
    {
        // Standardized primary methodology: compare earliest vs latest eligible calendar-year
        // quantity-weighted unit costs (Total Eligible COGS / Total Eligible Positive Quantity)
        // with >= 2 costed lines each and strictly non-overlapping dates.
        $years = array_filter(
            $product['by_year'] ?? [],
            static fn (array $y) => $y['lines'] >= 2 && $y['units']->isPositive() && $y['costed'] === $y['lines'],
        );
        if (count($years) < 2) {
            return null;
        }
        ksort($years);
        $firstYear = (string) array_key_first($years);
        $lastYear = (string) array_key_last($years);
        if ($firstYear === $lastYear) {
            return null;
        }
        $before = $years[$firstYear];
        $after = $years[$lastYear];
        if ($before['last'] >= $after['first']) {
            return null;
        }
        $beforeCost = $before['cost']->dividedBy($before['units'], 4, RoundingMode::HalfUp);
        $afterCost = $after['cost']->dividedBy($after['units'], 4, RoundingMode::HalfUp);
        if (! $beforeCost->isPositive() || $beforeCost->isEqualTo($afterCost)) {
            return null;
        }

        $change = $afterCost->minus($beforeCost);
        $beforeMetrics = $this->metrics($before, $scale);
        $afterMetrics = $this->metrics($after, $scale);
        $marginChangePp = $beforeMetrics['gross_margin_pct'] !== null && $afterMetrics['gross_margin_pct'] !== null
            ? (string) BigDecimal::of($afterMetrics['gross_margin_pct'])->minus($beforeMetrics['gross_margin_pct'])->toScale(2, RoundingMode::HalfUp)
            : null;
        $priceChange = $beforeMetrics['realized_price_weighted'] !== null && $afterMetrics['realized_price_weighted'] !== null
            ? (string) BigDecimal::of($afterMetrics['realized_price_weighted'])->minus($beforeMetrics['realized_price_weighted'])->toScale($scale, RoundingMode::HalfUp)
            : null;
        $estimatedImpact = (string) $change->multipliedBy($after['units'])->toScale($scale, RoundingMode::HalfUp);
        $comparableUnitsDisplay = (string) $after['units']->toScale(2, RoundingMode::HalfUp);

        // Optional separately labeled endpoint cost-regime reference when non-overlapping exact regimes exist.
        $endpointRegime = null;
        $groups = array_filter($product['cost_groups'] ?? [], static fn (array $g) => $g['lines'] >= 2 && $g['units']->isPositive());
        if (count($groups) >= 2) {
            uasort($groups, fn ($a, $b) => strcmp($a['first'], $b['first']));
            $firstKey = (string) array_key_first($groups);
            $candBefore = $groups[$firstKey];
            uasort($groups, fn ($a, $b) => strcmp($b['last'], $a['last']));
            $lastKey = (string) array_key_first($groups);
            $candAfter = $groups[$lastKey];
            if ($candBefore['last'] < $candAfter['first'] && ! BigDecimal::of($firstKey)->isEqualTo($lastKey)) {
                $rBefore = BigDecimal::of($firstKey)->toScale(4, RoundingMode::HalfUp);
                $rAfter = BigDecimal::of($lastKey)->toScale(4, RoundingMode::HalfUp);
                $rChange = $rAfter->minus($rBefore);
                $endpointRegime = [
                    'method' => 'exact_cost_regime',
                    'earliest_unit_cost' => (string) $rBefore,
                    'latest_unit_cost' => (string) $rAfter,
                    'unit_cost_change' => (string) $rChange->toScale(4, RoundingMode::HalfUp),
                    'unit_cost_change_pct' => $this->percent($rChange, $rBefore),
                    'before_from' => $candBefore['first'],
                    'before_to' => $candBefore['last'],
                    'after_from' => $candAfter['first'],
                    'after_to' => $candAfter['last'],
                ];
            }
        }

        return [
            'name' => $product['name'],
            'sku' => $product['sku'],
            'category' => $product['category'] ?? 'Uncategorized',
            'method' => 'weighted_annual_unit_cost',
            'method_label' => 'Annual weighted unit cost (Eligible COGS ÷ Eligible positive units)',
            'direction' => $change->isPositive() ? 'increase' : 'decrease',
            'comparable_period_before' => $firstYear,
            'comparable_period_after' => $lastYear,
            'comparable_units' => $comparableUnitsDisplay,
            'comparable_units_basis' => sprintf('Latest eligible calendar year (%s) positive units', $lastYear),
            'is_estimated_impact' => true,
            'product_revenue' => (string) $product['all']['net']->toScale($scale, RoundingMode::HalfUp),
            'earliest_unit_cost' => (string) $beforeCost->toScale(4, RoundingMode::HalfUp),
            'latest_unit_cost' => (string) $afterCost->toScale(4, RoundingMode::HalfUp),
            'unit_cost_change' => (string) $change->toScale(4, RoundingMode::HalfUp),
            'unit_cost_change_pct' => $this->percent($change, $beforeCost),
            'weighted_unit_cost' => $this->metrics($product['all'], $scale)['unit_cost_weighted'],
            'margin_change_pp' => $marginChangePp,
            'realized_price_change' => $priceChange,
            'before' => $beforeMetrics,
            'after' => $afterMetrics,
            'estimated_cost_impact' => $estimatedImpact,
            'higher_cost_at_observed_units' => $estimatedImpact,
            'impact_note' => sprintf(
                'Estimated cost impact (%s units in %s × %s/unit observed weighted cost change). Modeled estimate only, not a realized accounting loss.',
                $comparableUnitsDisplay,
                $lastYear,
                (string) $change->toScale(4, RoundingMode::HalfUp),
            ),
            'endpoint_regime' => $endpointRegime,
        ];
    }

    /**
     * Aggregate positive multi-year unit-cost pressure by product category for evidence-based materiality context.
     *
     * @param  list<array<string, mixed>>  $historicalChanges
     * @return list<array<string, mixed>>
     */
    private function historicalCostCategoryRollups(array $historicalChanges, int $scale): array
    {
        $byCategory = [];
        foreach ($historicalChanges as $row) {
            $impact = BigDecimal::of($row['estimated_cost_impact'] ?? '0');
            if (! $impact->isPositive()) {
                continue;
            }
            $category = (string) ($row['category'] ?? 'Uncategorized');
            $byCategory[$category] ??= [
                'category' => $category,
                'sku_count' => 0,
                'skus' => [],
                'estimated_cost_impact' => BigDecimal::zero(),
                'comparable_units' => BigDecimal::zero(),
                'product_revenue' => BigDecimal::zero(),
                'latest_year' => (string) ($row['comparable_period_after'] ?? ''),
            ];
            $byCategory[$category]['sku_count']++;
            $byCategory[$category]['skus'][] = [
                'name' => $row['name'],
                'sku' => $row['sku'],
                'estimated_cost_impact' => $row['estimated_cost_impact'],
                'unit_cost_change_pct' => $row['unit_cost_change_pct'],
            ];
            $byCategory[$category]['estimated_cost_impact'] = $byCategory[$category]['estimated_cost_impact']->plus($impact);
            $byCategory[$category]['comparable_units'] = $byCategory[$category]['comparable_units']->plus(BigDecimal::of($row['comparable_units'] ?? '0'));
            $byCategory[$category]['product_revenue'] = $byCategory[$category]['product_revenue']->plus(BigDecimal::of($row['product_revenue'] ?? '0'));
        }

        $rollups = [];
        foreach ($byCategory as $entry) {
            $rollups[] = [
                'category' => $entry['category'],
                'sku_count' => $entry['sku_count'],
                'skus' => $entry['skus'],
                'estimated_cost_impact' => (string) $entry['estimated_cost_impact']->toScale($scale, RoundingMode::HalfUp),
                'comparable_units' => (string) $entry['comparable_units']->toScale(2, RoundingMode::HalfUp),
                'product_revenue' => (string) $entry['product_revenue']->toScale($scale, RoundingMode::HalfUp),
                'latest_year' => $entry['latest_year'],
                'is_estimated_impact' => true,
            ];
        }
        usort($rollups, static fn (array $a, array $b) => BigDecimal::of($b['estimated_cost_impact'])->compareTo($a['estimated_cost_impact']));

        return array_slice($rollups, 0, 5);
    }

    private function receiptReport(array $receipts, array $quarter, int $scale): ?array
    {
        if ($receipts['prior'] === [] || $receipts['recent'] === []) {
            return null;
        }
        $prior = $this->basketMetrics($receipts['prior'], $scale, false);
        $recent = $this->basketMetrics($receipts['recent'], $scale, true);
        $previousRevenue = BigDecimal::of($prior['net_revenue']);
        $currentRevenue = BigDecimal::of($recent['net_revenue']);
        if (! $previousRevenue->isPositive() || $prior['net_revenue'] !== $quarter['previous_revenue'] || $recent['net_revenue'] !== $quarter['current_revenue']) {
            return null;
        }
        $total = $currentRevenue->minus($previousRevenue);
        $count = $previousRevenue->multipliedBy($recent['receipts'] - $prior['receipts'])->dividedBy($prior['receipts'], $scale, RoundingMode::HalfUp);
        $averageEffect = $currentRevenue->multipliedBy($prior['receipts'])->minus($previousRevenue->multipliedBy($recent['receipts']))->dividedBy($prior['receipts'], $scale, RoundingMode::HalfUp);
        $priorProfit = $prior['gross_profit'] === null ? null : BigDecimal::of($prior['gross_profit']);
        $recentProfit = $recent['gross_profit'] === null ? null : BigDecimal::of($recent['gross_profit']);

        return [
            'previous_period' => $quarter['previous_period'], 'current_period' => $quarter['current_period'], 'status' => $quarter['status'],
            'prior' => $prior, 'recent' => $recent,
            'revenue_change' => (string) $total, 'revenue_change_pct' => $quarter['growth_pct'],
            'gross_profit_change_pct' => $priorProfit === null || $recentProfit === null ? null : $this->percent($recentProfit->minus($priorProfit), $priorProfit),
            'receipt_count_effect' => (string) $count, 'average_receipt_effect' => (string) $averageEffect,
            'rounding_residual' => (string) $total->minus($count)->minus($averageEffect),
        ];
    }

    private function basketMetrics(array $receipts, int $scale, bool $includePairs): array
    {
        $totals = $this->emptyTotals();
        $distinctProducts = $singleProduct = 0;
        $pairs = [];
        foreach ($receipts as $receipt) {
            $basket = $receipt['totals'];
            foreach (['units', 'gross', 'net', 'cost'] as $field) {
                $totals[$field] = $totals[$field]->plus($basket[$field]);
            }
            $totals['lines'] += $basket['lines'];
            $totals['costed'] += $basket['costed'];
            $products = $receipt['skus'];
            $distinctProducts += count($products);
            $singleProduct += (int) (count($products) === 1);
            if ($includePairs && count($products) > 1) {
                ksort($products);
                $products = array_values($products);
                foreach ($products as $index => $first) {
                    foreach (array_slice($products, $index + 1) as $second) {
                        $key = json_encode([$first, $second], JSON_THROW_ON_ERROR);
                        $pairs[$key] ??= ['products' => [$first, $second], 'receipts' => 0];
                        $pairs[$key]['receipts']++;
                    }
                }
            }
        }

        $profit = $this->profit($totals);
        $count = count($receipts);
        $denominator = BigDecimal::of($count);
        usort($pairs, fn ($a, $b) => $b['receipts'] <=> $a['receipts']);

        return [
            'receipts' => $count,
            'net_revenue' => (string) $totals['net']->toScale($scale),
            'gross_profit' => $profit === null ? null : (string) $profit->toScale($scale),
            'average_receipt' => $this->average($totals['net'], $denominator, $scale),
            'average_gross_profit_per_receipt' => $profit === null ? null : $this->average($profit, $denominator, $scale),
            'average_units_per_receipt' => $this->average($totals['units'], $denominator, 2),
            'average_products_per_receipt' => $this->average(BigDecimal::of($distinctProducts), $denominator, 2),
            'single_product_receipts' => $singleProduct, 'multi_product_receipts' => $count - $singleProduct,
            'observed_pairs' => array_slice(array_values(array_filter($pairs, fn ($pair) => $pair['receipts'] >= 3)), 0, 5),
        ];
    }
}

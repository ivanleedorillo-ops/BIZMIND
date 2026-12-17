<?php

namespace App\Services\Analytics;

use App\Models\SalesSummary;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;

final class SummaryPerformance
{
    private array $groups = [];

    public function record(SalesSummary $row): void
    {
        $reported = $row->reported_financials ?? [];
        $firstMonth = $row->period_start === null ? null : substr($row->period_start, 0, 7);
        $lastMonth = $row->period_end === null ? null : substr($row->period_end, 0, 7);
        $month = $firstMonth === $lastMonth ? $firstMonth : null;
        $year = $firstMonth === null || substr((string) $lastMonth, 0, 4) !== substr($firstMonth, 0, 4) ? null : substr($firstMonth, 0, 4);
        $quarterNumber = intdiv((int) substr((string) $firstMonth, 5) - 1, 3);
        $quarter = $year === null || $quarterNumber !== intdiv((int) substr((string) $lastMonth, 5) - 1, 3)
            ? null : $year.'-Q'.($quarterNumber + 1);
        $groups = [
            'total' => 'All summary rows',
            'channel' => $row->sales_channel, 'category' => $row->category_label, 'product' => $row->product_label,
            'store' => $reported['store'] ?? null, 'region' => $reported['region'] ?? null,
            'month' => $month, 'quarter' => $quarter, 'year' => $year,
            'channel_year' => $year !== null && $row->sales_channel !== null ? $year.' · '.$row->sales_channel : null,
            'channel_month' => $month !== null && $row->sales_channel !== null ? $month.' · '.$row->sales_channel : null,
            'category_year' => $year !== null && $row->category_label !== null ? $year.' · '.$row->category_label : null,
        ];
        $amounts = [
            'net_revenue' => $row->net_revenue, 'gross_revenue' => $row->gross_revenue,
            'discounts' => $row->discount_amount, 'returns_refunds' => $row->returns_refunds,
            'cogs' => $row->total_cost, 'gross_profit' => $row->gross_profit, 'order_counts' => $row->reported_orders,
            'units' => $row->units_sold, 'shipping' => $reported['shipping'] ?? null,
            'marketing' => $reported['marketing'] ?? null, 'contribution_profit' => $reported['contribution_profit'] ?? null,
        ];
        foreach ($groups as $dimension => $label) {
            if ($label === null || $label === '') {
                continue;
            }
            $group = &$this->groups[$dimension][mb_strtolower(trim($label))];
            $group ??= ['label' => $label, 'rows' => 0, 'periods' => [], 'partial' => false, 'fields' => []];
            $group['rows']++;
            if ($firstMonth !== null && $lastMonth !== null) {
                for ($period = CarbonImmutable::parse($firstMonth.'-01', 'UTC'); $period->format('Y-m') <= $lastMonth; $period = $period->addMonth()) {
                    $group['periods'][$period->format('Y-m')] = true;
                }
            }
            $group['partial'] = $group['partial'] || $row->reporting_period_status === 'partial';
            foreach ($amounts as $key => $amount) {
                if ($amount === null) {
                    continue;
                }
                $field = &$group['fields'][$key];
                $field ??= ['value' => BigDecimal::zero(), 'count' => 0];
                $field['value'] = $field['value']->plus($amount);
                $field['count']++;
                unset($field);
            }
            unset($group);
        }
    }

    public function result(int $scale): ?array
    {
        if ($this->groups === []) {
            return null;
        }
        $output = [];
        $total = reset($this->groups['total'])['fields']['net_revenue']['value'];
        foreach ($this->groups as $dimension => $groups) {
            ksort($groups);
            foreach ($groups as $group) {
                $metrics = [];
                foreach (['net_revenue', 'gross_revenue', 'discounts', 'returns_refunds', 'cogs', 'gross_profit', 'order_counts', 'units', 'shipping', 'marketing', 'contribution_profit'] as $field) {
                    $value = $group['fields'][$field] ?? null;
                    $metrics[$field] = $value !== null && $value['count'] === $group['rows']
                        ? (string) $value['value']->toScale(match ($field) {
                            'order_counts' => 0, 'units' => 3, default => $scale
                        }, RoundingMode::HalfUp)
                        : null;
                }
                $metrics['gross_margin_pct'] = $this->percent($metrics['gross_profit'], $metrics['net_revenue']);
                $metrics['contribution_margin_pct'] = $this->percent($metrics['contribution_profit'], $metrics['net_revenue']);
                $metrics['discount_rate'] = $this->percent($metrics['discounts'], $metrics['gross_revenue']);
                $metrics['refund_rate'] = $this->percent($metrics['returns_refunds'], $metrics['gross_revenue']);
                $metrics['reported_order_value'] = $metrics['order_counts'] !== null && BigDecimal::of($metrics['order_counts'])->isPositive()
                    ? (string) BigDecimal::of($metrics['net_revenue'])->dividedBy($metrics['order_counts'], $scale, RoundingMode::HalfUp) : null;
                $metrics['revenue_share'] = $this->percent($metrics['net_revenue'], (string) $total);
                $output[$dimension][] = [
                    'label' => $group['label'], 'rows' => $group['rows'], 'months' => count($group['periods']),
                    'partial' => $group['partial'], ...$metrics,
                ];
            }
        }

        foreach (['month' => 1, 'quarter' => 3, 'year' => 12, 'channel_year' => 12, 'category_year' => 12, 'channel_month' => 1] as $dimension => $months) {
            $original = array_column($output[$dimension] ?? [], null, 'label');
            $yearTotals = array_column($output['year'] ?? [], 'net_revenue', 'label');
            $monthTotals = array_column($output['month'] ?? [], 'net_revenue', 'label');
            foreach ($output[$dimension] ?? [] as $index => $entry) {
                [$period, $label] = array_pad(explode(' · ', $entry['label'], 2), 2, null);
                $prior = match ($dimension) {
                    'month' => CarbonImmutable::parse($period.'-01', 'UTC')->subMonth()->format('Y-m'),
                    'channel_month' => CarbonImmutable::parse($period.'-01', 'UTC')->subYear()->format('Y-m'),
                    'quarter' => str_ends_with($period, 'Q1') ? ((int) substr($period, 0, 4) - 1).'-Q4' : substr($period, 0, 6).((int) substr($period, -1) - 1),
                    default => (string) ((int) $period - 1),
                };
                $previous = $original[$prior.($label === null ? '' : ' · '.$label)] ?? null;
                $growth = null;
                if ($previous !== null && ! $entry['partial'] && ! $previous['partial'] && $entry['months'] === $months && $previous['months'] === $months) {
                    $difference = BigDecimal::of($entry['net_revenue'])->minus($previous['net_revenue']);
                    $growth = $this->percent((string) $difference, $previous['net_revenue']);
                }
                $output[$dimension][$index]['recorded_growth_pct'] = $growth;
                if ($label !== null) {
                    $denominator = $dimension === 'channel_month' ? ($monthTotals[$period] ?? null) : ($yearTotals[$period] ?? null);
                    $output[$dimension][$index]['revenue_share'] = $this->percent($entry['net_revenue'], $denominator);
                }
            }
        }

        return $output;
    }

    private function percent(?string $numerator, ?string $denominator): ?string
    {
        return $numerator === null || $denominator === null || ! BigDecimal::of($denominator)->isPositive()
            ? null : (string) BigDecimal::of($numerator)->multipliedBy(100)->dividedBy($denominator, 2, RoundingMode::HalfUp);
    }
}

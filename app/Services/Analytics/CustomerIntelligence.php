<?php

namespace App\Services\Analytics;

use App\Models\Sale;
use App\Services\DataImport\CustomerFields;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

final class CustomerIntelligence
{
    private array $periods = [];

    private array $accounts = [];

    private array $annual = [];

    private array $dimensions = [];

    private array $purchases = [];

    private array $lastActivity = [];

    private array $purchaseYears = [];

    private array $seen = [];

    private array $channels = [];

    private array $channelProducts = [];

    private int $documentCount = 0;

    private int $identifiedCount = 0;

    public function __construct(private readonly int $scale) {}

    public function record(object $line, array $amounts): void
    {
        $date = $line->business_date;
        $year = (int) substr($date, 0, 4);
        $month = (int) substr($date, 5, 2);
        $account = $line->customer_key;
        $isSale = $line->document_kind === Sale::SALE;
        $newDocument = ! isset($this->seen[$line->transaction_id]);
        if ($newDocument) {
            $this->seen[$line->transaction_id] = true;
            $this->documentCount++;
            $this->identifiedCount += (int) ($account !== null);
            if ($account !== null && $isSale) {
                $this->purchases[$account] ??= ['first' => $date, 'last' => $date, 'count' => 0];
                $this->purchases[$account]['first'] = min($this->purchases[$account]['first'], $date);
                $this->purchases[$account]['last'] = max($this->purchases[$account]['last'], $date);
                $this->purchases[$account]['count']++;
                $this->purchaseYears[$year][$account] = true;
            }
        }
        foreach (['year' => (string) $year, 'quarter' => $year.'-Q'.(intdiv($month - 1, 3) + 1), 'month' => substr($date, 0, 7)] as $grain => $period) {
            $this->add($this->periods[$grain][$period], $line, $amounts, $newDocument && $isSale);
        }
        if ($account !== null) {
            $this->lastActivity[$account] = max($this->lastActivity[$account] ?? $date, $date);
            $this->add($this->accounts[$account], $line, $amounts, $newDocument && $isSale);
        }
        if ($line->sales_channel !== null) {
            $this->channels[$line->sales_channel] = true;
            $key = $line->sku.' · '.$line->product_name;
            $this->channelProducts[$line->sales_channel][$key] = ($this->channelProducts[$line->sales_channel][$key] ?? BigDecimal::zero())->plus($amounts['net']);
        }
        foreach ([
            'account' => $account === null ? null : CustomerFields::label($account),
            'segment' => $line->customer_segment,
            'channel' => $line->sales_channel, 'category' => $line->category_name,
            'region' => $line->region, 'product' => $line->sku,
        ] as $dimension => $label) {
            $this->add($this->annual[$dimension][$year][$label ?? 'Unassigned'], $line, $amounts, $newDocument && $isSale);
            if ($dimension !== 'account' && $label !== null) {
                $this->add($this->dimensions[$dimension][$label], $line, $amounts, $newDocument && $isSale);
            }
        }
    }

    public function describe(string $from, string $to, array $confirmed, array $imports, bool $mixedWithSummaries, string $today): array
    {
        $years = $this->periods['year'] ?? [];
        ksort($years);
        $annual = [];
        $completed = [];
        foreach ($years as $year => $totals) {
            $full = $from <= $year.'-01-01' && $to >= $year.'-12-31' && count($totals['months']) === 12
                && $year.'-12-31' < $today;
            $annual[] = ['period' => (string) $year, 'complete_span' => $full,
                'confirmed' => $full && $this->confirmedYear($year, $confirmed), ...$this->metrics($totals)];
            if ($full) {
                $completed[] = $year;
            }
        }
        $ranked = $this->accounts;
        uasort($ranked, static fn (array $a, array $b) => $b['net']->compareTo($a['net']));
        $populationNet = $this->sum($years, 'net');
        $shares = [];
        foreach ([1, 5, 10] as $size) {
            $shares[$size] = $ranked === [] || $mixedWithSummaries ? null : $this->percent($this->sum(array_slice($ranked, 0, $size), 'net'), $populationNet);
        }
        $accounts = array_map(fn (string $key) => $this->accountRow($key, $populationNet, $to, $years), array_slice(array_keys($ranked), 0, 50));
        $recentYears = array_slice($completed, -2);
        $comparison = null;
        if (! $mixedWithSummaries && count($recentYears) === 2 && $recentYears[1] === $recentYears[0] + 1) {
            $comparison = $this->compare($recentYears[0], $recentYears[1], $confirmed, $years, $populationNet, $to);
        }

        return [
            'availability' => $ranked === [] ? $this->unavailable($imports) : ($this->identifiedCount === $this->documentCount ? 'available' : 'partial'),
            'identifier_sources' => array_values(array_map(fn (array $import) => ['source' => $import['source'], 'state' => $import['customer_state']], $imports)),
            'observed_customers' => $ranked === [] ? null : count($ranked),
            'repeat_customers' => $ranked === [] ? null : count(array_filter($this->purchases, fn (array $p) => $p['count'] >= 2)),
            'identified_documents' => $this->identifiedCount, 'detailed_documents' => $this->documentCount,
            'concentration' => $shares, 'accounts' => $accounts,
            'years' => $annual, 'months' => $this->series('month'), 'quarters' => $this->series('quarter'),
            'dimensions' => array_map(function (string $dimension) use ($years) {
                $groups = $this->dimensions[$dimension];
                uasort($groups, static fn (array $a, array $b) => $b['net']->compareTo($a['net']));
                $rows = [];
                foreach (array_slice($groups, 0, 50, true) as $label => $totals) {
                    $rows[] = ['label' => (string) $label, ...$this->metrics($totals),
                        'annual_revenue' => $this->annualRevenue($dimension, (string) $label, $years)];
                }

                return $rows;
            }, array_combine(array_keys($this->dimensions), array_keys($this->dimensions))),
            'comparison' => $comparison, 'channels' => array_keys($this->channels),
            'channel_products' => array_map(static function (array $groups): array {
                uasort($groups, static fn (BigDecimal $a, BigDecimal $b) => $b->compareTo($a));

                return array_keys(array_slice(array_filter($groups, static fn (BigDecimal $value) => $value->isPositive()), 0, 3, true));
            }, $this->channelProducts),
            'scope' => ['from' => $from, 'to' => $to, 'detailed_only' => $mixedWithSummaries],
        ];
    }

    private function accountRow(string $key, BigDecimal $populationNet, string $to, array $years): array
    {
        $totals = $this->accounts[$key];
        $purchase = $this->purchases[$key] ?? null;
        $label = CustomerFields::label($key);

        return ['label' => $label, ...$this->metrics($totals),
            'revenue_share' => $this->percent($totals['net'], $populationNet),
            'first_purchase' => $purchase['first'] ?? null, 'last_purchase' => $purchase['last'] ?? null,
            'last_activity' => $this->lastActivity[$key],
            'days_since_purchase_at_scope_end' => $purchase === null ? null : SalesWindow::dayNumber($to) - SalesWindow::dayNumber($purchase['last']),
            'annual_revenue' => $this->annualRevenue('account', $label, $years),
        ];
    }

    private function annualRevenue(string $dimension, string $label, array $years): array
    {
        return array_map(function (int $year) use ($dimension, $label) {
            $totals = $this->annual[$dimension][$year][$label] ?? null;

            return ['period' => (string) $year, ...($totals === null ? ['net_revenue' => null] : $this->metrics($totals))];
        }, array_keys($years));
    }

    private function confirmedYear(int $year, array $confirmed): bool
    {
        for ($day = SalesWindow::dayNumber($year.'-01-01'), $end = SalesWindow::dayNumber($year.'-12-31'); $day <= $end; $day++) {
            if (! isset($confirmed[$day])) {
                return false;
            }
        }

        return true;
    }

    private function compare(int $prior, int $current, array $confirmed, array $annual, BigDecimal $populationNet, string $to): array
    {
        $change = $annual[$current]['net']->minus($annual[$prior]['net']);
        $drivers = [];
        foreach ($this->annual as $dimension => $series) {
            $before = $series[$prior] ?? [];
            $after = $series[$current] ?? [];
            $rows = [];
            foreach (array_unique([...array_keys($before), ...array_keys($after)]) as $label) {
                $p = $before[$label]['net'] ?? BigDecimal::zero();
                $c = $after[$label]['net'] ?? BigDecimal::zero();
                $rows[] = ['label' => (string) $label, 'prior' => (string) $p->toScale($this->scale), 'current' => (string) $c->toScale($this->scale),
                    'change' => (string) $c->minus($p)->toScale($this->scale), 'prior_share' => $this->percent($p, $annual[$prior]['net']),
                    'prior_observed' => isset($before[$label]), 'current_observed' => isset($after[$label]),
                    'current_after_shipping' => isset($after[$label]) ? $this->metrics($after[$label])['after_shipping'] : null];
            }
            $rank = static fn (array $a, array $b) => BigDecimal::of($a['change'])->compareTo($b['change']) ?: strnatcasecmp($a['label'], $b['label']);
            usort($rows, $rank);
            $negative = array_slice(array_values(array_filter($rows, fn (array $row) => BigDecimal::of($row['change'])->isNegative())), 0, 5);
            $positive = array_slice(array_values(array_filter(array_reverse($rows), fn (array $row) => BigDecimal::of($row['change'])->isPositive())), 0, 5);
            $other = $change;
            foreach ([...$negative, ...$positive] as $shown) {
                $other = $other->minus($shown['change']);
            }
            $drivers[$dimension] = ['declines' => $negative, 'gains' => $positive, 'other_change' => (string) $other->toScale($this->scale)];
        }
        $top = collect($drivers['account']['declines'] ?? [])->first(static fn (array $row) => $row['label'] !== 'Unassigned');
        if ($top !== null) {
            $accountKeys = array_keys($this->accounts);
            $keysByLabel = array_combine(array_map(CustomerFields::label(...), $accountKeys), $accountKeys);
            $top += $this->accountRow($keysByLabel[$top['label']], $populationNet, $to, $annual);
            $top['other_accounts_change'] = (string) $change->minus($top['change'])->toScale($this->scale);
            foreach (['prior' => $prior, 'current' => $current] as $period => $year) {
                $accountTotals = $this->annual['account'][$year][$top['label']] ?? null;
                $top[$period.'_profitability'] = $accountTotals === null ? null : [
                    ...$this->metrics($accountTotals), 'period' => (string) $year,
                    'revenue_share' => $this->percent($accountTotals['net'], $annual[$year]['net']),
                ];
            }
        }
        $previous = $annual[$prior];
        $latest = $annual[$current];
        $frequency = $previous['purchases'] > 0 && $latest['purchases'] > 0
            ? $previous['purchase_net']->multipliedBy($latest['purchases'] - $previous['purchases'])->dividedBy($previous['purchases'], $this->scale, RoundingMode::HalfUp) : null;
        $creditAdjustment = $latest['credit']->minus($previous['credit']);
        $confirmation = $this->confirmedYear($prior, $confirmed) && $this->confirmedYear($current, $confirmed);

        return ['from_year' => $prior, 'to_year' => $current, 'status' => $confirmation ? 'confirmed' : 'reported_closed_years',
            'change' => (string) $change->toScale($this->scale), 'change_pct' => $this->percent($change, $previous['net']),
            'drivers' => $drivers, 'largest_account_decline' => $top,
            'first_observed_buyers' => count(array_filter($this->purchases, fn (array $account) => substr($account['first'], 0, 4) === (string) $current)),
            'previously_observed_buyers' => count(array_filter(array_keys($this->purchaseYears[$current] ?? []), fn (string $key) => substr($this->purchases[$key]['first'], 0, 4) < (string) $current)),
            'purchase_frequency_effect' => $frequency === null ? null : (string) $frequency,
            'purchase_value_effect' => $frequency === null ? null : (string) $change->minus($creditAdjustment)->minus($frequency)->toScale($this->scale),
            'credit_effect' => (string) $creditAdjustment->toScale($this->scale),
        ];
    }

    private function add(?array &$bucket, object $line, array $amounts, bool $purchase): void
    {
        $bucket ??= [...array_fill_keys(['net', 'gross', 'discount', 'cogs', 'shipping', 'credit', 'purchase_net'], BigDecimal::zero()),
            'purchases' => 0, 'cost_complete' => true, 'shipping_complete' => true, 'months' => []];
        $bucket['months'][substr($line->business_date, 0, 7)] = true;
        foreach (['net', 'gross', 'discount'] as $key) {
            $bucket[$key] = $bucket[$key]->plus($amounts[$key]);
        }
        $bucket['cost_complete'] = $bucket['cost_complete'] && $amounts['cost'] !== null;
        $bucket['shipping_complete'] = $bucket['shipping_complete'] && $line->shipping !== null;
        $bucket['cogs'] = $bucket['cogs']->plus($amounts['cost'] ?? '0');
        $shipping = $line->shipping;
        if ($shipping !== null) {
            $bucket['shipping'] = $bucket['shipping']->plus(is_float($shipping) ? number_format($shipping, 4, '.', '') : (string) $shipping);
        }
        $bucket['purchases'] += (int) $purchase;
        $key = $line->document_kind === Sale::SALE ? 'purchase_net' : 'credit';
        $bucket[$key] = $bucket[$key]->plus($amounts['net']);
    }

    private function metrics(array $totals): array
    {
        $grossProfit = $totals['cost_complete'] ? $totals['net']->minus($totals['cogs']) : null;
        $afterShipping = $totals['shipping_complete'] ? $grossProfit?->minus($totals['shipping']) : null;
        $format = fn (?BigDecimal $amount) => $amount === null ? null : (string) $amount->toScale($this->scale, RoundingMode::HalfUp);

        return [
            'net_revenue' => $format($totals['net']), 'gross_revenue' => $format($totals['gross']), 'discounts' => $format($totals['discount']),
            'discount_rate' => $this->percent($totals['discount'], $totals['gross']),
            'credit_net' => $format($totals['credit']), 'cogs' => $totals['cost_complete'] ? $format($totals['cogs']) : null,
            'gross_profit' => $format($grossProfit), 'gross_margin' => $this->percent($grossProfit, $totals['net']),
            'shipping' => $totals['shipping_complete'] ? $format($totals['shipping']) : null,
            'after_shipping' => $format($afterShipping), 'after_shipping_margin' => $this->percent($afterShipping, $totals['net']),
            'purchases' => $totals['purchases'],
        ];
    }

    private function series(string $grain): array
    {
        $rows = $this->periods[$grain] ?? [];
        ksort($rows);
        $output = [];
        foreach ($rows as $period => $metrics) {
            $output[] = ['period' => (string) $period, ...$this->metrics($metrics)];
        }

        return $output;
    }

    private function unavailable(array $imports): string
    {
        $states = array_column($imports, 'customer_state');
        foreach (['present_unmapped', 'present_unprocessed', 'present_excluded', 'present_unsupported', 'mapped_without_observations'] as $state) {
            if (in_array($state, $states, true)) {
                return $state;
            }
        }

        return 'absent';
    }

    private function sum(array $totals, string $field): BigDecimal
    {
        return array_reduce($totals, fn (BigDecimal $sum, array $item) => $sum->plus($item[$field]), BigDecimal::zero());
    }

    private function percent(?BigDecimal $value, BigDecimal $base): ?string
    {
        return $value !== null && $base->isPositive() ? (string) $value->multipliedBy(100)->dividedBy($base, 2, RoundingMode::HalfUp) : null;
    }
}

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

    private array $creditDocs = [];

    private array $saleDocs = [];

    private array $creditDimDocs = [];

    private array $saleDimDocs = [];

    private array $creditDimTotals = [];

    private array $creditCategoryYear = [];

    public function __construct(private readonly int $scale) {}

    public function record(object $line, array $amounts): void
    {
        $date = $line->business_date;
        $year = (int) substr($date, 0, 4);
        $month = (int) substr($date, 5, 2);
        $account = $line->customer_key;
        $isSale = $line->document_kind === Sale::SALE;
        $isCredit = $line->document_kind === Sale::CREDIT_NOTE;
        $qty = BigDecimal::of(is_float($line->quantity ?? 0) ? number_format($line->quantity, 3, '.', '') : (string) ($line->quantity ?? '0'));
        $newDocument = ! isset($this->seen[$line->transaction_id]);
        if ($newDocument) {
            $this->seen[$line->transaction_id] = true;
            $this->documentCount++;
            $this->identifiedCount += (int) ($account !== null);
            if ($isSale) {
                $this->saleDocs[$line->transaction_id] = $year;
            } elseif ($isCredit) {
                $this->creditDocs[$line->transaction_id] = $year;
            }
            if ($account !== null && $isSale) {
                $this->purchases[$account] ??= ['first' => $date, 'last' => $date, 'count' => 0];
                $this->purchases[$account]['first'] = min($this->purchases[$account]['first'], $date);
                $this->purchases[$account]['last'] = max($this->purchases[$account]['last'], $date);
                $this->purchases[$account]['count']++;
                $this->purchaseYears[$year][$account] = true;
            }
        }
        $this->recordCreditDimension('all', 'All', $line->transaction_id, $isSale, $isCredit, $amounts['net'], $qty);
        $this->recordCreditDimension('year', (string) $year, $line->transaction_id, $isSale, $isCredit, $amounts['net'], $qty);
        foreach ([
            'category' => $line->category_name ?? 'Uncategorized',
            'product' => ($line->sku ?? '').($line->product_name ? ' · '.$line->product_name : ''),
            'channel' => $line->sales_channel,
            'region' => $line->region,
        ] as $dim => $dimLabel) {
            if ($dimLabel !== null && trim((string) $dimLabel) !== '') {
                $this->recordCreditDimension($dim, (string) $dimLabel, $line->transaction_id, $isSale, $isCredit, $amounts['net'], $qty);
            }
        }
        $catLabel = (string) ($line->category_name ?? 'Uncategorized');
        if ($isSale) {
            $this->creditCategoryYear[$catLabel][$year]['sales'][$line->transaction_id] = true;
        } elseif ($isCredit) {
            $this->creditCategoryYear[$catLabel][$year]['credits'][$line->transaction_id] = true;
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
            $pStart = $year.'-01-01';
            $pEnd = $year.'-12-31';
            $full = $from <= $pStart && $to >= $pEnd && count($totals['months']) === 12
                && $pEnd < $today;
            $spanComplete = $from <= $pStart && $to >= $pEnd;
            $isConfirmed = $spanComplete && $this->confirmedRange($pStart, $pEnd, $confirmed);
            $actualStart = max($from, $pStart);
            $actualEnd = min($to, $pEnd);
            $selectedDays = max(0, SalesWindow::dayNumber($actualEnd) - SalesWindow::dayNumber($actualStart) + 1);
            $calendarDays = SalesWindow::dayNumber($pEnd) - SalesWindow::dayNumber($pStart) + 1;
            $annual[] = [
                'period' => (string) $year,
                'actual_start' => $actualStart,
                'actual_end' => $actualEnd,
                'calendar_start' => $pStart,
                'calendar_end' => $pEnd,
                'selected_days' => $selectedDays,
                'calendar_days' => $calendarDays,
                'aggregation_level' => 'year',
                'period_completeness' => $spanComplete ? 'full_period' : 'partial_period',
                'coverage_status' => $isConfirmed ? 'confirmed' : 'provisional',
                'complete_span' => $full,
                'confirmed' => $full && $this->confirmedYear($year, $confirmed),
                ...$this->metrics($totals),
            ];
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
            'years' => $annual,
            'months' => $this->series('month', $from, $to, $confirmed),
            'quarters' => $this->series('quarter', $from, $to, $confirmed),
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
            'comparison' => $comparison,
            'shipping_risks' => $this->shippingRisks($populationNet, $from, $to, $comparison),
            'credit_intelligence' => $this->creditIntelligence($from, $to),
            'channels' => array_keys($this->channels),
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
            'from_period' => $prior.'-01-01 to '.$prior.'-12-31',
            'to_period' => $current.'-01-01 to '.$current.'-12-31',
            'change' => (string) $change->toScale($this->scale), 'change_pct' => $this->percent($change, $previous['net']),
            'drivers' => $drivers,
            'trajectories' => $this->dimensionTrajectories($prior, $current, $annual),
            'largest_account_decline' => $top,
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

    private function series(string $grain, string $from, string $to, array $confirmed): array
    {
        $rows = $this->periods[$grain] ?? [];
        ksort($rows);
        $output = [];
        foreach ($rows as $period => $metrics) {
            [$pStart, $pEnd] = $this->periodBounds($grain, (string) $period);
            $spanComplete = $from <= $pStart && $to >= $pEnd;
            $isConfirmed = $spanComplete && $this->confirmedRange($pStart, $pEnd, $confirmed);
            $actualStart = max($from, $pStart);
            $actualEnd = min($to, $pEnd);
            $selectedDays = max(0, SalesWindow::dayNumber($actualEnd) - SalesWindow::dayNumber($actualStart) + 1);
            $calendarDays = SalesWindow::dayNumber($pEnd) - SalesWindow::dayNumber($pStart) + 1;
            $output[] = [
                'period' => (string) $period,
                'actual_start' => $actualStart,
                'actual_end' => $actualEnd,
                'calendar_start' => $pStart,
                'calendar_end' => $pEnd,
                'selected_days' => $selectedDays,
                'calendar_days' => $calendarDays,
                'aggregation_level' => $grain,
                'period_completeness' => $spanComplete ? 'full_period' : 'partial_period',
                'coverage_status' => $isConfirmed ? 'confirmed' : 'provisional',
                'complete_span' => $spanComplete,
                ...$this->metrics($metrics),
            ];
        }

        return $output;
    }

    /** @return array{0: string, 1: string} */
    private function periodBounds(string $grain, string $period): array
    {
        if ($grain === 'month' && preg_match('/^(\d{4})-(\d{2})$/', $period, $m) === 1) {
            $days = cal_days_in_month(CAL_GREGORIAN, (int) $m[2], (int) $m[1]);

            return [$period.'-01', sprintf('%s-%02d', $period, $days)];
        }
        if ($grain === 'quarter' && preg_match('/^(\d{4})-Q([1-4])$/', $period, $m) === 1) {
            $y = (int) $m[1];
            $q = (int) $m[2];
            $startMonth = (($q - 1) * 3) + 1;
            $endMonth = $startMonth + 2;
            $endDays = cal_days_in_month(CAL_GREGORIAN, $endMonth, $y);

            return [sprintf('%04d-%02d-01', $y, $startMonth), sprintf('%04d-%02d-%02d', $y, $endMonth, $endDays)];
        }

        return [$period.'-01-01', $period.'-12-31'];
    }

    private function confirmedRange(string $start, string $end, array $confirmed): bool
    {
        for ($day = SalesWindow::dayNumber($start), $last = SalesWindow::dayNumber($end); $day <= $last; $day++) {
            if (! isset($confirmed[$day])) {
                return false;
            }
        }

        return true;
    }

    private function recordCreditDimension(
        string $dimension,
        string $label,
        int|string $transactionId,
        bool $isSale,
        bool $isCredit,
        BigDecimal $net,
        BigDecimal $quantity,
    ): void {
        if ($isSale) {
            $this->saleDimDocs[$dimension][$label][$transactionId] = true;
        } elseif ($isCredit) {
            $this->creditDimDocs[$dimension][$label][$transactionId] = true;
        }
        $bucket = &$this->creditDimTotals[$dimension][$label];
        $bucket ??= [
            'sale_net' => BigDecimal::zero(),
            'credit_net' => BigDecimal::zero(),
            'sale_units' => BigDecimal::zero(),
            'credit_units' => BigDecimal::zero(),
        ];
        if ($isSale) {
            $bucket['sale_net'] = $bucket['sale_net']->plus($net);
            if ($quantity->isPositive()) {
                $bucket['sale_units'] = $bucket['sale_units']->plus($quantity);
            }
        } elseif ($isCredit) {
            $bucket['credit_net'] = $bucket['credit_net']->plus($net);
            $bucket['credit_units'] = $bucket['credit_units']->plus($quantity->abs());
        }
        unset($bucket);
    }

    private function dimensionTrajectories(int $prior, int $current, array $annual): array
    {
        $trajectories = [];
        foreach (['channel', 'category', 'region'] as $dimension) {
            $before = $this->annual[$dimension][$prior] ?? [];
            $after = $this->annual[$dimension][$current] ?? [];
            $rows = [];
            foreach (array_unique([...array_keys($before), ...array_keys($after)]) as $label) {
                if ($label === 'Unassigned') {
                    continue;
                }
                $pTotals = $before[$label] ?? null;
                $cTotals = $after[$label] ?? null;
                $pNet = $pTotals['net'] ?? BigDecimal::zero();
                $cNet = $cTotals['net'] ?? BigDecimal::zero();
                $diff = $cNet->minus($pNet);
                $pMetrics = $pTotals === null ? null : $this->metrics($pTotals);
                $cMetrics = $cTotals === null ? null : $this->metrics($cTotals);
                $growthPct = $pNet->isPositive() ? $this->percent($diff, $pNet) : null;
                $growthStatus = match (true) {
                    $pNet->isZero() && $cNet->isPositive() => 'newly_observed',
                    ! $pNet->isPositive() => 'unavailable',
                    default => 'comparable',
                };
                $pShare = $this->percent($pNet, $annual[$prior]['net']);
                $cShare = $this->percent($cNet, $annual[$current]['net']);
                $mixShift = $pShare !== null && $cShare !== null
                    ? (string) BigDecimal::of($cShare)->minus($pShare)->toScale(2, RoundingMode::HalfUp) : null;
                $marginChange = ($pMetrics['gross_margin'] ?? null) !== null && ($cMetrics['gross_margin'] ?? null) !== null
                    ? (string) BigDecimal::of($cMetrics['gross_margin'])->minus($pMetrics['gross_margin'])->toScale(2, RoundingMode::HalfUp) : null;
                $shippingRate = ($cTotals !== null && $cTotals['shipping_complete'] && $cNet->isPositive())
                    ? $this->percent($cTotals['shipping'], $cNet) : null;

                $gmUnavailableReason = match (true) {
                    ($cMetrics['gross_margin'] ?? null) !== null => null,
                    $cTotals === null || ! $cNet->isPositive() => 'No positive net revenue in period',
                    ! $cTotals['cost_complete'] => 'Incomplete product unit costs',
                    default => 'Unavailable',
                };
                $afterShipUnavailableReason = match (true) {
                    ($cMetrics['after_shipping_margin'] ?? null) !== null => null,
                    $cTotals === null || ! $cNet->isPositive() => 'No positive net revenue in period',
                    ! $cTotals['cost_complete'] => 'Incomplete product unit costs',
                    ! $cTotals['shipping_complete'] => 'Incomplete mapped shipping records',
                    default => 'Unavailable',
                };

                $rows[] = [
                    'label' => (string) $label,
                    'from_year' => (string) $prior,
                    'to_year' => (string) $current,
                    'prior_revenue' => (string) $pNet->toScale($this->scale, RoundingMode::HalfUp),
                    'current_revenue' => (string) $cNet->toScale($this->scale, RoundingMode::HalfUp),
                    'change' => (string) $diff->toScale($this->scale, RoundingMode::HalfUp),
                    'growth_pct' => $growthPct,
                    'growth_status' => $growthStatus,
                    'prior_share_pct' => $pShare,
                    'current_share_pct' => $cShare,
                    'mix_shift_pp' => $mixShift,
                    'current_gross_profit' => $cMetrics['gross_profit'] ?? null,
                    'current_gross_margin_pct' => $cMetrics['gross_margin'] ?? null,
                    'prior_gross_margin_pct' => $pMetrics['gross_margin'] ?? null,
                    'gross_margin_unavailable_reason' => $gmUnavailableReason,
                    'margin_change_pp' => $marginChange,
                    'current_shipping' => $cMetrics['shipping'] ?? null,
                    'shipping_rate_pct' => $shippingRate,
                    'current_after_shipping' => $cMetrics['after_shipping'] ?? null,
                    'current_after_shipping_margin_pct' => $cMetrics['after_shipping_margin'] ?? null,
                    'after_shipping_margin_unavailable_reason' => $afterShipUnavailableReason,
                ];
            }
            usort($rows, static fn (array $a, array $b) => BigDecimal::of($b['change'])->abs()->compareTo(BigDecimal::of($a['change'])->abs()));
            $trajectories[$dimension] = $rows;
        }

        return $trajectories;
    }

    private function shippingRisks(BigDecimal $populationNet, string $from, string $to, ?array $comparison): array
    {
        $byDimension = [];
        $hotspots = [];
        $priorYear = $comparison['from_year'] ?? null;
        $currentYear = $comparison['to_year'] ?? null;

        foreach (['region', 'channel'] as $dimension) {
            $groups = $this->dimensions[$dimension] ?? [];
            $rows = [];
            foreach ($groups as $label => $totals) {
                if (! $totals['shipping_complete'] || ! $totals['net']->isPositive()) {
                    continue;
                }
                $metrics = $this->metrics($totals);
                $shipRate = $this->percent($totals['shipping'], $totals['net']);
                $revShare = $this->percent($totals['net'], $populationNet);
                $priorRate = null;
                $rateChange = null;
                if ($priorYear !== null && $currentYear !== null && isset($this->annual[$dimension][$priorYear][$label])) {
                    $pTotals = $this->annual[$dimension][$priorYear][$label];
                    if ($pTotals['shipping_complete'] && $pTotals['net']->isPositive()) {
                        $priorRate = $this->percent($pTotals['shipping'], $pTotals['net']);
                        if ($priorRate !== null && $shipRate !== null) {
                            $rateChange = (string) BigDecimal::of($shipRate)->minus($priorRate)->toScale(2, RoundingMode::HalfUp);
                        }
                    }
                }
                $isHotspot = $shipRate !== null && (float) $shipRate >= 8.0 && $revShare !== null && (float) $revShare >= 5.0;
                $row = [
                    'dimension' => $dimension,
                    'label' => (string) $label,
                    'net_revenue' => $metrics['net_revenue'],
                    'shipping' => $metrics['shipping'],
                    'shipping_rate_pct' => $shipRate,
                    'gross_profit' => $metrics['gross_profit'],
                    'after_shipping' => $metrics['after_shipping'],
                    'after_shipping_margin_pct' => $metrics['after_shipping_margin'],
                    'revenue_share_pct' => $revShare,
                    'prior_shipping_rate_pct' => $priorRate,
                    'shipping_rate_change_pp' => $rateChange,
                    'high_cost_flag' => $isHotspot,
                ];
                $rows[] = $row;
                if ($isHotspot) {
                    $hotspots[] = $row;
                }
            }
            usort($rows, static fn (array $a, array $b) => BigDecimal::of($b['shipping'] ?? '0')->compareTo(BigDecimal::of($a['shipping'] ?? '0')));
            $byDimension[$dimension] = $rows;
        }
        usort($hotspots, static fn (array $a, array $b) => BigDecimal::of($b['shipping'] ?? '0')->compareTo(BigDecimal::of($a['shipping'] ?? '0')));

        return [
            'supported' => ($byDimension['region'] !== [] || $byDimension['channel'] !== []),
            'scope' => ['from' => $from, 'to' => $to],
            'by_region' => $byDimension['region'],
            'by_channel' => $byDimension['channel'],
            'hotspots' => array_slice($hotspots, 0, 6),
            'note' => 'Shipping ratios measure mapped shipping expense divided by net revenue. Carrier contracts, parcel counts, route efficiency, and delivery times are not included in sales exports and should be collected before changing logistics.',
        ];
    }

    private function creditIntelligence(string $from, string $to): array
    {
        $totalCredits = count($this->creditDocs);
        $totalSales = count($this->saleDocs);
        $all = $this->creditDimTotals['all']['All'] ?? null;

        $buildRows = function (string $dimension) {
            $labels = array_unique([
                ...array_keys($this->saleDimDocs[$dimension] ?? []),
                ...array_keys($this->creditDimDocs[$dimension] ?? []),
            ]);
            $rows = [];
            foreach ($labels as $label) {
                $cCount = count($this->creditDimDocs[$dimension][$label] ?? []);
                $sCount = count($this->saleDimDocs[$dimension][$label] ?? []);
                $t = $this->creditDimTotals[$dimension][$label] ?? null;
                if ($t === null || ($cCount === 0 && $dimension !== 'year')) {
                    continue;
                }
                $absCredit = $t['credit_net']->abs();
                $rows[] = [
                    'label' => (string) $label,
                    'credit_notes' => $cCount,
                    'completed_purchases' => $sCount,
                    'credit_doc_ratio_pct' => $sCount > 0 ? $this->percent(BigDecimal::of($cCount), BigDecimal::of($sCount)) : null,
                    'signed_credit_net' => (string) $t['credit_net']->toScale($this->scale, RoundingMode::HalfUp),
                    'abs_credit_net' => (string) $absCredit->toScale($this->scale, RoundingMode::HalfUp),
                    'completed_sales_net' => (string) $t['sale_net']->toScale($this->scale, RoundingMode::HalfUp),
                    'credit_value_ratio_pct' => $t['sale_net']->isPositive() ? $this->percent($absCredit, $t['sale_net']) : null,
                    'returned_units' => (string) $t['credit_units']->toScale(3, RoundingMode::HalfUp),
                    'sold_units' => (string) $t['sale_units']->toScale(3, RoundingMode::HalfUp),
                    'credit_unit_ratio_pct' => $t['sale_units']->isPositive() ? $this->percent($t['credit_units'], $t['sale_units']) : null,
                ];
            }
            if ($dimension === 'year') {
                usort($rows, static fn (array $a, array $b) => strcmp($a['label'], $b['label']));
            } else {
                usort($rows, static fn (array $a, array $b) => (float) ($b['credit_doc_ratio_pct'] ?? 0) <=> (float) ($a['credit_doc_ratio_pct'] ?? 0) ?: $b['credit_notes'] <=> $a['credit_notes']);
            }

            return $rows;
        };

        $byCategory = $buildRows('category');
        // Annotate each category with its peak credit-ratio year when multi-year data exists
        foreach ($byCategory as $idx => $catRow) {
            $years = $this->creditCategoryYear[$catRow['label']] ?? [];
            $peak = null;
            $latest = null;
            ksort($years);
            foreach ($years as $yr => $counts) {
                $yc = count($counts['credits'] ?? []);
                $ys = count($counts['sales'] ?? []);
                if ($yc === 0 || $ys === 0) {
                    continue;
                }
                $yrRatio = $this->percent(BigDecimal::of($yc), BigDecimal::of($ys));
                $entry = ['year' => (string) $yr, 'credit_notes' => $yc, 'completed_purchases' => $ys, 'credit_doc_ratio_pct' => $yrRatio];
                if ($peak === null || (float) $yrRatio > (float) $peak['credit_doc_ratio_pct']) {
                    $peak = $entry;
                }
                $latest = $entry;
            }
            $byCategory[$idx]['peak_year'] = $peak;
            $byCategory[$idx]['latest_year'] = $latest;
        }

        $topExposure = null;
        foreach ($byCategory as $catRow) {
            if ($catRow['credit_notes'] >= 3 && (float) ($catRow['credit_doc_ratio_pct'] ?? 0) >= 2.0) {
                $topExposure = $catRow;
                break;
            }
        }

        return [
            'supported' => $totalCredits > 0,
            'scope' => ['from' => $from, 'to' => $to],
            'denominators' => [
                'doc_ratio' => 'Credit-note documents ÷ completed purchase documents',
                'value_ratio' => 'Absolute signed net credit value ÷ completed sales net revenue',
                'unit_ratio' => 'Returned units ÷ completed sold units',
            ],
            'totals' => [
                'credit_notes' => $totalCredits,
                'completed_purchases' => $totalSales,
                'credit_doc_ratio_pct' => $totalSales > 0 ? $this->percent(BigDecimal::of($totalCredits), BigDecimal::of($totalSales)) : null,
                'signed_credit_net' => $all === null ? '0.00' : (string) $all['credit_net']->toScale($this->scale, RoundingMode::HalfUp),
                'abs_credit_net' => $all === null ? '0.00' : (string) $all['credit_net']->abs()->toScale($this->scale, RoundingMode::HalfUp),
                'completed_sales_net' => $all === null ? '0.00' : (string) $all['sale_net']->toScale($this->scale, RoundingMode::HalfUp),
                'credit_value_ratio_pct' => $all !== null && $all['sale_net']->isPositive() ? $this->percent($all['credit_net']->abs(), $all['sale_net']) : null,
                'returned_units' => $all === null ? '0.000' : (string) $all['credit_units']->toScale(3, RoundingMode::HalfUp),
                'sold_units' => $all === null ? '0.000' : (string) $all['sale_units']->toScale(3, RoundingMode::HalfUp),
                'credit_unit_ratio_pct' => $all !== null && $all['sale_units']->isPositive() ? $this->percent($all['credit_units'], $all['sale_units']) : null,
            ],
            'by_category' => array_slice($byCategory, 0, 10),
            'by_product' => array_slice($buildRows('product'), 0, 10),
            'by_channel' => array_slice($buildRows('channel'), 0, 10),
            'by_region' => array_slice($buildRows('region'), 0, 10),
            'by_year' => $buildRows('year'),
            'top_exposure' => $topExposure,
            'note' => 'Credit-note ratios compare credit-note documents to completed purchase documents and absolute credit value to completed sales revenue. Multiple credit notes do not establish unique returned orders, and source records do not establish spoilage, damage, or customer dissatisfaction without separate operational investigation.',
        ];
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

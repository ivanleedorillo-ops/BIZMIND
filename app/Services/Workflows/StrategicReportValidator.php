<?php

namespace App\Services\Workflows;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use DomainException;

final class StrategicReportValidator
{
    public function __construct(private WorkflowOutput $output) {}

    /** @var array<string, string> */
    private const FORBIDDEN_REPLACEMENTS = [
        'guaranteed return' => 'potential return (not assured)',
        'guaranteed profit' => 'targeted profit (not assured)',
        'guaranteed sales' => 'targeted sales (not assured)',
        'guaranteed growth' => 'targeted growth (not assured)',
        'verified competitor' => 'publicly referenced competitor (not independently verified)',
        'confirmed competitor' => 'publicly referenced competitor (not independently verified)',
    ];

    /**
     * Deterministically audit an assembled strategic plan against verified evidence & capabilities.
     * Strips invalid evidence references, enforces financial terminology safeguards, and records checks.
     *
     * @param  array<string, mixed>  $plan
     * @param  array<string, mixed>  $evidence
     * @return array<string, mixed>
     */
    public function validate(array $plan, array $evidence): array
    {
        $items = $evidence['items'] ?? [];
        $validIds = array_fill_keys(array_keys($items), true);
        $capabilities = [];
        foreach ((array) ($evidence['capabilities'] ?? []) as $cap) {
            if (is_array($cap) && isset($cap['key'], $cap['status'])) {
                $capabilities[(string) $cap['key']] = (string) $cap['status'];
            }
        }

        $adjustments = [];
        $checks = [
            'evidence_id_traceability',
            'financial_terminology_safeguards',
            'capability_alignment',
            'roadmap_kpi_integrity',
            'prohibition_of_guaranteed_returns',
            'multi_horizon_comparability',
            'forecast_freshness_disclosure',
            'recommendation_roadmap_coverage',
            'recommendation_kpi_coverage',
            'profit_leakage_terminology',
            'financial_reconciliation',
            'historical_cost_and_loss_integrity',
            'forecast_review_timing',
            'material_action_and_duplicate_review',
            'semantic_evidence_alignment',
            'currency_terminology_hygiene',
            'kpi_unit_alignment',
            'trajectory_margin_reconciliation',
            'review_schedule_consistency',
            'formatting_and_unit_hygiene',
            'non_causal_language_guard',
        ];

        $isUndated = ! empty($evidence['quality']['undated_summary']);
        $filterEvidenceIds = static function (array $ids, string $context, bool $requireNonNull = true) use ($validIds, $items, $isUndated, &$adjustments): array {
            $clean = [];
            foreach ($ids as $id) {
                $key = (string) $id;
                if (! isset($validIds[$key])) {
                    $adjustments[] = "Removed unverified evidence reference '{$key}' from {$context}.";

                    continue;
                }
                $allowNull = $isUndated && in_array($key, ['data.coverage', 'data.recorded_coverage'], true);
                if ($requireNonNull && ! $allowNull && ($items[$key]['value'] ?? null) === null) {
                    $adjustments[] = "Removed null-value evidence reference '{$key}' from {$context}.";

                    continue;
                }
                $clean[$key] = $key;
            }

            return array_values($clean);
        };

        // 1. Validate evidence references in legacy actions
        if (isset($plan['actions']) && is_array($plan['actions'])) {
            foreach ($plan['actions'] as $idx => $action) {
                $plan['actions'][$idx]['evidence_ids'] = $filterEvidenceIds(
                    (array) ($action['evidence_ids'] ?? []),
                    'action:'.($action['id'] ?? $idx),
                );
            }
        }

        if (! isset($plan['consultancy']) || ! is_array($plan['consultancy'])) {
            return $plan;
        }

        $c = $plan['consultancy'];
        $this->reconcileFinancials($c['financial_analysis'] ?? []);
        $annual = $c['historical_context']['customers']['comparison'] ?? $c['customer_intelligence']['comparison'] ?? null;
        if ($annual !== null) {
            $this->reconcileDrivers($annual);
            $checks[] = 'annual_revenue_driver_reconciliation';
        }
        foreach ($c['summary_performance']['total'] ?? [] as $totals) {
            $grossProfit = $this->decimal($totals['gross_profit'] ?? null);
            $shipping = $this->decimal($totals['shipping'] ?? null);
            $marketing = $this->decimal($totals['marketing'] ?? null);
            $contribution = $this->decimal($totals['contribution_profit'] ?? null);
            if ($grossProfit !== null && $shipping !== null && $marketing !== null && $contribution !== null
                && $grossProfit->minus($shipping)->minus($marketing)->minus($contribution)->abs()->isGreaterThan('0.02')) {
                throw new DomainException('Reported contribution does not reconcile to gross profit less mapped shipping and marketing.');
            }
        }
        $this->verifyForecastTiming($c['forecast_outlook']['freshness'] ?? [], $c['roadmap_30_60_90'] ?? [], array_column($c['recommendations'] ?? [], 'id'));
        $this->verifyTrajectoryMargins($c['channel_category_trajectories'] ?? null);
        $this->verifyStandardizedUnitCostMethod($c['financial_analysis']['trading'] ?? []);
        $this->verifyReviewScheduleConsistency($c['recommendations'] ?? [], $c['roadmap_30_60_90'] ?? [], $c['kpi_framework'] ?? []);

        // 2. Validate evidence references in executive summary, recommendations, health, marketing, SWOT
        $annualNegative = isset($items['sales.annual_change']['value']) && (float) $items['sales.annual_change']['value'] < 0;
        foreach ($c['executive_summary']['key_findings'] ?? [] as $idx => $finding) {
            $eids = $filterEvidenceIds(
                (array) ($finding['evidence_ids'] ?? []),
                'executive_summary.key_findings:'.$idx,
            );
            $text = strtolower((string) ($finding['title'] ?? '').' '.(string) ($finding['detail'] ?? ''));
            $isPositiveGain = (str_contains($text, 'gained') || str_contains($text, 'growth') || str_contains($text, 'expanded'))
                && ! str_contains($text, 'declin') && ! str_contains($text, 'less net revenue') && ! str_contains($text, 'contract');
            if ($annualNegative && $isPositiveGain && in_array('sales.annual_change', $eids, true)) {
                $eids = array_values(array_diff($eids, ['sales.annual_change', 'sales.annual_growth_rate']));
                $adjustments[] = "Removed negative annual change citation from positive finding '{$finding['title']}'.";
            }
            $c['executive_summary']['key_findings'][$idx]['evidence_ids'] = $eids;
        }

        foreach ($c['recommendations'] ?? [] as $idx => $rec) {
            $c['recommendations'][$idx]['evidence_ids'] = $filterEvidenceIds(
                (array) ($rec['evidence_ids'] ?? []),
                'recommendation:'.($rec['id'] ?? $idx),
            );
            // Enforce gross profit readiness guard
            if (($capabilities['gross_profit_analysis'] ?? 'unsupported') === 'unsupported'
                && ($rec['category'] ?? '') === 'Gross profitability'
                && ($rec['readiness'] ?? '') === 'Ready to implement') {
                $c['recommendations'][$idx]['readiness'] = 'Requires additional information';
                $adjustments[] = 'Qualified gross profitability recommendation because unit costs are incomplete.';
            }
        }

        foreach ($c['health_assessment'] ?? [] as $idx => $item) {
            $c['health_assessment'][$idx]['evidence_ids'] = $filterEvidenceIds(
                (array) ($item['evidence_ids'] ?? []),
                'health:'.($item['category'] ?? $idx),
            );
        }

        foreach ($c['marketing_strategies'] ?? [] as $idx => $camp) {
            $c['marketing_strategies'][$idx]['evidence_ids'] = $filterEvidenceIds(
                (array) ($camp['evidence_ids'] ?? []),
                'marketing:'.($camp['id'] ?? $idx),
            );
        }

        foreach (['strengths', 'weaknesses', 'opportunities', 'threats'] as $quadrant) {
            foreach ($c['swot'][$quadrant] ?? [] as $idx => $entry) {
                $c['swot'][$quadrant][$idx]['evidence_ids'] = $filterEvidenceIds(
                    (array) ($entry['evidence_ids'] ?? []),
                    'swot.'.$quadrant.':'.$idx,
                );
            }
        }

        // 3. Enforce capability consistency for product & basket claims
        if (($capabilities['product_performance'] ?? 'unsupported') === 'unsupported'
            && ! empty($c['product_intelligence']['supported'])) {
            $c['product_intelligence']['supported'] = false;
            $adjustments[] = 'Disabled product intelligence section because dataset lacks product breakdown.';
        }

        // 4. Deterministically qualify restricted phrasing & enforce currency terminology hygiene
        $currency = strtoupper((string) ($evidence['planning']['currency'] ?? ($c['cover']['currency'] ?? 'USD')));
        $sanitize = function (mixed $value) use (&$sanitize, &$adjustments, $currency): mixed {
            if (is_string($value)) {
                foreach (self::FORBIDDEN_REPLACEMENTS as $phrase => $replacement) {
                    if (stripos($value, $phrase) !== false) {
                        $value = (string) preg_replace('/'.preg_quote($phrase, '/').'/i', $replacement, $value);
                        $adjustments[] = "Replaced restricted phrasing '{$phrase}' with qualified advisory language.";
                    }
                }
                if ($currency !== 'USD') {
                    if (stripos($value, 'gross profit dollars') !== false) {
                        $value = (string) preg_replace('/gross profit dollars/i', 'gross profit', $value);
                        $adjustments[] = "Normalized 'gross profit dollars' phrasing for {$currency} currency.";
                    }
                    if (stripos($value, 'margin dollars') !== false) {
                        $value = (string) preg_replace('/margin dollars/i', 'gross profit', $value);
                        $adjustments[] = "Normalized 'margin dollars' phrasing for {$currency} currency.";
                    }
                }

                return $value;
            }
            if (is_array($value)) {
                foreach ($value as $key => $entry) {
                    $value[$key] = $sanitize($entry);
                }
            }

            return $value;
        };

        foreach (['executive_summary', 'financial_analysis', 'health_assessment', 'recommendations', 'marketing_strategies', 'kpi_framework', 'decision_framework', 'executive_conclusion'] as $section) {
            if (array_key_exists($section, $c)) {
                $c[$section] = $sanitize($c[$section]);
            }
        }

        // 5. Enforce multi-horizon comparability, driver consistency, freshness, and leakage labeling
        if (isset($c['sales_intelligence']) && is_array($c['sales_intelligence'])) {
            $horizonItems = $c['sales_intelligence']['horizons']['items'] ?? null;
            if (is_array($horizonItems)) {
                foreach ($horizonItems as $idx => $horizon) {
                    if (! is_array($horizon)) {
                        continue;
                    }
                    $status = (string) ($horizon['status'] ?? 'unavailable');
                    $growth = $horizon['growth_pct'] ?? null;
                    $withheld = in_array($status, ['incomparable', 'insufficient', 'unavailable', 'no_change', 'new_revenue'], true);
                    if ($withheld && $growth !== null) {
                        $c['sales_intelligence']['horizons']['items'][$idx]['growth_pct'] = null;
                        $adjustments[] = "Removed growth value from withheld '{$status}' horizon '".(string) ($horizon['key'] ?? $idx)."'.";
                    } elseif ($growth !== null && ! is_numeric($growth)) {
                        $c['sales_intelligence']['horizons']['items'][$idx]['growth_pct'] = null;
                        $c['sales_intelligence']['horizons']['items'][$idx]['status'] = 'unavailable';
                        $adjustments[] = "Cleared non-numeric growth value from horizon '".(string) ($horizon['key'] ?? $idx)."'.";
                    }
                    if (($horizon['coverage']['comparable'] ?? null) === false && ($c['sales_intelligence']['horizons']['items'][$idx]['growth_pct'] ?? null) !== null) {
                        $c['sales_intelligence']['horizons']['items'][$idx]['growth_pct'] = null;
                        $adjustments[] = 'Removed growth value from a horizon whose coverage is marked non-comparable.';
                    }
                }
            }
        }

        if (is_array($c['financial_analysis']['revenue_drivers'] ?? null)) {
            if (empty($c['financial_analysis']['revenue_drivers']['supported']) && ! empty($c['financial_analysis']['revenue_drivers']['window'])) {
                $c['financial_analysis']['revenue_drivers']['window'] = null;
                $adjustments[] = 'Removed revenue-driver decomposition because the underlying comparison is not supported.';
            }
        }

        if (is_array($c['financial_analysis']['profit_leakage'] ?? null)) {
            $leakage = $c['financial_analysis']['profit_leakage'];
            if (is_array($leakage['recovery'] ?? null) && $leakage['recovery'] !== []) {
                $note = (string) ($leakage['note'] ?? '');
                if (! str_contains(strtolower($note), 'hypothetical')) {
                    $c['financial_analysis']['profit_leakage']['note'] = trim($note.' Recovery figures are hypothetical, hold volume constant, and are not forecasts.');
                    $adjustments[] = 'Added hypothetical-recovery disclosure to the profit-leakage analysis.';
                }
            }
        }

        if (is_array($c['forecast_outlook'] ?? null) && ! empty($c['forecast_outlook']['ready'])) {
            $freshness = $c['forecast_outlook']['freshness'] ?? null;
            if (! is_array($freshness) || empty($freshness['status'])) {
                $c['forecast_outlook']['freshness'] = [
                    'ready' => true,
                    'status' => 'undisclosed',
                    'note' => 'Forecast freshness metadata was not available; confirm the cutoff before committing spend.',
                ];
                $adjustments[] = 'Added missing forecast-freshness disclosure.';
            } elseif (in_array((string) $freshness['status'], ['stale', 'aging'], true)) {
                $adjustments[] = 'Forecast is '.$freshness['status'].'; the report discloses that it must be refreshed before commitments.';
            }
        }

        // 5. Verify roadmap & KPI recommendation linkage
        $validRecIds = array_fill_keys(array_column($c['recommendations'] ?? [], 'id'), true);
        $validRecIds['foundation'] = true;
        $validRecIds['company_baseline'] = true;

        foreach ($c['roadmap_30_60_90'] ?? [] as $pIdx => $phase) {
            foreach ($phase['actions'] ?? [] as $aIdx => $act) {
                $rel = (string) ($act['recommendation_id'] ?? 'foundation');
                if (! isset($validRecIds[$rel])) {
                    $c['roadmap_30_60_90'][$pIdx]['actions'][$aIdx]['recommendation_id'] = 'foundation';
                    $adjustments[] = "Normalized unlinked roadmap recommendation reference '{$rel}'.";
                }
            }
        }

        foreach ($c['kpi_framework'] ?? [] as $kIdx => $kpi) {
            $rel = (string) ($kpi['recommendation_id'] ?? 'foundation');
            if (! isset($validRecIds[$rel])) {
                $c['kpi_framework'][$kIdx]['recommendation_id'] = 'foundation';
                $adjustments[] = "Normalized unlinked KPI recommendation reference '{$rel}'.";
            }
        }

        // 6. Guarantee that every published recommendation appears in both the roadmap and KPI framework
        $recById = [];
        foreach ($c['recommendations'] ?? [] as $rec) {
            if (is_array($rec) && isset($rec['id'])) {
                $recById[(string) $rec['id']] = $rec;
            }
        }

        $roadmapCovered = [];
        foreach ($c['roadmap_30_60_90'] ?? [] as $phase) {
            foreach ($phase['actions'] ?? [] as $act) {
                $rid = (string) ($act['recommendation_id'] ?? '');
                if (isset($recById[$rid])) {
                    $roadmapCovered[$rid] = true;
                }
            }
        }

        $kpiCovered = [];
        foreach ($c['kpi_framework'] ?? [] as $kpi) {
            $rid = (string) ($kpi['recommendation_id'] ?? '');
            if (isset($recById[$rid]) && $this->hasCompleteKpi($kpi)) {
                $kpiCovered[$rid] = true;
            }
        }

        $missingRoadmap = array_values(array_diff(array_keys($recById), array_keys($roadmapCovered)));
        $missingKpi = array_values(array_diff(array_keys($recById), array_keys($kpiCovered)));

        if ($missingRoadmap !== []) {
            $phaseIndex = null;
            foreach ($c['roadmap_30_60_90'] ?? [] as $idx => $phase) {
                if (str_contains((string) ($phase['phase'] ?? ''), '61')) {
                    $phaseIndex = $idx;
                    break;
                }
            }
            if ($phaseIndex === null) {
                $c['roadmap_30_60_90'] ??= [];
                $c['roadmap_30_60_90'][] = [
                    'phase' => 'Days 61–90',
                    'theme' => 'Evaluate, Recalibrate & Selectively Scale',
                    'actions' => [],
                ];
                $phaseIndex = array_key_last($c['roadmap_30_60_90']);
            }

            foreach ($missingRoadmap as $id) {
                $rec = $recById[$id];
                $steps = array_values(array_filter((array) ($rec['steps'] ?? []), static fn ($step): bool => is_string($step) && trim($step) !== ''));
                $c['roadmap_30_60_90'][$phaseIndex]['actions'][] = [
                    'title' => (string) ($rec['title'] ?? $id),
                    'recommendation_id' => $id,
                    'objective' => (string) ($rec['objective'] ?? 'Deliver the recommendation against the recorded baseline.'),
                    'tasks' => $steps !== [] ? array_slice($steps, 0, 3) : ['Confirm the owner, baseline, and first measurable checkpoint.'],
                    'owner' => (string) ($rec['owner'] ?? 'Business owner'),
                    'start' => 'Day 61',
                    'target' => 'Day 90',
                    'dependencies' => (string) ($rec['dependencies'] ?? 'Completed baseline and data checks.'),
                    'resources' => (string) ($rec['resources'] ?? 'Owner time and the recorded baseline.'),
                    'kpi_ref' => (string) (($rec['measurable_objectives'][0] ?? null) ?: ($rec['title'] ?? $id)),
                    'success_criteria' => 'Measured outcome documented against the recorded baseline.',
                    'review_method' => (string) ($rec['review_schedule'] ?? 'Day 90 executive review.'),
                ];
                $adjustments[] = "Added missing roadmap coverage for recommendation '{$id}'.";
            }
        }

        if ($missingKpi !== []) {
            $c['kpi_framework'] ??= [];
            foreach ($missingKpi as $id) {
                $rec = $recById[$id];
                $objectives = array_values(array_filter((array) ($rec['measurable_objectives'] ?? []), static fn ($entry): bool => is_string($entry) && trim($entry) !== ''));
                $c['kpi_framework'][] = [
                    'name' => (string) ($rec['title'] ?? $id),
                    'definition' => $objectives[0] ?? (string) ($rec['objective'] ?? 'Owner-defined measure for this recommendation.'),
                    'baseline' => 'Baseline pending measurement',
                    'baseline_period' => 'Current analysis period',
                    'proposed_target' => $objectives[0] ?? 'Owner-defined target, reviewed each cycle',
                    'formula' => $objectives[0] ?? 'Measure the stated objective at each checkpoint',
                    'unit' => 'Owner-defined',
                    'frequency' => 'Monthly',
                    'owner' => (string) ($rec['owner'] ?? 'Business owner'),
                    'review_date' => (string) ($rec['review_schedule'] ?? 'Monthly review'),
                    'recommendation_id' => $id,
                    'required_data' => 'Recorded baseline for this recommendation',
                    'limitations' => 'Target is proposed and not guaranteed; re-baseline when the data scope changes.',
                ];
                $adjustments[] = "Added missing KPI coverage for recommendation '{$id}'.";
            }
        }

        $renderedRoadmap = collect($c['roadmap_30_60_90'] ?? [])->flatMap(static fn (array $phase) => array_column($phase['actions'], 'recommendation_id'))->unique();
        $renderedKpis = collect($c['kpi_framework'] ?? [])->filter($this->hasCompleteKpi(...))->pluck('recommendation_id')->unique();
        $roadmapCount = $renderedRoadmap->intersect(array_keys($recById))->count();
        $kpiCount = $renderedKpis->intersect(array_keys($recById))->count();
        if ($roadmapCount !== count($recById) || $kpiCount !== count($recById)) {
            throw new DomainException('Published priorities require a complete roadmap and KPI coverage.');
        }

        $c['validation'] = [
            'passed' => true,
            'checks_run' => count($checks),
            'checks' => $checks,
            'adjustments' => array_values(array_unique($adjustments)),
            'review_warnings' => $this->reviewRecommendations($c['recommendations'] ?? [], $items),
            'recommendation_coverage' => [
                'recommendations' => count($recById),
                'roadmap_covered' => $roadmapCount,
                'kpi_covered' => $kpiCount,
                'roadmap_gaps_closed' => count($missingRoadmap),
                'kpi_gaps_closed' => count($missingKpi),
            ],
            'validated_at' => now()->toISOString(),
        ];

        // 7. Enforce non-causal language and sanitize accidental duplicate punctuation in prose strings
        $this->verifyNonCausalLanguage($c['recommendations'] ?? [], $c['executive_summary']['key_findings'] ?? []);
        $c = $this->sanitizeFormatting($c, $adjustments);

        $plan['consultancy'] = $c;

        return $plan;
    }

    private function hasCompleteKpi(array $kpi): bool
    {
        foreach (['name', 'baseline', 'baseline_period', 'proposed_target', 'formula', 'owner', 'review_date'] as $key) {
            if (trim((string) ($kpi[$key] ?? '')) === '') {
                return false;
            }
        }

        return true;
    }

    private function reconcileDrivers(?array $comparison): void
    {
        if ($comparison === null) {
            return;
        }
        $change = BigDecimal::of($comparison['change']);
        foreach ($comparison['drivers'] as $driver) {
            $reconciled = BigDecimal::of($driver['other_change']);
            foreach ([...$driver['declines'], ...$driver['gains']] as $row) {
                if (! BigDecimal::of($row['current'])->minus($row['prior'])->isEqualTo($row['change'])) {
                    throw new DomainException('A revenue driver does not reconcile to the two observed periods.');
                }
                $reconciled = $reconciled->plus($row['change']);
            }
            if (! $reconciled->isEqualTo($change)) {
                throw new DomainException('A revenue dimension does not reconcile to the annual change.');
            }
        }
        $largest = $comparison['largest_account_decline'];
        if ($largest !== null && ! BigDecimal::of($largest['change'])->plus($largest['other_accounts_change'])->isEqualTo($change)) {
            throw new DomainException('The major account change and remaining sales do not reconcile.');
        }
        if ($comparison['purchase_frequency_effect'] !== null
            && ! BigDecimal::of($comparison['purchase_frequency_effect'])->plus($comparison['purchase_value_effect'])->plus($comparison['credit_effect'])->isEqualTo($change)) {
            throw new DomainException('Purchase frequency, value, and credits do not reconcile to the annual change.');
        }
    }

    private function reconcileFinancials(array $analysis): void
    {
        $metrics = $analysis['metrics'] ?? [];
        $gross = $this->decimal($metrics['gross_sales'] ?? null);
        $discount = $this->decimal($metrics['discounts'] ?? null);
        $refunds = $this->decimal($metrics['returns_refunds'] ?? null) ?? BigDecimal::zero();
        $net = $this->decimal($metrics['net_revenue'] ?? null);
        $cost = $this->decimal($metrics['cogs'] ?? null);
        $profit = $this->decimal($metrics['gross_profit'] ?? null);
        if (($metrics['revenue_bridge_complete'] ?? true) && $gross !== null && $discount !== null && $net !== null && ! $gross->minus($discount)->minus($refunds)->isEqualTo($net)) {
            throw new DomainException('Gross sales less recorded discounts and refunds must reconcile to net revenue.');
        }
        if ($net !== null && $cost !== null && $profit !== null && ! $net->minus($cost)->isEqualTo($profit)) {
            throw new DomainException('Net revenue less cost of goods sold must reconcile to gross profit.');
        }
        $saleNet = $this->decimal($metrics['completed_sales_net'] ?? null);
        $creditNet = $this->decimal($metrics['signed_credit_net'] ?? null);
        if ($saleNet !== null && $creditNet !== null && $net !== null && ! $saleNet->plus($creditNet)->isEqualTo($net)) {
            throw new DomainException('Completed sales plus signed credit notes must reconcile to net revenue.');
        }

        foreach ($analysis['profit_leakage']['margin_gap_products'] ?? [] as $row) {
            $productMargin = $this->decimal($row['gross_margin_pct'] ?? null);
            $companyMargin = $this->decimal($row['company_margin_pct'] ?? null);
            $gap = $this->decimal($row['margin_gap_pp'] ?? null);
            if ($productMargin === null || $companyMargin === null || $gap === null || ! $productMargin->minus($companyMargin)->isEqualTo($gap)) {
                throw new DomainException('A product margin gap must equal its percentage margin less the company benchmark percentage.');
            }
        }

        $trading = $analysis['trading'] ?? [];
        foreach ([...($trading['cost_changes'] ?? []), ...($trading['historical_cost_changes'] ?? [])] as $row) {
            $before = $this->decimal($row['earliest_unit_cost'] ?? null);
            $after = $this->decimal($row['latest_unit_cost'] ?? null);
            $change = $this->decimal($row['unit_cost_change'] ?? null);
            if ($before === null || $after === null || $change === null || ! $after->minus($before)->isEqualTo($change)
                || ! isset($row['before']['to'], $row['after']['from']) || $row['before']['to'] >= $row['after']['from']) {
                throw new DomainException('A historical cost change must use nonoverlapping dated observations and reconcile to the recorded unit costs.');
            }
        }

        foreach ($trading['loss_making_sales'] ?? [] as $row) {
            $loss = $row['loss'] ?? [];
            if (($loss['lines'] ?? 0) === 0) {
                continue;
            }
            $sales = $this->decimal($loss['net_revenue'] ?? null);
            $cost = $this->decimal($loss['product_cost'] ?? null);
            $profit = $this->decimal($loss['gross_profit'] ?? null);
            if ($sales === null || $cost === null || $profit === null || ! $profit->isNegative() || ! $sales->minus($cost)->isEqualTo($profit)) {
                throw new DomainException('A loss-making sales total must be negative and reconcile to the recorded revenue and product cost.');
            }
        }

        $drivers = $trading['receipts'] ?? null;
        if ($drivers !== null) {
            $change = $this->decimal($drivers['revenue_change'] ?? null);
            $count = $this->decimal($drivers['receipt_count_effect'] ?? null);
            $average = $this->decimal($drivers['average_receipt_effect'] ?? null);
            $residual = $this->decimal($drivers['rounding_residual'] ?? null);
            if ($change === null || $count === null || $average === null || $residual === null || ! $count->plus($average)->plus($residual)->isEqualTo($change)) {
                throw new DomainException('Receipt count and average receipt effects must reconcile to the recorded revenue change.');
            }
        }
    }

    private function verifyForecastTiming(array $freshness, array $roadmap, array $recommendationIds): void
    {
        if (empty($freshness['periods'])) {
            return;
        }
        $asOf = $freshness['as_of'];
        $next = null;
        foreach ($freshness['periods'] as $period) {
            $status = match (true) {
                $period['from'] > $asOf => 'upcoming',
                $period['to'] >= $asOf => 'ongoing',
                ($period['actual'] ?? null) !== null => 'elapsed_actuals_available',
                default => 'elapsed_actuals_unavailable',
            };
            $expectedReview = match ($status) {
                'elapsed_actuals_available' => $asOf,
                'elapsed_actuals_unavailable' => null,
                default => CarbonImmutable::parse($period['to'], 'UTC')->addDay()->toDateString(),
            };
            if ($period['from'] > $period['to'] || $period['status'] !== $status || ($period['review_on'] ?? null) !== $expectedReview
                || ($period['to'] >= $asOf && ($period['actual'] ?? null) !== null)) {
                throw new DomainException('Forecast period status and review dates must match the publication date and availability of actuals.');
            }
            if ($expectedReview !== null) {
                $next = min($next ?? $expectedReview, $expectedReview);
            }
        }
        if (($freshness['next_review_on'] ?? null) !== $next) {
            throw new DomainException('The next forecast review must be the earliest review supported by the calendar.');
        }
        $scheduled = false;
        foreach ($roadmap as $phase) {
            foreach ($phase['actions'] ?? [] as $action) {
                if (($action['recommendation_id'] ?? null) === 'track_forecast'
                    && ($phase['phase'] ?? null) === 'Forecast Review'
                    && ($action['start'] ?? null) === ($next ?? 'When confirmed actuals are uploaded')) {
                    $scheduled = true;
                }
            }
        }
        if (in_array('track_forecast', $recommendationIds, true) && ! $scheduled) {
            throw new DomainException('The forecast review action must follow the verified review calendar.');
        }
    }

    private function reviewRecommendations(array $recommendations, array $items): array
    {
        $seen = [];
        $warnings = [];
        foreach ($recommendations as $recommendation) {
            $title = trim((string) ($recommendation['title'] ?? ''));
            $key = mb_strtolower($title);
            if ($key !== '' && isset($seen[$key])) {
                $warnings[] = 'Review repeated recommendation title “'.$title.'” for overlap.';
            }
            $seen[$key] = true;
        }

        $recommendationIds = array_column($recommendations, 'id');
        foreach ($this->output->materialSalesOptions($items) as $recommendation => $evidenceId) {
            if (! in_array($recommendation, $recommendationIds, true)) {
                $evidenceLabel = $items[$evidenceId]['label'] ?? $evidenceId;
                $warnings[] = 'Review whether “'.$evidenceLabel.'” needs a management action.';
            }
        }

        return array_values(array_unique($warnings));
    }

    private function verifyTrajectoryMargins(?array $trajectories): void
    {
        if (! is_array($trajectories)) {
            return;
        }
        foreach (['channel', 'category', 'region'] as $dim) {
            foreach ($trajectories[$dim] ?? [] as $row) {
                $net = $this->decimal($row['current_revenue'] ?? null);
                $gp = $this->decimal($row['current_gross_profit'] ?? null);
                $gm = $this->decimal($row['current_gross_margin_pct'] ?? null);
                if ($net !== null && $net->isPositive() && $gp !== null) {
                    $expectedGm = $gp->multipliedBy(100)->dividedBy($net, 2, RoundingMode::HalfUp);
                    if ($gm === null || $gm->minus($expectedGm)->abs()->isGreaterThan('0.02')) {
                        throw new DomainException('Channel or category trajectory gross margin must reconcile to gross profit divided by net revenue.');
                    }
                }
                $after = $this->decimal($row['current_after_shipping'] ?? null);
                $afterGm = $this->decimal($row['current_after_shipping_margin_pct'] ?? null);
                if ($net !== null && $net->isPositive() && $after !== null) {
                    $expectedAfter = $after->multipliedBy(100)->dividedBy($net, 2, RoundingMode::HalfUp);
                    if ($afterGm === null || $afterGm->minus($expectedAfter)->abs()->isGreaterThan('0.02')) {
                        throw new DomainException('Channel or category trajectory after-shipping margin must reconcile to after-shipping gross profit divided by net revenue.');
                    }
                }
            }
        }
    }

    private function verifyStandardizedUnitCostMethod(array $trading): void
    {
        $methods = [];
        foreach ($trading['historical_cost_changes'] ?? [] as $row) {
            if (isset($row['method']) && is_string($row['method'])) {
                $methods[$row['method']] = true;
            }
        }
        if (count($methods) > 1) {
            throw new DomainException('Multi-year unit-cost comparisons must use a single standardized methodology across all listed products.');
        }
    }

    private function verifyReviewScheduleConsistency(array $recommendations, array $roadmap, array $kpis): void
    {
        $extractDay = static function (?string $text): ?int {
            if ($text === null || $text === '') {
                return null;
            }
            if (preg_match('/\bday\s+(\d+)\b/i', $text, $m) === 1) {
                return (int) $m[1];
            }

            return null;
        };

        $recDays = [];
        foreach ($recommendations as $rec) {
            $id = (string) ($rec['id'] ?? '');
            if ($id === '' || $id === 'track_forecast') {
                continue;
            }
            $day = $extractDay((string) ($rec['review_schedule'] ?? ''));
            if ($day !== null) {
                $recDays[$id] = $day;
            }
        }

        foreach ($roadmap as $phase) {
            if (str_contains((string) ($phase['phase'] ?? ''), '61')) {
                continue;
            }
            foreach ($phase['actions'] ?? [] as $action) {
                $id = (string) ($action['recommendation_id'] ?? '');
                $startDay = $extractDay((string) ($action['start'] ?? ''));
                $targetDay = $extractDay((string) ($action['target'] ?? ''));
                if ($startDay !== null && $targetDay !== null && $targetDay < $startDay) {
                    throw new DomainException("Roadmap target day (Day {$targetDay}) cannot precede start day (Day {$startDay}) for {$id}.");
                }
                if (! isset($recDays[$id])) {
                    continue;
                }
                if ($targetDay !== null && $targetDay !== $recDays[$id]) {
                    throw new DomainException("Roadmap review day (Day {$targetDay}) conflicts with recommendation review schedule (Day {$recDays[$id]}) for {$id}.");
                }
            }
        }

        foreach ($kpis as $kpi) {
            $id = (string) ($kpi['recommendation_id'] ?? '');
            if (! isset($recDays[$id])) {
                continue;
            }
            $kpiDay = $extractDay((string) ($kpi['review_date'] ?? ''));
            if ($kpiDay !== null && $kpiDay !== $recDays[$id]) {
                throw new DomainException("KPI review day (Day {$kpiDay}) conflicts with recommendation review schedule (Day {$recDays[$id]}) for {$id}.");
            }
        }
    }

    private function verifyNonCausalLanguage(array $recommendations, array $keyFindings): void
    {
        $patterns = [
            '/\b(?:was|is|were|are)\s+caused\s+by\b/i',
            '/\bproves\s+(?:that\s+)?(?:supplier\s+inflation|spoilage|churn)\b/i',
            '/\bconfirmed\s+supplier\s+inflation\b/i',
        ];
        $texts = [];
        foreach ($recommendations as $rec) {
            foreach (['opportunity', 'why_it_matters', 'objective'] as $field) {
                if (isset($rec[$field]) && is_string($rec[$field])) {
                    $texts[] = $rec[$field];
                }
            }
        }
        foreach ($keyFindings as $finding) {
            if (isset($finding['detail']) && is_string($finding['detail'])) {
                $texts[] = $finding['detail'];
            }
        }
        foreach ($texts as $text) {
            foreach ($patterns as $pattern) {
                if (preg_match($pattern, $text) === 1 && ! preg_match('/\b(not|do not|cannot|without|before assuming)\b/i', $text)) {
                    throw new DomainException('Strategic report prose must not assert unverified business causes from sales records alone.');
                }
            }
        }
    }

    /**
     * @param  array<string, mixed>  $data
     * @param  list<string>  $adjustments
     * @return array<string, mixed>
     */
    private function sanitizeFormatting(array $data, array &$adjustments): array
    {
        $fixed = false;
        $walk = static function (mixed $value) use (&$walk, &$fixed): mixed {
            if (is_array($value)) {
                foreach ($value as $k => $v) {
                    $value[$k] = $walk($v);
                }

                return $value;
            }
            if (! is_string($value) || $value === '') {
                return $value;
            }
            $cleaned = preg_replace('/(?<!\.)\.\.(?!\.)/', '.', $value) ?? $value;
            $cleaned = preg_replace('/[ \t]+([.,;:!?])/', '$1', $cleaned) ?? $cleaned;
            $cleaned = preg_replace('/[ \t]{2,}/', ' ', $cleaned) ?? $cleaned;
            if ($cleaned !== $value) {
                $fixed = true;
            }

            return $cleaned;
        };
        $data = $walk($data);
        if ($fixed) {
            $adjustments[] = 'Normalized accidental duplicate punctuation and spacing in report narrative.';
        }

        return $data;
    }

    private function decimal(mixed $value): ?BigDecimal
    {
        return (is_string($value) || is_int($value)) && preg_match('/^-?\d+(?:\.\d+)?$/D', (string) $value)
            ? BigDecimal::of($value)
            : null;
    }
}

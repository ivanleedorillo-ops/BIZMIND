<?php

namespace App\Services\Analytics;

use App\Enums\ForecastStatus;
use App\Models\AnalyticsResult;
use App\Models\Business;
use App\Models\DataImport;
use App\Models\Forecast;
use App\Services\Forecasting\RevenueForecasts;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class BusinessIntelligenceEngine
{
    public function __construct(
        private SalesAnalytics $analytics,
        private SalesCoverage $salesCoverage,
        private StrategicDiagnostics $diagnostics,
        private TradingIntelligence $trading,
        private AnalyticsSnapshots $snapshots,
    ) {}

    /**
     * Build a complete, deterministic, BigDecimal-verified Business Intelligence dossier
     * from committed tenant sales/summaries, analytics snapshot, and forecast without any AI calls.
     *
     * @return array<string, mixed>
     */
    public function analyze(
        Business $business,
        AnalyticsResult $snapshot,
        Forecast $forecast,
        ?DataImport $inputImport = null,
    ): array {
        $scale = in_array($snapshot->currency_code, ['JPY', 'VND'], true) ? 0 : 2;
        $metrics = $snapshot->metrics_and_provenance;
        $summary = $metrics['summary'];
        $coverage = $metrics['coverage'] ?? [
            'status' => $metrics['current_coverage'] === $metrics['days'] ? 'confirmed' : 'awaiting_confirmation',
            'status_label' => $metrics['current_coverage'] === $metrics['days'] ? 'Confirmed complete coverage' : 'Awaiting completeness confirmation',
            'dataset_type' => 'detailed',
            'reporting_frequency' => 'daily',
            'total_days' => $metrics['days'],
            'recorded_days' => $metrics['current_coverage'],
            'recorded_pct' => $metrics['days'] > 0 ? round(($metrics['current_coverage'] / $metrics['days']) * 100, 1) : 0.0,
            'confirmed_days' => $metrics['current_coverage'],
            'confirmed_pct' => $metrics['days'] > 0 ? round(($metrics['current_coverage'] / $metrics['days']) * 100, 1) : 0.0,
            'confirmed_zero_days' => 0,
            'missing_days' => max(0, $metrics['days'] - $metrics['current_coverage']),
            'missing_pct' => $metrics['days'] > 0 ? round((max(0, $metrics['days'] - $metrics['current_coverage']) / $metrics['days']) * 100, 1) : 0.0,
            'conflicting_days' => 0,
            'synthetic_transactions' => false,
            'warnings' => [],
        ];

        $from = (string) $snapshot->date_from;
        $to = (string) $snapshot->date_to;
        $source = $snapshot->source_system;
        $revision = $snapshot->data_revision;
        $isUndated = (bool) ($metrics['undated_summary'] ?? false);
        $previousFrom = isset($metrics['previous']['from']) ? (string) $metrics['previous']['from'] : null;

        // 1. Collect exact granular daily/monthly financials & complete product/category performance
        $raw = $this->collectGranularData($business, $from, $to, $source, $revision, $scale, $isUndated, $previousFrom);

        // 2. Financial Performance Breakdown
        $aggregatePeriods = ! empty($metrics['aggregate_periods_present']);
        $financials = $this->buildFinancials($summary, $coverage, $raw, $from, $to, $scale, $isUndated, $aggregatePeriods);
        $summaryPerformance = $metrics['summary_performance'] ?? null;
        $customers = $metrics['customer_intelligence'] ?? [];
        $historical = ! $isUndated && ! $aggregatePeriods ? $this->historicalCustomers($business, $snapshot, $customers) : [];
        $trajectory = $historical['customers'] ?? $customers;
        $customerStatus = match ($customers['availability'] ?? $trajectory['availability'] ?? 'absent') {
            'available' => 'supported', 'partial' => 'provisional', default => 'unsupported',
        };
        $accountCapability = [
            'source_identifiers' => $customers['availability'] ?? 'absent',
            'historical_source_identifiers' => $trajectory['availability'] ?? 'absent',
            'pseudonymous_accounts' => $customerStatus,
            'repeat_purchases' => $customerStatus,
            'historical_inactivity' => isset($trajectory['observed_customers']) ? 'observable' : 'unavailable',
            'demographics' => 'unavailable', 'inactivity_reasons' => 'unknown', 'cancellation_and_permanent_churn' => 'unverified',
        ];
        $operatingModel = OperatingModel::describe($business->operating_model, array_unique([
            ...($customers['channels'] ?? []), ...($trajectory['channels'] ?? []), ...array_column($summaryPerformance['channel'] ?? [], 'label'),
        ]));

        // 3. Centralized multi-horizon diagnostics, revenue drivers, profit leakage, and forecast freshness
        $diagnostics = $this->diagnostics->analyze(
            $business,
            $snapshot,
            $forecast,
            $raw,
            $financials,
            $scale,
            $isUndated,
        );

        // 4. Comparable multi-horizon comparisons derived from the centralized diagnostics
        $comparisons = $this->buildComparisons($metrics, $diagnostics, $from, $to, $isUndated);
        $trading = $this->trading->analyze($business, $snapshot, $diagnostics['horizons']['items'], $scale, $historical['from'] ?? null);
        $businessNet = BigDecimal::of($financials['net_revenue'] ?? '0');
        $isMaterialCostPressure = static function (array $row) use ($businessNet): bool {
            $impact = BigDecimal::of($row['estimated_cost_impact'] ?? $row['higher_cost_at_observed_units']);

            return $impact->isPositive() && $businessNet->isPositive()
                && $row['before']['lines'] >= 2 && $row['after']['lines'] >= 2
                && $row['before']['gross_margin_pct'] !== null && $row['after']['gross_margin_pct'] !== null
                && BigDecimal::of($row['after']['gross_margin_pct'])->isLessThan($row['before']['gross_margin_pct'])
                && $impact->isGreaterThanOrEqualTo($businessNet->multipliedBy('0.00025'))
                && $impact->isGreaterThanOrEqualTo(BigDecimal::of($row['product_revenue'])->abs()->multipliedBy('0.0025'));
        };
        $trading['material_cost_pressure'] = collect($trading['cost_changes'] ?? [])
            ->filter($isMaterialCostPressure)
            ->sort(static fn (array $a, array $b) => BigDecimal::of($b['estimated_cost_impact'] ?? $b['higher_cost_at_observed_units'])->compareTo($a['estimated_cost_impact'] ?? $a['higher_cost_at_observed_units']))
            ->first();
        $trading['material_historical_cost_pressure'] = collect($trading['historical_cost_changes'] ?? [])
            ->filter($isMaterialCostPressure)
            ->sort(static function (array $a, array $b): int {
                $cmp = BigDecimal::of($b['estimated_cost_impact'] ?? $b['higher_cost_at_observed_units'])
                    ->compareTo($a['estimated_cost_impact'] ?? $a['higher_cost_at_observed_units']);
                if ($cmp !== 0) {
                    return $cmp;
                }

                return BigDecimal::of($b['product_revenue'])->compareTo($a['product_revenue']);
            })
            ->values()
            ->all();
        $trading['top_historical_cost_pressure'] = $trading['material_historical_cost_pressure'][0] ?? null;
        $trading['top_historical_cost_category'] = collect($trading['historical_cost_pressure_by_category'] ?? [])
            ->filter(static fn (array $cat) => $businessNet->isPositive() && BigDecimal::of($cat['estimated_cost_impact'] ?? '0')->isGreaterThanOrEqualTo($businessNet->multipliedBy('0.001')))
            ->first();

        $primaryShippingRisks = $customers['shipping_risks'] ?? null;
        $shippingRisks = ($primaryShippingRisks['supported'] ?? false)
            ? $primaryShippingRisks
            : ($trajectory['shipping_risks'] ?? $primaryShippingRisks);
        $primaryCredits = $customers['credit_intelligence'] ?? null;
        $historicalCredits = $trajectory['credit_intelligence'] ?? null;
        $activeCredits = ($historicalCredits['supported'] ?? false)
            ? $historicalCredits
            : $primaryCredits;
        $creditIntelligence = $activeCredits !== null ? [
            ...$activeCredits,
            'primary' => $primaryCredits,
            'historical' => $historicalCredits !== $primaryCredits ? $historicalCredits : null,
        ] : null;
        $comparisonSource = $trajectory['comparison'] ?? ($customers['comparison'] ?? null);
        $channelCategoryTrajectories = isset($comparisonSource['trajectories']) ? [
            'from_year' => $comparisonSource['from_year'],
            'to_year' => $comparisonSource['to_year'],
            ...$comparisonSource['trajectories'],
        ] : null;

        // 5. Weekday & Weekend Demand Patterns
        $weekdayAnalysis = $this->buildWeekdayAnalysis($metrics, $raw, $coverage, $scale, $isUndated);

        // 6. Product & Category Opportunity Matrix
        $productIntelligence = $this->buildProductIntelligence($raw, $financials, $coverage, $scale);

        // 7. Forecast Plain-English Interpretation
        $forecastInterpretation = $this->buildForecastInterpretation($forecast, $snapshot->currency_code, $scale);
        $calendar = $diagnostics['forecast_freshness'];
        if ($forecastInterpretation['ready'] && ($calendar['elapsed_periods'] > 0 || $calendar['status'] === 'stale')) {
            $forecastInterpretation['plain_english'] = sprintf(
                'As of %s, %d forecast periods have closed, %d are in progress, and %d are fully upcoming. Compare elapsed projections with confirmed actuals.',
                $calendar['as_of'], $calendar['elapsed_periods'], $calendar['ongoing_periods'], $calendar['upcoming_periods'],
            );
        }
        if ($forecastInterpretation['ready'] && ($calendar['upcoming_periods'] === 0 || $calendar['status'] === 'stale')) {
            $forecastInterpretation['implications'] = 'Use this forecast for historical comparisons with confirmed actuals. Update the source before using a projection for staffing, inventory or campaign commitments.';
        }

        // 8. Mira's Structured Evidence Capability Matrix
        $capabilities = $this->buildCapabilities($summary, $coverage, $productIntelligence, $weekdayAnalysis, $forecast, $comparisons, $isUndated);
        $capabilities[] = [
            'key' => 'customer_intelligence', 'label' => 'Source-scoped customer intelligence',
            'status' => match ($customers['availability'] ?? 'absent') {
                'available' => 'supported', 'partial' => 'provisional', default => 'unsupported',
            },
            'reason' => match ($customers['availability'] ?? 'absent') {
                'available', 'partial' => 'Observed account identifiers are scoped to their declared sales source. Customer behavior describes recorded purchases.',
                'present_unprocessed' => 'The source contains customer identifiers that have not been processed for this revision.',
                'present_excluded' => 'The source contains customer identifiers that were not mapped or were excluded.',
                'present_unmapped' => 'More than one customer identifier column was detected. Choose the intended identifier in the mapping.',
                'present_unsupported' => 'Customer-related fields exist, but the source has no supported unambiguous customer ID.',
                'mapped_without_observations' => 'A customer identifier is mapped but there are no usable account observations in this scope.',
                default => 'No supported customer identifier column was detected in the selected sources.',
            },
        ];
        if ($summaryPerformance !== null) {
            $summaryTotals = $summaryPerformance['total'][0];
            $capabilities[] = [
                'key' => 'contribution_profit', 'label' => 'Reported summary contribution profit',
                'status' => $summaryTotals['contribution_profit'] === null ? 'unsupported' : 'provisional',
                'reason' => 'Contribution uses the expenses declared by the source. Operating profit requires a complete operating expense ledger.',
            ];
            $capabilities[] = [
                'key' => 'aggregate_orders', 'label' => 'Reported aggregate orders',
                'status' => $summaryTotals['order_counts'] === null ? 'unsupported' : 'provisional',
                'reason' => 'Reported group order counts may overlap and cannot establish unique receipts.',
            ];
        }

        // 9. Transparent Business Health Assessment
        $health = $this->buildHealthAssessment($financials, $comparisons, $productIntelligence, $forecastInterpretation, $coverage, $inputImport, $isUndated, $trading);
        $longComparison = $trajectory['comparison'] ?? null;
        if ($longComparison !== null && (float) ($longComparison['change_pct'] ?? 0) < -10) {
            array_unshift($health, [
                'category' => 'Long-term revenue', 'status' => 'At risk',
                'evidence' => sprintf('Recorded net revenue declined %s%% from %s to %s.', abs((float) $longComparison['change_pct']), $longComparison['from_year'], $longComparison['to_year']),
                'interpretation' => 'The selected closed calendar years show a material decline in documented sales.',
                'implication' => 'A shorter improvement does not establish a sustained recovery.',
                'recommended_response' => 'Reconcile the annual drivers and investigate the largest supported losses before expanding spend.',
                'evidence_ids' => ['sales.annual_change', 'customer.account_decline'],
            ]);
        }

        // 10. Deterministic Hypothetical Scenario Planning (not AI forecasts!)
        $monthlyPerformance = ($coverage['reporting_frequency'] ?? null) === 'monthly' ? ($summaryPerformance['month'] ?? []) : [];
        $scenarios = $aggregatePeriods && $monthlyPerformance === []
            ? ['supported' => false, 'reason' => 'The selected summary grain does not establish monthly operating revenue.', 'baseline' => null, 'items' => []]
            : $this->buildScenarios(
                $financials, $snapshot->currency_code, $scale, $isUndated, $trading['receipts'] ?? null,
                $monthlyPerformance, ($forecast->forecast_and_evaluation['granularity'] ?? null) === 'month'
                    ? ($forecast->forecast_and_evaluation['projection'] ?? []) : [],
                $trajectory, $from, $to,
            );

        $historyDays = ! $isUndated && isset($trajectory['scope']['from'], $trajectory['scope']['to'])
            ? SalesWindow::dayNumber((string) $trajectory['scope']['to']) - SalesWindow::dayNumber((string) $trajectory['scope']['from']) + 1
            : (int) $metrics['days'];
        $historyYears = isset($trajectory['years']) ? count($trajectory['years']) : 0;
        $forecastData = $forecast->forecast_and_evaluation;
        $forecastHoldout = $forecastData['holdout'] ?? [];
        $forecastProjection = $forecastData['projection'] ?? [];
        $latestActuals = $this->analytics->latestRecordedDate($business, $source);

        return [
            'period' => [
                'from' => $isUndated ? null : $from,
                'to' => $isUndated ? null : $to,
                'days' => $isUndated ? 0 : (int) $metrics['days'],
                'span_months' => $isUndated ? 0 : count($raw['monthly']),
                'historical_from' => $isUndated ? null : ($trajectory['scope']['from'] ?? $from),
                'historical_to' => $isUndated ? null : ($trajectory['scope']['to'] ?? $to),
                'historical_days' => $isUndated ? 0 : $historyDays,
                'historical_years' => $isUndated ? 0 : $historyYears,
                'selected_seasonality_eligible' => ! $isUndated && ($aggregatePeriods
                    ? count(array_filter($monthlyPerformance, static fn (array $month) => ! $month['partial'])) >= 24
                    : (int) $metrics['days'] >= 730),
                'seasonality_eligible' => ! $isUndated && ($aggregatePeriods
                    ? count(array_filter($monthlyPerformance, static fn (array $month) => ! $month['partial'])) >= 24
                    : max((int) $metrics['days'], $historyDays) >= 730),
                'is_undated' => $isUndated,
                'optional_reporting_period' => $inputImport?->ingestion_metadata['optional_reporting_period'] ?? null,
            ],
            'financials' => $financials,
            'customer_intelligence' => $customers,
            'customer_capabilities' => $accountCapability,
            'historical_context' => $historical,
            'comparison_scopes' => [
                'primary' => ['from' => $from, 'to' => $to, 'days' => $isUndated ? 0 : (int) $metrics['days']],
                'previous' => [
                    'from' => $metrics['previous']['from'] ?? null,
                    'to' => $metrics['previous']['to'] ?? null,
                    'days' => $metrics['previous']['days'] ?? null,
                    'basis' => $metrics['previous']['basis'] ?? null,
                    'status' => $metrics['growth_status'] ?? 'unavailable',
                ],
                'history' => $trajectory['scope'] ?? null,
                'forecast_training' => [
                    'from' => $forecastData['training_start'] ?? null,
                    'to' => $forecast->cutoff_date,
                    'eligible_periods' => $forecastData['eligible_weeks'] ?? 0,
                    'granularity' => $forecastData['granularity'] ?? null,
                ],
                'forecast_validation' => [
                    'from' => $forecastHoldout[0]['from'] ?? null,
                    'to' => $forecastHoldout !== [] ? ($forecastHoldout[array_key_last($forecastHoldout)]['to'] ?? null) : null,
                    'method' => $forecastData['evaluation']['method'] ?? 'holdout',
                    'origins' => $forecastData['evaluation']['origins'] ?? null,
                ],
                'forecast_projection' => [
                    'from' => $forecastProjection[0]['from'] ?? null,
                    'to' => $forecastProjection !== [] ? ($forecastProjection[array_key_last($forecastProjection)]['to'] ?? null) : null,
                    'periods' => count($forecastProjection),
                ],
                'latest_actuals' => [
                    'date' => $latestActuals,
                    'as_of' => $calendar['as_of'] ?? now($business->timezone)->toDateString(),
                ],
            ],
            'operating_model' => $operatingModel,
            'customer_scenarios' => $this->customerScenarios($trajectory, $scale, $forecastInterpretation),
            'summary_performance' => $summaryPerformance,
            'transaction_dimensions' => $metrics['transaction_dimensions'] ?? [],
            'contribution_alert' => $this->contributionAlert($summaryPerformance['channel_year'] ?? []),
            'shipping_risks' => $shippingRisks,
            'credit_intelligence' => $creditIntelligence,
            'channel_category_trajectories' => $channelCategoryTrajectories,
            'comparisons' => $comparisons,
            'weekday_analysis' => $weekdayAnalysis,
            'products' => $productIntelligence,
            'forecast_interpretation' => $forecastInterpretation,
            'capabilities' => $capabilities,
            'health' => $health,
            'scenarios' => $scenarios,
            'diagnostics' => $diagnostics,
            'trading' => $trading,
        ];
    }

    private function historicalCustomers(Business $business, AnalyticsResult $snapshot, array $customers): array
    {
        $source = $snapshot->source_system;
        $first = $this->analytics->availableDateRange($business, $source)['min'];
        $to = $snapshot->date_to;
        if ($first === null || $first >= $snapshot->date_from) {
            return [];
        }
        $from = max($first, SalesWindow::date(SalesWindow::dayNumber($to) - 3659)->toDateString());
        if ($from >= $snapshot->date_from) {
            return [];
        }
        $context = $this->snapshots->load($business, new SalesWindow($from, $to, 'month', $source), $this->analytics->sources($business));
        $history = $context->metrics_and_provenance['customer_intelligence'] ?? [];
        if (($history['scope']['detailed_only'] ?? true) || ($history['years'] ?? []) === []) {
            return [];
        }

        return ['from' => $from, 'to' => $to, 'customers' => $history];
    }

    private function customerScenarios(array $customers, int $scale, array $forecastInterpretation = []): array
    {
        $comparison = $customers['comparison'] ?? null;
        if ($comparison === null) {
            return [];
        }
        $year = collect($customers['years'])->firstWhere('period', (string) $comparison['to_year']);
        if ($year === null || ! BigDecimal::of($year['net_revenue'])->isPositive()) {
            return [];
        }
        $cases = [];
        $add = static function (string $label, string $assumption, ?string $basis, string $factor, string $measure, ?string $period = null, string $category = 'conditional_operating_scenario') use (&$cases, $scale, $year): void {
            if ($basis !== null) {
                $cases[] = ['label' => $label, 'category' => $category, 'assumption' => $assumption, 'baseline' => $basis,
                    'baseline_period' => $period ?? $year['period'], 'method' => 'Multiply the baseline by '.$factor.'.',
                    'limitations' => 'Conditional scenario, not a statistical forecast. Recorded margins and demand can change; review operating expenses and capacity before committing.',
                    'change' => (string) BigDecimal::of($basis)->multipliedBy($factor)->toScale($scale, RoundingMode::HalfUp), 'measure' => $measure];
            }
        };
        $structural = $forecastInterpretation['structural_change'] ?? null;
        if (($structural['detected'] ?? false) && isset($structural['trailing_12w_mean'])) {
            $annualizedRecent = BigDecimal::of((string) $structural['trailing_12w_mean'])->multipliedBy(52)->toScale($scale, RoundingMode::HalfUp);
            $diffVsYear = $annualizedRecent->minus($year['net_revenue'])->toScale($scale, RoundingMode::HalfUp);
            $scopeEnd = isset($customers['scope']['to']) ? CarbonImmutable::parse((string) $customers['scope']['to'], 'UTC') : null;
            $windowLabel = $scopeEnd !== null
                ? sprintf('%s–%s (%s to %s)', $scopeEnd->subDays(83)->format('M'), $scopeEnd->format('M Y'), $scopeEnd->subDays(83)->toDateString(), $scopeEnd->toDateString())
                : 'the trailing 12-week window';
            $isHigherThanYear = $diffVsYear->isPositive();
            $seasonalWarning = sprintf(
                'Seasonal annualization warning: multiplying %s by 52 assumes those 12 weeks represent average full-year trading. If that window reflects a seasonal peak or trough (for example Q4/Oct–Dec trading), simple annualization can %s sustainable annual revenue. Read this conditional operating scenario alongside the %s full-year actuals and the statistical forecast.',
                $windowLabel,
                $isHigherThanYear ? 'overstate' : 'understate',
                $year['period'],
            );
            $cases[] = [
                'label' => 'Recent operating regime holds',
                'category' => 'conditional_operating_scenario',
                'assumption' => 'Assume the trailing 12-week weekly run rate ('.$windowLabel.') continues unchanged over 52 weeks (conditional operating scenario, separate from statistical forecasts).',
                'baseline' => $year['net_revenue'],
                'baseline_period' => $year['period'],
                'method' => 'Annualize trailing 12-week mean (x52) and compare against '.$year['period'].' recorded net revenue.',
                'limitations' => $seasonalWarning,
                'seasonal_warning' => $seasonalWarning,
                'change' => (string) $diffVsYear,
                'measure' => 'annualized net revenue vs '.$year['period'],
            ];
        }
        $account = $comparison['largest_account_decline'];
        if ($account !== null) {
            $add('Account inactivity', 'Assume the account stops placing new orders and all other revenue holds.', $account['current'], '-1', 'annual net revenue');
            $add('Account recovery', 'Assume recovery of one quarter of the recorded decline with other accounts unchanged.', $account['change'], '-0.25', 'annual net revenue', $comparison['from_year'].' to '.$comparison['to_year']);
            $margin = $account['current_profitability']['after_shipping_margin'] ?? null;
            if ($margin !== null) {
                $income = (string) BigDecimal::of($account['change'])->multipliedBy('-0.25')->toScale($scale, RoundingMode::HalfUp);
                $add('Profitability of account recovery', 'Assume the recovery scenario at the latest recorded account margin after shipping of '.$margin.'%.',
                    $income, (string) BigDecimal::of($margin)->dividedBy(100, 6, RoundingMode::HalfUp), 'annual gross profit after shipping');
            }
            $net = BigDecimal::of($year['net_revenue']);
            $accountNet = BigDecimal::of($account['current']);
            if ($accountNet->isPositive() && (float) $account['prior_share'] >= 10) {
                $target = BigDecimal::min('20', $accountNet->multipliedBy(80)->dividedBy($net, 4, RoundingMode::HalfUp));
                if ($target->isPositive()) {
                    $additional = $accountNet->multipliedBy(100)->dividedBy($target, $scale, RoundingMode::HalfUp)->minus($net);
                    $cases[] = ['label' => 'Reduce concentration',
                        'assumption' => 'Hold account revenue constant and grow other sales until the account represents '.$target.'% of annual net revenue.',
                        'baseline' => $year['net_revenue'], 'baseline_label' => 'observed company net revenue',
                        'baseline_period' => $year['period'], 'method' => 'Divide account revenue by the target share and subtract total company revenue.',
                        'limitations' => 'The calculation holds existing account revenue constant and assumes additional sales come from other accounts.',
                        'change' => (string) $additional, 'measure' => 'annual net revenue from other sales'];
                }
            }
        }
        $add('Reduce shipping costs', 'Assume a 10% reduction with volume and service levels held constant.', $year['shipping'], '0.10', 'gross profit after shipping');
        $add('Supplier cost pressure', 'Assume a 3% COGS increase at current sales volume and prices.', $year['cogs'], '-0.03', 'gross profit');
        $add('Discount policy', 'Assume one percentage point less discount on gross sales with volume and mix held constant.', $year['gross_revenue'], '0.01', 'gross profit');
        foreach (['channel' => 'Channel mix', 'product' => 'Product mix'] as $dimension => $label) {
            $groups = array_values(array_filter($customers['dimensions'][$dimension] ?? [], fn ($entry) => $entry['after_shipping_margin'] !== null && BigDecimal::of($entry['net_revenue'])->isPositive()));
            usort($groups, fn ($a, $b) => BigDecimal::of($b['after_shipping_margin'])->compareTo($a['after_shipping_margin']));
            if (count($groups) < 2) {
                continue;
            }
            $best = $groups[0];
            $worst = $groups[array_key_last($groups)];
            $marginGap = BigDecimal::of($best['after_shipping_margin'])->minus($worst['after_shipping_margin'])->dividedBy(100, 6, RoundingMode::HalfUp);
            $add($label, 'Shift 5% of '.$worst['label'].' revenue to '.$best['label'].' at their observed shipping-adjusted margins. This comparison uses the selected historical span.',
                $worst['net_revenue'], (string) $marginGap->multipliedBy('0.05'), 'gross profit after shipping over the selected span',
                $customers['scope']['from'].' to '.$customers['scope']['to']);
        }

        return $cases;
    }

    /**
     * Collect exact gross sales, discounts, net revenue, COGS, daily/monthly buckets, and ALL products/categories
     * for [from..to] while enforcing anti-double-counting between detailed transactions and sales_summaries.
     *
     * @param  non-negative-int  $scale
     * @return array<string, mixed>
     */
    private function collectGranularData(
        Business $business,
        string $from,
        string $to,
        ?string $source,
        int $revision,
        int $scale,
        bool $isUndated = false,
        ?string $previousFrom = null,
    ): array {
        $grossSales = BigDecimal::zero();
        $totalDiscounts = BigDecimal::zero();
        $totalRefunds = BigDecimal::zero();
        $summaryLines = $grossMissing = $discountsMissing = $refundsReported = 0;
        $totalNet = BigDecimal::zero();
        $totalCost = BigDecimal::zero();
        $lineCount = 0;
        $costedLines = 0;
        $detailedDates = [];
        $daily = [];
        $monthly = [];
        $products = [];
        $categories = [];

        $previousGrossSales = BigDecimal::zero();
        $previousDiscounts = BigDecimal::zero();
        $previousNet = BigDecimal::zero();
        $previousCost = BigDecimal::zero();
        $previousLineCount = 0;
        $previousCostedLines = 0;
        $previousQuantity = BigDecimal::zero();
        $previousHasQuantity = false;
        $previousDaily = [];
        $previousMonthly = [];
        $previousProducts = [];
        $recordedDates = [];

        $queryStart = $previousFrom !== null && $previousFrom < $from ? $previousFrom : $from; // previous data is read without entering the current financial totals

        if (! $isUndated) {
            $salesQuery = $this->analytics->committedSales($business, $source, $revision)
                ->whereBetween('business_date', [$queryStart, $to]);

            $lines = DB::table('transaction_items as item')
                ->joinSub((clone $salesQuery)->select(['id', 'business_date', 'source_system'])->toBase(), 'selected_sale', 'selected_sale.id', '=', 'item.transaction_id')
                ->join('products as product', function ($join) {
                    $join->on('product.id', '=', 'item.product_id')->on('product.business_id', '=', 'item.business_id');
                })
                ->leftJoin('categories as category', function ($join) {
                    $join->on('category.id', '=', 'product.category_id')->on('category.business_id', '=', 'product.business_id');
                })
                ->where('item.business_id', $business->id)
                ->select([
                    'item.id as item_id', 'selected_sale.business_date', 'selected_sale.source_system',
                    'item.quantity', 'item.unit_price', 'item.line_discount', 'item.unit_cost',
                    'item.reported_gross', 'item.reported_cogs',
                    'product.id as product_id', 'product.sku', 'product.name as product_name',
                    'category.id as category_id', 'category.name as category_name',
                ])->lazyById(500, 'item.id', 'item_id');

            foreach ($lines as $line) {
                $date = (string) $line->business_date;
                $ym = substr($date, 0, 7);
                $qty = $this->decimal($line->quantity, 3);
                ['gross' => $gross, 'net' => $net, 'discount' => $discScaled, 'cost' => $cost] = TransactionAmounts::calculate($line, $scale);

                $detailedDates[$date][(string) $line->source_system] = true;
                $recordedDates[$date] = true;

                if ($date < $from) {
                    $previousLineCount++;
                    $previousGrossSales = $previousGrossSales->plus($gross);
                    $previousDiscounts = $previousDiscounts->plus($discScaled);
                    $previousNet = $previousNet->plus($net);
                    $previousQuantity = $previousQuantity->plus($qty);
                    $previousHasQuantity = true;
                    if ($cost !== null) {
                        $previousCostedLines++;
                        $previousCost = $previousCost->plus($cost);
                    }

                    $previousDaily[$date] ??= ['revenue' => BigDecimal::zero(), 'cost' => BigDecimal::zero(), 'lines' => 0, 'costed' => 0];
                    $previousDaily[$date]['revenue'] = $previousDaily[$date]['revenue']->plus($net);
                    $previousDaily[$date]['lines']++;
                    if ($cost !== null) {
                        $previousDaily[$date]['cost'] = $previousDaily[$date]['cost']->plus($cost);
                        $previousDaily[$date]['costed']++;
                    }

                    $previousMonthly[$ym] ??= ['month' => $ym, 'revenue' => BigDecimal::zero(), 'cost' => BigDecimal::zero(), 'lines' => 0, 'costed' => 0, 'days' => []];
                    $previousMonthly[$ym]['revenue'] = $previousMonthly[$ym]['revenue']->plus($net);
                    $previousMonthly[$ym]['lines']++;
                    $previousMonthly[$ym]['days'][$date] = true;
                    if ($cost !== null) {
                        $previousMonthly[$ym]['cost'] = $previousMonthly[$ym]['cost']->plus($cost);
                        $previousMonthly[$ym]['costed']++;
                    }

                    $pid = 'p:'.$line->product_id;
                    $previousProducts[$pid] ??= [
                        'id' => (int) $line->product_id,
                        'name' => (string) $line->product_name,
                        'sku' => (string) $line->sku,
                        'category' => (string) ($line->category_name ?? 'Uncategorized'),
                        'revenue' => BigDecimal::zero(),
                        'gross_sales' => BigDecimal::zero(),
                        'discounts' => BigDecimal::zero(),
                        'quantity' => BigDecimal::zero(),
                        'has_quantity' => true,
                        'lines' => 0,
                        'cost' => BigDecimal::zero(),
                        'costed' => 0,
                    ];
                    $previousProducts[$pid]['revenue'] = $previousProducts[$pid]['revenue']->plus($net);
                    $previousProducts[$pid]['gross_sales'] = $previousProducts[$pid]['gross_sales']->plus($gross);
                    $previousProducts[$pid]['discounts'] = $previousProducts[$pid]['discounts']->plus($discScaled);
                    $previousProducts[$pid]['quantity'] = $previousProducts[$pid]['quantity']->plus($qty);
                    $previousProducts[$pid]['lines']++;
                    if ($cost !== null) {
                        $previousProducts[$pid]['cost'] = $previousProducts[$pid]['cost']->plus($cost);
                        $previousProducts[$pid]['costed']++;
                    }

                    continue;
                }

                $lineCount++;
                $grossSales = $grossSales->plus($gross);
                $totalDiscounts = $totalDiscounts->plus($discScaled);
                $totalNet = $totalNet->plus($net);
                if ($cost !== null) {
                    $costedLines++;
                    $totalCost = $totalCost->plus($cost);
                }

                $daily[$date] ??= ['revenue' => BigDecimal::zero(), 'cost' => BigDecimal::zero(), 'lines' => 0, 'costed' => 0];
                $daily[$date]['revenue'] = $daily[$date]['revenue']->plus($net);
                $daily[$date]['lines']++;
                if ($cost !== null) {
                    $daily[$date]['cost'] = $daily[$date]['cost']->plus($cost);
                    $daily[$date]['costed']++;
                }

                $monthly[$ym] ??= ['month' => $ym, 'revenue' => BigDecimal::zero(), 'cost' => BigDecimal::zero(), 'lines' => 0, 'costed' => 0, 'days' => []];
                $monthly[$ym]['revenue'] = $monthly[$ym]['revenue']->plus($net);
                $monthly[$ym]['lines']++;
                $monthly[$ym]['days'][$date] = true;
                if ($cost !== null) {
                    $monthly[$ym]['cost'] = $monthly[$ym]['cost']->plus($cost);
                    $monthly[$ym]['costed']++;
                }

                $pid = 'p:'.$line->product_id;
                $products[$pid] ??= [
                    'id' => (int) $line->product_id,
                    'name' => (string) $line->product_name,
                    'sku' => (string) $line->sku,
                    'category' => (string) ($line->category_name ?? 'Uncategorized'),
                    'revenue' => BigDecimal::zero(),
                    'gross_sales' => BigDecimal::zero(),
                    'discounts' => BigDecimal::zero(),
                    'cost' => BigDecimal::zero(),
                    'quantity' => BigDecimal::zero(),
                    'has_quantity' => true,
                    'lines' => 0,
                    'costed' => 0,
                    'first_date' => $date,
                    'last_date' => $date,
                    'months' => [],
                ];
                $products[$pid]['revenue'] = $products[$pid]['revenue']->plus($net);
                $products[$pid]['gross_sales'] = $products[$pid]['gross_sales']->plus($gross);
                $products[$pid]['discounts'] = $products[$pid]['discounts']->plus($discScaled);
                $products[$pid]['quantity'] = $products[$pid]['quantity']->plus($qty);
                $products[$pid]['lines']++;
                if ($cost !== null) {
                    $products[$pid]['cost'] = $products[$pid]['cost']->plus($cost);
                    $products[$pid]['costed']++;
                }
                if ($date < $products[$pid]['first_date']) {
                    $products[$pid]['first_date'] = $date;
                }
                if ($date > $products[$pid]['last_date']) {
                    $products[$pid]['last_date'] = $date;
                }
                $products[$pid]['months'][$ym] = ($products[$pid]['months'][$ym] ?? BigDecimal::zero())->plus($net);

                $cid = 'c:'.((int) ($line->category_id ?? 0));
                $categories[$cid] ??= [
                    'name' => (string) ($line->category_name ?? 'Uncategorized'),
                    'revenue' => BigDecimal::zero(),
                    'gross_sales' => BigDecimal::zero(),
                    'discounts' => BigDecimal::zero(),
                    'cost' => BigDecimal::zero(),
                    'lines' => 0,
                    'costed' => 0,
                    'products' => [],
                ];
                $categories[$cid]['revenue'] = $categories[$cid]['revenue']->plus($net);
                $categories[$cid]['gross_sales'] = $categories[$cid]['gross_sales']->plus($gross);
                $categories[$cid]['discounts'] = $categories[$cid]['discounts']->plus($discScaled);
                $categories[$cid]['lines']++;
                $categories[$cid]['products'][$pid] = true;
                if ($cost !== null) {
                    $categories[$cid]['cost'] = $categories[$cid]['cost']->plus($cost);
                    $categories[$cid]['costed']++;
                }
            }
        }

        // Incorporate sales_summaries: strictly undated rows when $isUndated, else strictly dated non-overlapping rows!
        $summaryQuery = $this->analytics->committedSummaries($business, $source, $revision);
        if ($isUndated) {
            $summaryQuery->whereNull('period_start');
        } else {
            $summaryQuery->whereNotNull('period_start')
                ->whereNotNull('period_end')
                ->where('period_end', '>=', $queryStart)
                ->where('period_start', '<=', $to);
        }
        $summaries = $summaryQuery->orderBy('id')->cursor();

        $declaredSources = $this->analytics->declaredSources(
            $this->analytics->committedImports($business, $source, $revision)->get(['source_system', 'ingestion_metadata']),
        );
        $summarySyntheticId = -1;
        foreach ($summaries as $row) {
            $anchor = null;
            $ym = null;
            $pStart = null;
            $pEnd = null;
            if (! $isUndated) {
                $pStart = (string) $row->period_start;
                $pEnd = (string) $row->period_end;
                $cStart = max($queryStart, $pStart);
                $cEnd = min($to, $pEnd);
                if ($cStart > $cEnd) {
                    continue;
                }
                if ($pStart < $queryStart || $pEnd > $to || ($pStart < $from && $pEnd >= $from)) {
                    continue;
                }

                $overlap = false;
                $sNum = SalesWindow::dayNumber($cStart);
                $eNum = SalesWindow::dayNumber($cEnd);
                for ($d = $sNum; $d <= $eNum; $d++) {
                    if ($this->analytics->hasSummaryOverlap((string) $row->source_system, $detailedDates[SalesWindow::date($d)->toDateString()] ?? [], $declaredSources)) {
                        $overlap = true;
                        break;
                    }
                }
                if ($overlap) {
                    continue;
                }
                $anchor = $pStart >= $queryStart && $pStart <= $to ? $pStart : $cEnd;
                $ym = substr($anchor, 0, 7);
            }

            $net = $this->decimal($row->net_revenue, 4)->toScale($scale, RoundingMode::HalfUp);
            $gross = $row->gross_revenue !== null
                ? $this->decimal($row->gross_revenue, 4)->toScale($scale, RoundingMode::HalfUp)
                : $net;
            $disc = $row->discount_amount !== null
                ? $this->decimal($row->discount_amount, 4)->toScale($scale, RoundingMode::HalfUp)
                : BigDecimal::zero();
            $cost = $row->total_cost === null ? null : $this->decimal($row->total_cost, 4)->toScale($scale, RoundingMode::HalfUp);
            $qty = $row->units_sold === null ? null : $this->decimal($row->units_sold, 3);
            $isPreviousSummary = ! $isUndated && $pEnd !== null && $pEnd < $from;

            if ($isPreviousSummary) {
                $previousLineCount++;
                $previousGrossSales = $previousGrossSales->plus($gross);
                $previousDiscounts = $previousDiscounts->plus($disc);
                $previousNet = $previousNet->plus($net);
                if ($qty !== null) {
                    $previousQuantity = $previousQuantity->plus($qty);
                    $previousHasQuantity = true;
                }
                if ($cost !== null) {
                    $previousCostedLines++;
                    $previousCost = $previousCost->plus($cost);
                }

                if ($anchor !== null && $ym !== null) {
                    if ($row->granularity === 'daily') {
                        $previousDaily[$anchor] ??= ['revenue' => BigDecimal::zero(), 'cost' => BigDecimal::zero(), 'lines' => 0, 'costed' => 0];
                        $previousDaily[$anchor]['revenue'] = $previousDaily[$anchor]['revenue']->plus($net);
                        $previousDaily[$anchor]['lines']++;
                        if ($cost !== null) {
                            $previousDaily[$anchor]['cost'] = $previousDaily[$anchor]['cost']->plus($cost);
                            $previousDaily[$anchor]['costed']++;
                        }
                    }

                    $previousMonthly[$ym] ??= ['month' => $ym, 'revenue' => BigDecimal::zero(), 'cost' => BigDecimal::zero(), 'lines' => 0, 'costed' => 0, 'days' => []];
                    $previousMonthly[$ym]['revenue'] = $previousMonthly[$ym]['revenue']->plus($net);
                    $previousMonthly[$ym]['lines']++;
                    $previousMonthly[$ym]['days'][$anchor] = true;
                    if ($cost !== null) {
                        $previousMonthly[$ym]['cost'] = $previousMonthly[$ym]['cost']->plus($cost);
                        $previousMonthly[$ym]['costed']++;
                    }
                }

                if (is_string($row->product_label) && trim($row->product_label) !== '') {
                    $pLabel = trim($row->product_label);
                    $pid = 'sp:'.mb_strtolower($pLabel);
                    $previousProducts[$pid] ??= [
                        'id' => $summarySyntheticId--,
                        'name' => $pLabel,
                        'sku' => null,
                        'category' => is_string($row->category_label) && trim($row->category_label) !== '' ? trim($row->category_label) : 'Uncategorized',
                        'revenue' => BigDecimal::zero(),
                        'gross_sales' => BigDecimal::zero(),
                        'discounts' => BigDecimal::zero(),
                        'cost' => BigDecimal::zero(),
                        'quantity' => BigDecimal::zero(),
                        'has_quantity' => false,
                        'lines' => 0,
                        'costed' => 0,
                    ];
                    $previousProducts[$pid]['revenue'] = $previousProducts[$pid]['revenue']->plus($net);
                    $previousProducts[$pid]['gross_sales'] = $previousProducts[$pid]['gross_sales']->plus($gross);
                    $previousProducts[$pid]['discounts'] = $previousProducts[$pid]['discounts']->plus($disc);
                    $previousProducts[$pid]['lines']++;
                    if ($qty !== null) {
                        $previousProducts[$pid]['quantity'] = $previousProducts[$pid]['quantity']->plus($qty);
                        $previousProducts[$pid]['has_quantity'] = true;
                    }
                    if ($cost !== null) {
                        $previousProducts[$pid]['cost'] = $previousProducts[$pid]['cost']->plus($cost);
                        $previousProducts[$pid]['costed']++;
                    }
                }

                continue;
            }

            $lineCount++;
            $summaryLines++;
            $grossMissing += (int) ($row->gross_revenue === null);
            $discountsMissing += (int) ($row->discount_amount === null);
            if ($row->returns_refunds !== null) {
                $refundsReported++;
                $totalRefunds = $totalRefunds->plus($this->decimal($row->returns_refunds, 4)->toScale($scale, RoundingMode::HalfUp));
            }
            $grossSales = $grossSales->plus($gross);
            $totalDiscounts = $totalDiscounts->plus($disc);
            $totalNet = $totalNet->plus($net);
            if ($cost !== null) {
                $costedLines++;
                $totalCost = $totalCost->plus($cost);
            }

            if ($anchor !== null && $ym !== null) {
                if ($row->granularity === 'daily') {
                    $daily[$anchor] ??= ['revenue' => BigDecimal::zero(), 'cost' => BigDecimal::zero(), 'lines' => 0, 'costed' => 0];
                    $daily[$anchor]['revenue'] = $daily[$anchor]['revenue']->plus($net);
                    $daily[$anchor]['lines']++;
                    if ($cost !== null) {
                        $daily[$anchor]['cost'] = $daily[$anchor]['cost']->plus($cost);
                        $daily[$anchor]['costed']++;
                    }
                }

                $monthly[$ym] ??= ['month' => $ym, 'revenue' => BigDecimal::zero(), 'cost' => BigDecimal::zero(), 'lines' => 0, 'costed' => 0, 'days' => []];
                $monthly[$ym]['revenue'] = $monthly[$ym]['revenue']->plus($net);
                $monthly[$ym]['lines']++;
                $monthly[$ym]['days'][$anchor] = true;
                if ($cost !== null) {
                    $monthly[$ym]['cost'] = $monthly[$ym]['cost']->plus($cost);
                    $monthly[$ym]['costed']++;
                }
            }

            if (is_string($row->product_label) && trim($row->product_label) !== '') {
                $pLabel = trim($row->product_label);
                $pid = 'sp:'.mb_strtolower($pLabel);
                $products[$pid] ??= [
                    'id' => $summarySyntheticId--,
                    'name' => $pLabel,
                    'sku' => null,
                    'category' => is_string($row->category_label) && trim($row->category_label) !== '' ? trim($row->category_label) : 'Uncategorized',
                    'revenue' => BigDecimal::zero(),
                    'gross_sales' => BigDecimal::zero(),
                    'discounts' => BigDecimal::zero(),
                    'cost' => BigDecimal::zero(),
                    'quantity' => BigDecimal::zero(),
                    'has_quantity' => false,
                    'lines' => 0,
                    'costed' => 0,
                    'first_date' => $pStart,
                    'last_date' => $pEnd,
                    'months' => [],
                ];
                $products[$pid]['revenue'] = $products[$pid]['revenue']->plus($net);
                $products[$pid]['gross_sales'] = $products[$pid]['gross_sales']->plus($gross);
                $products[$pid]['discounts'] = $products[$pid]['discounts']->plus($disc);
                $products[$pid]['lines']++;
                if ($qty !== null) {
                    $products[$pid]['quantity'] = $products[$pid]['quantity']->plus($qty);
                    $products[$pid]['has_quantity'] = true;
                }
                if ($cost !== null) {
                    $products[$pid]['cost'] = $products[$pid]['cost']->plus($cost);
                    $products[$pid]['costed']++;
                }
                if ($ym !== null) {
                    $products[$pid]['months'][$ym] = ($products[$pid]['months'][$ym] ?? BigDecimal::zero())->plus($net);
                }
            }

            if (is_string($row->category_label) && trim($row->category_label) !== '') {
                $cLabel = trim($row->category_label);
                $cid = 'sc:'.mb_strtolower($cLabel);
                $categories[$cid] ??= [
                    'name' => $cLabel,
                    'revenue' => BigDecimal::zero(),
                    'gross_sales' => BigDecimal::zero(),
                    'discounts' => BigDecimal::zero(),
                    'cost' => BigDecimal::zero(),
                    'lines' => 0,
                    'costed' => 0,
                    'products' => [],
                ];
                $categories[$cid]['revenue'] = $categories[$cid]['revenue']->plus($net);
                $categories[$cid]['gross_sales'] = $categories[$cid]['gross_sales']->plus($gross);
                $categories[$cid]['discounts'] = $categories[$cid]['discounts']->plus($disc);
                $categories[$cid]['lines']++;
                if ($cost !== null) {
                    $categories[$cid]['cost'] = $categories[$cid]['cost']->plus($cost);
                    $categories[$cid]['costed']++;
                }
            }
        }

        ksort($daily);
        ksort($monthly);
        ksort($previousDaily);
        ksort($previousMonthly);

        $coverageStart = $previousFrom !== null && $previousFrom < $from ? $previousFrom : $from;
        $coverageWindow = new SalesWindow(
            $coverageStart,
            $to,
            (SalesWindow::dayNumber($to) - SalesWindow::dayNumber($coverageStart) + 1) > 366 ? 'week' : 'day',
            $source,
        );
        $availableSources = $this->analytics->sources($business);
        $sourceCount = $source === null ? count($availableSources) : 1;
        $coverageImports = $this->analytics->committedImports($business, $source, $revision)
            ->where(fn ($query) => $query
                ->where(fn ($q) => $q->whereNotNull('coverage_start')->whereNotNull('coverage_end')->where('coverage_start', '<=', $to)->where('coverage_end', '>=', $coverageStart))
                ->orWhereNotNull('confirmed_zero_dates'))
            ->get(['id', 'source_system', 'coverage_start', 'coverage_end', 'confirmed_zero_dates']);
        $confirmed = $this->salesCoverage->confirmedDays($coverageWindow, $sourceCount, $coverageImports);
        $confirmedDates = [];
        foreach (array_keys($confirmed) as $dayNumber) {
            $confirmedDates[SalesWindow::date((int) $dayNumber)->toDateString()] = true;
        }
        ksort($recordedDates);
        ksort($confirmedDates);

        return [
            'gross_sales' => $grossSales,
            'discounts' => $totalDiscounts,
            'refunds' => $totalRefunds,
            'summary_lines' => $summaryLines,
            'gross_missing' => $grossMissing,
            'discounts_missing' => $discountsMissing,
            'refunds_reported' => $refundsReported,
            'net_revenue' => $totalNet,
            'cost' => $totalCost,
            'line_count' => $lineCount,
            'costed_lines' => $costedLines,
            'daily' => $daily,
            'monthly' => $monthly,
            'products' => $products,
            'categories' => $categories,
            'previous_gross_sales' => $previousGrossSales,
            'previous_discounts' => $previousDiscounts,
            'previous_net_revenue' => $previousNet,
            'previous_cost' => $previousCost,
            'previous_line_count' => $previousLineCount,
            'previous_costed_lines' => $previousCostedLines,
            'previous_quantity' => $previousQuantity,
            'previous_has_quantity' => $previousHasQuantity,
            'previous_daily' => $previousDaily,
            'previous_monthly' => $previousMonthly,
            'previous_products' => $previousProducts,
            'recorded_dates' => $recordedDates,
            'confirmed_dates' => $confirmedDates,
        ];
    }

    /**
     * @param  array<string, mixed>  $summary
     * @param  array<string, mixed>  $coverage
     * @param  array<string, mixed>  $raw
     * @param  non-negative-int  $scale
     * @return array<string, mixed>
     */
    private function buildFinancials(
        array $summary,
        array $coverage,
        array $raw,
        string $from,
        string $to,
        int $scale,
        bool $isUndated = false,
        bool $aggregatePeriods = false,
    ): array {
        $hasData = $raw['line_count'] > 0;
        $allCosted = $hasData && $raw['costed_lines'] === $raw['line_count'];
        $grossStr = $hasData && $raw['gross_missing'] === 0 ? (string) $raw['gross_sales']->toScale($scale) : null;
        $discStr = $hasData && $raw['discounts_missing'] === 0 ? (string) $raw['discounts']->toScale($scale) : null;
        $refundStr = $raw['refunds_reported'] > 0 && $raw['refunds_reported'] === $raw['summary_lines'] ? (string) $raw['refunds']->toScale($scale) : null;
        $discRate = $grossStr !== null && $discStr !== null && $raw['gross_sales']->isPositive()
            ? (string) $raw['discounts']->multipliedBy(100)->dividedBy($raw['gross_sales'], 2, RoundingMode::HalfUp)
            : null;
        $cogsStr = $allCosted ? (string) $raw['cost']->toScale($scale) : null;
        $costCovPct = $raw['line_count'] > 0 ? round(($raw['costed_lines'] / $raw['line_count']) * 100, 1) : 0.0;
        $avgLine = $hasData
            ? (string) $raw['net_revenue']->dividedBy($raw['line_count'], $scale, RoundingMode::HalfUp)
            : null;

        // Build monthly series for charts and peak/trough/volatility analysis
        $monthlySeries = [];
        foreach ($aggregatePeriods && ($coverage['reporting_frequency'] ?? null) !== 'monthly' ? [] : $raw['monthly'] as $ym => $m) {
            $mProfit = $m['lines'] > 0 && $m['costed'] === $m['lines']
                ? (string) $m['revenue']->minus($m['cost'])->toScale($scale)
                : null;
            $mMargin = $mProfit !== null && $m['revenue']->isPositive()
                ? (string) $m['revenue']->minus($m['cost'])->multipliedBy(100)->dividedBy($m['revenue'], 2, RoundingMode::HalfUp)
                : null;
            $monthlySeries[] = [
                'month' => $ym,
                'revenue' => (string) $m['revenue']->toScale($scale),
                'gross_profit' => $mProfit,
                'gross_margin_pct' => $mMargin,
                'active_days' => $aggregatePeriods ? null : count($m['days']),
            ];
        }

        // Build weekly series (ISO Monday-Sunday) from daily records when available
        $weeklyBuckets = [];
        foreach ($aggregatePeriods ? [] : $raw['daily'] as $date => $d) {
            $weekStart = CarbonImmutable::parse($date, 'UTC')->startOfWeek(CarbonImmutable::MONDAY)->toDateString();
            $weeklyBuckets[$weekStart] ??= BigDecimal::zero();
            $weeklyBuckets[$weekStart] = $weeklyBuckets[$weekStart]->plus($d['revenue']);
        }
        ksort($weeklyBuckets);
        $weeklySeries = [];
        foreach ($weeklyBuckets as $wStart => $rev) {
            $weeklySeries[] = [
                'week_start' => $wStart,
                'week_end' => CarbonImmutable::parse($wStart, 'UTC')->addDays(6)->toDateString(),
                'revenue' => (string) $rev->toScale($scale),
            ];
        }

        // Volatility & peak/trough on monthly buckets if >= 3 months, else weekly if >= 3 weeks, else daily
        $seriesForStats = match (true) {
            count($monthlySeries) >= 3 => array_map(static fn (array $m) => ['label' => $m['month'], 'value' => (float) $m['revenue'], 'str' => $m['revenue']], $monthlySeries),
            count($weeklySeries) >= 3 => array_map(static fn (array $w) => ['label' => $w['week_start'].' to '.$w['week_end'], 'value' => (float) $w['revenue'], 'str' => $w['revenue']], $weeklySeries),
            ! $aggregatePeriods && count($raw['daily']) >= 2 => array_map(static fn (string $k, array $d) => ['label' => $k, 'value' => (float) $d['revenue']->toScale($scale)->__toString(), 'str' => (string) $d['revenue']->toScale($scale)], array_keys($raw['daily']), array_values($raw['daily'])),
            default => [],
        };

        $peak = null;
        $lowest = null;
        $volatilityCv = null;
        $volatilityLabel = 'Insufficient history';
        if ($seriesForStats !== []) {
            usort($seriesForStats, static fn ($a, $b) => $b['value'] <=> $a['value']);
            $peak = ['period' => $seriesForStats[0]['label'], 'revenue' => $seriesForStats[0]['str']];
            $last = $seriesForStats[count($seriesForStats) - 1];
            $lowest = ['period' => $last['label'], 'revenue' => $last['str']];

            if (count($seriesForStats) >= 3) {
                $vals = array_column($seriesForStats, 'value');
                $mean = array_sum($vals) / count($vals);
                if ($mean > 0) {
                    $variance = array_sum(array_map(static fn (float $v) => ($v - $mean) ** 2, $vals)) / count($vals);
                    $cv = round((sqrt($variance) / $mean) * 100, 2);
                    $volatilityCv = number_format($cv, 2, '.', '');
                    $volatilityLabel = match (true) {
                        $cv <= 15.0 => 'Stable',
                        $cv <= 30.0 => 'Moderate variation',
                        $cv <= 50.0 => 'Elevated volatility',
                        default => 'High volatility',
                    };
                }
            }
        }

        $monthlyAvg = ! $isUndated && count($monthlySeries) > 0
            ? (string) $raw['net_revenue']->dividedBy(count($monthlySeries), $scale, RoundingMode::HalfUp)
            : null;
        $weeklyAvg = ! $isUndated && count($weeklySeries) > 0
            ? (string) $raw['net_revenue']->dividedBy(count($weeklySeries), $scale, RoundingMode::HalfUp)
            : null;
        if ($isUndated) {
            $volatilityLabel = 'Unavailable (undated product summary)';
        }

        return [
            'is_undated' => $isUndated,
            'total_units_sold' => $summary['quantity'] ?? null,
            'gross_sales' => $grossStr,
            'discounts' => $discStr,
            'returns_refunds' => $refundStr,
            'revenue_bridge_complete' => $raw['summary_lines'] === 0 || $raw['refunds_reported'] === $raw['summary_lines'],
            'discount_rate_pct' => $discRate,
            'net_revenue' => $summary['revenue'],
            'cogs' => $cogsStr,
            'gross_profit' => $summary['gross_profit'],
            'gross_margin_pct' => $summary['gross_margin'],
            'transactions' => $summary['transactions'],
            'credit_notes' => $summary['credit_notes'] ?? null,
            'signed_credit_net' => $summary['signed_credit_net'] ?? null,
            'completed_sales_net' => $summary['completed_sales_net'] ?? null,
            'shipping' => $summary['shipping'] ?? null,
            'synthetic_transactions' => (bool) ($coverage['synthetic_transactions'] ?? false),
            'line_count' => (int) $summary['line_count'],
            'costed_lines' => (int) $summary['costed_lines'],
            'cost_coverage_pct' => $costCovPct,
            'average_transaction_value' => $summary['average_transaction_value'],
            'average_line_value' => $avgLine,
            'weekly_avg_revenue' => $weeklyAvg,
            'monthly_avg_revenue' => $monthlyAvg,
            'peak_period' => $peak,
            'lowest_period' => $lowest,
            'volatility_cv_pct' => $volatilityCv,
            'volatility_label' => $volatilityLabel,
            'monthly_series' => array_slice($monthlySeries, -24),
            'weekly_series' => array_slice($weeklySeries, -16),
            'unavailable_fields' => [
                'Net profit (operating expenses, payroll, rent, utilities, and taxes are not in sales CSVs)',
                'Cash flow, accounts receivable, and liquidity balances',
                'Inventory stock on hand, supplier lead times, and reorder points',
                'Verified customer demographics, acquisition cost, reasons for inactivity and permanent churn',
            ],
        ];
    }

    /**
     * Map the centralized diagnostics horizons into the stable, backward-compatible comparison shape.
     * A single guard governs every horizon: growth is withheld when recorded coverage is unequal by
     * more than 20 percentage points or when either window is less than half covered.
     *
     * @param  array<string, mixed>  $metrics
     * @param  array<string, mixed>  $diagnostics
     * @return list<array<string, mixed>>
     */
    private function buildComparisons(
        array $metrics,
        array $diagnostics,
        string $from,
        string $to,
        bool $isUndated = false,
    ): array {
        if ($isUndated) {
            return [[
                'key' => 'undated',
                'label' => 'Period-over-period revenue growth',
                'current_period' => 'Not provided (undated product summary)',
                'previous_period' => 'Unavailable',
                'current_revenue' => $metrics['summary']['revenue'],
                'previous_revenue' => null,
                'growth_pct' => null,
                'status' => 'unavailable',
                'note' => 'Reporting dates were not included in this product summary; revenue growth over time and historical trends cannot be computed.',
                'coverage' => null,
                'partial' => null,
            ]];
        }

        $items = [];
        foreach ((array) ($diagnostics['horizons']['items'] ?? []) as $item) {
            if (is_array($item) && isset($item['key'])) {
                $items[(string) $item['key']] = $item;
            }
        }

        $keys = [
            'full_window' => 'full_window',
            '30d' => 'recent_30d',
            '7d' => 'recent_7d',
            '90d' => 'recent_90d',
            'month_over_month' => 'month_over_month',
            '6m' => 'six_month',
            '12m' => 'twelve_month',
            'half_window' => 'half_comparison',
        ];

        $comparisons = [];
        foreach ($keys as $sourceKey => $legacyKey) {
            if (! isset($items[$sourceKey])) {
                continue;
            }
            $item = $items[$sourceKey];
            $comparisons[] = [
                'key' => $legacyKey,
                'label' => (string) ($item['label'] ?? $legacyKey),
                'current_period' => (string) ($item['current_period'] ?? ''),
                'previous_period' => (string) ($item['previous_period'] ?? ''),
                'current_revenue' => $item['current_revenue'] ?? null,
                'previous_revenue' => $item['previous_revenue'] ?? null,
                'growth_pct' => $item['growth_pct'] ?? null,
                'status' => (string) ($item['status'] ?? 'unavailable'),
                'note' => (string) ($item['note'] ?? ''),
                'coverage' => $item['coverage'] ?? null,
                'partial' => $item['partial'] ?? null,
            ];
        }

        if ($comparisons === []) {
            $fullStatus = (string) ($metrics['growth_status'] ?? 'unavailable');
            $comparisons[] = [
                'key' => 'full_window',
                'label' => 'Full reporting window vs. prior equal window',
                'current_period' => $from.' to '.$to,
                'previous_period' => ($metrics['previous']['from'] ?? '').' to '.($metrics['previous']['to'] ?? ''),
                'current_revenue' => $metrics['summary']['revenue'] ?? null,
                'previous_revenue' => $metrics['previous']['revenue'] ?? null,
                'growth_pct' => $metrics['growth'] ?? ($metrics['provisional_growth'] ?? null),
                'status' => $fullStatus,
                'note' => $metrics['growth_detail'] ?? ($fullStatus === 'unavailable' ? 'No prior comparable reporting window exists in committed data.' : ''),
                'coverage' => $metrics['growth_coverage'] ?? null,
                'partial' => null,
            ];
        }

        return $comparisons;
    }

    /**
     * @param  array<string, mixed>  $metrics
     * @param  array<string, mixed>  $raw
     * @param  array<string, mixed>  $coverage
     * @param  non-negative-int  $scale
     * @return array<string, mixed>
     */
    private function buildWeekdayAnalysis(array $metrics, array $raw, array $coverage, int $scale, bool $isUndated = false): array
    {
        if ($isUndated || ! empty($metrics['aggregate_periods_present']) || ($coverage['reporting_frequency'] ?? null) === 'monthly') {
            return [
                'supported' => false,
                'basis' => $isUndated ? 'undated' : 'aggregate_periods',
                'weekday_avg' => null,
                'weekend_avg' => null,
                'weekend_lift_pct' => null,
                'strongest_day' => null,
                'weakest_day' => null,
                'days' => [],
                'note' => 'Weekday patterns require sales dated at daily or receipt grain. Use complete reporting periods for these summaries.',
            ];
        }
        $confirmedProfile = $metrics['weekday_profile'] ?? [];
        $hasConfirmed = count(array_filter($confirmedProfile, static fn (array $row) => $row['average_revenue'] !== null)) >= 5;

        $basis = $hasConfirmed ? 'confirmed' : 'recorded';
        $days = [];

        if ($hasConfirmed) {
            foreach ($confirmedProfile as $row) {
                $days[] = [
                    'weekday' => $row['weekday'],
                    'observations' => (int) $row['days'],
                    'average_revenue' => $row['average_revenue'],
                ];
            }
        } elseif (count($raw['daily']) >= 28) {
            // Compute clearly labeled recorded-day weekday averages when >= 4 recorded occurrences exist
            $buckets = [];
            foreach ($raw['daily'] as $date => $d) {
                $dow = CarbonImmutable::parse($date, 'UTC')->dayOfWeekIso;
                $buckets[$dow] ??= ['total' => BigDecimal::zero(), 'count' => 0];
                $buckets[$dow]['total'] = $buckets[$dow]['total']->plus($d['revenue']);
                $buckets[$dow]['count']++;
            }
            foreach ([1 => 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as $idx => $label) {
                $b = $buckets[$idx] ?? null;
                $days[] = [
                    'weekday' => $label,
                    'observations' => $b['count'] ?? 0,
                    'average_revenue' => $b !== null && $b['count'] >= 4
                        ? (string) $b['total']->dividedBy($b['count'], $scale, RoundingMode::HalfUp)
                        : null,
                ];
            }
        }

        $usable = array_values(array_filter($days, static fn (array $d) => $d['average_revenue'] !== null));
        if (count($usable) < 5) {
            return [
                'supported' => false,
                'basis' => $basis,
                'weekday_avg' => null,
                'weekend_avg' => null,
                'weekend_lift_pct' => null,
                'strongest_day' => null,
                'weakest_day' => null,
                'days' => $days,
                'note' => 'Requires daily records with at least four observations per weekday.',
            ];
        }

        $weekdayVals = array_filter($usable, static fn (array $d) => ! in_array($d['weekday'], ['Saturday', 'Sunday'], true));
        $weekendVals = array_filter($usable, static fn (array $d) => in_array($d['weekday'], ['Saturday', 'Sunday'], true));

        $wdAvg = $weekdayVals !== []
            ? array_reduce($weekdayVals, static fn (BigDecimal $acc, array $d) => $acc->plus(BigDecimal::of((string) $d['average_revenue'])), BigDecimal::zero())
                ->dividedBy(count($weekdayVals), $scale, RoundingMode::HalfUp)
            : null;
        $weAvg = $weekendVals !== []
            ? array_reduce($weekendVals, static fn (BigDecimal $acc, array $d) => $acc->plus(BigDecimal::of((string) $d['average_revenue'])), BigDecimal::zero())
                ->dividedBy(count($weekendVals), $scale, RoundingMode::HalfUp)
            : null;

        $lift = ($wdAvg !== null && $weAvg !== null && $wdAvg->isPositive())
            ? (string) $weAvg->minus($wdAvg)->multipliedBy(100)->dividedBy($wdAvg, 2, RoundingMode::HalfUp)
            : null;

        usort($usable, static fn (array $a, array $b) => BigDecimal::of((string) $b['average_revenue'])->compareTo(BigDecimal::of((string) $a['average_revenue'])));

        return [
            'supported' => true,
            'basis' => $basis,
            'weekday_avg' => $wdAvg !== null ? (string) $wdAvg : null,
            'weekend_avg' => $weAvg !== null ? (string) $weAvg : null,
            'weekend_lift_pct' => $lift,
            'campaign_supported' => $basis === 'confirmed' && $lift !== null && abs((float) $lift) >= 15
                && $usable[0]['observations'] >= 8 && $usable[count($usable) - 1]['observations'] >= 8,
            'strongest_day' => $usable[0],
            'weakest_day' => $usable[count($usable) - 1],
            'days' => $days,
            'note' => $basis === 'confirmed'
                ? 'Calculated from confirmed calendar days (including verified zero-sales days).'
                : 'Calculated from active recorded sales days (provisional until reporting completeness is confirmed).',
        ];
    }

    /**
     * Build comprehensive product & category opportunity intelligence with documented median thresholds.
     *
     * @param  array<string, mixed>  $raw
     * @param  array<string, mixed>  $financials
     * @param  array<string, mixed>  $coverage
     * @param  non-negative-int  $scale
     * @return array<string, mixed>
     */
    private function buildProductIntelligence(array $raw, array $financials, array $coverage, int $scale): array
    {
        if ($raw['products'] === []) {
            return [
                'supported' => false,
                'total_products' => 0,
                'total_categories' => count($raw['categories']),
                'concentration' => ['top1_pct' => null, 'top3_pct' => null, 'top5_pct' => null],
                'thresholds' => ['median_revenue' => null, 'median_margin_pct' => null, 'methodology' => 'No product-level breakdown exists in this dataset.'],
                'top_by_revenue' => [],
                'top_by_quantity' => [],
                'top_by_profit' => [],
                'top_by_margin' => [],
                'lowest_by_revenue' => [],
                'lowest_by_margin' => [],
                'quadrants' => ['star' => [], 'revenue_driver' => [], 'profit_opportunity' => [], 'requires_review' => [], 'insufficient_info' => []],
                'categories' => [],
            ];
        }

        $totalRev = $raw['net_revenue'];
        $totalProfit = $raw['line_count'] > 0 && $raw['costed_lines'] === $raw['line_count']
            ? $raw['net_revenue']->minus($raw['cost'])
            : null;

        $enriched = [];
        foreach ($raw['products'] as $p) {
            $rev = $p['revenue'];
            $allCosted = $p['lines'] > 0 && $p['costed'] === $p['lines'];
            $profit = $allCosted ? $rev->minus($p['cost']) : null;
            $margin = $profit !== null && $rev->isPositive()
                ? (string) $profit->multipliedBy(100)->dividedBy($rev, 2, RoundingMode::HalfUp)
                : null;
            $revShare = $totalRev->isPositive()
                ? (string) $rev->multipliedBy(100)->dividedBy($totalRev, 2, RoundingMode::HalfUp)
                : null;
            $profitShare = $profit !== null && $totalProfit !== null && $totalProfit->isPositive()
                ? (string) $profit->multipliedBy(100)->dividedBy($totalProfit, 2, RoundingMode::HalfUp)
                : null;

            $enriched[] = [
                'id' => $p['id'],
                'name' => $p['name'],
                'sku' => $p['sku'],
                'category' => $p['category'],
                'revenue' => (string) $rev->toScale($scale),
                'revenue_num' => (float) $rev->toScale($scale)->__toString(),
                'quantity' => $p['has_quantity'] ? (string) $p['quantity']->toScale(3) : null,
                'quantity_num' => $p['has_quantity'] ? (float) $p['quantity']->toScale(3)->__toString() : null,
                'gross_profit' => $profit !== null ? (string) $profit->toScale($scale) : null,
                'profit_num' => $profit !== null ? (float) $profit->toScale($scale)->__toString() : null,
                'gross_margin_pct' => $margin,
                'margin_num' => $margin !== null ? (float) $margin : null,
                'revenue_share_pct' => $revShare,
                'profit_share_pct' => $profitShare,
                'active_months' => count($p['months']),
                'classification' => 'insufficient_info',
            ];
        }

        // Compute transparent internal median thresholds for quadrant classification
        $revs = array_column($enriched, 'revenue_num');
        sort($revs);
        $medianRev = $this->median($revs);

        $margins = array_values(array_filter(array_column($enriched, 'margin_num'), static fn ($m) => $m !== null));
        sort($margins);
        $medianMargin = $margins !== [] ? $this->median($margins) : null;

        $quadrants = ['star' => [], 'revenue_driver' => [], 'profit_opportunity' => [], 'requires_review' => [], 'insufficient_info' => []];

        foreach ($enriched as &$item) {
            if (count($enriched) < 2) {
                $item['classification'] = 'insufficient_info';
            } elseif ($medianMargin === null || $item['margin_num'] === null) {
                $item['classification'] = $item['revenue_num'] >= $medianRev ? 'revenue_driver' : 'insufficient_info';
            } elseif ($item['revenue_num'] >= $medianRev && $item['margin_num'] >= $medianMargin) {
                $item['classification'] = 'star';
            } elseif ($item['revenue_num'] >= $medianRev && $item['margin_num'] < $medianMargin) {
                $item['classification'] = 'revenue_driver';
            } elseif ($item['revenue_num'] < $medianRev && $item['margin_num'] >= $medianMargin) {
                $item['classification'] = 'profit_opportunity';
            } else {
                $item['classification'] = 'requires_review';
            }
            $quadrants[$item['classification']][] = $this->stripProductSortKeys($item);
        }
        unset($item);

        // Sort rankings cleanly
        $byRevenue = $enriched;
        usort($byRevenue, static fn ($a, $b) => $b['revenue_num'] <=> $a['revenue_num'] ?: strcmp($a['name'], $b['name']));

        $top1 = $totalRev->isPositive() && isset($byRevenue[0])
            ? (string) BigDecimal::of($byRevenue[0]['revenue'])->multipliedBy(100)->dividedBy($totalRev, 2, RoundingMode::HalfUp)
            : null;
        $top3Sum = array_reduce(array_slice($byRevenue, 0, 3), static fn (BigDecimal $acc, array $p) => $acc->plus(BigDecimal::of($p['revenue'])), BigDecimal::zero());
        $top5Sum = array_reduce(array_slice($byRevenue, 0, 5), static fn (BigDecimal $acc, array $p) => $acc->plus(BigDecimal::of($p['revenue'])), BigDecimal::zero());
        $top3 = $totalRev->isPositive() ? (string) $top3Sum->multipliedBy(100)->dividedBy($totalRev, 2, RoundingMode::HalfUp) : null;
        $top5 = $totalRev->isPositive() ? (string) $top5Sum->multipliedBy(100)->dividedBy($totalRev, 2, RoundingMode::HalfUp) : null;

        $byQty = array_values(array_filter($enriched, static fn ($p) => $p['quantity_num'] !== null));
        usort($byQty, static fn ($a, $b) => ($b['quantity_num'] ?? 0) <=> ($a['quantity_num'] ?? 0) ?: strcmp($a['name'], $b['name']));

        $byProfit = array_values(array_filter($enriched, static fn ($p) => $p['profit_num'] !== null));
        usort($byProfit, static fn ($a, $b) => ($b['profit_num'] ?? 0) <=> ($a['profit_num'] ?? 0) ?: strcmp($a['name'], $b['name']));

        $byMargin = array_values(array_filter($enriched, static fn ($p) => $p['margin_num'] !== null));
        usort($byMargin, static fn ($a, $b) => ($b['margin_num'] ?? 0) <=> ($a['margin_num'] ?? 0) ?: strcmp($a['name'], $b['name']));

        $lowRev = array_reverse($byRevenue);
        $lowMargin = array_reverse($byMargin);

        // Sort each quadrant by revenue desc and keep top 6
        foreach ($quadrants as $qKey => $list) {
            usort($list, static fn ($a, $b) => (float) $b['revenue'] <=> (float) $a['revenue']);
            $quadrants[$qKey] = array_slice($list, 0, 6);
        }

        // Category performance summary
        $cats = [];
        foreach ($raw['categories'] as $c) {
            $cRev = $c['revenue'];
            $cAllCosted = $c['lines'] > 0 && $c['costed'] === $c['lines'];
            $cProfit = $cAllCosted ? $cRev->minus($c['cost']) : null;
            $cMargin = $cProfit !== null && $cRev->isPositive()
                ? (string) $cProfit->multipliedBy(100)->dividedBy($cRev, 2, RoundingMode::HalfUp)
                : null;
            $cShare = $totalRev->isPositive()
                ? (string) $cRev->multipliedBy(100)->dividedBy($totalRev, 2, RoundingMode::HalfUp)
                : null;
            $cats[] = [
                'name' => $c['name'],
                'revenue' => (string) $cRev->toScale($scale),
                'revenue_share_pct' => $cShare,
                'gross_profit' => $cProfit !== null ? (string) $cProfit->toScale($scale) : null,
                'gross_margin_pct' => $cMargin,
                'product_count' => count($c['products']),
            ];
        }
        usort($cats, static fn ($a, $b) => (float) $b['revenue'] <=> (float) $a['revenue'] ?: strcmp($a['name'], $b['name']));

        $strip = fn (array $arr, int $limit) => array_map([$this, 'stripProductSortKeys'], array_slice($arr, 0, $limit));

        return [
            'supported' => true,
            'total_products' => count($enriched),
            'total_categories' => count($cats),
            'concentration' => [
                'top1_pct' => $top1,
                'top3_pct' => $top3,
                'top5_pct' => $top5,
            ],
            'thresholds' => [
                'median_revenue' => number_format($medianRev, $scale, '.', ''),
                'median_margin_pct' => $medianMargin !== null ? number_format($medianMargin, 2, '.', '') : null,
                'methodology' => $medianMargin !== null
                    ? 'Products are benchmarked internally against the catalog median net revenue ('.number_format($medianRev, $scale).') and median gross margin ('.number_format($medianMargin, 2).'%). Low recorded sales may reflect stockouts, launch timing, or incomplete records rather than poor demand.'
                    : 'Unit costs are unavailable for catalog-wide benchmarking; products are grouped by net revenue relative to the catalog median ('.number_format($medianRev, $scale).').',
            ],
            'top_by_revenue' => $strip($byRevenue, 10),
            'top_by_quantity' => $strip($byQty, 5),
            'top_by_profit' => $strip($byProfit, 5),
            'top_by_margin' => $strip($byMargin, 5),
            'lowest_by_revenue' => count($enriched) > 5 ? $strip($lowRev, 5) : [],
            'lowest_by_margin' => count($byMargin) > 5 ? $strip($lowMargin, 5) : [],
            'quadrants' => $quadrants,
            'categories' => array_slice($cats, 0, 10),
        ];
    }

    /**
     * @param  non-negative-int  $scale
     * @return array<string, mixed>
     */
    private function buildForecastInterpretation(Forecast $forecast, string $currency, int $scale): array
    {
        $data = $forecast->forecast_and_evaluation;
        $granularity = (string) ($data['granularity'] ?? 'week');
        $unit = $granularity === 'month' ? 'month' : 'week';
        $unitPlural = $granularity === 'month' ? 'months' : 'weeks';
        $basis = RevenueForecasts::isRecorded($forecast->forecast_spec_key)
            || (RevenueForecasts::isMonthly($forecast->forecast_spec_key) && ! ($data['confirmed_complete'] ?? false))
            ? 'recorded'
            : 'confirmed';

        if ($forecast->status !== ForecastStatus::Ready || empty($data['projection'])) {
            $isUndatedReason = ($data['reason'] ?? null) === 'undated_product_summary';
            $unsupportedGrain = ($data['reason'] ?? null) === 'unsupported_forecast_grain';

            return [
                'ready' => false,
                'basis' => $isUndatedReason ? 'undated' : $basis,
                'granularity' => $isUndatedReason ? 'undated' : $granularity,
                'model' => null,
                'horizon_total' => null,
                'mae' => null,
                'rmse' => null,
                'mape' => null,
                'reliability_label' => match (true) {
                    $isUndatedReason => 'Unavailable (undated product summary)',
                    $unsupportedGrain => 'Unavailable at this reporting grain',
                    default => 'Insufficient history',
                },
                'plain_english' => $data['message']
                    ?? 'Forecasting requires at least '.($data['required_weeks'] ?? 16).' consecutive complete '.$unitPlural.' ('.$data['eligible_weeks'].' available through '.$forecast->cutoff_date.'). Confirm coverage or upload additional historical periods to unlock revenue projections.',
                'limitations' => [
                    $isUndatedReason
                        ? 'No time-series observations were fabricated from undated product totals.'
                        : ($unsupportedGrain ? 'The selected periods cannot form one consistent forecast series.' : 'Consecutive historical observations are below the statistical minimum.'),
                ],
                'implications' => $isUndatedReason
                    ? 'Use verified product revenue, units sold, and gross profitability insights to plan merchandising pilots, and begin logging dated sales exports to unlock statistical forecasting.'
                    : 'Use actual recorded baseline revenue for near-term planning until sufficient consecutive history is verified.',
            ];
        }

        $projTotal = array_reduce($data['projection'], static fn (BigDecimal $acc, array $p) => $acc->plus(BigDecimal::of((string) $p['value'])), BigDecimal::zero());
        $modelsByKey = array_column($data['models'], null, 'model');
        $selected = $data['model'] !== null ? ($modelsByKey[$data['model']] ?? null) : null;
        $mae = $selected['mae'] ?? null;
        $rmse = $selected['rmse'] ?? null;
        $mape = $selected['mape'] ?? null;
        $evaluation = $data['evaluation'] ?? null;
        $hasRange = ! empty(array_filter($data['projection'], static fn (array $p) => $p['lower'] !== null && $p['upper'] !== null));

        $mapeNum = $mape !== null ? (float) $mape : null;
        $reliability = match (true) {
            $mapeNum === null => 'Moderate (MAPE unavailable due to zero-revenue holdout)',
            $mapeNum <= 10.0 => 'High historical consistency',
            $mapeNum <= 20.0 => 'Moderate planning reliability',
            $mapeNum <= 35.0 => 'Elevated uncertainty — planning estimate only',
            default => 'High uncertainty — directional reference only',
        };

        $count = count($data['projection']);
        $first = $data['projection'][0]['from'];
        $last = $data['projection'][$count - 1]['to'];
        $plain = sprintf(
            'Using %s across %d consecutive %s %s through %s, projected revenue for the next %d %s (%s to %s) totals %s %s.',
            $data['model_label'] ?? 'statistical baseline',
            (int) $data['eligible_weeks'],
            $basis === 'recorded' ? 'recorded' : 'confirmed',
            $unitPlural,
            $forecast->cutoff_date,
            $count,
            $unitPlural,
            $first,
            $last,
            $currency,
            number_format((float) $projTotal->toScale($scale)->__toString(), $scale),
        );
        if ($evaluation !== null && $mae !== null) {
            $plain .= sprintf(' Across %d rolling cutoffs at a %d-%s horizon, this model had the lowest MAE (%s %s). WAPE was %s and signed bias was %s.',
                $evaluation['origins'], $evaluation['horizon'], $unit, $currency, $mae,
                isset($selected['wape']) ? $selected['wape'].'%' : 'unavailable',
                isset($selected['bias_pct']) ? $selected['bias_pct'].'%' : 'unavailable');
        } elseif ($mape !== null) {
            $plain .= sprintf(
                ' Historical holdout mean absolute percentage error (MAPE) was %s%% (MAE %s %s), indicating that actual sales may vary meaningfully around this projection. Treat it as a planning benchmark rather than a guaranteed outcome.',
                $mape,
                $currency,
                number_format((float) $mae, $scale),
            );
        } elseif ($mae !== null) {
            $plain .= sprintf(' Historical holdout MAE was %s %s (MAPE is unavailable when a holdout %s has zero revenue).', $currency, number_format((float) $mae, $scale), $unit);
        }

        $structural = $data['structural_change'] ?? null;
        $wapeNum = isset($selected['wape']) && $selected['wape'] !== null ? (float) $selected['wape'] : null;
        $highError = ($mapeNum !== null && $mapeNum >= 25.0) || ($wapeNum !== null && $wapeNum >= 25.0);
        $uncertaintyDisclosure = $highError ? [
            'elevated' => true,
            'severity' => ($mapeNum !== null && $mapeNum >= 35.0) || ($wapeNum !== null && $wapeNum >= 30.0) ? 'high' : 'moderate',
            'headline' => sprintf(
                'High forecast uncertainty (historical MAPE %s%%, MAE %s %s) — directional reference only',
                $mape ?? 'n/a',
                $currency,
                $mae !== null ? number_format((float) $mae, $scale) : 'n/a',
            ),
            'points' => array_values(array_filter([
                'Historical financial figures in this report are verified accounting totals from recorded sales, whereas forward projections carry high statistical uncertainty — historical accuracy does not equal forecast accuracy.',
                'Statistical projections are directional planning estimates, not guaranteed sales outcomes or fixed revenue commitments.',
                sprintf('A historical MAPE of %s%% reduces point-forecast reliability for tight purchasing, staffing, or fixed-cost commitments; maintain operational buffers and verify closed actuals at each period close.', $mape ?? 'n/a'),
                ($structural['detected'] ?? false)
                    ? 'A structural shift was detected in recent trading (such as account concentration or channel mix changes), which weakens purely historical time-series extrapolation.'
                    : 'Structural shifts in customer accounts, pricing, or sales channels can weaken historical time-series extrapolation.',
            ])),
        ] : null;
        $analyticalBoundaries = [
            'confirmed_actuals' => 'Verified historical sales totals reconciled directly from committed CSV records.',
            'statistical_point_forecast' => sprintf('Deterministic %s projection selected via causal historical backtesting (not an AI guess or business commitment).', $data['model_label'] ?? 'statistical model'),
            'historical_error_range' => $hasRange
                ? sprintf('Empirical upper/lower band derived from %d prior holdout test blocks — not a calibrated probability confidence interval.', (int) ($data['range_blocks'] ?? 0))
                : 'Unavailable until at least 8 prior holdout test blocks exist.',
            'conditional_operating_scenarios' => 'What-if stress tests (Section 11 and Historical Operating Scenarios) exploring explicit owner assumptions — separate from statistical forecasts.',
        ];
        $limitations = array_values(array_filter([
            $basis === 'recorded' ? 'Generated on recorded-sales basis because reporting completeness is not yet confirmed; missing dates could shift the projection.' : null,
            $highError ? sprintf('High forecast error disclosure: historical MAPE is %s%% (MAE %s %s). Historical financial accounting accuracy is distinct from forward forecast accuracy; treat projections as directional estimates rather than commitments.', $mape ?? 'n/a', $currency, $mae !== null ? number_format((float) $mae, $scale) : 'n/a') : null,
            ($structural['detected'] ?? false) ? ($structural['note'] ?? 'A recent operating-level shift was detected in trailing weekly actuals; pair the statistical point forecast with conditional scenarios.') : null,
            'Statistical time-series models extrapolate historical patterns only and cannot anticipate unscheduled promotions, stockouts, closures, or external market changes.',
            $hasRange ? 'Historical error ranges reflect observed errors from '.($data['range_blocks'] ?? 0).' prior test blocks — not statistically calibrated probability intervals.' : 'Historical error ranges require at least 8 prior holdout test blocks.',
        ]));

        return [
            'ready' => true,
            'basis' => $basis,
            'granularity' => $granularity,
            'model' => $data['model_label'],
            'cutoff' => $forecast->cutoff_date,
            'horizon_count' => $count,
            'horizon_unit' => $unitPlural,
            'horizon_total' => (string) $projTotal->toScale($scale),
            'mae' => $mae,
            'rmse' => $rmse,
            'mape' => $mape,
            'evaluation' => $evaluation,
            'wape' => $selected['wape'] ?? null,
            'bias_pct' => $selected['bias_pct'] ?? null,
            'baseline_mae' => $modelsByKey['naive']['mae'] ?? null,
            'training_window_comparison' => $data['training_window_comparison'] ?? null,
            'structural_change' => $structural,
            'uncertainty_disclosure' => $uncertaintyDisclosure,
            'analytical_boundaries' => $analyticalBoundaries,
            'has_range' => $hasRange,
            'reliability_label' => $reliability,
            'plain_english' => $plain,
            'limitations' => $limitations,
            'implications' => match (true) {
                ($mapeNum !== null && $mapeNum > 35.0) || (float) ($selected['wape'] ?? 0) > 30.0 => 'Use this series for directional review. Require confirmed recent sales and an operational buffer before committing inventory, staffing or campaign spend.',
                $mapeNum !== null && $mapeNum > 25.0 => 'Keep inventory and campaign spend flexible. Review actuals at each period close against the historical MAE.',
                default => 'Use the projected baseline for staffing and promotional planning. Compare actuals at each period close with the historical MAE benchmark.',
            },
        ];
    }

    /**
     * Mira's structured Evidence Capability Matrix — prevents downstream agents from claiming unsupported analyses.
     *
     * @param  array<string, mixed>  $summary
     * @param  array<string, mixed>  $coverage
     * @param  array<string, mixed>  $products
     * @param  array<string, mixed>  $weekday
     * @param  list<array<string, mixed>>  $comparisons
     * @return list<array{key: string, label: string, status: string, reason: string}>
     */
    private function buildCapabilities(
        array $summary,
        array $coverage,
        array $products,
        array $weekday,
        Forecast $forecast,
        array $comparisons,
        bool $isUndated = false,
    ): array {
        $confirmed = ($coverage['status'] ?? '') === 'confirmed';
        $hasCost = $summary['gross_profit'] !== null;
        $synthetic = (bool) ($coverage['synthetic_transactions'] ?? false);
        $hasTx = $summary['transactions'] !== null;
        $invoiceExport = (bool) ($coverage['invoice_export_without_line_ids'] ?? false);
        $hasGrowth = ! $isUndated && ! empty(array_filter($comparisons, static fn (array $c) => $c['growth_pct'] !== null));

        return [
            [
                'key' => 'revenue_analysis',
                'label' => $isUndated ? 'Aggregate product revenue analysis' : 'Revenue & trend analysis',
                'status' => $summary['revenue'] !== null ? (($confirmed || $isUndated) ? 'supported' : 'provisional') : 'unsupported',
                'reason' => $summary['revenue'] === null
                    ? 'No sales revenue recorded in this reporting window.'
                    : ($isUndated ? 'Verified across aggregated product sales totals (reporting period not provided; chronological trends excluded).' : ($confirmed ? 'Verified across complete confirmed coverage.' : 'Supported from recorded sales; confirm completeness to lock official totals.')),
            ],
            [
                'key' => 'gross_profit_analysis',
                'label' => 'Gross profit & margin analysis',
                'status' => $hasCost ? (($confirmed || $isUndated) ? 'supported' : 'provisional') : 'unsupported',
                'reason' => $hasCost
                    ? 'Product costs are verified for all '.$summary['line_count'].' recorded '.($isUndated ? 'product summary rows.' : 'lines.')
                    : 'Product costs are missing on '.max(0, (int) $summary['line_count'] - (int) $summary['costed_lines']).' of '.$summary['line_count'].' rows.',
            ],
            [
                'key' => 'revenue_growth',
                'label' => 'Period-over-period revenue growth',
                'status' => $hasGrowth ? ($confirmed ? 'supported' : 'provisional') : 'unsupported',
                'reason' => $isUndated
                    ? 'Reporting dates are not included in this product summary; revenue growth over time is unavailable.'
                    : ($hasGrowth
                        ? ($confirmed ? 'Confirmed across comparable periods.' : 'Available as provisional comparison on recorded periods.')
                        : 'No comparable prior period exists in committed sales data.'),
            ],
            [
                'key' => 'product_performance',
                'label' => 'Product & category intelligence',
                'status' => $products['supported'] ? (($confirmed || $isUndated) ? 'supported' : 'provisional') : 'unsupported',
                'reason' => $products['supported']
                    ? $products['total_products'].' product(s) across '.$products['total_categories'].' categor'.($products['total_categories'] === 1 ? 'y' : 'ies').' analyzed.'
                    : 'Dataset contains aggregate revenue only without product or SKU breakdown.',
            ],
            [
                'key' => 'transaction_basket_analysis',
                'label' => 'Receipt & basket co-purchase analysis',
                'status' => $hasTx && ! $synthetic && ! $invoiceExport ? 'supported' : 'unsupported',
                'reason' => ! $hasTx
                    ? 'Aggregated summary datasets do not include receipt-level transaction records.'
                    : match (true) {
                        $synthetic => 'Original receipt IDs were absent (synthetic line IDs generated); multi-item basket affinity cannot be verified.',
                        $invoiceExport => 'The invoice export provides document IDs but no source line IDs to establish complete purchase baskets.',
                        default => 'Verified receipt identifiers support basket-size measurement.',
                    },
            ],
            [
                'key' => 'weekday_patterns',
                'label' => 'Weekday vs. weekend demand patterns',
                'status' => $weekday['supported'] ? ($weekday['basis'] === 'confirmed' ? 'supported' : 'provisional') : 'unsupported',
                'reason' => $weekday['note'],
            ],
            [
                'key' => 'time_series_forecasting',
                'label' => 'Deterministic revenue forecasting',
                'status' => $forecast->status === ForecastStatus::Ready
                    ? (RevenueForecasts::isRecorded($forecast->forecast_spec_key) ? 'provisional' : 'supported')
                    : 'unsupported',
                'reason' => $forecast->status === ForecastStatus::Ready
                    ? (RevenueForecasts::isRecorded($forecast->forecast_spec_key) ? 'Recorded-sales statistical estimate.' : 'Verified statistical baseline forecast.')
                    : 'Insufficient consecutive history for statistical forecasting.',
            ],
            [
                'key' => 'customer_retention',
                'label' => 'Customer demographics & retention',
                'status' => 'unsupported',
                'reason' => 'Recorded purchases can establish repeat activity and observed inactivity where an account is mapped. Demographics, reasons for inactivity and permanent churn require separate evidence.',
            ],
            [
                'key' => 'inventory_planning',
                'label' => 'Inventory replenishment & stockout tracking',
                'status' => 'unsupported',
                'reason' => 'Stock on hand, lead times, and supplier purchase orders are outside V1 sales data.',
            ],
            [
                'key' => 'net_profit_cash_flow',
                'label' => 'Net profit, operating expenses & cash flow',
                'status' => 'unsupported',
                'reason' => 'Sales exports exclude operating expenses, rent, payroll, taxes, debt, and cash balances.',
            ],
        ];
    }

    /**
     * Transparent, documented Business Health Assessment (no black-box universal score).
     *
     * @param  array<string, mixed>  $financials
     * @param  list<array<string, mixed>>  $comparisons
     * @param  array<string, mixed>  $products
     * @param  array<string, mixed>  $forecast
     * @param  array<string, mixed>  $coverage
     * @return list<array<string, mixed>>
     */
    private function buildHealthAssessment(
        array $financials,
        array $comparisons,
        array $products,
        array $forecast,
        array $coverage,
        ?DataImport $inputImport,
        bool $isUndated = false,
        array $trading = [],
    ): array {
        $dimensions = [];

        // 1. Revenue Performance & Momentum
        $activeComp = null;
        foreach ($comparisons as $c) {
            if ($c['growth_pct'] !== null) {
                $activeComp = $c;
                break;
            }
        }
        $byHorizon = array_column($comparisons, null, 'key');
        $quarter = $byHorizon['recent_90d'] ?? null;
        $month = $byHorizon['recent_30d'] ?? null;
        $quarterGrowth = isset($quarter['growth_pct']) ? (float) $quarter['growth_pct'] : null;
        $monthGrowth = isset($month['growth_pct']) ? (float) $month['growth_pct'] : null;
        $quarterDecline = $quarterGrowth !== null && $quarterGrowth < -12.0;
        $stabilizedLower = $quarterDecline && $monthGrowth !== null && abs($monthGrowth) <= 2.0;
        if ($quarterDecline) {
            $activeComp = $quarter;
        }
        $growthNum = $activeComp !== null ? (float) $activeComp['growth_pct'] : null;
        $dimensions[] = [
            'category' => 'Sales Growth & Momentum',
            'status' => match (true) {
                $growthNum === null => 'Insufficient information',
                $stabilizedLower => 'Recently stabilized at a lower baseline',
                $quarterDecline && $monthGrowth !== null && $monthGrowth > 2.0 => 'Recovering after deterioration',
                $quarterDecline && $monthGrowth !== null && $monthGrowth < -2.0 => 'Persistent decline',
                $growthNum >= 5.0 => 'Strong',
                $growthNum >= -2.0 => 'Stable',
                $growthNum >= -12.0 => 'Needs attention',
                default => 'High risk',
            },
            'evidence' => $activeComp !== null
                ? sprintf('%s: %s%% (%s vs. %s, %s)', $activeComp['label'], ($growthNum > 0 ? '+' : '').$activeComp['growth_pct'], $activeComp['current_period'], $activeComp['previous_period'], $activeComp['status'])
                : 'No comparable prior period available for growth calculation.',
            'interpretation' => match (true) {
                $growthNum === null => 'Recorded revenue baseline is established, but period-over-period direction requires another comparable period.',
                $stabilizedLower => sprintf('The latest 30 days changed %.2f%% after a %.2f%% quarterly decline. Use the lower observed run rate when planning.', $monthGrowth, $quarterGrowth),
                $quarterDecline && $monthGrowth !== null && $monthGrowth > 2.0 => 'The latest month improved while quarterly revenue remains materially below its comparison period.',
                $growthNum >= 5.0 => 'Comparable revenue expanded meaningfully in the most recent measurable window.',
                $growthNum >= -2.0 => 'Revenue held steady relative to the preceding comparable window.',
                default => 'Comparable revenue contracted and requires diagnostic review of volume, pricing, and operating days.',
            },
            'implication' => $growthNum !== null && $growthNum < -2.0
                ? 'Sustained contraction reduces gross profit contribution if unaddressed.'
                : 'Maintain consistent cadence tracking to verify whether momentum persists across subsequent periods.',
            'recommended_response' => $growthNum !== null && $growthNum < -2.0
                ? 'Separate unit volume decline from discount or mix shifts before running broad discounts.'
                : 'Document operating changes alongside weekly revenue to distinguish organic demand from one-off promotions.',
            'evidence_ids' => $quarterDecline ? ['sales.growth_90d', 'sales.growth_30d'] : ['sales.revenue', 'sales.growth'],
        ];

        // 2. Revenue Stability
        $cv = $financials['volatility_cv_pct'] !== null ? (float) $financials['volatility_cv_pct'] : null;
        $dimensions[] = [
            'category' => 'Revenue Stability',
            'status' => match (true) {
                $cv === null => 'Insufficient information',
                $cv <= 15.0 => 'Strong',
                $cv <= 30.0 => 'Stable',
                $cv <= 50.0 => 'Needs attention',
                default => 'High risk',
            },
            'evidence' => $cv !== null
                ? sprintf('Coefficient of variation: %s%% (%s); peak %s vs. low %s.', $financials['volatility_cv_pct'], $financials['volatility_label'], $financials['peak_period']['period'] ?? 'n/a', $financials['lowest_period']['period'] ?? 'n/a')
                : 'Fewer than three comparable sub-periods available to measure stability.',
            'interpretation' => $cv !== null && $cv > 30.0
                ? 'Notable revenue swings across periods increase planning uncertainty for staffing and purchasing.'
                : ($cv !== null ? 'Revenue fluctuates within a manageable band across recorded periods.' : 'Additional periodic history is needed to assess revenue volatility.'),
            'implication' => 'High swings make fixed commitments riskier and widen forecasting error ranges.',
            'recommended_response' => 'Track promotions, closures, and slow periods in a shared weekly log and test targeted demand-smoothing offers during weaker periods.',
            'evidence_ids' => ['sales.revenue', 'sales.volatility'],
        ];

        // 3. Gross Profitability
        $margin = $financials['gross_margin_pct'] !== null ? (float) $financials['gross_margin_pct'] : null;
        $quarterProfit = $trading['receipts']['gross_profit_change_pct'] ?? null;
        $dimensions[] = [
            'category' => 'Gross Profitability',
            'status' => match (true) {
                $margin === null => 'Insufficient information',
                $quarterProfit !== null && (float) $quarterProfit < -12.0 => 'Needs attention',
                $margin >= 30.0 => 'Strong',
                $margin >= 18.0 => 'Stable',
                $margin >= 10.0 => 'Needs attention',
                default => 'High risk',
            },
            'evidence' => $margin !== null
                ? sprintf('Gross margin %s%% on %s%% costed lines (gross profit before operating expenses).', $financials['gross_margin_pct'], $financials['cost_coverage_pct'])
                : sprintf('Unit cost available on %d of %d lines (%s%%).', $financials['costed_lines'], $financials['line_count'], $financials['cost_coverage_pct']),
            'interpretation' => $margin === null
                ? 'Gross profitability cannot be verified until dated unit costs are supplied for all sold items.'
                : ($margin >= 30.0
                    ? 'Healthy product-level gross margin provides room for measured promotional testing (note: operating expenses are not included).'
                    : ($margin >= 18.0
                        ? 'Moderate retail/operating gross margin — discounting should stay tightly capped so margin is not eroded.'
                        : 'Thin gross margin leaves minimal buffer for discounting or supplier cost increases.')),
            'implication' => 'Gross profit is not net profit; operating overhead must still be covered from gross profit.',
            'recommended_response' => $margin === null
                ? 'Import verified supplier unit costs per SKU before testing price discounts.'
                : 'Prioritize promoting higher-margin products and enforce a strict discount ceiling.',
            'evidence_ids' => ['sales.gross_profit', 'data.cost_coverage'],
        ];

        // 4. Product Revenue Concentration
        $top3 = $products['concentration']['top3_pct'] !== null ? (float) $products['concentration']['top3_pct'] : null;
        $dimensions[] = [
            'category' => 'Product Diversification',
            'status' => match (true) {
                ! $products['supported'] || $products['total_products'] < 3 || $top3 === null => 'Insufficient information',
                $top3 <= 35.0 => 'Strong',
                $top3 <= 55.0 => 'Stable',
                $top3 <= 75.0 => 'Needs attention',
                default => 'High risk',
            },
            'evidence' => $products['supported'] && $top3 !== null
                ? sprintf('Top 3 products account for %s%% of net revenue across %d active products (Top 1: %s%%).', $products['concentration']['top3_pct'], $products['total_products'], $products['concentration']['top1_pct'])
                : 'Product-level concentration requires at least three distinct products.',
            'interpretation' => $top3 !== null && $top3 > 55.0
                ? 'Revenue depends heavily on a narrow group of products, increasing exposure to stockouts or demand shifts.'
                : ($top3 !== null ? 'Revenue is reasonably distributed across multiple products in the catalog.' : 'Product breakdown is too limited to evaluate diversification.'),
            'implication' => 'Over-concentration magnifies revenue loss if a leading SKU runs out of stock or faces cost inflation.',
            'recommended_response' => 'Monitor availability of leading SKUs closely while running low-risk visibility tests on mid-tier high-margin items.',
            'evidence_ids' => ['product.leading_revenue', 'product.concentration_top3'],
        ];

        // 5. Forecast Reliability
        $mape = $forecast['mape'] !== null ? (float) $forecast['mape'] : null;
        $dimensions[] = [
            'category' => 'Forecast Reliability',
            'status' => match (true) {
                ! $forecast['ready'] => 'Insufficient information',
                $mape !== null && $mape <= 15.0 => 'Strong',
                $mape !== null && $mape <= 25.0 => 'Stable',
                $mape !== null && $mape <= 40.0 => 'Needs attention',
                $mape !== null => 'High risk',
                default => 'Needs attention',
            },
            'evidence' => $forecast['ready']
                ? sprintf('%s (%s basis); holdout MAE %s, MAPE %s.', $forecast['model'], $forecast['basis'], $forecast['mae'] ?? 'n/a', $forecast['mape'] !== null ? $forecast['mape'].'%' : 'unavailable')
                : 'Insufficient consecutive history for statistical forecasting.',
            'interpretation' => $forecast['reliability_label'],
            'implication' => $forecast['implications'],
            'recommended_response' => 'Track actual vs. projected revenue at the close of each period and recalibrate after coverage confirmation.',
            'evidence_ids' => ['forecast.next_week', 'forecast.holdout_mae'],
        ];

        // 6. Reporting Completeness & Data Quality
        $confPct = (float) ($coverage['confirmed_pct'] ?? 0);
        $recPct = (float) ($coverage['recorded_pct'] ?? 0);
        $qScore = $inputImport?->ingestion_metadata['quality']['score'] ?? null;
        if ($isUndated) {
            $allCosted = $financials['line_count'] > 0 && $financials['costed_lines'] === $financials['line_count'];
            $dimensions[] = [
                'category' => 'Reporting Completeness & Data Quality',
                'status' => $allCosted ? 'Stable' : 'Needs attention',
                'evidence' => sprintf(
                    'Product summary (reporting period not provided) · Product costs on %d/%d rows%s.',
                    $financials['costed_lines'],
                    $financials['line_count'],
                    $qScore !== null ? ' · Structural quality '.$qScore.'/100' : '',
                ),
                'interpretation' => 'Product-level financial figures are structurally complete for product profitability and merchandising analysis, but historical dates were not supplied.',
                'implication' => 'Chronological trends, revenue growth, and statistical forecasts cannot be computed until dated sales exports are uploaded.',
                'recommended_response' => 'Use this report for product assortment and margin experiments, and begin logging dated weekly/monthly exports to unlock growth and forecasting.',
                'evidence_ids' => ['data.cost_coverage', 'sales.revenue'],
            ];
        } else {
            $dimensions[] = [
                'category' => 'Reporting Completeness & Data Quality',
                'status' => match (true) {
                    ($coverage['conflicting_days'] ?? 0) > 0 => 'High risk',
                    $confPct >= 100.0 => 'Strong',
                    $recPct >= 80.0 => 'Needs attention',
                    $recPct > 0.0 => 'Needs attention',
                    default => 'High risk',
                },
                'evidence' => sprintf(
                    'Recorded: %d/%d days (%s%%) · Confirmed: %d/%d days (%s%%)%s.',
                    $coverage['recorded_days'] ?? 0,
                    $coverage['total_days'] ?? 0,
                    $recPct,
                    $coverage['confirmed_days'] ?? 0,
                    $coverage['total_days'] ?? 0,
                    $confPct,
                    $qScore !== null ? ' · Ingestion quality '.$qScore.'/100' : '',
                ),
                'interpretation' => $confPct >= 100.0
                    ? 'Full reporting completeness is confirmed for this scope, supporting official period comparisons.'
                    : 'Sales records are present, but completeness has not yet been confirmed — growth and forecasts remain qualified as provisional.',
                'implication' => 'Unconfirmed completeness restricts irreversible commitments while still permitting low-risk operational experiments.',
                'recommended_response' => $confPct >= 100.0
                    ? 'Continue confirming completeness on future exports and documenting zero-sales closures.'
                    : 'Confirm reporting completeness directly on Sales Overview or Import Detail without re-uploading.',
                'evidence_ids' => ['data.coverage', 'data.recorded_coverage'],
            ];
        }

        return $dimensions;
    }

    /**
     * Deterministic hypothetical scenario calculations (NOT AI forecasts!).
     *
     * @param  array<string, mixed>  $financials
     * @param  non-negative-int  $scale
     * @return array<string, mixed>
     */
    private function buildScenarios(array $financials, string $currency, int $scale, bool $isUndated = false, ?array $receipts = null, array $monthlyPerformance = [], array $monthlyProjection = [], array $trajectory = [], ?string $from = null, ?string $to = null): array
    {
        if ($financials['net_revenue'] === null || ! BigDecimal::of((string) $financials['net_revenue'])->isPositive()) {
            return [
                'supported' => false,
                'reason' => 'Scenario planning requires positive recorded net revenue.',
                'currency' => $currency,
                'is_undated' => $isUndated,
                'baseline' => null,
                'items' => [],
            ];
        }

        // For undated product summaries, NEVER pretend the aggregate total is a monthly figure or extrapolate to a quarter!
        $baseRev = BigDecimal::of((string) ($isUndated ? $financials['net_revenue'] : ($financials['monthly_avg_revenue'] ?? $financials['net_revenue'])));
        $marginPct = $financials['gross_margin_pct'] !== null ? BigDecimal::of((string) $financials['gross_margin_pct']) : null;
        $historical = [
            'monthly_revenue' => (string) $baseRev,
            'gross_margin_pct' => $marginPct === null ? null : (string) $marginPct,
        ];
        $basisLabel = $isUndated ? 'Recorded aggregate product total (undated)' : 'Selected history monthly average';
        $baselinePeriod = $isUndated ? null : ['from' => $from, 'to' => $to];
        $baselineOptions = [];
        $otherBaselines = [];
        $complete = array_values(array_filter($monthlyPerformance, static fn (array $month) => ! $month['partial']));
        $sum = static fn (array $values): BigDecimal => array_reduce($values, static fn (BigDecimal $total, string $value) => $total->plus($value), BigDecimal::zero());
        foreach ([1, 3, 6, 12] as $count) {
            $months = array_slice($complete, -$count);
            if (count($months) !== $count
                || CarbonImmutable::parse($months[0]['label'].'-01')->addMonths($count - 1)->format('Y-m') !== $months[$count - 1]['label']) {
                continue;
            }
            $net = $sum(array_column($months, 'net_revenue'));
            $profit = array_column($months, 'gross_profit');
            $margin = in_array(null, $profit, true) || ! $net->isPositive()
                ? null : $sum($profit)->multipliedBy(100)->dividedBy($net, 2, RoundingMode::HalfUp);
            $baselineOptions[$count] = [
                'from' => $months[0]['label'], 'to' => $months[$count - 1]['label'],
                'monthly_revenue' => (string) $net->dividedBy($count, $scale, RoundingMode::HalfUp),
                'gross_margin_pct' => $margin === null ? null : (string) $margin,
            ];
        }
        if ($monthlyPerformance !== [] && $baselineOptions === []) {
            return ['supported' => false, 'reason' => 'Monthly scenarios require at least one closed reporting month with recorded sales.', 'currency' => $currency, 'baseline' => null, 'items' => []];
        }
        if ($baselineOptions !== []) {
            $count = isset($baselineOptions[3]) ? 3 : 1;
            $baseline = $baselineOptions[$count];
            $baseRev = BigDecimal::of($baseline['monthly_revenue']);
            $marginPct = $baseline['gross_margin_pct'] === null ? null : BigDecimal::of($baseline['gross_margin_pct']);
            $basisLabel = $count === 3
                ? 'Latest three consecutive closed reporting months ('.$baseline['from'].' to '.$baseline['to'].'). This smooths the most recent month without including the open month.'
                : 'Latest closed reporting month ('.$baseline['to'].'). Three consecutive closed months are unavailable.';
            $baselinePeriod = ['from' => $baseline['from'], 'to' => $baseline['to']];
            if ($monthlyProjection !== []) {
                $closedByMonth = array_column($complete, null, 'label');
                $seasonalMonths = [];
                foreach ($monthlyProjection as $projected) {
                    $prior = CarbonImmutable::parse($projected['from'], 'UTC')->subYear()->format('Y-m');
                    if (isset($closedByMonth[$prior])) {
                        $seasonalMonths[$prior] = $closedByMonth[$prior]['net_revenue'];
                    }
                }
                if (count($seasonalMonths) === count($monthlyProjection)) {
                    $otherBaselines['comparable_season'] = [
                        'months' => array_keys($seasonalMonths),
                        'monthly_revenue' => (string) $sum(array_values($seasonalMonths))->dividedBy(count($seasonalMonths), $scale, RoundingMode::HalfUp),
                    ];
                }
                $otherBaselines['forecast_projection'] = [
                    'from' => $monthlyProjection[0]['from'],
                    'to' => $monthlyProjection[array_key_last($monthlyProjection)]['to'],
                    'monthly_revenue' => (string) $sum(array_column($monthlyProjection, 'value'))->dividedBy(count($monthlyProjection), $scale, RoundingMode::HalfUp),
                ];
            }
        }
        if (! $isUndated && $receipts !== null && (float) $receipts['revenue_change_pct'] < -12.0) {
            $recentRevenue = BigDecimal::of($receipts['recent']['net_revenue']);
            $baseRev = $recentRevenue->dividedBy(3, $scale, RoundingMode::HalfUp);
            $recentGrossProfit = $receipts['recent']['gross_profit'];
            $marginPct = $recentGrossProfit !== null && $recentRevenue->isPositive()
                ? BigDecimal::of($recentGrossProfit)->multipliedBy(100)->dividedBy($recentRevenue, 2, RoundingMode::HalfUp)
                : null;
            $basisLabel = 'Recent 90-day operating baseline, divided by three for a monthly planning estimate';
            $baselinePeriod = ['label' => $receipts['current_period']];
        }

        $trajectoryYears = $trajectory['years'] ?? [];
        $latestYear = collect($trajectoryYears)->last(static fn (array $year) => $year['confirmed']);
        if ($latestYear !== null && count($trajectoryYears) >= 2 && $complete === [] && BigDecimal::of($latestYear['net_revenue'])->isPositive()) {
            $months = count($trajectory['months']);
            $net = $sum(array_column($trajectoryYears, 'net_revenue'));
            $costed = ! in_array(null, array_column($trajectoryYears, 'gross_profit'), true);
            $historical = [
                'monthly_revenue' => (string) $net->dividedBy($months, $scale, RoundingMode::HalfUp),
                'gross_margin_pct' => $costed && $net->isPositive()
                    ? (string) $sum(array_column($trajectoryYears, 'gross_profit'))->multipliedBy(100)->dividedBy($net, 2, RoundingMode::HalfUp) : null,
                'period' => $trajectory['scope']['from'].' to '.$trajectory['scope']['to'],
                'method' => 'Recorded net revenue divided by the number of observed months.',
            ];
            $baseRev = BigDecimal::of($latestYear['net_revenue'])->dividedBy(12, $scale, RoundingMode::HalfUp);
            $marginPct = $latestYear['gross_margin'] === null ? null : BigDecimal::of($latestYear['gross_margin']);
            $baselinePeriod = ['from' => $latestYear['period'].'-01-01', 'to' => $latestYear['period'].'-12-31'];
            $basisLabel = 'Latest confirmed complete calendar year ('.$latestYear['period'].') converted to a monthly equivalent';
        }
        $marginFrac = $marginPct?->dividedBy(100, 6, RoundingMode::HalfUp);

        $defs = [
            ['key' => 'conservative', 'label' => 'Conservative planning (-10% revenue)', 'rev_delta_pct' => -10, 'margin_delta_pp' => -1.0, 'assumptions' => 'Assumes 10% softer demand and 1.0 percentage point margin compression from discounting or cost pressure.'],
            ['key' => 'baseline', 'label' => 'Baseline steady state (0% change)', 'rev_delta_pct' => 0, 'margin_delta_pp' => 0.0, 'assumptions' => $isUndated ? 'Maintains your recorded aggregate product revenue and observed gross margin.' : 'Maintains current average monthly net revenue and observed gross margin with no structural change.'],
            ['key' => 'growth', 'label' => 'Measured growth (+10% revenue, +1pp mix)', 'rev_delta_pct' => 10, 'margin_delta_pp' => 1.0, 'assumptions' => 'Assumes 10% revenue expansion from targeted promotions plus 1.0 percentage point gross margin lift from higher-margin mix.'],
        ];

        $items = [];
        foreach ($defs as $def) {
            $factor = BigDecimal::of(100 + $def['rev_delta_pct'])->dividedBy(100, 4, RoundingMode::HalfUp);
            $scenRev = $baseRev->multipliedBy($factor)->toScale($scale, RoundingMode::HalfUp);
            $scenQuarterRev = $isUndated ? null : $scenRev->multipliedBy(3)->toScale($scale, RoundingMode::HalfUp);
            $scenMarginPct = $marginPct !== null
                ? $marginPct->plus(BigDecimal::of((string) $def['margin_delta_pp']))->toScale(2, RoundingMode::HalfUp)
                : null;
            $scenProfit = $scenMarginPct !== null
                ? $scenRev->multipliedBy($scenMarginPct)->dividedBy(100, $scale, RoundingMode::HalfUp)
                : null;
            $scenQuarterProfit = (! $isUndated && $scenProfit !== null) ? $scenProfit->multipliedBy(3)->toScale($scale, RoundingMode::HalfUp) : null;

            $items[] = [
                'key' => $def['key'],
                'label' => $def['label'],
                'rev_delta_pct' => $def['rev_delta_pct'],
                'margin_delta_pp' => $def['margin_delta_pp'],
                'monthly_revenue' => (string) $scenRev,
                'quarterly_revenue' => $scenQuarterRev !== null ? (string) $scenQuarterRev : null,
                'gross_margin_pct' => $scenMarginPct !== null ? (string) $scenMarginPct : null,
                'monthly_gross_profit' => $scenProfit !== null ? (string) $scenProfit : null,
                'quarterly_gross_profit' => $scenQuarterProfit !== null ? (string) $scenQuarterProfit : null,
                'assumptions' => $def['assumptions'],
            ];
        }

        return [
            'supported' => true,
            'is_undated' => $isUndated,
            'basis_label' => $basisLabel,
            'baseline_period' => $baselinePeriod,
            'method' => 'Apply each stated revenue change to the baseline and apply the stated margin-point adjustment before computing gross profit.',
            'limitations' => 'Seasonal mix and operating expenses may change. These scenarios assume the stated baseline and do not estimate net profit.',
            'historical_baseline' => $isUndated ? null : $historical,
            'baseline_options' => $baselineOptions,
            'other_baselines' => $otherBaselines,
            'disclaimer' => $isUndated
                ? 'Hypothetical deterministic percentage scenarios applied to your recorded aggregate product total — NOT a monthly or annual forecast (reporting period was not provided).'
                : 'Hypothetical deterministic planning calculations derived from your recorded monthly baseline — not AI predictions or guaranteed outcomes.',
            'currency' => $currency,
            'scale' => $scale,
            'baseline' => [
                'monthly_revenue' => (string) $baseRev->toScale($scale, RoundingMode::HalfUp),
                'gross_margin_pct' => $marginPct !== null ? (string) $marginPct->toScale(2, RoundingMode::HalfUp) : null,
                'monthly_gross_profit' => $marginFrac !== null ? (string) $baseRev->multipliedBy($marginFrac)->toScale($scale, RoundingMode::HalfUp) : null,
            ],
            'items' => $items,
        ];
    }

    private function contributionAlert(array $channelYears): ?array
    {
        $worst = null;
        foreach ($channelYears as $period) {
            if ($period['partial'] || $period['months'] !== 12 || $period['contribution_profit'] === null
                || ! BigDecimal::of($period['contribution_profit'])->isNegative()) {
                continue;
            }
            if ($worst === null || BigDecimal::of($period['contribution_profit'])->isLessThan($worst['contribution_profit'])) {
                $worst = $period;
            }
        }
        if ($worst === null) {
            return null;
        }
        [$year, $channel] = explode(' · ', $worst['label'], 2);
        $byLabel = array_column($channelYears, null, 'label');

        return ['channel' => $channel, 'period' => $year, 'observed' => $worst,
            'prior' => $byLabel[((int) $year - 1).' · '.$channel] ?? null,
            'subsequent' => $byLabel[((int) $year + 1).' · '.$channel] ?? null];
    }

    /** @param array<string, mixed> $item @return array<string, mixed> */
    private function stripProductSortKeys(array $item): array
    {
        unset($item['revenue_num'], $item['quantity_num'], $item['profit_num'], $item['margin_num']);

        return $item;
    }

    /** @param array<string, array{revenue: BigDecimal, cost: BigDecimal, lines: int, costed: int}> $daily @return array{revenue: BigDecimal, days: int} */
    private function sumDailyRange(array $daily, string $start, string $end): array
    {
        $sum = BigDecimal::zero();
        $days = 0;
        foreach ($daily as $date => $row) {
            if ($date >= $start && $date <= $end) {
                $sum = $sum->plus($row['revenue']);
                $days++;
            }
        }

        return ['revenue' => $sum, 'days' => $days];
    }

    /** @return array{pct: string|null, status: string} */
    private function pctChange(BigDecimal $current, BigDecimal $previous): array
    {
        if ($previous->isPositive()) {
            $pct = (string) $current->minus($previous)->multipliedBy(100)->dividedBy($previous, 2, RoundingMode::HalfUp);

            return ['pct' => $pct, 'status' => $current->isEqualTo($previous) ? 'no_change' : 'provisional'];
        }
        if ($current->isPositive()) {
            return ['pct' => null, 'status' => 'new_revenue'];
        }

        return ['pct' => null, 'status' => 'no_change'];
    }

    /** @param list<float> $sorted */
    private function median(array $sorted): float
    {
        $n = count($sorted);
        if ($n === 0) {
            return 0.0;
        }
        $mid = intdiv($n, 2);

        return $n % 2 === 1 ? $sorted[$mid] : ($sorted[$mid - 1] + $sorted[$mid]) / 2.0;
    }

    private function decimal(mixed $value, int $scale): BigDecimal
    {
        return BigDecimal::of(is_float($value) ? number_format($value, $scale, '.', '') : (string) $value);
    }
}

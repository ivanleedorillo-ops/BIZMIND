<?php

namespace App\Services\Workflows;

use App\Models\AiWorkflow;
use App\Models\Business;
use App\Services\Analytics\OperatingModel;
use App\Services\Forecasting\ForecastReviewCalendar;
use LogicException;

final class WorkflowPlan
{
    public const VERSION = 'strategic-plan-v2';

    public const CONSULTANCY_VERSION = '3.0';

    public function __construct(
        private WorkflowOutput $output,
        private StrategicReportValidator $validator,
        private ForecastReviewCalendar $forecastReview,
    ) {}

    /**
     * Assemble the backward-compatible strategic plan plus the full 20-section consultancy report
     * from deterministic BusinessIntelligenceEngine analytics and verified multi-agent decisions.
     *
     * @param  list<string>  $recommendations
     * @return array<string, mixed>
     */
    public function assemble(AiWorkflow $workflow, array $recommendations): array
    {
        $evidence = $workflow->evidence;
        $quality = $evidence['quality'];
        $planning = $evidence['planning'] ?? [];
        $intel = $evidence['intelligence'] ?? [];
        $forecastCalendar = $intel['diagnostics']['forecast_freshness'] ?? null;
        $publicationDate = now($workflow->business_timezone)->toDateString();
        if ($workflow->forecast_id !== null && isset($forecastCalendar['as_of']) && $forecastCalendar['as_of'] !== $publicationDate) {
            $business = Business::query()->findOrFail($workflow->business_id);
            $business->data_revision = $workflow->data_revision;
            $business->currency_code = $workflow->currency_code;
            $business->timezone = $workflow->business_timezone;
            $forecast = $business->forecasts()->findOrFail($workflow->forecast_id);
            $updatedCalendar = $this->forecastReview->describe($business, $forecast, $publicationDate);
            $intel['diagnostics']['forecast_freshness'] = array_replace($forecastCalendar, $updatedCalendar);
            if ($forecastCalendar['ready'] ?? false) {
                $intel['forecast_interpretation']['plain_english'] = sprintf(
                    'At publication on %s, %d forecast periods had elapsed, %d were ongoing, and %d were fully upcoming.',
                    $publicationDate, $updatedCalendar['elapsed_periods'], $updatedCalendar['ongoing_periods'], $updatedCalendar['upcoming_periods'],
                );
                if ($updatedCalendar['upcoming_periods'] === 0 || $updatedCalendar['status'] === 'stale') {
                    $intel['forecast_interpretation']['implications'] = 'Use this forecast to compare past projections with confirmed actuals. Refresh the sales source before making upcoming commitments.';
                }
            }
        }
        $items = $evidence['items'] ?? [];
        $findings = $this->output->latestFindings($workflow);

        $isUndated = ! empty($quality['undated_summary']);
        $missingDays = $isUndated ? 0 : max(0, (int) $quality['days'] - (int) $quality['confirmed_days']);
        $missingCosts = max(0, (int) $quality['sale_lines'] - (int) $quality['costed_lines']);
        $needsChecks = $missingDays > 0 || $missingCosts > 0;
        $coverageAction = 'review_cost_coverage';
        if ($needsChecks && in_array($coverageAction, $recommendations, true)) {
            $recommendations = [$coverageAction, ...array_values(array_diff($recommendations, [$coverageAction]))];
        }
        if (($intel['contribution_alert'] ?? null) !== null) {
            $recommendations = array_values(array_unique(['investigate_contribution_loss', ...$recommendations]));
        }
        $customerActions = array_intersect_key($this->output->materialSalesOptions($items), array_flip([
            'review_major_account', 'review_annual_decline', 'review_fulfillment_cost', 'investigate_unit_cost', 'investigate_credit_exposure',
        ]));
        $recommendations = array_values(array_unique([...array_keys($customerActions), ...$recommendations]));
        if (isset($customerActions['review_major_account']) && in_array('wholesale', $intel['operating_model']['channels'] ?? [], true)) {
            $recommendations = array_values(array_unique([...$recommendations, 'diversify_b2b_accounts']));
        }
        $materialIds = array_values(array_unique([...array_keys($customerActions), 'investigate_contribution_loss', 'investigate_receipt_decline', 'investigate_unit_cost', 'investigate_credit_exposure', 'investigate_loss_sales']));
        $investigations = array_values(array_intersect($materialIds, $recommendations));
        $recommendations = [...$investigations, ...array_values(array_diff($recommendations, $investigations))];

        $actions = [];
        $detailedRecommendations = [];
        foreach ($recommendations as $position => $id) {
            $spec = $this->recommendationSpec($id, $planning, $intel, $quality, $missingDays > 0, $missingCosts > 0);
            $primaryRef = $findings[$id] ?? null;
            $references = array_values(array_unique(array_filter([$primaryRef, ...$spec['supporting']])));
            $references = array_values(array_filter($references, static fn (string $key) => isset($items[$key])));

            $wait = ($missingDays > 0 && ! in_array($id, [$coverageAction, 'track_sales', 'stabilize_sales_cadence', ...$materialIds], true))
                || ($missingCosts > 0 && in_array($id, ['track_gross_profit', 'test_product_visibility', 'compare_product_visibility', 'optimize_product_margins', 'promote_high_margin_products', 'test_bundle_experiment'], true));

            $priority = $spec['force_priority'] ?? ($wait ? 'Medium' : ($position <= 1 ? 'High' : 'Medium'));
            $stage = $wait ? 'After data checks' : 'Can start now';

            // Legacy v2 action shape (100% backward compatible)
            $actions[] = [
                'id' => $id,
                'action' => $spec['title'],
                'objective' => $spec['objective'],
                'owner' => $spec['owner'],
                'priority' => $priority,
                'effort' => $spec['effort'],
                'stage' => $stage,
                'timeline' => $spec['duration'],
                'steps' => $spec['steps'],
                'kpi' => $spec['kpi_summary'],
                'decision' => $spec['decision_rule'],
                'risk' => $spec['risk'],
                'evidence_ids' => $references,
            ];

            // Full 21-field v3 Consultancy Recommendation
            $detailedRecommendations[] = [
                'id' => $id,
                'title' => $spec['title'],
                'category' => $spec['category'],
                'opportunity' => $spec['opportunity'],
                'evidence_ids' => $references,
                'why_it_matters' => $spec['why_it_matters'],
                'objective' => $spec['objective'],
                'priority' => $priority,
                'readiness' => $spec['readiness'],
                'steps' => $spec['steps'],
                'owner' => $spec['owner'],
                'duration' => $spec['duration'],
                'resources' => $spec['resources'],
                'budget' => $spec['budget'],
                'measurable_objectives' => $spec['measurable_objectives'],
                'potential_benefits' => $spec['potential_benefits'],
                'risks' => $spec['risk'],
                'risk_mitigation' => $spec['risk_mitigation'],
                'dependencies' => $spec['dependencies'],
                'decision_rule' => $spec['decision_rule'],
                'review_schedule' => $spec['review_schedule'],
                'data_limitations' => $spec['data_limitations'],
            ];
        }

        $checks = [];
        $recordedDays = (int) ($quality['recorded_days'] ?? $quality['confirmed_days']);
        if ($missingDays > 0) {
            if ($recordedDays > 0 && (int) $quality['confirmed_days'] === 0) {
                $checks[] = "Recorded sales exist on {$recordedDays} of {$quality['days']} days, but reporting completeness is unconfirmed ({$missingDays} unconfirmed days). Confirm completeness on the import or Sales Overview to unlock official growth and confirmed forecasts.";
            } else {
                $checks[] = "{$missingDays} days in this reporting window have unconfirmed sales coverage (recorded: {$recordedDays} of {$quality['days']} days). Compare the full export with your register or order ledger and document any missing or zero-sale dates.";
            }
        }
        if ($missingCosts > 0) {
            $checks[] = "{$missingCosts} sales lines are missing unit costs. Retrieve dated costs before making a margin, discount, or purchasing decision.";
        }
        foreach ((array) ($quality['warnings'] ?? []) as $warning) {
            if (is_string($warning) && $warning !== '') {
                $checks[] = $warning;
            }
        }

        $executiveSummary = $this->buildExecutiveSummary($workflow, $planning, $intel, $quality, $detailedRecommendations);
        $marketingStrategies = $this->buildMarketingStrategies($planning, $intel, $quality, $recommendations);
        $swot = $this->buildSwot($intel, $quality);
        $riskRegister = $this->buildRiskRegister($intel, $quality);
        $diagnostics = is_array($intel['diagnostics'] ?? null) ? $intel['diagnostics'] : [];
        $roadmap = $this->buildRoadmap($detailedRecommendations, $missingDays > 0, $diagnostics['forecast_freshness'] ?? []);
        $kpiFramework = $this->buildKpiFramework($planning, $intel, $quality, $detailedRecommendations, $diagnostics);
        $budgetPlanning = $this->buildBudgetPlanning($detailedRecommendations, $intel);
        $decisionFramework = $this->buildDecisionFramework($intel, $quality);
        $teamSummary = $this->buildTeamSummary($workflow, $intel, $quality, $detailedRecommendations);
        $executiveConclusion = $this->buildExecutiveConclusion($planning, $intel, $quality, $detailedRecommendations);

        $forecastOutlook = is_array($intel['forecast_interpretation'] ?? null) ? $intel['forecast_interpretation'] : ['ready' => false];
        if (isset($diagnostics['forecast_freshness'])) {
            $forecastOutlook['freshness'] = $diagnostics['forecast_freshness'];
        }

        $period = $intel['period'] ?? ['from' => null, 'to' => null, 'days' => (int) $quality['days'], 'is_undated' => $isUndated];
        $analysisScope = $evidence['analysis_scope'] ?? null;
        $cover = [
            'report_title' => 'Comprehensive Business Performance Analysis & Strategic Growth Plan',
            'report_reference' => sprintf('BM-%s-W%d-R%d', now()->format('Ymd'), $workflow->id, $workflow->data_revision),
            'report_version' => self::CONSULTANCY_VERSION,
            'prepared_by' => 'BIZMIND AI Workforce (Mira, Jon, Lina, Amara & Dev)',
            'generated_at' => now()->toISOString(),
            'business_name' => $planning['business_name'] ?? 'Business Workspace',
            'industry' => $planning['business_type_label'] ?? ucfirst((string) ($planning['business_type'] ?? 'General')),
            'industry_code' => $planning['business_type'] ?? 'retail',
            'currency' => $planning['currency'] ?? $workflow->currency_code,
            'timezone' => $planning['timezone'] ?? $workflow->business_timezone,
            'sales_source' => $workflow->source_system ?? 'All committed sources',
            'period_from' => $isUndated ? null : $period['from'],
            'period_to' => $isUndated ? null : $period['to'],
            'period_days' => $isUndated ? 0 : $period['days'],
            'is_undated' => $isUndated,
            'optional_reporting_period' => $period['optional_reporting_period'] ?? null,
            'dataset_revision' => $workflow->data_revision,
            'workflow_id' => $workflow->id,
            'provider_mode' => $workflow->provider,
            'completeness_status' => $isUndated ? 'undated' : ($quality['coverage_status'] ?? 'awaiting_confirmation'),
            'analysis_scope' => $analysisScope,
        ];

        $dataQuality = [
            'dataset_type' => $quality['dataset_type'] ?? 'detailed',
            'reporting_frequency' => $quality['reporting_frequency'] ?? ($isUndated ? 'undated' : 'daily'),
            'is_undated' => $isUndated,
            'recorded_days' => $isUndated ? 0 : $recordedDays,
            'confirmed_days' => $isUndated ? 0 : (int) $quality['confirmed_days'],
            'total_days' => $isUndated ? 0 : (int) $quality['days'],
            'recorded_pct' => $isUndated ? 0.0 : (float) ($quality['recorded_pct'] ?? 0),
            'confirmed_pct' => $isUndated ? 0.0 : (float) ($quality['confirmed_pct'] ?? 0),
            'costed_lines' => (int) $quality['costed_lines'],
            'sale_lines' => (int) $quality['sale_lines'],
            'quality_score' => $evidence['input_file']['quality_score'] ?? null,
            'quality_label' => $evidence['input_file']['quality_label'] ?? null,
            'synthetic_transactions' => (bool) ($quality['synthetic_transactions'] ?? false),
            'warnings' => $quality['warnings'] ?? [],
            'capabilities' => $evidence['capabilities'] ?? [],
            'recommendations' => array_values(array_filter([
                $isUndated ? 'Upload dated weekly or monthly sales exports in future cycles to unlock period growth, weekday cadence, and statistical revenue forecasting.' : null,
                $missingDays > 0 ? 'Confirm reporting completeness on Sales Overview or Import Detail to transition provisional metrics into official confirmed comparisons.' : null,
                $missingCosts > 0 ? 'Add verified dated supplier unit costs per SKU to unlock complete gross profit and margin intelligence.' : null,
                ! empty($quality['synthetic_transactions']) ? 'Export original POS receipt or invoice numbers in future CSVs to enable true basket size and co-purchase analysis.' : null,
                'Log closures, promotions, and stockouts alongside sales exports so demand shifts can be distinguished from operational gaps.',
            ])),
        ];

        $plan = [
            'summary' => match (true) {
                $actions === [] => 'The review found no recommendations ready for publication.',
                $needsChecks => 'Start with the data checks below while running low-risk provisional baselines. Confirm completeness and dated costs before scaling pricing, promotion, or purchasing commitments.',
                default => $executiveSummary['headline'],
            },
            'readiness' => [
                'title' => $needsChecks ? 'Data checks come first' : 'Ready for a measured review',
                'checks' => $checks,
            ],
            'actions' => $actions,
            'evidence' => $evidence,
            'analysis_scope' => $analysisScope,
            'review' => $workflow->disposition,
            'consultancy' => [
                'report_version' => self::CONSULTANCY_VERSION,
                'cover' => $cover,
                'executive_summary' => $executiveSummary,
                'health_assessment' => $intel['health'] ?? [],
                'data_quality' => $dataQuality,
                'financial_analysis' => $this->buildFinancialNarrative($planning, $intel, $quality),
                'summary_performance' => $intel['summary_performance'] ?? null,
                'transaction_dimensions' => $intel['transaction_dimensions'] ?? [],
                'customer_intelligence' => $intel['customer_intelligence'] ?? null,
                'historical_context' => $intel['historical_context'] ?? null,
                'comparison_scopes' => $intel['comparison_scopes'] ?? null,
                'customer_capabilities' => $intel['customer_capabilities'] ?? null,
                'operating_model' => $intel['operating_model'] ?? null,
                'customer_scenarios' => $intel['customer_scenarios'] ?? [],
                'contribution_alert' => $intel['contribution_alert'] ?? null,
                'shipping_risks' => $intel['shipping_risks'] ?? null,
                'credit_intelligence' => $intel['credit_intelligence'] ?? null,
                'channel_category_trajectories' => $intel['channel_category_trajectories'] ?? null,
                'sales_intelligence' => $this->buildSalesIntelligence($intel, $quality, $diagnostics),
                'product_intelligence' => $intel['products'] ?? ['supported' => false],
                'marketing_strategies' => $marketingStrategies,
                'swot' => $swot,
                'forecast_outlook' => $forecastOutlook,
                'scenarios' => $intel['scenarios'] ?? ['supported' => false],
                'risk_register' => $riskRegister,
                'recommendations' => $detailedRecommendations,
                'roadmap_30_60_90' => $roadmap,
                'kpi_framework' => $kpiFramework,
                'budget_planning' => $budgetPlanning,
                'decision_framework' => $decisionFramework,
                'team_summary' => $teamSummary,
                'executive_conclusion' => $executiveConclusion,
            ],
        ];

        return $this->validator->validate($plan, $evidence);
    }

    /**
     * @param  array<string, mixed>  $planning
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @param  list<array<string, mixed>>  $recommendations
     * @return array<string, mixed>
     */
    private function buildExecutiveSummary(
        AiWorkflow $workflow,
        array $planning,
        array $intel,
        array $quality,
        array $recommendations,
    ): array {
        $biz = $planning['business_name'] ?? 'This business';
        $cur = $planning['currency'] ?? $workflow->currency_code;
        $fin = $intel['financials'] ?? [];
        $prod = $intel['products'] ?? [];
        $fc = $intel['forecast_interpretation'] ?? [];
        $comps = $intel['comparisons'] ?? [];
        $period = $intel['period'] ?? [];

        $rev = $fin['net_revenue'] ?? null;
        $gp = $fin['gross_profit'] ?? null;
        $gm = $fin['gross_margin_pct'] ?? null;
        $isUndated = ! empty($quality['undated_summary']);
        $confirmed = ($quality['coverage_status'] ?? '') === 'confirmed';

        $headline = match (true) {
            $rev === null => "{$biz} has limited recorded sales data in this reporting window; prioritize establishing complete sales coverage first.",
            $isUndated => sprintf(
                '%s recorded %s %s in aggregated product net revenue across %d product(s)%s. Historical reporting dates were not included in this product summary.',
                $biz,
                $cur,
                $this->fmt($rev),
                (int) ($prod['total_products'] ?? 0),
                $gp !== null && $gm !== null ? sprintf(', generating %s %s in gross profit (%s%% gross margin before operating expenses)', $cur, $this->fmt($gp), $gm) : '',
            ),
            default => sprintf(
                '%s recorded %s %s in net revenue from %s to %s%s%s.',
                $biz,
                $cur,
                $this->fmt($rev),
                $period['from'] ?? 'start',
                $period['to'] ?? 'end',
                $gp !== null && $gm !== null ? sprintf(', generating %s %s in gross profit (%s%% gross margin before operating expenses)', $cur, $this->fmt($gp), $gm) : '',
                $confirmed ? ' across confirmed complete coverage' : ' (provisional pending completeness confirmation)',
            ),
        };

        $keyFindings = [];
        $yearChange = $intel['historical_context']['customers']['comparison'] ?? $intel['customer_intelligence']['comparison'] ?? null;
        $account = $yearChange['largest_account_decline'] ?? null;
        if ($yearChange !== null && (float) $yearChange['change'] < 0) {
            $annualSummary = sprintf('%s recorded %s %s less net revenue in %s than in %s (%s%%). %s',
                $biz, $cur, $this->fmt(ltrim($yearChange['change'], '-')), $yearChange['to_year'], $yearChange['from_year'], $yearChange['change_pct'],
                $yearChange['status'] === 'confirmed' ? 'Both years have confirmed reporting coverage.' : 'Both recorded years span all 12 months. Confirm source completeness before treating this as official growth.');
            if (empty($intel['historical_context'])) {
                $headline = $annualSummary;
            } else {
                $keyFindings[] = ['title' => 'Historical annual comparison', 'detail' => $annualSummary, 'evidence_ids' => ['sales.annual_change']];
            }
        }
        if ($account !== null && (float) $account['prior_share'] >= 10) {
            $after = $account['current_profitability'] ?? [];
            $keyFindings[] = [
                'title' => 'Major account decline and observed inactivity',
                'detail' => sprintf('%s fell from %s %s to %s %s, a decline of %s %s. It represented %s%% of prior-year net revenue. All remaining sales changed by %s %s. Last observed purchase was %s. Review the relationship and source coverage before interpreting inactivity.',
                    $account['label'], $cur, $this->fmt($account['prior']), $cur, $this->fmt($account['current']), $cur, $this->fmt(ltrim($account['change'], '-')), $account['prior_share'],
                    $cur, $this->fmt($account['other_accounts_change']), $account['last_purchase'] ?? 'unavailable')
                    .(isset($after['after_shipping_margin'], $after['discount_rate']) ? sprintf(' In %s, discounts were %s%% of gross sales and gross profit after shipping was %s%% of net revenue.',
                        $after['period'], $after['discount_rate'], $after['after_shipping_margin']) : ''),
                'evidence_ids' => ['customer.account_decline', 'customer.prior_share', 'customer.other_change', 'sales.annual_change'],
            ];
        }
        $gainingChannel = $yearChange['drivers']['channel']['gains'][0] ?? null;
        if ($gainingChannel !== null && $gainingChannel['label'] !== 'Unassigned' && $yearChange['status'] === 'confirmed') {
            $keyFindings[] = ['title' => 'A sales channel gained revenue',
                'detail' => sprintf('%s gained %s %s between %s and %s. Compare verified shipping-adjusted profitability before moving sales or budget into the channel.',
                    $gainingChannel['label'], $cur, $this->fmt($gainingChannel['change']), $yearChange['from_year'], $yearChange['to_year']),
                'evidence_ids' => ['sales.channel_annual_gain']];
        }
        $costAlert = $intel['trading']['material_cost_pressure'] ?? ($intel['trading']['top_historical_cost_pressure'] ?? null);
        if ($costAlert !== null) {
            $isHistCost = ($intel['trading']['material_cost_pressure'] ?? null) === null;
            $keyFindings[] = [
                'title' => $isHistCost ? 'Multi-year unit-cost pressure' : 'Unit-cost pressure and margin compression',
                'detail' => sprintf(
                    '%s recorded a %s%% observed unit-cost increase (%s %s in %s to %s %s in %s), while gross margin moved from %s%% to %s%%. Confirm supplier invoices, pack-size changes, and pricing alignment before assuming supplier inflation.',
                    $costAlert['name'],
                    $costAlert['unit_cost_change_pct'],
                    $cur,
                    $costAlert['earliest_unit_cost'],
                    substr((string) $costAlert['before']['from'], 0, 4),
                    $cur,
                    $costAlert['latest_unit_cost'],
                    substr((string) $costAlert['after']['to'], 0, 4),
                    $costAlert['before']['gross_margin_pct'] ?? 'n/a',
                    $costAlert['after']['gross_margin_pct'] ?? 'n/a',
                ),
                'evidence_ids' => [$isHistCost ? 'trading.historical_unit_cost_change' : 'trading.unit_cost_change', 'data.cost_coverage'],
            ];
        }
        $shippingHotspot = $intel['shipping_risks']['hotspots'][0] ?? null;
        if ($shippingHotspot !== null) {
            $keyFindings[] = [
                'title' => 'Fulfillment & shipping cost hotspot',
                'detail' => sprintf(
                    '%s (%s) incurred %s %s in mapped shipping — %s%% of its net revenue (%s%% after-shipping gross margin). Review carrier invoices, packing weights, and lane pricing before changing fulfillment terms.',
                    $shippingHotspot['label'],
                    $shippingHotspot['dimension'],
                    $cur,
                    $this->fmt($shippingHotspot['shipping']),
                    $shippingHotspot['shipping_rate_pct'] ?? 'n/a',
                    $shippingHotspot['after_shipping_margin_pct'] ?? 'n/a',
                ),
                'evidence_ids' => [$shippingHotspot['dimension'] === 'region' ? 'sales.shipping_hotspot_region' : 'sales.shipping_hotspot_channel', 'sales.shipping_rate'],
            ];
        }
        $creditTop = $intel['credit_intelligence']['top_exposure'] ?? null;
        if ($creditTop !== null && (float) ($creditTop['credit_doc_ratio_pct'] ?? 0) >= 2.0) {
            $peak = $creditTop['peak_year'] ?? null;
            $keyFindings[] = [
                'title' => 'Credit-note concentration by category',
                'detail' => sprintf(
                    '%s recorded %d credit notes against %d completed purchase documents (%s%% document ratio%s). Recorded credits do not establish root causes; review return reasons, billing adjustments, and delivery logs.',
                    $creditTop['label'],
                    (int) ($creditTop['credit_notes'] ?? 0),
                    (int) ($creditTop['completed_purchases'] ?? 0),
                    $creditTop['credit_doc_ratio_pct'] ?? 'n/a',
                    $peak !== null ? sprintf('; peak %s at %s%%', $peak['year'], $peak['credit_doc_ratio_pct']) : '',
                ),
                'evidence_ids' => ['sales.credit_exposure_category'],
            ];
        }
        $receipts = $intel['trading']['receipts'] ?? null;
        if ($receipts !== null && (float) $receipts['revenue_change_pct'] < -12.0) {
            $keyFindings[] = [
                'title' => 'Quarterly decline and smaller receipts',
                'detail' => sprintf(
                    'Comparable 90-day revenue changed %s%% and gross profit changed %s. Receipts moved from %d to %d. Average receipt value fell from %s %s to %s %s.',
                    $receipts['revenue_change_pct'],
                    $receipts['gross_profit_change_pct'] === null ? 'by an unavailable amount' : $receipts['gross_profit_change_pct'].'%',
                    $receipts['prior']['receipts'],
                    $receipts['recent']['receipts'],
                    $cur, $receipts['prior']['average_receipt'], $cur, $receipts['recent']['average_receipt'],
                ),
                'evidence_ids' => ['sales.growth_90d', 'trading.gross_profit_change', 'trading.receipt_effect', 'trading.receipt_count_effect'],
            ];
        }
        if ($rev !== null) {
            $keyFindings[] = [
                'title' => 'Revenue & profitability baseline',
                'detail' => $gp !== null
                    ? sprintf('Net revenue reached %s %s with verified gross profit of %s %s (%s%% gross margin). Operating overhead is excluded from sales data, so gross profit does not represent net profit.', $cur, $this->fmt($rev), $cur, $this->fmt($gp), $gm)
                    : sprintf('Net revenue reached %s %s across %d recorded lines, but unit costs are incomplete so gross profit and margin remain unavailable.', $cur, $this->fmt($rev), (int) ($fin['line_count'] ?? 0)),
                'evidence_ids' => ['sales.revenue', 'sales.gross_profit'],
            ];
        }

        foreach ($comps as $comp) {
            if ($comp['growth_pct'] !== null) {
                $sign = (float) $comp['growth_pct'] > 0 ? '+' : '';
                $keyFindings[] = [
                    'title' => 'Comparable sales momentum',
                    'detail' => sprintf('%s showed %s%s%% (%s %s vs. %s %s; %s).', $comp['label'], $sign, $comp['growth_pct'], $cur, $this->fmt($comp['current_revenue']), $cur, $this->fmt($comp['previous_revenue']), $comp['status']),
                    'evidence_ids' => $comp['key'] === 'full_window' ? ['sales.growth'] : ['sales.recent_growth'],
                ];
                break;
            }
        }

        foreach ($comps as $comp) {
            if (($comp['status'] ?? null) === 'incomparable') {
                $keyFindings[] = [
                    'title' => 'Growth comparability safeguard',
                    'detail' => (string) ($comp['note'] ?? 'Revenue growth was withheld because recorded coverage differs materially between the selected period and the preceding period.'),
                    'evidence_ids' => ['sales.growth', 'data.recorded_coverage'],
                ];
                break;
            }
        }

        if (! empty($prod['supported']) && ! empty($prod['top_by_revenue'][0])) {
            $leader = $prod['top_by_revenue'][0];
            $opp = $prod['quadrants']['profit_opportunity'][0] ?? null;
            $detail = sprintf(
                'Leading item "%s" generated %s %s (%s%% of revenue)%s.',
                $leader['name'],
                $cur,
                $this->fmt($leader['revenue']),
                $leader['revenue_share_pct'] ?? 'n/a',
                ! empty($prod['concentration']['top3_pct']) && ($prod['total_products'] ?? 0) >= 3
                    ? sprintf(', while the top 3 products account for %s%% of sales', $prod['concentration']['top3_pct'])
                    : '',
            );
            if ($opp !== null) {
                $detail .= sprintf(' High-margin candidate "%s" (%s%% gross margin) is well positioned for a measured visibility experiment.', $opp['name'], $opp['gross_margin_pct']);
            }
            $keyFindings[] = [
                'title' => 'Product mix & margin opportunity',
                'detail' => $detail,
                'evidence_ids' => ['product.leading_revenue', 'product.concentration_top3'],
            ];
        }

        if (! empty($fc['ready'])) {
            $calendar = $intel['diagnostics']['forecast_freshness'] ?? [];
            $keyFindings[] = [
                'title' => ($calendar['upcoming_periods'] ?? 0) > 0 && ($calendar['status'] ?? null) !== 'stale' ? 'Forward revenue outlook' : 'Historical forecast review',
                'detail' => $fc['plain_english'],
                'evidence_ids' => ['forecast.next_week', 'forecast.reviewable_periods', 'forecast.holdout_mae'],
            ];
        }

        if ($isUndated) {
            $keyFindings[] = [
                'title' => 'Chronological data boundary',
                'detail' => 'This product summary contains aggregated product totals without historical sales dates. Establish a fresh dated sales baseline before evaluating promotional changes, and upload dated exports to unlock growth trends and forecasting.',
                'evidence_ids' => ['sales.revenue', 'data.cost_coverage'],
            ];
        } elseif (! $confirmed || ((int) ($quality['sale_lines'] ?? 0) > (int) ($quality['costed_lines'] ?? 0))) {
            $keyFindings[] = [
                'title' => 'Data reliability priority',
                'detail' => sprintf(
                    'Recorded sales cover %d of %d days (%s%%), with %d days confirmed complete. Confirming reporting completeness unlocks official period growth and confirmed forecasts without re-uploading.',
                    (int) ($quality['recorded_days'] ?? 0),
                    (int) ($quality['days'] ?? 0),
                    $quality['recorded_pct'] ?? 0,
                    (int) ($quality['confirmed_days'] ?? 0),
                ),
                'evidence_ids' => ['data.coverage', 'data.recorded_coverage'],
            ];
        }

        $priorityDecisions = array_map(
            static fn (array $r) => [
                'recommendation_id' => $r['id'],
                'title' => $r['title'],
                'readiness' => $r['readiness'],
                'owner' => $r['owner'],
                'duration' => $r['duration'],
            ],
            array_slice($recommendations, 0, 4),
        );

        $first = $recommendations[0] ?? null;
        $direction = $first === null ? 'Establish a comparable sales baseline and verify costs before committing operating spend.'
            : sprintf('Start with this action led by %s. %s. %s', $first['owner'], $first['title'], $first['decision_rule']);

        return [
            'headline' => $headline,
            'key_findings' => array_slice($keyFindings, 0, 6),
            'priority_decisions' => $priorityDecisions,
            'recommended_direction' => $direction,
        ];
    }

    /**
     * @param  array<string, mixed>  $planning
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @return array<string, mixed>
     */
    private function buildFinancialNarrative(array $planning, array $intel, array $quality): array
    {
        $fin = $intel['financials'] ?? [];
        $cur = $planning['currency'] ?? 'PHP';
        $metrics = [];

        if (($fin['net_revenue'] ?? null) !== null) {
            $metrics[] = [
                'name' => 'Net revenue',
                'value' => $cur.' '.$this->fmt($fin['net_revenue']),
                'meaning' => 'Recorded sales after reported discounts and refunds, before cost of goods sold and operating expenses.',
                'implication' => ($fin['gross_sales'] ?? null) !== null && ($fin['discount_rate_pct'] ?? null) !== null
                    ? sprintf('Gross sales before discounts totaled %s %s with an average discount rate of %s%%.', $cur, $this->fmt($fin['gross_sales']), $fin['discount_rate_pct'])
                    : 'Establishes the top-line sales baseline for this reporting scope.',
                'next_step' => 'Review net revenue alongside gross profit weekly so promotional discounts do not hide margin erosion.',
            ];
        }

        if (($fin['credit_notes'] ?? 0) > 0) {
            $metrics[] = [
                'name' => 'Credit notes and signed returns',
                'value' => number_format($fin['credit_notes']).' · '.$cur.' '.$this->fmt($fin['signed_credit_net']),
                'meaning' => 'Credit notes reverse reported sales and are already included in net revenue and net cost.',
                'implication' => 'Purchase counts and average sale value use sales documents. Separate source invoice references are shown only when supplied.',
                'next_step' => 'Track credit amounts and reasons using the original documents.',
            ];
        }
        if (($fin['shipping'] ?? null) !== null) {
            $metrics[] = [
                'name' => 'Shipping and fulfillment',
                'value' => $cur.' '.$this->fmt($fin['shipping']),
                'meaning' => 'Reported fulfillment expenses include those attached to credit notes.',
                'implication' => 'Gross profit excludes these shipping expenses.',
                'next_step' => 'Review fulfillment expenses alongside product profitability.',
            ];
        }

        if (($fin['gross_profit'] ?? null) !== null) {
            $metrics[] = [
                'name' => 'Gross profit & gross margin',
                'value' => sprintf('%s %s (%s%%)', $cur, $this->fmt($fin['gross_profit']), $fin['gross_margin_pct'] ?? 'n/a'),
                'meaning' => 'Net revenue minus verified cost of goods sold (COGS: '.$cur.' '.$this->fmt($fin['cogs']).'). Gross profit is NOT net profit because rent, payroll, utilities, and taxes are outside sales exports.',
                'implication' => ((float) ($fin['gross_margin_pct'] ?? 0)) < 25.0
                    ? 'A moderate gross margin leaves limited room for deep price cuts; focus promotions on higher-margin SKUs.'
                    : 'Healthy gross margin provides room for disciplined, time-boxed visibility and bundle experiments.',
                'next_step' => 'Track incremental gross profit whenever testing discounts or promotions.',
            ];
        }

        if (($fin['transactions'] ?? null) !== null) {
            $isSyn = ! empty($fin['synthetic_transactions']);
            $metrics[] = [
                'name' => $isSyn ? 'Estimated sales lines (synthetic IDs)' : 'Sales transactions & average sale',
                'value' => sprintf('%s (%s %s avg)', number_format((int) $fin['transactions']), $cur, $this->fmt($fin['average_transaction_value'])),
                'meaning' => $isSyn
                    ? 'Count of normalized sales rows with generated internal IDs — NOT verified unique customer checkouts.'
                    : 'Count of distinct sales receipts and average net revenue per transaction.',
                'implication' => $isSyn
                    ? 'Export original receipt/invoice numbers in future uploads to unlock true average basket size.'
                    : 'Separating transaction volume from average sale value reveals whether changes came from customer traffic or basket size.',
                'next_step' => $isSyn ? 'Enable receipt ID columns in your POS export.' : 'Monitor transaction volume and average order value side by side each Monday.',
            ];
        }

        if (($fin['volatility_cv_pct'] ?? null) !== null) {
            $metrics[] = [
                'name' => 'Revenue stability & peak/trough range',
                'value' => sprintf('%s%% CV (%s)', $fin['volatility_cv_pct'], $fin['volatility_label']),
                'meaning' => sprintf('Measures period-to-period variability. Strongest period: %s (%s %s); weakest period: %s (%s %s).', $fin['peak_period']['period'] ?? 'n/a', $cur, $this->fmt($fin['peak_period']['revenue'] ?? null), $fin['lowest_period']['period'] ?? 'n/a', $cur, $this->fmt($fin['lowest_period']['revenue'] ?? null)),
                'implication' => 'Understanding why peak and trough periods diverged improves staffing, promotion timing, and cash buffer planning.',
                'next_step' => 'Cross-check peak and trough periods against store closures, paydays, holidays, and past promotions.',
            ];
        }

        $diagnostics = is_array($intel['diagnostics'] ?? null) ? $intel['diagnostics'] : [];
        $leakage = is_array($diagnostics['profit_leakage'] ?? null) ? $diagnostics['profit_leakage'] : [];
        $driverWindow = is_array($diagnostics['revenue_drivers']['window'] ?? null) ? $diagnostics['revenue_drivers']['window'] : null;

        if (($leakage['discount_cost'] ?? null) !== null) {
            $topDiscount = $leakage['top_discount_products'][0] ?? null;
            $recovery = $leakage['recovery']['ten_percent_of_discounts'] ?? null;
            $metrics[] = [
                'name' => 'Discount cost & profit leakage',
                'value' => sprintf(
                    '%s %s (%s%% of gross sales)',
                    $cur,
                    $this->fmt($leakage['discount_cost']),
                    $leakage['discount_rate_pct'] ?? 'n/a',
                ),
                'meaning' => 'Recorded discounts reduce gross sales. Returns and refunds are separate adjustments where supplied. A discount is a direct loss only if those units would otherwise have sold at full price.',
                'implication' => $topDiscount !== null
                    ? sprintf('%s carries the largest recorded discount (%s %s). Review whether the depth was planned and whether volume or basket size actually rose.', (string) ($topDiscount['name'] ?? 'The top item'), $cur, $this->fmt($topDiscount['discounts'] ?? null))
                    : 'No product-level discount concentration is available in this dataset.',
                'next_step' => $recovery !== null
                    ? sprintf('Test a targeted %s %s discount reduction on the highest-discount items; treat the %s recovery as a hypothetical, volume-held-constant ceiling, not a forecast.', $cur, $this->fmt($recovery), $cur)
                    : 'Record discount reasons and campaign periods so future leakage can be separated from planned promotions.',
            ];
        }

        if ($driverWindow !== null) {
            $metrics[] = [
                'name' => 'Revenue drivers: volume vs. price/mix',
                'value' => sprintf(
                    'Volume %s %s; price/mix %s %s',
                    $cur,
                    $this->fmt($driverWindow['volume_effect'] ?? null),
                    $cur,
                    $this->fmt($driverWindow['price_mix_effect'] ?? null),
                ),
                'meaning' => 'The selected-window revenue change is split into a unit-volume effect at the prior average net price and an average-net-price/mix effect at current volume. Average net price includes discounts and product mix.',
                'implication' => (string) ($driverWindow['interpretation'] ?? 'No driver interpretation is available.'),
                'next_step' => 'Pair the volume effect with stockout and campaign notes, and the price/mix effect with discount and assortment changes, before choosing a pricing or promotion action.',
            ];
        }

        return [
            'metrics' => $fin,
            'interpretations' => $metrics,
            'revenue_drivers' => $diagnostics['revenue_drivers'] ?? null,
            'profit_leakage' => $diagnostics['profit_leakage'] ?? null,
            'trading' => $intel['trading'] ?? null,
            'terminology_safeguards' => [
                'Gross profit reflects net revenue minus recorded unit product costs only; it is NOT net profit.',
                'Sales revenue does not equal available cash or spending capacity after operating expenses.',
                'Where original receipt IDs were absent, sales-line records are explicitly labeled as estimates rather than customer transaction counts.',
                'Discount recovery figures are hypothetical, hold volume constant, and are not forecasts or guaranteed savings.',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @param  array<string, mixed>  $diagnostics
     * @return array<string, mixed>
     */
    private function buildSalesIntelligence(array $intel, array $quality, array $diagnostics = []): array
    {
        $period = $intel['period'] ?? [];
        $fin = $intel['financials'] ?? [];

        return [
            'comparisons' => $intel['comparisons'] ?? [],
            'horizons' => $diagnostics['horizons'] ?? null,
            'partial_period' => $diagnostics['partial_period'] ?? null,
            'weekday_analysis' => $intel['weekday_analysis'] ?? ['supported' => false],
            'monthly_series' => $fin['monthly_series'] ?? [],
            'weekly_series' => $fin['weekly_series'] ?? [],
            'peak_period' => $fin['peak_period'] ?? null,
            'lowest_period' => $fin['lowest_period'] ?? null,
            'volatility_cv_pct' => $fin['volatility_cv_pct'] ?? null,
            'volatility_label' => $fin['volatility_label'] ?? 'Insufficient history',
            'seasonality_note' => ! empty($quality['undated_summary'])
                ? 'Historical reporting dates were not included in this product summary. Daily/monthly sales trends, period growth, weekday patterns, and seasonality are unavailable until chronological sales data is uploaded.'
                : (! empty($period['selected_seasonality_eligible'])
                    ? 'Two or more annual cycles are present in the selected reporting window to compare recurring seasonal patterns.'
                    : (! empty($period['seasonality_eligible'])
                        ? sprintf(
                            'The primary reporting window spans %d days (%s to %s), while committed historical records span %d calendar year(s) (%s to %s; %d days), providing multi-year seasonal context.',
                            (int) ($period['days'] ?? 0),
                            (string) ($period['from'] ?? ''),
                            (string) ($period['to'] ?? ''),
                            (int) ($period['historical_years'] ?? 0),
                            (string) ($period['historical_from'] ?? ''),
                            (string) ($period['historical_to'] ?? ''),
                            (int) ($period['historical_days'] ?? 0),
                        )
                        : 'Available committed history spans less than two full years ('.($period['historical_days'] ?? $period['days'] ?? 0).' days). Within-year highs and lows are visible, but repeatable annual seasonality cannot be confirmed without a second full year.')),
        ];
    }

    /**
     * Lina's industry-adapted, evidence-backed marketing campaigns (strictly internal V1 evidence — zero fabricated market data).
     *
     * @param  array<string, mixed>  $planning
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @param  list<string>  $recommendations
     * @return list<array<string, mixed>>
     */
    private function buildMarketingStrategies(array $planning, array $intel, array $quality, array $recommendations): array
    {
        $industry = (string) ($planning['business_type'] ?? 'retail');
        $cur = (string) ($planning['currency'] ?? 'PHP');
        $prod = $intel['products'] ?? [];
        $weekday = $intel['weekday_analysis'] ?? [];
        $isSyn = ! empty($quality['synthetic_transactions']);
        $campaigns = [];
        $model = $intel['operating_model'] ?? [];
        if (! empty($model['channels']) && empty($model['storefront'])) {
            $playbooks = array_values(array_intersect($recommendations, ['review_major_account', 'diversify_b2b_accounts', 'market_online_catalog', 'review_channel_delivery', 'review_fulfillment_cost']));
            if ($playbooks === []) {
                $playbooks[] = in_array('ecommerce', $model['channels'], true) ? 'market_online_catalog' : 'review_channel_delivery';
            }

            return array_map(function (string $id) use ($intel, $planning, $quality): array {
                $spec = $this->recommendationSpec($id, $planning, $intel, $quality, false, false);

                return [
                    'id' => $id, 'name' => $spec['title'], 'opportunity' => $spec['opportunity'], 'evidence_ids' => $spec['supporting'],
                    'objective' => $spec['objective'], 'products' => $spec['products'] ?? [], 'audience_hypothesis' => 'Use only the channel and scope identified in the evidence.',
                    'channels' => [$spec['channel']], 'steps' => $spec['steps'], 'resources' => $spec['resources'],
                    'budget' => $spec['budget'], 'kpis' => [$spec['kpi_summary']], 'proposed_target' => implode('. ', $spec['measurable_objectives']),
                    'duration' => $spec['duration'], 'risks' => $spec['risk'], 'mitigation' => $spec['risk_mitigation'], 'review_schedule' => $spec['review_schedule'],
                ];
            }, $playbooks);
        }

        $channelSet = match (true) {
            empty($model['storefront']) => ['Existing sales channel', 'Customer-facing catalog', 'Owner-verified outreach channel'],
            $industry === 'restaurant' => ['Menu highlight / table tent', 'Front-of-house verbal suggestion', 'Local social media post'],
            default => ['Eye-level shelf / end-cap display', 'Checkout counter signage', 'Local community & social page showcase'],
        };

        // Campaign 1: High-margin product promotion (if profit opportunity items exist)
        $profitOpps = $prod['quadrants']['profit_opportunity'] ?? [];
        $stars = $prod['quadrants']['star'] ?? [];
        $targetHighMargin = $profitOpps[0] ?? ($stars[0] ?? null);
        if ($targetHighMargin !== null) {
            $names = array_map(static fn (array $p) => $p['name'], array_slice($profitOpps !== [] ? $profitOpps : $stars, 0, 3));
            $campaigns[] = [
                'id' => 'promote_high_margin_products',
                'name' => '14-Day High-Margin Spotlight Pilot',
                'opportunity' => sprintf('"%s" achieves a %s%% gross margin (above catalog median %s%%), offering strong profit contribution per additional unit sold.', $targetHighMargin['name'], $targetHighMargin['gross_margin_pct'] ?? 'n/a', $prod['thresholds']['median_margin_pct'] ?? 'n/a'),
                'evidence_ids' => ['product.profit_opportunity', 'sales.gross_margin'],
                'objective' => 'Increase unit volume and gross profit on high-margin items without broad store-wide discounting.',
                'products' => $names,
                'audience_hypothesis' => 'Existing buyers of the selected items. Verify the reachable audience before launch.',
                'channels' => $channelSet,
                'steps' => [
                    'Record the prior 14-day baseline units, net revenue, and gross profit for the selected items and one unpromoted control item.',
                    'Feature '.implode(', ', $names).' prominently using '.strtolower($channelSet[0]).' with value-led messaging rather than deep price cuts.',
                    'If testing a price offer, cap discounts well below half of the item gross margin so every incremental sale stays gross-profit positive.',
                    'Compare 14-day test gross profit minus any promotional cost against the baseline and control item.',
                ],
                'resources' => 'Existing staff time and the verified channel’s product placement tools.',
                'budget' => 'Use existing resources or request approval for a capped pilot.',
                'kpis' => ['Incremental units sold', 'Incremental gross profit', 'Discount cost vs. baseline'],
                'proposed_target' => 'Owner-defined (e.g., positive net incremental gross profit after campaign expenses over 14 days).',
                'duration' => '14 days (+ 7-day baseline & 7-day post-review)',
                'risks' => 'Stockouts during promotion or cannibalizing similar full-price items.',
                'mitigation' => 'Verify physical stock before launching and monitor category-wide gross profit alongside the featured SKU.',
                'review_schedule' => 'Mid-point check on Day 7; full reconciliation on Day 15.',
            ];
        }

        // Campaign 2: Weekday / Off-Peak Demand Campaign (when weekday analysis is supported)
        if (! empty($weekday['campaign_supported'])) {
            $weak = $weekday['weakest_day'];
            $strong = $weekday['strongest_day'];
            $campaigns[] = [
                'id' => 'launch_period_demand_campaign',
                'name' => $weak['weekday'].' Demand-Lifting Experiment',
                'opportunity' => sprintf('%s averages %s %s vs. %s averaging %s %s (%s basis), highlighting an opportunity to lift slower-day utilization.', $weak['weekday'], $cur, $this->fmt($weak['average_revenue']), $strong['weekday'], $cur, $this->fmt($strong['average_revenue']), $weekday['basis']),
                'evidence_ids' => ['sales.weekday_pattern', 'sales.revenue'],
                'objective' => 'Test whether a targeted slow-day feature lifts '.$weak['weekday'].' revenue without shifting sales away from '.$strong['weekday'].'.',
                'products' => array_map(static fn (array $p) => $p['name'], array_slice($prod['top_by_revenue'] ?? [], 0, 2)),
                'audience_hypothesis' => 'Buyers who may respond to a '.$weak['weekday'].' offer. Track whether purchases shift between days.',
                'channels' => [$channelSet[0], $channelSet[2]],
                'steps' => [
                    'Log the prior four '.$weak['weekday'].'s and '.$strong['weekday'].'s as the comparison baseline.',
                    'Announce a simple '.$weak['weekday'].'-only featured offer on high-margin or staple items for four consecutive weeks.',
                    'Track both '.$weak['weekday'].' lift and total weekly net revenue to confirm sales are incremental rather than shifted from other days.',
                ],
                'resources' => 'Owner or store lead scheduling + modest announcement graphics.',
                'budget' => 'Owner-defined low-cost pilot; avoid margin-negative loss leaders.',
                'kpis' => [$weak['weekday'].' net revenue vs. 4-week baseline', 'Total weekly revenue', 'Weekly gross margin %'],
                'proposed_target' => 'Owner-defined measurable lift on '.$weak['weekday'].' without reducing weekly gross profit.',
                'duration' => '4 consecutive weeks',
                'risks' => 'Customers may simply delay purchases from other days into the promotional day.',
                'mitigation' => 'Evaluate total 7-day weekly gross profit, not just the promoted day alone.',
                'review_schedule' => 'Weekly every Monday across all 4 weeks.',
            ];
        }

        // Campaign 3: Controlled Product Bundle Experiment (when >= 2 products exist)
        if (($prod['total_products'] ?? 0) >= 2 && ! empty($prod['top_by_revenue'][0])) {
            $anchor = $prod['top_by_revenue'][0]['name'];
            $companion = ($prod['quadrants']['profit_opportunity'][0]['name'] ?? null)
                ?? ($prod['top_by_profit'][1]['name'] ?? ($prod['top_by_revenue'][1]['name'] ?? null));
            if ($companion !== null && $companion !== $anchor) {
                $campaigns[] = [
                    'id' => 'test_bundle_experiment',
                    'name' => 'Controlled Anchor + Companion Bundle Pilot',
                    'opportunity' => sprintf('Pairing demand leader "%s" with "%s" tests whether high-traffic items can introduce buyers to profitable companions.', $anchor, $companion).($isSyn ? ' Note: Because original receipt IDs were unavailable, this is a proposed experiment rather than a verified co-purchase pattern.' : ''),
                    'evidence_ids' => ['product.leading_revenue', 'product.top_profit'],
                    'objective' => 'Evaluate whether a convenient paired offer increases companion item sales and overall gross profit.',
                    'products' => [$anchor, $companion],
                    'audience_hypothesis' => 'Buyers already purchasing "'.$anchor.'" (experimental hypothesis; validate with live sales tracking).',
                    'channels' => [$channelSet[0], $channelSet[1]],
                    'steps' => [
                        'Confirm both items are in stock and record two baseline weeks of standalone unit sales and margins.',
                        'Display "'.$anchor.'" and "'.$companion.'" together with a clear, modest bundle value (keep combined gross margin positive).',
                        'Track standalone vs. bundle unit volume and combined gross profit over 14 days.',
                    ],
                    'resources' => 'Merchandising placement and simple POS/staff bundle tracking.',
                    'budget' => 'Minimal — funded only from capped margin share if offering a small bundle discount.',
                    'kpis' => ['Companion item units sold', 'Combined bundle gross profit', 'Anchor item volume retention'],
                    'proposed_target' => 'Owner-defined increase in companion units with positive incremental gross profit.',
                    'duration' => '14-day controlled test',
                    'risks' => 'Discounting the anchor item unnecessarily if buyers would have purchased both anyway.',
                    'mitigation' => 'Apply any small bundle savings to the companion item only and measure combined gross profit.',
                    'review_schedule' => 'End of Week 1 and End of Week 2.',
                ];
            }
        }

        // Fallback campaign for revenue-only summary datasets (no product breakdown)
        if ($campaigns === []) {
            $campaigns[] = [
                'id' => 'measure_order_baseline',
                'name' => 'Structured Baseline & Campaign Readiness Test',
                'opportunity' => 'Aggregate revenue data provides overall sales trajectory, but product-level campaigns require SKU/item tracking.',
                'evidence_ids' => ['sales.revenue', 'data.coverage'],
                'objective' => 'Establish clean comparable sales baselines before running paid promotional campaigns.',
                'products' => ['All catalog items (product breakdown unavailable in current dataset)'],
                'audience_hypothesis' => 'General business customer base (no customer or product-level records uploaded).',
                'channels' => [$channelSet[0], $channelSet[2]],
                'steps' => [
                    'Log two comparable complete periods with notes on promotions, closures, and special events.',
                    'Export item-level sales in the next CSV upload so Lina can tailor SKU-specific high-margin campaigns.',
                    'Run one small, time-boxed visibility promotion only after a reliable baseline is logged.',
                ],
                'resources' => 'Owner or operations lead tracking sheet.',
                'budget' => 'Zero paid media required during baseline setup.',
                'kpis' => ['Confirmed periods logged', 'Period net revenue variance'],
                'proposed_target' => '100% confirmed period coverage and item-level export readiness.',
                'duration' => '2–4 weeks',
                'risks' => 'Running paid ads without item-level margin tracking risks unprofitable promotions.',
                'mitigation' => 'Delay paid discount campaigns until item-level costs and baselines are recorded.',
                'review_schedule' => 'End of each reporting period.',
            ];
        }

        return $campaigns;
    }

    /**
     * Evidence-based SWOT analysis — clearly tags Observed vs. Hypothetical threats and omits fabricated entries.
     *
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @return array{strengths: list<array<string, mixed>>, weaknesses: list<array<string, mixed>>, opportunities: list<array<string, mixed>>, threats: list<array<string, mixed>>}
     */
    private function buildSwot(array $intel, array $quality): array
    {
        $fin = $intel['financials'] ?? [];
        $prod = $intel['products'] ?? [];
        $fc = $intel['forecast_interpretation'] ?? [];
        $comps = $intel['comparisons'] ?? [];
        $weekday = $intel['weekday_analysis'] ?? [];

        $strengths = [];
        $weaknesses = [];
        $opportunities = [];
        $threats = [];
        $annual = $intel['historical_context']['customers']['comparison'] ?? $intel['customer_intelligence']['comparison'] ?? null;
        if ($annual !== null && (float) $annual['change_pct'] < -10) {
            $weaknesses[] = [
                'point' => sprintf('Net revenue fell %s%% between %s and %s', ltrim($annual['change_pct'], '-'), $annual['from_year'], $annual['to_year']),
                'basis' => $annual['status'] === 'confirmed' ? 'Observed across confirmed years' : 'Observed across recorded years, completeness unconfirmed',
                'evidence_ids' => ['sales.annual_change', 'customer.account_decline'],
            ];
        }

        // Strengths
        foreach ($comps as $comp) {
            if ($comp['status'] === 'confirmed' && in_array($comp['key'], ['full_window', 'year_over_year', 'half_comparison'], true)
                && $comp['growth_pct'] !== null && (float) $comp['growth_pct'] >= 3.0) {
                $strengths[] = [
                    'point' => sprintf('Positive comparable momentum (+%s%% in %s)', $comp['growth_pct'], strtolower($comp['label'])),
                    'basis' => $comp['status'] === 'confirmed' ? 'Observed (confirmed)' : 'Observed (provisional)',
                    'evidence_ids' => ['sales.growth', 'sales.recent_growth'],
                ];
                break;
            }
        }
        if (($fin['gross_margin_pct'] ?? null) !== null && (float) $fin['gross_margin_pct'] >= 20.0) {
            $strengths[] = [
                'point' => sprintf('Verified product gross margin of %s%% across %s%% costed sales lines', $fin['gross_margin_pct'], $fin['cost_coverage_pct']),
                'basis' => 'Observed',
                'evidence_ids' => ['sales.gross_profit', 'data.cost_coverage'],
            ];
        }
        if (! empty($prod['supported']) && ($prod['concentration']['top3_pct'] ?? 100) <= 45.0 && ($prod['total_products'] ?? 0) >= 5) {
            $strengths[] = [
                'point' => sprintf('Diversified product revenue across %d items (Top 3 products = %s%% of sales)', $prod['total_products'], $prod['concentration']['top3_pct']),
                'basis' => 'Observed',
                'evidence_ids' => ['product.concentration_top3', 'product.leading_revenue'],
            ];
        } elseif (! empty($prod['top_by_revenue'][0])) {
            $strengths[] = [
                'point' => sprintf('Proven customer demand for anchor item "%s" (%s%% of net revenue)', $prod['top_by_revenue'][0]['name'], $prod['top_by_revenue'][0]['revenue_share_pct'] ?? 'n/a'),
                'basis' => 'Observed',
                'evidence_ids' => ['product.leading_revenue'],
            ];
        }
        if (($fin['volatility_cv_pct'] ?? null) !== null && (float) $fin['volatility_cv_pct'] <= 20.0) {
            $strengths[] = [
                'point' => sprintf('Consistent periodic sales stability (CV %s%%)', $fin['volatility_cv_pct']),
                'basis' => 'Observed',
                'evidence_ids' => ['sales.volatility'],
            ];
        }

        // Weaknesses
        if (! empty($quality['undated_summary'])) {
            $weaknesses[] = [
                'point' => 'Historical reporting dates are absent from this product summary (preventing period growth trends and statistical forecasting)',
                'basis' => 'Observed',
                'evidence_ids' => ['sales.revenue'],
            ];
        } elseif ((int) ($quality['confirmed_days'] ?? 0) < (int) ($quality['days'] ?? 0)) {
            $weaknesses[] = [
                'point' => sprintf('Reporting completeness unconfirmed on %d of %d days (keeping growth and forecasts provisional)', max(0, (int) $quality['days'] - (int) $quality['confirmed_days']), (int) $quality['days']),
                'basis' => 'Observed',
                'evidence_ids' => ['data.coverage', 'data.recorded_coverage'],
            ];
        }
        if ((int) ($quality['costed_lines'] ?? 0) < (int) ($quality['sale_lines'] ?? 0)) {
            $weaknesses[] = [
                'point' => sprintf('Missing unit costs on %d of %d sales lines prevents complete gross profit verification', (int) $quality['sale_lines'] - (int) $quality['costed_lines'], (int) $quality['sale_lines']),
                'basis' => 'Observed',
                'evidence_ids' => ['data.cost_coverage'],
            ];
        }
        if (! empty($prod['supported']) && ($prod['concentration']['top3_pct'] ?? 0) >= 50.0 && ($prod['total_products'] ?? 0) >= 3) {
            $weaknesses[] = [
                'point' => sprintf('Elevated revenue concentration: Top 3 products represent %s%% of net revenue', $prod['concentration']['top3_pct']),
                'basis' => 'Observed',
                'evidence_ids' => ['product.concentration_top3'],
            ];
        }
        if (($fin['gross_margin_pct'] ?? null) !== null && (float) $fin['gross_margin_pct'] < 20.0) {
            $weaknesses[] = [
                'point' => sprintf('Thin product gross margin (%s%%) leaves limited room for promotional discounting', $fin['gross_margin_pct']),
                'basis' => 'Observed',
                'evidence_ids' => ['sales.gross_margin'],
            ];
        }
        if (! empty($quality['synthetic_transactions'])) {
            $weaknesses[] = [
                'point' => 'Absent original receipt IDs restrict verified transaction-count and multi-item basket analysis',
                'basis' => 'Observed',
                'evidence_ids' => ['sales.transactions'],
            ];
        }
        if (($fin['volatility_cv_pct'] ?? null) !== null && (float) $fin['volatility_cv_pct'] > 30.0) {
            $weaknesses[] = [
                'point' => sprintf('Elevated period-to-period revenue volatility (CV %s%%)', $fin['volatility_cv_pct']),
                'basis' => 'Observed',
                'evidence_ids' => ['sales.volatility'],
            ];
        }

        // Opportunities
        if (! empty($prod['quadrants']['profit_opportunity'])) {
            $topOpp = $prod['quadrants']['profit_opportunity'][0];
            $opportunities[] = [
                'point' => sprintf('Promote above-median margin candidates such as "%s" (%s%% gross margin) via low-cost visibility tests', $topOpp['name'], $topOpp['gross_margin_pct'] ?? 'n/a'),
                'basis' => 'Internally supported',
                'evidence_ids' => ['product.profit_opportunity', 'sales.gross_margin'],
            ];
        }
        if (! empty($weekday['campaign_supported'])) {
            $opportunities[] = [
                'point' => sprintf('Test targeted slow-day offers on %s to narrow the gap with peak %s demand', $weekday['weakest_day']['weekday'], $weekday['strongest_day']['weekday'] ?? 'peak'),
                'basis' => 'Internally supported',
                'evidence_ids' => ['sales.weekday_pattern'],
            ];
        }
        if (($prod['total_products'] ?? 0) >= 2) {
            $opportunities[] = [
                'point' => 'Run controlled anchor + high-margin companion bundle experiments with tracked gross profit',
                'basis' => 'Internally supported',
                'evidence_ids' => ['product.leading_revenue', 'product.top_profit'],
            ];
        }
        if ((int) ($quality['confirmed_days'] ?? 0) < (int) ($quality['days'] ?? 0) || ! empty($quality['synthetic_transactions'])) {
            $opportunities[] = [
                'point' => 'Upgrade reporting fidelity (confirm coverage and export original receipt IDs) to unlock confirmed forecasts and basket analytics',
                'basis' => 'Internally supported',
                'evidence_ids' => ['data.coverage'],
            ];
        }

        // Threats (clearly tagged Observed vs. Hypothetical)
        if (! empty($fc['ready']) && ($fc['mape'] !== null && (float) $fc['mape'] > 20.0)) {
            $threats[] = [
                'point' => sprintf('Forecast uncertainty (historical MAPE %s%%) could cause over-purchasing if point projections are treated as guaranteed demand', $fc['mape']),
                'basis' => 'Observed',
                'evidence_ids' => ['forecast.mape', 'forecast.holdout_mae'],
            ];
        }
        if (! empty($prod['supported']) && ($prod['concentration']['top3_pct'] ?? 0) >= 45.0) {
            $threats[] = [
                'point' => 'Dependence on top-selling SKUs amplifies revenue impact if any key item experiences stockouts or supplier disruption',
                'basis' => 'Observed concentration / hypothetical operational risk',
                'evidence_ids' => ['product.concentration_top3'],
            ];
        }
        $threats[] = [
            'point' => 'Unmonitored promotional discounting or potential supplier cost increases could erode gross margin without raising total profit',
            'basis' => 'Hypothetical operational risk (supplier pricing trends are not in V1 sales data)',
            'evidence_ids' => ['sales.gross_profit', 'sales.discount_rate'],
        ];
        $threats[] = [
            'point' => 'Unrecorded operating overhead (rent, payroll, utilities, taxes) could compress net profitability even when gross profit looks stable',
            'basis' => 'Hypothetical financial boundary (operating expenses are outside V1 sales exports)',
            'evidence_ids' => ['sales.revenue'],
        ];

        return [
            'strengths' => $strengths,
            'weaknesses' => $weaknesses,
            'opportunities' => $opportunities,
            'threats' => $threats,
        ];
    }

    /**
     * Structured qualitative Risk Register (zero invented numerical probabilities).
     *
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @return list<array<string, mixed>>
     */
    private function buildRiskRegister(array $intel, array $quality): array
    {
        $fin = $intel['financials'] ?? [];
        $prod = $intel['products'] ?? [];
        $fc = $intel['forecast_interpretation'] ?? [];
        $risks = [];
        $account = $intel['historical_context']['customers']['comparison']['largest_account_decline'] ?? $intel['customer_intelligence']['comparison']['largest_account_decline'] ?? null;
        if ($account !== null && (float) $account['prior_share'] >= 10) {
            $risks[] = [
                'title' => 'Major account exposure',
                'category' => 'Account concentration',
                'basis' => $account['label'].' represented '.$account['prior_share'].'% of prior-year net revenue.',
                'impact' => 'A further fall in purchase frequency could reduce revenue and make other sales gains harder to see.',
                'severity' => (float) $account['prior_share'] >= 25 ? 'High' : 'Medium',
                'likelihood' => 'Recorded decline. Future purchase activity is uncertain.',
                'mitigation' => 'Reconcile invoices and credits, verify account status and plan growth across several existing or new accounts.',
                'owner' => 'Account lead',
                'review_frequency' => 'Day 7, then at each monthly close',
                'early_warning' => 'No repeat order within the previously observed order cadence.',
            ];
        }

        if (! empty($quality['undated_summary'])) {
            $risks[] = [
                'title' => 'Absence of historical reporting dates',
                'category' => 'Chronological visibility gap',
                'basis' => 'Observed (undated product summary)',
                'impact' => 'Without sales dates, demand trends, seasonal shifts, and statistical revenue forecasts cannot be verified before scaling inventory.',
                'severity' => 'Medium',
                'likelihood' => 'Current condition',
                'mitigation' => 'Record a clean 2-week dated baseline before launching merchandising changes and upload dated POS/sales exports moving forward.',
                'owner' => 'Owner or operations lead',
                'review_frequency' => 'Upon next dated sales export',
                'early_warning' => 'Running product promotions without recording pre-campaign dated baseline units and revenue.',
            ];
        } elseif ((int) ($quality['confirmed_days'] ?? 0) < (int) ($quality['days'] ?? 0)) {
            $risks[] = [
                'title' => 'Unconfirmed reporting completeness',
                'category' => 'Reporting quality risk',
                'basis' => 'Observed ('.($quality['confirmed_days'] ?? 0).' of '.($quality['days'] ?? 0).' days confirmed)',
                'impact' => 'Period growth and revenue forecasts remain provisional; missing sales dates could distort comparisons.',
                'severity' => 'Medium',
                'likelihood' => 'Current condition',
                'mitigation' => 'Confirm reporting completeness on Sales Overview or Import Detail after reconciling against the source register.',
                'owner' => 'Owner or bookkeeper',
                'review_frequency' => 'Upon every CSV upload',
                'early_warning' => 'Unconfirmed coverage badge remaining active across consecutive reporting cycles.',
            ];
        }

        if (! empty($fc['ready']) && $fc['mape'] !== null && (float) $fc['mape'] > 20.0) {
            $risks[] = [
                'title' => 'Elevated revenue forecast uncertainty',
                'category' => 'Forecast uncertainty',
                'basis' => 'Observed (historical holdout MAPE '.$fc['mape'].'%)',
                'impact' => 'Actual revenue may deviate substantially from projections; aggressive inventory or fixed-cost commitments could strain cash.',
                'severity' => (float) $fc['mape'] > 30.0 ? 'High' : 'Medium',
                'likelihood' => 'Moderate to high',
                'mitigation' => 'Use projections strictly as directional ranges, keep purchasing modular, and compare actuals vs. holdout MAE weekly.',
                'owner' => 'Owner or finance lead',
                'review_frequency' => 'Weekly / monthly at period close',
                'early_warning' => 'Two consecutive periods falling outside the historical error range or exceeding holdout MAE.',
            ];
        }

        if (! empty($prod['supported']) && ($prod['concentration']['top3_pct'] ?? 0) >= 45.0) {
            $risks[] = [
                'title' => 'Product revenue concentration exposure',
                'category' => 'Product concentration risk',
                'basis' => 'Observed (Top 3 products = '.$prod['concentration']['top3_pct'].'% of revenue)',
                'impact' => 'Stockouts, supplier price hikes, or demand drops on top SKUs would disproportionately lower total revenue.',
                'severity' => (float) $prod['concentration']['top3_pct'] >= 65.0 ? 'High' : 'Medium',
                'likelihood' => 'Moderate',
                'mitigation' => 'Monitor availability of top-performing SKUs closely while cultivating high-margin secondary items.',
                'owner' => 'Owner or merchandising lead',
                'review_frequency' => 'Bi-weekly',
                'early_warning' => 'Top-3 SKU share climbing further or sudden unit drop on a leading product.',
            ];
        }

        if (($fin['gross_margin_pct'] ?? null) !== null) {
            $risks[] = [
                'title' => 'Promotional margin erosion',
                'category' => 'Gross profitability risk',
                'basis' => 'Observed baseline gross margin '.$fin['gross_margin_pct'].'% / hypothetical campaign risk',
                'impact' => 'Uncapped discounts can boost unit volume while lowering total gross profit.',
                'severity' => (float) $fin['gross_margin_pct'] < 22.0 ? 'High' : 'Medium',
                'likelihood' => 'Moderate',
                'mitigation' => 'Cap promotional discounts well below item gross margin and evaluate every campaign on incremental gross profit.',
                'owner' => 'Owner or sales lead',
                'review_frequency' => 'Per promotional campaign',
                'early_warning' => 'Gross margin dropping > 1.5 percentage points during a promotion without offsetting gross profit gain.',
            ];
        }

        if (($fin['volatility_cv_pct'] ?? null) !== null && (float) $fin['volatility_cv_pct'] > 25.0) {
            $risks[] = [
                'title' => 'Demand volatility across periods',
                'category' => 'Demand volatility',
                'basis' => 'Observed (CV '.$fin['volatility_cv_pct'].'%)',
                'impact' => 'Uneven sales complicate staffing schedules and short-term cash planning.',
                'severity' => 'Medium',
                'likelihood' => 'Moderate',
                'mitigation' => 'Maintain a weekly operating event log (holidays, closures, promotions) and test slow-period offers.',
                'owner' => 'Owner or operations manager',
                'review_frequency' => 'Monthly',
                'early_warning' => 'Consecutive trough periods falling below the lowest historical monthly/weekly benchmark.',
            ];
        }

        $shippingHotspots = $intel['shipping_risks']['hotspots'] ?? [];
        if ($shippingHotspots !== []) {
            $topHotspots = array_map(
                static fn (array $h) => sprintf('%s (%s%% of net sales)', $h['label'], $h['shipping_rate_pct'] ?? 'n/a'),
                array_slice($shippingHotspots, 0, 2),
            );
            $risks[] = [
                'title' => 'Fulfillment & shipping cost hotspots',
                'category' => 'Fulfillment margin risk',
                'basis' => 'Observed mapped shipping hotspots: '.implode('; ', $topHotspots).'.',
                'impact' => 'Elevated shipping shares compress gross profit after shipping, especially on lower-value or long-distance deliveries.',
                'severity' => (float) ($shippingHotspots[0]['shipping_rate_pct'] ?? 0) >= 10.0 ? 'High' : 'Medium',
                'likelihood' => 'Current condition',
                'mitigation' => 'Reconcile carrier invoices, collect shipment counts and parcel weights, and pilot lane or minimum-order changes without degrading delivery standards.',
                'owner' => 'Operations lead',
                'review_frequency' => 'Day 60 pilot review, then monthly',
                'early_warning' => 'Mapped shipping share rising above 10% in any active region or channel, or after-shipping margin falling > 1.5 pp.',
            ];
        }

        $creditTop = $intel['credit_intelligence']['top_exposure'] ?? null;
        $creditTotals = $intel['credit_intelligence']['totals'] ?? null;
        if ($creditTop !== null && (float) ($creditTop['credit_doc_ratio_pct'] ?? 0) >= 2.0) {
            $risks[] = [
                'title' => 'Elevated credit-note concentration ('.$creditTop['label'].')',
                'category' => 'Returns & credit control',
                'basis' => sprintf(
                    'Observed %s category credit notes / %s purchases (%s%% document ratio%s), vs %s / %s company-wide.',
                    $creditTop['credit_notes'],
                    $creditTop['completed_purchases'],
                    $creditTop['credit_doc_ratio_pct'],
                    isset($creditTop['peak_year']['year'], $creditTop['peak_year']['credit_doc_ratio_pct'])
                        ? '; peak '.$creditTop['peak_year']['year'].' at '.$creditTop['peak_year']['credit_doc_ratio_pct'].'%'
                        : '',
                    $creditTotals['credit_notes'] ?? 'n/a',
                    $creditTotals['completed_purchases'] ?? 'n/a',
                ),
                'impact' => 'Repeated credit notes reverse net revenue and indicate potential billing, delivery, or product-handling friction (root cause requires separate source-log verification).',
                'severity' => (float) $creditTop['credit_doc_ratio_pct'] >= 4.0 ? 'High' : 'Medium',
                'likelihood' => 'Observed recurring pattern',
                'mitigation' => 'Classify original credit notes by root cause (billing, damage, quality, cancellation) and verify whether recent periods already reflect an operational fix.',
                'owner' => 'Operations & quality lead',
                'review_frequency' => 'Day 14 review, then monthly',
                'early_warning' => 'Category credit-note document ratio exceeding 3% in any closed quarter.',
            ];
        }

        $histCost = $intel['trading']['top_historical_cost_pressure'] ?? null;
        $histCostCat = $intel['trading']['top_historical_cost_category'] ?? null;
        if ($histCost !== null) {
            $cur = (string) ($intel['financials']['currency'] ?? '');
            $risks[] = [
                'title' => 'Multi-year unit-cost margin compression',
                'category' => 'Cost & margin risk',
                'basis' => sprintf(
                    'Annual weighted unit cost for %s moved +%s%% (%s → %s; estimated annual cost impact %s at %s units%s).',
                    $histCost['name'],
                    $histCost['unit_cost_change_pct'] ?? 'n/a',
                    $histCost['earliest_unit_cost'] ?? 'n/a',
                    $histCost['latest_unit_cost'] ?? 'n/a',
                    $this->fmt($histCost['estimated_cost_impact'] ?? null),
                    $histCost['comparable_units'] ?? 'observed',
                    $histCostCat !== null && ($histCostCat['sku_count'] ?? 0) >= 2
                        ? sprintf('; combined %s category estimated impact %s across %d SKUs', $histCostCat['category'], $this->fmt($histCostCat['estimated_cost_impact'] ?? null), (int) $histCostCat['sku_count'])
                        : '',
                ),
                'impact' => 'Unchecked unit-cost increases erode gross margin if selling prices and discount rules remain static. Modeled impacts are estimates, not realized accounting losses.',
                'severity' => abs((float) ($histCost['margin_change_pp'] ?? 0)) >= 5.0 ? 'High' : 'Medium',
                'likelihood' => 'Observed multi-year trend',
                'mitigation' => 'Verify supplier invoices, pack-size definitions, and costing rules before approving volume discounts or list-price adjustments.',
                'owner' => 'Purchasing lead',
                'review_frequency' => 'Day 14 review, then quarterly',
                'early_warning' => 'SKU weighted unit cost rising > 5% across consecutive supplier invoices or gross margin compressing > 2 pp.',
            ];
        }

        $risks[] = [
            'title' => 'Unobserved operating expenses & inventory constraints',
            'category' => 'Operational information gaps',
            'basis' => 'Observed V1 data scope boundary',
            'impact' => 'Sales records alone cannot confirm net profit after overhead or verify physical inventory availability before promotions.',
            'severity' => 'Medium',
            'likelihood' => 'Ongoing until additional data integrated',
            'mitigation' => 'Pair BIZMIND gross profit insights with your accounting expense ledger and physical stock check before major commitments.',
            'owner' => 'Owner or bookkeeper',
            'review_frequency' => 'Monthly financial close',
            'early_warning' => 'Growing sales revenue accompanied by tightening bank balance or recurring item stockouts.',
        ];

        return $risks;
    }

    /**
     * Single authoritative review schedule and execution phase per recommendation ID so
     * Recommendations, Roadmap, KPI Framework, and Risk Register never contradict one another.
     *
     * @return array{phase: 'p30'|'p60'|'p90', start: string, target: string, duration: string, review_schedule: string, kpi_review_date: string, phase_reason: string}
     */
    private function reviewCheckpoint(string $id): array
    {
        return match ($id) {
            'review_major_account' => [
                'phase' => 'p30',
                'start' => 'Week 1',
                'target' => 'Day 7 review',
                'duration' => '7 days',
                'review_schedule' => 'Review at Day 7, then monthly at close.',
                'kpi_review_date' => 'Day 7 review',
                'phase_reason' => 'Immediate Day 1–7 diagnosis of the largest recorded revenue decline before setting recovery or replacement offers.',
            ],
            'review_annual_decline' => [
                'phase' => 'p30',
                'start' => 'Week 1',
                'target' => 'Day 14 review',
                'duration' => '14 days',
                'review_schedule' => 'Review at Day 14, then monthly at close.',
                'kpi_review_date' => 'Day 14 review',
                'phase_reason' => 'Reconcile annual drivers before committing capital to commercial recovery.',
            ],
            'investigate_loss_sales', 'investigate_receipt_decline' => [
                'phase' => 'p30',
                'start' => 'Week 1',
                'target' => 'Day 7 review',
                'duration' => '7 days',
                'review_schedule' => 'Review at Day 7 and after each comparable week during any pilot.',
                'kpi_review_date' => 'Day 7 review',
                'phase_reason' => 'Immediate containment of margin leakage or receipt-value contraction.',
            ],
            'investigate_contribution_loss' => [
                'phase' => 'p30',
                'start' => 'Week 1',
                'target' => 'Day 14 review',
                'duration' => '14 days',
                'review_schedule' => 'Review at Day 14 and after each closed month.',
                'kpi_review_date' => 'Day 14 review',
                'phase_reason' => 'Audit negative channel contribution before renewing variable spend.',
            ],
            'investigate_unit_cost' => [
                'phase' => 'p30',
                'start' => 'Week 1',
                'target' => 'Day 14 review',
                'duration' => '14 days',
                'review_schedule' => 'Review at Day 14 after supplier invoice verification, then at Day 60 margin check.',
                'kpi_review_date' => 'Day 14 review',
                'phase_reason' => 'Verify invoice costs, pack sizes, and margin floors early so Days 31–60 pricing and commercial offers protect gross profit.',
            ],
            'investigate_credit_exposure' => [
                'phase' => 'p30',
                'start' => 'Week 2',
                'target' => 'Day 14 review',
                'duration' => '14 days',
                'review_schedule' => 'Review at Day 14 after classifying credit logs, then monthly.',
                'kpi_review_date' => 'Day 14 review',
                'phase_reason' => 'Classify historical credit notes early to confirm whether root causes are already resolved or require operational control.',
            ],
            'review_cost_coverage', 'track_sales', 'measure_order_baseline' => [
                'phase' => 'p30',
                'start' => 'Week 1',
                'target' => 'Day 30 review',
                'duration' => '30 days',
                'review_schedule' => 'Review at Day 30 and at each monthly close.',
                'kpi_review_date' => 'Day 30 review',
                'phase_reason' => 'Establish verified financial baselines and reporting discipline during the first 30 days.',
            ],
            'track_gross_profit' => [
                'phase' => 'p60',
                'start' => 'Day 31 (after baseline reconciliation)',
                'target' => 'Day 60 review',
                'duration' => 'Two comparable complete periods (Days 31–60)',
                'review_schedule' => 'Review at Day 60 and at each monthly financial close.',
                'kpi_review_date' => 'Day 60 review',
                'phase_reason' => 'Compare gross profit and gross margin across two complete comparable periods during Days 31–60 alongside active commercial pilots.',
            ],
            'review_fulfillment_cost' => [
                'phase' => 'p60',
                'start' => 'Day 31 (after invoice reconciliation)',
                'target' => 'Day 60 review',
                'duration' => '30 days (Days 31–60 pilot)',
                'review_schedule' => 'Review at Day 60 after the 30-day pilot, then monthly if adopted.',
                'kpi_review_date' => 'Day 60 review',
                'phase_reason' => 'Sequence carrier/minimum-order pilot in Days 31–60 after completing Day 1–30 invoice reconciliation and shipment-count collection.',
            ],
            'market_online_catalog' => [
                'phase' => 'p60',
                'start' => 'Day 31',
                'target' => 'Day 58 review',
                'duration' => '28 days (Days 31–58 pilot)',
                'review_schedule' => 'Review at Day 58 after the 28-day controlled test.',
                'kpi_review_date' => 'Day 58 review',
                'phase_reason' => 'Execute a controlled 28-day listing test during Days 31–60 once margin floors and fulfillment baselines are confirmed.',
            ],
            'review_channel_delivery' => [
                'phase' => 'p60',
                'start' => 'Day 31',
                'target' => 'Day 60 review',
                'duration' => '30 days (Days 31–60 pilot)',
                'review_schedule' => 'Review at Day 60 after channel pilot, then monthly if adopted.',
                'kpi_review_date' => 'Day 60 review',
                'phase_reason' => 'Run controlled channel renewal or delivery pilot in Days 31–60 against verified baselines.',
            ],
            'diversify_b2b_accounts' => [
                'phase' => 'p60',
                'start' => 'Day 31 (after Day 7 account review)',
                'target' => 'Day 60 review',
                'duration' => '30 days (Days 31–60 pipeline pilot; Day 90 conversion review)',
                'review_schedule' => 'Review at Day 60 pipeline checkpoint, then Day 90 scale evaluation.',
                'kpi_review_date' => 'Day 60 review',
                'phase_reason' => 'Build diversified wholesale outreach in Days 31–60 after confirming account status and approved after-shipping margin floors.',
            ],
            'optimize_product_margins' => [
                'phase' => 'p60',
                'start' => 'Day 31',
                'target' => 'Day 60 review',
                'duration' => '30 days (Days 31–60 merchandising pilot)',
                'review_schedule' => 'Review at Day 60 after the 30-day pilot (with a Day 45 mid-check).',
                'kpi_review_date' => 'Day 60 review',
                'phase_reason' => 'Run structured high-margin merchandising pilot in Days 31–60 after confirming unit costs and stock availability.',
            ],
            'promote_high_margin_products', 'test_bundle_experiment' => [
                'phase' => 'p60',
                'start' => 'Day 31',
                'target' => 'Day 45 review',
                'duration' => '14-day controlled pilot (Days 31–45)',
                'review_schedule' => 'Review at Day 45 after the 14-day pilot (with a Day 38 mid-check).',
                'kpi_review_date' => 'Day 45 review',
                'phase_reason' => 'Run a bounded 14-day pilot in Days 31–45 once baseline sales and margin floors are verified.',
            ],
            'diversify_product_mix' => [
                'phase' => 'p90',
                'start' => 'Day 61',
                'target' => 'Day 90 review',
                'duration' => '30 days (Days 61–90 portfolio review)',
                'review_schedule' => 'Review at Day 90 after two comparable cycles.',
                'kpi_review_date' => 'Day 90 review',
                'phase_reason' => 'Evaluate product concentration and secondary SKU durability across a 60–90 day horizon.',
            ],
            default => [
                'phase' => 'p60',
                'start' => 'Day 31',
                'target' => 'Day 60 review',
                'duration' => '30 days',
                'review_schedule' => 'Review at Day 60, then monthly if adopted.',
                'kpi_review_date' => 'Day 60 review',
                'phase_reason' => 'Execute controlled operational or merchandising test during Days 31–60 after baseline validation.',
            ],
        };
    }

    /**
     * Build a structured 30-60-90 Day Implementation Roadmap directly linked to approved recommendations.
     *
     * @param  list<array<string, mixed>>  $recommendations
     * @return list<array<string, mixed>>
     */
    private function buildRoadmap(array $recommendations, bool $coverageMissing, array $forecastCalendar): array
    {
        $p30 = [];
        $p60 = [];
        $p90 = [];
        $operational = [];
        $recById = [];

        foreach ($recommendations as $rec) {
            $id = $rec['id'];
            $recById[$id] = $rec;
            if ($id === 'track_forecast') {
                $operational[] = [
                    'title' => $rec['title'],
                    'recommendation_id' => $id,
                    'objective' => $rec['objective'],
                    'justification' => 'Calendar-dated variance tracking aligned to closed reporting periods rather than arbitrary day counts.',
                    'evidence_ids' => $rec['evidence_ids'] ?? [],
                    'owner' => $rec['owner'],
                    'start' => $forecastCalendar['next_review_on'] ?? 'When confirmed actuals are uploaded',
                    'target' => 'Review each saved period on the dates below',
                    'tasks' => array_map(
                        fn ($period) => $period['from'].' to '.$period['to'].' · '.($period['review_on'] ?? 'Upload and confirm actuals before reviewing'),
                        $forecastCalendar['periods'] ?? [],
                    ),
                    'dependencies' => $rec['dependencies'],
                    'resources' => $rec['resources'],
                    'kpi_ref' => $rec['measurable_objectives'][0],
                    'success_criteria' => 'Use matching confirmed actuals and keep retrospective reviews separate from future planning.',
                    'decision_criterion' => $rec['decision_rule'],
                    'review_method' => $rec['review_schedule'],
                ];

                continue;
            }

            $cp = $this->reviewCheckpoint($id);
            $start = $cp['phase'] === 'p60' && $coverageMissing && ! str_contains($cp['start'], 'after')
                ? $cp['start'].' (after baseline checks)'
                : $cp['start'];
            $action = [
                'title' => $rec['title'],
                'recommendation_id' => $id,
                'objective' => $rec['objective'],
                'justification' => $cp['phase_reason'],
                'evidence_ids' => $rec['evidence_ids'] ?? [],
                'tasks' => array_slice($rec['steps'], 0, 3),
                'owner' => $rec['owner'],
                'start' => $start,
                'target' => $cp['target'],
                'dependencies' => $rec['dependencies'],
                'resources' => $rec['resources'],
                'kpi_ref' => $rec['measurable_objectives'][0] ?? $rec['title'],
                'success_criteria' => $cp['phase'] === 'p30'
                    ? ($rec['measurable_objectives'][0] ?? 'Verified baseline logged and diagnostic completed.')
                    : ($cp['phase'] === 'p60'
                        ? 'Controlled pilot measured against baseline while meeting the approved gross-margin and service floor.'
                        : 'Validated strategies selectively scaled; underperforming tactics paused or retired.'),
                'decision_criterion' => $rec['decision_rule'],
                'review_method' => $rec['review_schedule'],
            ];

            if ($cp['phase'] === 'p30') {
                $p30[] = $action;
            } elseif ($cp['phase'] === 'p60') {
                $p60[] = $action;
            } else {
                $p90[] = $action;
            }
        }

        // Keep Days 1-30 focused on <= 4 urgent diagnostic/stabilization initiatives;
        // defer routine monitoring items into Days 31-60 when Days 1-30 already holds urgent investigations.
        if (count($p30) > 4) {
            $kept = [];
            foreach ($p30 as $item) {
                if (count($kept) < 4 && ! in_array($item['recommendation_id'], ['track_sales', 'measure_order_baseline'], true)) {
                    $kept[] = $item;
                } elseif (count($kept) < 4) {
                    $kept[] = $item;
                } else {
                    $item['start'] = 'Day 31 (after urgent diagnostics)';
                    $item['target'] = 'Day 60 review';
                    $item['justification'] = 'Sequenced into Days 31–60 so the first 30 days remain focused on the highest-materiality urgent investigations.';
                    $p60[] = $item;
                }
            }
            $p30 = $kept;
        }

        // Populate Days 61-90 with concrete, evidence-grounded Evaluate / Scale / Adjust checkpoints
        // derived strictly from approved Phase 1 & Phase 2 initiatives (never fabricated filler).
        if ($p90 === [] && ($p60 !== [] || count($p30) >= 2)) {
            $scaleCandidates = array_slice($p60, 0, 2);
            foreach ($scaleCandidates as $pilot) {
                $sourceRec = $recById[$pilot['recommendation_id']] ?? null;
                if ($sourceRec === null) {
                    continue;
                }
                $p90[] = [
                    'title' => 'Evaluate & scale decision: '.$sourceRec['title'],
                    'recommendation_id' => $sourceRec['id'],
                    'objective' => 'Compare Days 31–60 pilot outcomes against the verified baseline and decide whether to scale, adjust, or stop.',
                    'justification' => 'Converts the Days 31–60 pilot into a formal Day 75–90 governance decision grounded in realized gross profit after shipping.',
                    'evidence_ids' => $sourceRec['evidence_ids'] ?? [],
                    'tasks' => [
                        'Reconcile Days 31–60 pilot revenue, verified COGS, and mapped shipping against the matched baseline.',
                        'Verify that service standards, return rates, and margin floors held without hidden erosion.',
                        'Approve expansion into the next quarter only if incremental gross profit repeated across two comparable closes; otherwise adjust or pause.',
                    ],
                    'owner' => $sourceRec['owner'],
                    'start' => 'Day 61',
                    'target' => 'Day 90 executive review',
                    'dependencies' => 'Completed Days 31–60 pilot results and closed monthly sales export.',
                    'resources' => $sourceRec['resources'],
                    'kpi_ref' => $sourceRec['measurable_objectives'][0] ?? $sourceRec['title'],
                    'success_criteria' => 'Documented Go / Adjust / Stop decision backed by reconciled Days 31–60 financial actuals.',
                    'decision_criterion' => $sourceRec['decision_rule'],
                    'review_method' => 'Day 75 mid-check and Day 90 executive governance sign-off.',
                ];
            }

            // If Phase 1 included cost, account, or credit diagnostics, add a Day 61-90 margin & governance audit checkpoint
            foreach (['investigate_unit_cost', 'review_major_account', 'investigate_credit_exposure'] as $diagId) {
                if (count($p90) >= 3) {
                    break;
                }
                if (! isset($recById[$diagId])) {
                    continue;
                }
                $diagRec = $recById[$diagId];
                $p90[] = [
                    'title' => 'Quarterly governance audit: '.$diagRec['title'],
                    'recommendation_id' => $diagRec['id'],
                    'objective' => 'Confirm whether Days 1–30 diagnostic actions stabilized margins, account risk, or credit rates over two full monthly closes.',
                    'justification' => 'Ensures early Days 1–30 findings translate into durable quarterly operating controls rather than one-off checks.',
                    'evidence_ids' => $diagRec['evidence_ids'] ?? [],
                    'tasks' => [
                        'Upload closed Month-2 and Month-3 CSV exports and re-check the diagnostic KPI against the Day 1 baseline.',
                        'Confirm any approved pricing, discount-floor, or quality-control rules remain enforced across active orders.',
                        'Recalibrate the statistical forecast and next-quarter priorities if structural trading conditions shifted.',
                    ],
                    'owner' => $diagRec['owner'],
                    'start' => 'Day 61',
                    'target' => 'Day 90 governance close',
                    'dependencies' => 'Completed Days 1–30 diagnostic log and subsequent closed monthly exports.',
                    'resources' => $diagRec['resources'],
                    'kpi_ref' => $diagRec['measurable_objectives'][0] ?? $diagRec['title'],
                    'success_criteria' => 'Sustained improvement or documented containment verified across two consecutive monthly closes.',
                    'decision_criterion' => $diagRec['decision_rule'],
                    'review_method' => 'Day 90 quarterly close review.',
                ];
            }
        }

        return array_values(array_filter([
            $operational !== [] ? ['phase' => 'Forecast Review', 'theme' => 'Calendar-dated operating tasks', 'actions' => $operational] : null,
            $recommendations !== [] ? [
                'phase' => 'First 30 Days',
                'theme' => 'Diagnose & Stabilize',
                'phase_note' => $p30 === [] ? 'No immediate Day 1–30 diagnostic blockers were triggered; proceed directly to Days 31–60 controlled execution.' : null,
                'actions' => $p30,
            ] : null,
            $recommendations !== [] ? [
                'phase' => 'Days 31–60',
                'theme' => 'Implement & Measure',
                'phase_note' => $p60 === [] ? 'Current dataset evidence supports baseline diagnostics first; schedule controlled pilots only after Days 1–30 verification closes.' : null,
                'actions' => $p60,
            ] : null,
            $recommendations !== [] ? [
                'phase' => 'Days 61–90',
                'theme' => 'Evaluate, Scale, or Adjust',
                'phase_note' => $p90 === [] ? 'No long-horizon scaling initiatives are justified until earlier baseline checks complete.' : null,
                'actions' => $p90,
            ] : null,
        ]));
    }

    /**
     * Centralized KPI Monitoring Framework — strictly separates Measured Baseline from Proposed/Owner-Defined Target.
     *
     * @param  array<string, mixed>  $planning
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @param  list<array<string, mixed>>  $recommendations
     * @param  array<string, mixed>  $diagnostics
     * @return list<array<string, mixed>>
     */
    private function buildKpiFramework(array $planning, array $intel, array $quality, array $recommendations, array $diagnostics = []): array
    {
        $fin = $intel['financials'] ?? [];
        $prod = $intel['products'] ?? [];
        $fc = $intel['forecast_interpretation'] ?? [];
        $period = $intel['period'] ?? [];
        $cur = $planning['currency'] ?? 'PHP';
        $isUndated = ! empty($quality['undated_summary']);
        $range = $isUndated ? 'Aggregated product summary (undated)' : (($period['from'] ?? '').' to '.($period['to'] ?? ''));
        $recIds = array_column($recommendations, 'id');
        // Never attach company-wide baseline KPIs to an account-specific or single-SKU initiative.
        $companyWideRec = null;
        foreach (['track_sales', 'review_annual_decline', 'review_cost_coverage', 'track_gross_profit', 'stabilize_sales_cadence'] as $candidateId) {
            if (in_array($candidateId, $recIds, true)) {
                $companyWideRec = $candidateId;
                break;
            }
        }
        $firstRec = $companyWideRec ?? 'company_baseline';

        $kpis = [
            [
                'name' => $isUndated ? 'Aggregated product net revenue' : (($fin['monthly_avg_revenue'] ?? null) !== null ? 'Monthly average net revenue' : 'Net revenue (selected period)'),
                'definition' => 'Total recorded sales revenue after line discounts.',
                'baseline' => ($isUndated ? ($fin['net_revenue'] ?? null) : ($fin['monthly_avg_revenue'] ?? $fin['net_revenue'])) !== null
                    ? $cur.' '.$this->fmt($isUndated ? $fin['net_revenue'] : ($fin['monthly_avg_revenue'] ?? $fin['net_revenue'])).(! $isUndated && ($fin['monthly_avg_revenue'] ?? null) !== null ? ' / month avg' : ' (aggregate total)')
                    : 'Unavailable',
                'baseline_period' => $range,
                'proposed_target' => $isUndated ? 'Establish a dated 2–4 week baseline first, then set owner-defined growth targets' : 'Owner-defined (benchmark against baseline + Scenario Planner)',
                'formula' => (! $isUndated && ($fin['monthly_avg_revenue'] ?? null) !== null) ? 'Sum(net_revenue) ÷ Observed months in period' : 'Sum(net_revenue)',
                'unit' => (! $isUndated && ($fin['monthly_avg_revenue'] ?? null) !== null) ? $cur.' / month' : $cur,
                'frequency' => $isUndated ? 'Per summary upload' : (($fin['monthly_avg_revenue'] ?? null) !== null ? 'Monthly' : 'Per reporting period'),
                'owner' => 'Owner or operations manager',
                'review_date' => 'Month-end close',
                'recommendation_id' => in_array('track_sales', array_column($recommendations, 'id'), true) ? 'track_sales' : $firstRec,
                'required_data' => 'Dated sales CSV with complete reporting periods',
                'limitations' => $isUndated ? 'Undated aggregate total cannot be converted into a monthly or annual run rate.' : 'Does not subtract product costs or operating expenses.',
            ],
            ...($isUndated ? [] : [[
                'name' => 'Confirmed reporting coverage',
                'definition' => 'Percentage of calendar days in the reporting window with owner-confirmed complete coverage.',
                'baseline' => sprintf('%s%% (%d/%d days confirmed; %s%% recorded)', $quality['confirmed_pct'] ?? 0, (int) ($quality['confirmed_days'] ?? 0), (int) ($quality['days'] ?? 0), $quality['recorded_pct'] ?? 0),
                'baseline_period' => $range,
                'proposed_target' => '100% confirmed coverage per reporting cycle',
                'formula' => '(Confirmed calendar days ÷ Total days in period) × 100',
                'unit' => '%',
                'frequency' => 'Per CSV upload',
                'owner' => 'Owner or bookkeeper',
                'review_date' => 'Within 2 business days of export',
                'recommendation_id' => in_array('review_cost_coverage', array_column($recommendations, 'id'), true) ? 'review_cost_coverage' : $firstRec,
                'required_data' => 'Completeness confirmation & documented zero-sales closures',
                'limitations' => 'Requires owner verification against source POS/accounting ledger.',
            ]]),
        ];

        $thirtyDay = null;
        foreach ((array) ($diagnostics['horizons']['items'] ?? []) as $horizon) {
            if (is_array($horizon) && ($horizon['key'] ?? null) === '30d') {
                $thirtyDay = $horizon;
                break;
            }
        }
        if ($thirtyDay !== null && ($thirtyDay['growth_pct'] ?? null) !== null) {
            $kpis[] = [
                'name' => '30-day comparable revenue growth',
                'definition' => 'Recorded net revenue in the latest 30 days versus the preceding 30 equal calendar days, expressed as a percentage of the prior window.',
                'baseline' => sprintf(
                    '%s%% (%s; %s vs %s)',
                    $thirtyDay['growth_pct'],
                    (string) ($thirtyDay['status'] ?? 'provisional'),
                    (string) ($thirtyDay['current_period'] ?? ''),
                    (string) ($thirtyDay['previous_period'] ?? ''),
                ),
                'baseline_period' => $range,
                'proposed_target' => 'Owner-defined; maintain or improve the comparable 30-day rate without annualizing it',
                'formula' => '((Current 30-day net revenue − Prior 30-day net revenue) ÷ Prior 30-day net revenue) × 100',
                'unit' => '%',
                'frequency' => 'Monthly (rolling 30 days)',
                'owner' => 'Owner or operations manager',
                'review_date' => 'Every 30 days',
                'recommendation_id' => in_array('stabilize_sales_cadence', $recIds, true) ? 'stabilize_sales_cadence' : 'company_baseline',
                'required_data' => 'Equal-length current and prior windows with comparable recorded coverage',
                'limitations' => 'Short-horizon growth is volatile. It is withheld when recorded coverage differs materially or either window is less than half covered.',
            ];
        }

        $leakage = is_array($diagnostics['profit_leakage'] ?? null) ? $diagnostics['profit_leakage'] : [];
        if (($leakage['discount_rate_pct'] ?? null) !== null) {
            $kpis[] = [
                'name' => 'Discount rate & profit leakage',
                'definition' => 'Line discounts as a percentage of gross sales before discounts, with the top discounted items and hypothetical recovery ceiling disclosed separately.',
                'baseline' => sprintf(
                    '%s%% (%s %s discounts on %s %s gross sales)',
                    $leakage['discount_rate_pct'],
                    $cur,
                    $this->fmt($leakage['discount_cost'] ?? null),
                    $cur,
                    $this->fmt($fin['gross_sales'] ?? null),
                ),
                'baseline_period' => $range,
                'proposed_target' => 'Owner-defined ceiling; review the highest-discount items before renewing or deepening offers',
                'formula' => '(Sum of line discounts ÷ Gross sales before discounts) × 100',
                'unit' => '%',
                'frequency' => 'Monthly & per campaign',
                'owner' => 'Owner or merchandising lead',
                'review_date' => 'Month-end close and after each campaign',
                'recommendation_id' => in_array('optimize_product_margins', $recIds, true) ? 'optimize_product_margins' : (in_array('test_bundle_experiment', $recIds, true) ? 'test_bundle_experiment' : 'company_baseline'),
                'required_data' => 'Line-level gross sales and discount amounts with dated costs',
                'limitations' => 'Discount recovery is hypothetical and holds volume constant; it is not guaranteed savings or a forecast.',
            ];
        }

        $freshness = is_array($diagnostics['forecast_freshness'] ?? null) ? $diagnostics['forecast_freshness'] : [];
        if (! empty($freshness['ready'])) {
            $kpis[] = [
                'name' => 'Forecast freshness',
                'definition' => 'Age of the saved statistical forecast and the gap between its cutoff and the latest closed reporting date.',
                'baseline' => sprintf(
                    '%s (generated %s; cutoff %s; cutoff lag %s days)',
                    (string) ($freshness['status'] ?? 'unknown'),
                    (string) ($freshness['generated_at'] ?? 'unknown'),
                    (string) ($freshness['cutoff'] ?? 'unknown'),
                    $freshness['cutoff_lag_days'] === null ? 'unknown' : (string) $freshness['cutoff_lag_days'],
                ),
                'baseline_period' => $range,
                'proposed_target' => 'Regenerate at every closed-period boundary before committing inventory or campaign spend',
                'formula' => 'Latest closed reporting date − Forecast cutoff date',
                'unit' => 'days',
                'frequency' => 'Each reporting cycle',
                'owner' => 'Owner or finance lead',
                'review_date' => 'Before each purchasing or campaign commitment',
                'recommendation_id' => in_array('track_forecast', $recIds, true) ? 'track_forecast' : $firstRec,
                'required_data' => 'Confirmed closed periods and a pinned forecast cutoff',
                'limitations' => 'Freshness does not validate forecast accuracy; use holdout MAE and variance tracking together.',
            ];
        }

        if (($fin['gross_margin_pct'] ?? null) !== null) {
            $kpis[] = [
                'name' => 'Gross profit & gross margin',
                'definition' => 'Net revenue minus verified product cost of goods sold, expressed in currency and % of net revenue.',
                'baseline' => sprintf('%s %s (%s%%)', $cur, $this->fmt($fin['gross_profit']), $fin['gross_margin_pct']),
                'baseline_period' => $range,
                'proposed_target' => 'Maintain or expand gross margin % while growing gross profit (owner-defined threshold)',
                'formula' => '((Net revenue − COGS) ÷ Net revenue) × 100',
                'unit' => $cur.' / %',
                'frequency' => 'Monthly & per campaign',
                'owner' => 'Owner or bookkeeper',
                'review_date' => 'Month-end close',
                'recommendation_id' => in_array('track_gross_profit', array_column($recommendations, 'id'), true) ? 'track_gross_profit' : 'company_baseline',
                'required_data' => 'Dated supplier unit costs on 100% of sold lines',
                'limitations' => 'Excludes operating overhead (rent, wages, utilities, taxes).',
            ];
        }

        if (! empty($prod['supported']) && ($prod['concentration']['top3_pct'] ?? null) !== null) {
            $kpis[] = [
                'name' => 'Top-3 product revenue concentration',
                'definition' => 'Share of total net revenue generated by the three highest-selling items.',
                'baseline' => $prod['concentration']['top3_pct'].'% across '.$prod['total_products'].' products',
                'baseline_period' => $range,
                'proposed_target' => 'Monitor stability; avoid rising concentration above owner risk tolerance',
                'formula' => '(Top 3 products net revenue ÷ Total net revenue) × 100',
                'unit' => '%',
                'frequency' => 'Monthly',
                'owner' => 'Store or merchandising lead',
                'review_date' => 'Month-end product review',
                'recommendation_id' => in_array('diversify_product_mix', array_column($recommendations, 'id'), true) ? 'diversify_product_mix' : 'company_baseline',
                'required_data' => 'Item-level sales records',
                'limitations' => 'Stockouts on secondary items can temporarily inflate concentration.',
            ];
        }

        if (! empty($fc['ready'])) {
            $kpis[] = [
                'name' => 'Forecast variance vs. holdout MAE',
                'definition' => 'Absolute difference between actual closed-period revenue and the saved statistical projection.',
                'baseline' => sprintf('Holdout MAE %s %s%s', $cur, $this->fmt($fc['mae']), $fc['mape'] !== null ? ' (MAPE '.$fc['mape'].'%)' : ''),
                'baseline_period' => 'Holdout through '.($fc['cutoff'] ?? ''),
                'proposed_target' => 'Keep rolling 4-period average error at or below historical holdout MAE',
                'formula' => 'Mean(|Actual revenue − Projected revenue|)',
                'unit' => $cur,
                'frequency' => ($fc['granularity'] ?? 'week') === 'month' ? 'Monthly' : 'Weekly',
                'owner' => 'Owner or finance lead',
                'review_date' => 'Close of each projected period',
                'recommendation_id' => in_array('track_forecast', array_column($recommendations, 'id'), true) ? 'track_forecast' : $firstRec,
                'required_data' => 'Closed-period confirmed revenue compared against pinned forecast',
                'limitations' => 'Unplanned closures or major promotions naturally widen forecast variance.',
            ];
        }

        $trading = $intel['trading'] ?? [];
        $receipt = $trading['receipts']['recent'] ?? [];
        $cost = $trading['material_cost_pressure'] ?? ($trading['top_historical_cost_pressure'] ?? []);
        $loss = $trading['loss_making_sales'][0]['loss'] ?? [];
        $creditTop = $intel['credit_intelligence']['top_exposure'] ?? [];
        $creditScope = $intel['credit_intelligence']['scope'] ?? [];
        $creditPeriod = isset($creditScope['from'], $creditScope['to']) ? $creditScope['from'].' to '.$creditScope['to'] : $range;
        $shippingRate = ($fin['shipping'] ?? null) !== null && (float) ($fin['net_revenue'] ?? 0) > 0
            ? number_format(((float) $fin['shipping'] / (float) $fin['net_revenue']) * 100, 2)
            : null;
        $account = $intel['historical_context']['customers']['comparison']['largest_account_decline'] ?? $intel['customer_intelligence']['comparison']['largest_account_decline'] ?? [];
        $after = $account['current_profitability'] ?? [];
        $investigationMetrics = [
            'investigate_receipt_decline' => ['Average receipt value', $receipt['average_receipt'] ?? null, 'Recorded net revenue ÷ verified receipt count', $trading['receipts']['current_period'] ?? $range, $this->reviewCheckpoint('investigate_receipt_decline')['kpi_review_date'], $cur],
            'investigate_unit_cost' => ['Annual weighted unit cost'.(isset($cost['name']) ? ' ('.$cost['name'].')' : ''), $cost['latest_unit_cost'] ?? null, 'Total eligible COGS ÷ total eligible positive units for the same SKU and pack size', isset($cost['comparable_period_before'], $cost['comparable_period_after']) ? $cost['comparable_period_before'].' to '.$cost['comparable_period_after'] : $range, $this->reviewCheckpoint('investigate_unit_cost')['kpi_review_date'], $cur.' / unit'],
            'investigate_credit_exposure' => ['Category credit-note ratio'.(isset($creditTop['label']) ? ' ('.$creditTop['label'].')' : ''), $creditTop['credit_doc_ratio_pct'] ?? null, '(Category credit-note documents ÷ Category completed purchase documents) × 100', $creditPeriod, $this->reviewCheckpoint('investigate_credit_exposure')['kpi_review_date'], '%'],
            'investigate_loss_sales' => ['Gross profit on below-cost sales', $loss['loss']['gross_profit'] ?? null, 'Sum of net revenue less recorded product cost for lines sold below cost', $trading['recent_from'] ?? $range, $this->reviewCheckpoint('investigate_loss_sales')['kpi_review_date'], $cur],
            'review_major_account' => ['Account gross profit after shipping'.(isset($account['label']) ? ' ('.$account['label'].')' : ''), $after['after_shipping'] ?? null, 'Account net revenue less verified COGS and mapped shipping', $after['period'] ?? $range, $this->reviewCheckpoint('review_major_account')['kpi_review_date'], $cur],
            'review_fulfillment_cost' => ['Shipping share of net revenue', $shippingRate, '(Mapped shipping expense ÷ Net revenue) × 100 (also track mapped shipping total in '.$cur.')', $range, $this->reviewCheckpoint('review_fulfillment_cost')['kpi_review_date'], '%'],
            'market_online_catalog' => ['Online catalog gross profit after shipping', null, 'Pilot listing gross profit after mapped shipping vs matched control listing', $range, $this->reviewCheckpoint('market_online_catalog')['kpi_review_date'], $cur],
            'diversify_b2b_accounts' => ['Wholesale prospect conversion and gross profit after shipping', null, 'New accounts placing an order ÷ qualified prospects, with gross profit after shipping tracked for these orders', $range, $this->reviewCheckpoint('diversify_b2b_accounts')['kpi_review_date'], '% / '.$cur],
        ];
        foreach ($recommendations as $recommendation) {
            $id = $recommendation['id'];
            if (! isset($investigationMetrics[$id])) {
                continue;
            }
            [$name, $baseline, $formula, $period, $reviewDate, $unit] = $investigationMetrics[$id];
            $formattedBaseline = match (true) {
                $baseline === null => 'Measure during baseline review',
                $unit === '%' => $baseline.'%'.($id === 'review_fulfillment_cost' && ($fin['shipping'] ?? null) !== null ? ' ('.$cur.' '.$this->fmt($fin['shipping']).')' : ''),
                str_contains($unit, '/ unit') => $cur.' '.$this->fmtUnit($baseline),
                default => $cur.' '.$this->fmt($baseline),
            };
            $kpis[] = [
                'name' => $name,
                'definition' => $formula,
                'baseline' => $formattedBaseline,
                'baseline_period' => $period,
                'proposed_target' => $recommendation['measurable_objectives'][0],
                'formula' => $formula,
                'unit' => $unit,
                'frequency' => 'Monthly / per review cycle',
                'owner' => $recommendation['owner'],
                'review_date' => $reviewDate,
                'recommendation_id' => $id,
                'required_data' => $recommendation['resources'],
                'limitations' => $recommendation['data_limitations'],
            ];
            // Add dedicated account-revenue & concentration KPI alongside after-shipping profit for review_major_account
            if ($id === 'review_major_account' && isset($account['current'], $account['prior_share'])) {
                $kpis[] = [
                    'name' => 'Account net revenue & share ('.($account['label'] ?? 'declining account').')',
                    'definition' => 'Recorded annual net revenue and share of company revenue for the affected account, separate from company-wide totals.',
                    'baseline' => sprintf('%s %s (%s%% of prior-year revenue; %s %s change)', $cur, $this->fmt($account['current']), $account['prior_share'], $cur, $this->fmt($account['change'] ?? null)),
                    'baseline_period' => $after['period'] ?? $range,
                    'proposed_target' => 'Verify account status by Day 7 and keep single-account concentration within owner-approved share limits',
                    'formula' => '(Account net revenue ÷ Total company net revenue) × 100',
                    'unit' => $cur.' / %',
                    'frequency' => 'Monthly at close',
                    'owner' => $recommendation['owner'],
                    'review_date' => $reviewDate,
                    'recommendation_id' => $id,
                    'required_data' => 'Account invoice ledger, credit notes, and order cadence log',
                    'limitations' => 'Account labels are source-scoped and do not prove external churn causes without direct owner verification.',
                ];
            }
        }

        return $kpis;
    }

    /**
     * @param  list<array<string, mixed>>  $recommendations
     * @param  array<string, mixed>  $intel
     * @return array<string, mixed>
     */
    private function buildBudgetPlanning(array $recommendations, array $intel): array
    {
        $fin = $intel['financials'] ?? [];
        $items = [];
        foreach (array_slice($recommendations, 0, 6) as $rec) {
            $items[] = [
                'initiative' => $rec['title'],
                'recommendation_id' => $rec['id'],
                'employee_involvement' => $rec['owner'],
                'resources' => $rec['resources'],
                'budget_guidance' => $rec['budget'],
                'approval_requirement' => str_contains(strtolower($rec['budget']), 'zero') || str_contains(strtolower($rec['budget']), 'minimal')
                    ? 'Routine operational approval (no external spend)'
                    : 'Owner budget sign-off required before external spend',
                'dependencies' => $rec['dependencies'],
            ];
        }

        return [
            'disclaimer' => 'BIZMIND never invents implementation budgets and never treats gross sales revenue as available cash. All campaign budgets must be approved by the owner against actual bank liquidity and operating expenses.',
            'gross_margin_pct' => $fin['gross_margin_pct'] ?? null,
            'break_even_formula' => ($fin['gross_margin_pct'] ?? null) !== null && (float) $fin['gross_margin_pct'] > 0
                ? sprintf('At your observed %s%% gross margin, every 1.00 of promotional spend requires approximately %.2f in incremental net revenue to break even on gross profit (Budget ÷ Gross Margin). Use the interactive Break-Even Calculator in Section 11.', $fin['gross_margin_pct'], 100 / (float) $fin['gross_margin_pct'])
                : 'Supply unit costs to enable contribution-margin break-even calculations.',
            'initiatives' => $items,
        ];
    }

    /**
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @return list<array{trigger: string, action: string, basis: string}>
     */
    private function buildDecisionFramework(array $intel, array $quality): array
    {
        $fc = $intel['forecast_interpretation'] ?? [];
        $fin = $intel['financials'] ?? [];

        return array_values(array_filter([
            [
                'trigger' => 'A promotional pilot generates positive incremental gross profit above campaign cost across its full test window',
                'action' => 'Repeat once on a second comparable period to verify repeatability before scaling.',
                'basis' => 'Proposed operating rule',
            ],
            [
                'trigger' => 'Discounts reduce gross margin % without producing enough extra volume to grow total gross profit',
                'action' => 'Pause the discount immediately and pivot to non-discount visibility or bundle positioning.',
                'basis' => ($fin['gross_margin_pct'] ?? null) !== null ? 'Grounded in observed '.$fin['gross_margin_pct'].'% gross margin' : 'Proposed operating rule',
            ],
            [
                'trigger' => 'Comparable revenue declines across two consecutive complete reporting periods',
                'action' => 'Audit operating days, top-SKU stock availability, and unit volume vs. average price before cutting prices.',
                'basis' => 'Proposed operating rule',
            ],
            ! empty($fc['ready']) ? [
                'trigger' => 'Actual closed-period revenue misses the saved forecast by more than historical holdout MAE for two consecutive periods',
                'action' => 'Re-verify reporting completeness, note structural changes, and regenerate the forecast before making purchasing commitments.',
                'basis' => 'Grounded in holdout MAE '.($fc['mae'] ?? 'benchmark'),
            ] : null,
            ! empty($quality['undated_summary']) ? [
                'trigger' => 'An uploaded report is an undated product summary without historical dates',
                'action' => 'Establish a fresh measurable 2-week dated baseline before evaluating merchandising or pricing experiments.',
                'basis' => 'Chronological governance guardrail',
            ] : (((int) ($quality['confirmed_days'] ?? 0) < (int) ($quality['days'] ?? 0)) ? [
                'trigger' => 'Reporting completeness is still unconfirmed for the current dataset',
                'action' => 'Restrict actions to low-risk operational baselines and controlled experiments; confirm completeness before committing major capital.',
                'basis' => 'Data governance guardrail',
            ] : null),
        ]));
    }

    /**
     * Structured AI Team Intelligence Summary (Mira, Jon, Lina, Amara, Dev — zero raw system prompts or hidden CoT).
     *
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @param  list<array<string, mixed>>  $recommendations
     * @return list<array<string, mixed>>
     */
    private function buildTeamSummary(AiWorkflow $workflow, array $intel, array $quality, array $recommendations): array
    {
        $fin = $intel['financials'] ?? [];
        $prod = $intel['products'] ?? [];
        $fc = $intel['forecast_interpretation'] ?? [];
        $disp = $workflow->disposition ?? ['accepted' => [], 'rejected' => [], 'unresolved_roles' => []];

        return [
            [
                'code' => 'A01',
                'name' => 'Mira',
                'role' => 'Data Intelligence Specialist',
                'responsibilities' => 'CSV normalization, coverage validation, capability matrix verification, and deterministic evidence preparation.',
                'key_findings' => ! empty($quality['undated_summary'])
                    ? sprintf(
                        'Validated %d aggregated product summary row(s) (%s%% product cost coverage) without fabricating reporting dates or synthetic transactions.',
                        (int) ($quality['sale_lines'] ?? 0),
                        $fin['cost_coverage_pct'] ?? 0,
                    )
                    : sprintf(
                        'Validated %d sales lines (%s%% unit cost coverage) with %d/%d recorded days and %d/%d confirmed days (%s dataset, %s cadence).',
                        (int) ($quality['sale_lines'] ?? 0),
                        $fin['cost_coverage_pct'] ?? 0,
                        (int) ($quality['recorded_days'] ?? 0),
                        (int) ($quality['days'] ?? 0),
                        (int) ($quality['confirmed_days'] ?? 0),
                        (int) ($quality['days'] ?? 0),
                        $quality['dataset_type'] ?? 'detailed',
                        $quality['reporting_frequency'] ?? 'daily',
                    ),
                'limitations' => ! empty($quality['warnings']) ? implode(' ', $quality['warnings']) : 'The source may omit operating expenses and inventory. Customer analysis uses private, source-scoped account labels.',
            ],
            [
                'code' => 'A02',
                'name' => 'Jon',
                'role' => 'Sales Intelligence Specialist',
                'responsibilities' => 'Reconcile sales, rank annual revenue drivers, measure account concentration and analyze profitability after mapped shipping.',
                'key_findings' => sprintf(
                    'Evaluated net revenue (%s), gross profitability (%s), %d catalog items%s, and %s.',
                    $fin['net_revenue'] !== null ? $workflow->currency_code.' '.$this->fmt($fin['net_revenue']) : 'unavailable',
                    $fin['gross_margin_pct'] !== null ? $fin['gross_margin_pct'].'% margin' : 'unverified costs',
                    (int) ($prod['total_products'] ?? 0),
                    ($prod['concentration']['top3_pct'] ?? null) !== null ? ' (Top 3 share '.$prod['concentration']['top3_pct'].'%)' : '',
                    ! empty($fc['ready']) ? $fc['model'].' projection ('.$fc['basis'].' basis)' : 'insufficient forecast history',
                ),
                'limitations' => 'Gross profit excludes overhead; annual YoY growth requires a prior year of sales data.',
            ],
            [
                'code' => 'A03',
                'name' => 'Lina',
                'role' => 'Marketing Intelligence Specialist',
                'responsibilities' => 'Design measurable playbooks for verified sales channels and use a matched baseline when testing demand.',
                'key_findings' => ($intel['operating_model']['basis'] ?? 'unverified') === 'unverified'
                    ? 'Kept campaign ideas conditional on an owner-verified channel.'
                    : 'Selected actions for the '.$intel['operating_model']['label'].' operating model.',
                'limitations' => 'Audience response and acquisition efficiency require campaign measurement.',
            ],
            [
                'code' => 'A04',
                'name' => 'Amara',
                'role' => 'Strategic Intelligence Specialist',
                'responsibilities' => 'Prioritize material issues, assess feasibility and test deterministic operating scenarios.',
                'key_findings' => sprintf(
                    'Reviewed specialist findings across %d revision round(s): %d accepted, %d rejected/refined; enforced coverage and margin guardrails.',
                    (int) $workflow->review_round,
                    count($disp['accepted'] ?? []),
                    count($disp['rejected'] ?? []),
                ),
                'limitations' => ! empty($disp['unresolved_roles']) ? 'Unresolved findings excluded for: '.implode(', ', $disp['unresolved_roles']) : 'All accepted recommendations passed deterministic evidence verification.',
            ],
            [
                'code' => 'A05',
                'name' => 'Dev',
                'role' => 'Executive Intelligence Specialist',
                'responsibilities' => 'Check evidence consistency and material action coverage before publishing the strategy, roadmap and KPIs.',
                'key_findings' => sprintf(
                    'Integrated %d prioritized strategic recommendations into a sequenced 30-60-90 day action plan, KPI framework, and management decision playbook.',
                    count($recommendations),
                ),
                'limitations' => 'Advisory plan grounded strictly in internal sales data; owner approval required for budgets and operational changes.',
            ],
        ];
    }

    /**
     * @param  array<string, mixed>  $planning
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @param  list<array<string, mixed>>  $recommendations
     * @return array<string, mixed>
     */
    private function buildExecutiveConclusion(array $planning, array $intel, array $quality, array $recommendations): array
    {
        $confirmed = ($quality['coverage_status'] ?? '') === 'confirmed';
        $isUndated = ! empty($quality['undated_summary']);
        $fc = $intel['forecast_interpretation'] ?? [];
        $nextActions = [];
        if ($isUndated) {
            $nextActions[] = 'Establish a fresh measurable 2-week dated sales baseline before rolling out merchandising or pricing experiments, and export dated sales records in future uploads.';
        } elseif (! $confirmed) {
            $nextActions[] = 'Confirm reporting completeness on Sales Overview or Import Detail (takes 10 seconds, zero re-upload) to lock official growth and forecasts.';
        }
        foreach (array_slice($recommendations, 0, 3) as $rec) {
            if ($rec['id'] === 'review_cost_coverage' && ! $confirmed) {
                continue;
            }
            $nextActions[] = rtrim($rec['title'], '.').' · '.rtrim($rec['objective'], '.').'.';
        }
        if ($nextActions === []) {
            $nextActions[] = 'Upload a complete item-level sales CSV with unit costs and re-run analysis to unlock product and profitability actions.';
        }

        return [
            'overall_direction' => $recommendations[0]['objective'] ?? 'Establish a reliable baseline and measure net revenue and verified profitability.',
            'what_to_do_next' => array_slice($nextActions, 0, 4),
            'medium_term_objectives' => 'Over the next 60–90 days, repeat measures that met the decision rule. Reconcile revenue, fulfillment and known costs at each reporting close.',
            'key_risks_to_monitor' => ! empty($fc['ready']) && $fc['mape'] !== null
                ? sprintf('Monitor forecast variance (historical MAPE %s%%), promotional margin erosion, and top-SKU stock availability.', $fc['mape'])
                : 'Monitor reporting completeness, promotional margin protection, and operating overhead outside sales exports.',
            'next_review_period' => 'Schedule your next formal review in 30 days (or immediately after confirming reporting completeness and uploading next month\'s sales export).',
            'additional_data_needed' => [
                'Confirmed complete date coverage and documented zero-sales closures',
                'Original POS receipt/invoice identifiers (if synthetic IDs were generated)',
                'Dated unit cost records on 100% of SKUs',
                'Monthly operating expenses and physical stock checks (maintained alongside BIZMIND)',
            ],
        ];
    }

    /**
     * Build rich, industry-adaptive, evidence-grounded specification for every supported strategic recommendation ID.
     *
     * @param  array<string, mixed>  $planning
     * @param  array<string, mixed>  $intel
     * @param  array<string, mixed>  $quality
     * @return array<string, mixed>
     */
    private function recommendationSpec(
        string $id,
        array $planning,
        array $intel,
        array $quality,
        bool $coverageMissing,
        bool $costsMissing,
    ): array {
        $industry = (string) ($planning['business_type'] ?? 'retail');
        $cur = (string) ($planning['currency'] ?? 'PHP');
        $prod = $intel['products'] ?? [];
        $fin = $intel['financials'] ?? [];
        $weekday = $intel['weekday_analysis'] ?? [];
        $fc = $intel['forecast_interpretation'] ?? [];
        $forecastCalendar = $intel['diagnostics']['forecast_freshness'] ?? [];

        $leadProd = $planning['leading_product'] ?? null;
        $leadName = $leadProd === null ? 'the leading product in Source analytics' : $leadProd['name'];
        if (! empty($leadProd['sku'])) {
            $leadName .= ' ('.$leadProd['sku'].')';
        }
        $oppProd = $prod['quadrants']['profit_opportunity'][0] ?? ($prod['quadrants']['star'][0] ?? null);
        $oppName = $oppProd !== null ? $oppProd['name'].(! empty($oppProd['sku']) ? ' ('.$oppProd['sku'].')' : '') : $leadName;
        $topProfit = $prod['top_by_profit'][0] ?? null;
        $topProfitName = $topProfit !== null ? $topProfit['name'] : $leadName;
        if (str_starts_with($id, 'investigate_')) {
            return $this->investigation($id, [
                ...($intel['trading'] ?? []),
                'contribution_alert' => $intel['contribution_alert'] ?? null,
                'credit_intelligence' => $intel['credit_intelligence'] ?? null,
            ], $cur);
        }
        if (in_array($id, ['review_major_account', 'review_annual_decline', 'review_fulfillment_cost', 'market_online_catalog', 'review_channel_delivery', 'diversify_b2b_accounts'], true)) {
            return $this->channelRecommendation($id, $intel, $cur);
        }

        return match ($id) {
            'review_cost_coverage' => [
                'title' => $coverageMissing || $costsMissing ? 'Reconcile sales dates and unit costs' : 'Maintain sales and cost coverage',
                'category' => 'Data quality',
                'opportunity' => $coverageMissing
                    ? 'Recorded sales are present, but reporting completeness is unconfirmed for '.max(0, (int) $quality['days'] - (int) $quality['confirmed_days']).' day(s).'
                    : 'Keep verified reporting coverage and dated unit costs current across every upload.',
                'why_it_matters' => 'Confirmed coverage upgrades provisional growth and forecasts into official management benchmarks without re-uploading.',
                'objective' => 'Give the owner a trustworthy basis for comparing sales and margin',
                'owner' => 'Owner or bookkeeper',
                'effort' => 'Low',
                'readiness' => 'Ready to implement',
                'force_priority' => $coverageMissing || $costsMissing ? 'High' : 'Medium',
                'duration' => 'Start in the next two business days and review before the next sales meeting',
                'resources' => 'Source POS/accounting export summary and supplier costing sheet.',
                'budget' => 'Zero external spend (internal verification only).',
                'steps' => [
                    'Open the source import and compare its first and last dates with the original register or order export. Record any missing dates and identify genuine zero-sale days.',
                    'Reconcile transaction counts and net revenue against the source export for the same period. Confirm a period only when it includes its complete sales history.',
                    'For products missing unit costs, collect the dated supplier invoice or costing sheet. Match the SKU, unit of measure and sale period before using those costs.',
                    'Review the next validated import in Headquarters and record which dates and costs are still outstanding.',
                ],
                'measurable_objectives' => ['100% confirmed date coverage for the active reporting period', '100% unit-cost coverage across sold SKUs'],
                'kpi_summary' => 'Confirmed sales days, reconciliation discrepancies and sales lines with verified unit costs',
                'potential_benefits' => 'Unlocks official confirmed revenue growth, confirmed statistical forecasts, and reliable gross profit tracking.',
                'risk' => 'Backfilling missing dates or costs with guesses can overstate margin or hide missing sales.',
                'risk_mitigation' => 'Mark genuine closures as confirmed zero-sales dates and leave unknown costs unpopulated until verified invoices are available.',
                'dependencies' => 'Access to original POS or bookkeeping totals.',
                'decision_rule' => 'Use period comparisons after reconciliation. Use gross margin for pricing decisions only when the period and relevant unit costs are complete.',
                'review_schedule' => 'Upon every CSV upload and before monthly financial close.',
                'data_limitations' => 'Requires owner verification against source ledger.',
                'supporting' => ['data.coverage', 'data.recorded_coverage', 'sales.transactions'],
            ],
            'track_sales' => [
                'title' => 'Track the weekly revenue baseline',
                'category' => 'Sales operations',
                'opportunity' => 'Consistent weekly tracking distinguishes genuine demand shifts from closures, promotions, or incomplete exports.',
                'why_it_matters' => 'Turns static historical CSVs into an early-warning operating cadence for the business owner.',
                'objective' => 'Create a repeatable weekly sales review',
                'owner' => $industry === 'e-commerce' ? 'E-commerce operations lead' : 'Owner or operations manager',
                'effort' => 'Low',
                'readiness' => 'Ready to implement',
                'duration' => 'Set up this week and review each Monday',
                'resources' => '15-minute weekly Monday review using BIZMIND Sales Overview.',
                'budget' => 'Zero external spend.',
                'steps' => [
                    'Use the same sales source and Monday-to-Sunday window. Log net revenue, transactions and average sale value from Source analytics.',
                    'Mark any week with incomplete coverage. Record promotions, closures, unusual orders or stockouts in the same log.',
                    'Compare the latest complete week with the preceding complete week. If revenue fell, check whether transaction volume, average sale value or both changed.',
                ],
                'measurable_objectives' => ['4 consecutive Monday-to-Sunday reviews logged without missed weeks'],
                'kpi_summary' => 'Complete weeks logged, weekly net revenue, transaction count and average sale value',
                'potential_benefits' => 'Faster detection of revenue dips and cleaner attribution of marketing experiments.',
                'risk' => 'Changes in operating days, promotions and source exports can distort comparisons.',
                'risk_mitigation' => 'Log closures and special events alongside each week\'s export.',
                'dependencies' => 'Weekly CSV upload cadence.',
                'decision_rule' => 'Investigate a change when it persists across two comparable weeks. Resolve incomplete coverage before drawing a sales conclusion.',
                'review_schedule' => 'Every Monday morning.',
                'data_limitations' => ! empty($quality['synthetic_transactions']) ? 'Transaction counts reflect line-level estimates until original receipt IDs are exported.' : 'Reflects recorded sales sources only.',
                'supporting' => ['sales.transactions', 'sales.average_order', 'data.coverage'],
            ],
            'track_gross_profit' => [
                'title' => 'Review gross profit alongside revenue',
                'category' => 'Gross profitability',
                'opportunity' => sprintf('Observed gross margin is %s%% (%s %s gross profit before overhead) — protecting gross profit is vital as sales grow.', $fin['gross_margin_pct'] ?? 'n/a', $cur, $this->fmt($fin['gross_profit'] ?? null)),
                'why_it_matters' => 'Higher top-line sales can still yield less gross profit if volume shifts toward low-margin items or deep discounts.',
                'objective' => 'Spot periods where higher sales may be yielding less gross profit',
                'owner' => $industry === 'restaurant' ? 'Owner or kitchen cost lead' : 'Owner or bookkeeper',
                'effort' => 'Moderate',
                'readiness' => $costsMissing ? 'Requires additional information' : ($coverageMissing ? 'Pilot or controlled experiment' : 'Ready to implement'),
                'duration' => 'Review the first two comparable complete periods',
                'resources' => 'Dated supplier cost sheets and BIZMIND gross margin breakdown.',
                'budget' => 'Zero external spend.',
                'steps' => [
                    'Reconcile unit costs against dated invoices or costing records. Use the same currency and unit of measure.',
                    'Compare net revenue, gross profit and gross margin for the same products across complete periods. Separate price, cost and product-mix changes.',
                    'Investigate the largest verified cost or mix difference before changing pricing or purchasing.',
                ],
                'measurable_objectives' => ['Track monthly gross profit and gross margin % against '.$fin['gross_margin_pct'].'% baseline'],
                'kpi_summary' => 'Gross profit and gross margin by comparable period with complete cost data',
                'potential_benefits' => 'Prevents margin leakage from creeping supplier costs or unprofitable discounting.',
                'risk' => 'A shift toward lower-margin products can look like a cost increase.',
                'risk_mitigation' => 'Review category and product-level margins separately before adjusting prices.',
                'dependencies' => 'Verified unit cost records on all sold items.',
                'decision_rule' => 'Investigate a margin decline supported by complete data. Resolve cost or coverage gaps before recommending a price change.',
                'review_schedule' => 'Monthly financial close.',
                'data_limitations' => 'Gross profit excludes operating expenses (rent, payroll, utilities, taxes).',
                'supporting' => ['sales.revenue', 'sales.gross_margin', 'data.cost_coverage', 'data.coverage'],
            ],
            'track_forecast' => [
                'title' => 'Review actual revenue against the forecast',
                'category' => 'Financial monitoring',
                'opportunity' => sprintf('%d elapsed, %d ongoing, %d fully upcoming periods. Compare actuals only after each period closes.', $forecastCalendar['elapsed_periods'] ?? 0, $forecastCalendar['ongoing_periods'] ?? 0, $forecastCalendar['upcoming_periods'] ?? 0),
                'why_it_matters' => 'Measuring rolling forecast error tells you how tightly you can plan staffing and purchasing without overcommitting.',
                'objective' => 'Decide where the forecast is dependable enough for planning',
                'owner' => 'Owner or finance lead',
                'effort' => 'Low',
                'readiness' => $coverageMissing ? 'Requires confirmation' : 'Ready to implement',
                'duration' => 'Follow the dated forecast review schedule; review elapsed periods as soon as confirmed actuals arrive.',
                'resources' => 'Saved BIZMIND forecast snapshot and closed-period sales total.',
                'budget' => 'Zero external spend.',
                'steps' => [
                    'Save the forecast before the period starts. Record its cutoff, source and projected net revenue for the matching calendar period.',
                    'After the period closes, record confirmed net revenue and calculate the absolute difference from the saved forecast.',
                    'Note any stockouts, closures, promotions or exceptional orders and compare the rolling average error with the saved holdout MAE.',
                ],
                'measurable_objectives' => ['Log absolute revenue variance for each closed period with confirmed actuals'],
                'kpi_summary' => 'Period absolute error, forecast bias and rolling average error vs. holdout MAE',
                'potential_benefits' => 'Prevents over-purchasing during high-uncertainty periods and validates when statistical projections can guide ordering.',
                'risk' => 'An accurate historical comparison does not guarantee future results.',
                'risk_mitigation' => 'Treat projections as directional bands rather than fixed sales commitments.',
                'dependencies' => 'Closed-period sales uploads matching the forecast cutoff.',
                'decision_rule' => 'If errors stay above the historical benchmark or keep leaning in one direction, review source coverage and changed conditions before relying on the forecast.',
                'review_schedule' => 'At the close of every projected week or month.',
                'data_limitations' => $fc['basis'] === 'recorded' ? 'Currently on recorded-sales basis; confirm coverage for an official forecast.' : 'Statistical extrapolation only.',
                'supporting' => ['forecast.holdout_mae', 'forecast.mape', 'data.coverage'],
            ],
            'diversify_product_mix' => [
                'title' => 'Reduce reliance on top-concentrated products',
                'category' => 'Business risk reduction',
                'opportunity' => sprintf('Top 3 products contribute %s%% of total net revenue across %d active products.', $prod['concentration']['top3_pct'] ?? 'n/a', (int) ($prod['total_products'] ?? 0)),
                'why_it_matters' => 'Heavy dependence on a few items exposes revenue if any leading item runs out of stock or experiences supplier cost spikes.',
                'objective' => 'Broaden revenue contribution across promising secondary items while protecting leading SKUs',
                'owner' => $industry === 'restaurant' ? 'Owner or menu lead' : 'Store or merchandising lead',
                'effort' => 'Moderate',
                'readiness' => 'Pilot or controlled experiment',
                'duration' => '30–60 days across two review cycles',
                'resources' => 'Merchandising/menu placement and bi-weekly product share review.',
                'budget' => 'Minimal — focus on placement and staff recommendations before paid media.',
                'steps' => [
                    'Verify continuous availability and supplier backup for your top 3 revenue-generating items.',
                    'Select 2–3 profitable mid-tier items (such as '.$oppName.') and elevate their placement beside high-traffic items.',
                    'Review Top-3 revenue share and secondary product gross profit after 30 and 60 days.',
                ],
                'measurable_objectives' => ['Maintain leading SKU revenue while increasing secondary high-margin item contribution'],
                'kpi_summary' => 'Top-3 revenue concentration %, secondary product revenue, and category gross profit',
                'potential_benefits' => 'More resilient revenue base and lower vulnerability to single-SKU disruptions.',
                'risk' => 'Removing prime space from top sellers could reduce overall traffic if done abruptly.',
                'risk_mitigation' => 'Keep top sellers accessible and test secondary placements incrementally.',
                'dependencies' => 'Physical stock check on secondary items before promotion.',
                'decision_rule' => 'Keep secondary placements that lift combined category gross profit; restore original layout if total category revenue slips.',
                'review_schedule' => 'Review at Day 90 after two comparable 30-day cycles.',
                'data_limitations' => 'Physical inventory levels and supplier lead times are not in V1 sales data.',
                'supporting' => ['product.concentration_top3', 'product.leading_revenue', 'product.profit_opportunity'],
            ],
            'optimize_product_margins' => [
                'title' => 'Expand high-margin profit-opportunity products',
                'category' => 'Product performance',
                'opportunity' => sprintf('"%s" achieves a %s%% gross margin (above catalog median %s%%) with room to grow unit sales.', $oppName, $oppProd['gross_margin_pct'] ?? 'n/a', $prod['thresholds']['median_margin_pct'] ?? 'n/a'),
                'why_it_matters' => 'Shifting even a small share of sales toward above-median margin items lifts gross profit faster than chasing low-margin volume.',
                'objective' => 'Lift gross profit contribution by systematically growing verified high-margin items',
                'owner' => $industry === 'restaurant' ? 'Menu or front-of-house lead' : 'Owner or merchandising lead',
                'effort' => 'Moderate',
                'readiness' => $costsMissing ? 'Requires additional information' : 'Pilot or controlled experiment',
                'duration' => '30-day structured merchandising & mix pilot',
                'resources' => 'Existing display space, staff briefing, and BIZMIND product margin tracking.',
                'budget' => 'Low-cost display refresh; no deep discounting required.',
                'steps' => [
                    'Confirm current supplier unit cost and physical stock availability for '.$oppName.' and 1–2 other Profit Opportunity items.',
                    'Test one placement or offer change in a verified sales channel. Keep pricing above the approved margin floor.',
                    'Review unit volume, revenue share, and total category gross profit at Day 15 and Day 30.',
                ],
                'measurable_objectives' => ['Grow unit volume and gross profit on selected Profit Opportunity items over 30 days'],
                'kpi_summary' => 'Featured SKU units sold, gross profit, and overall gross margin %',
                'potential_benefits' => 'Higher gross profit per customer visit without increasing fixed overhead.',
                'risk' => 'Low baseline sales could reflect limited customer awareness or past stockouts.',
                'risk_mitigation' => 'Test on a modest stock batch first and measure demand response over 14–30 days.',
                'dependencies' => 'Verified unit costs and physical stock verification.',
                'decision_rule' => 'Expand the change when featured items generate repeatable incremental gross profit across two periods.',
                'review_schedule' => 'Review at Day 60 after the 30-day pilot (with a Day 45 mid-check).',
                'data_limitations' => 'Low historical sales do not prove low demand if stockouts or late launches occurred.',
                'supporting' => ['product.profit_opportunity', 'sales.gross_profit', 'sales.gross_margin'],
            ],
            'stabilize_sales_cadence' => [
                'title' => 'Diagnose and smooth revenue volatility across periods',
                'category' => 'Revenue growth',
                'opportunity' => sprintf('Period-to-period revenue volatility is %s%% CV (%s), spanning from %s %s (%s) to %s %s (%s).', $fin['volatility_cv_pct'] ?? 'n/a', $fin['volatility_label'] ?? 'varied', $cur, $this->fmt($fin['lowest_period']['revenue'] ?? null), $fin['lowest_period']['period'] ?? 'low', $cur, $this->fmt($fin['peak_period']['revenue'] ?? null), $fin['peak_period']['period'] ?? 'peak'),
                'why_it_matters' => 'Identifying what drove trough periods lets you stabilize cash inflows and narrow forecast uncertainty.',
                'objective' => 'Identify operational vs. demand causes of slow periods and test targeted smoothing actions',
                'owner' => 'Owner or operations manager',
                'effort' => 'Low',
                'readiness' => 'Ready to implement',
                'duration' => '30 days diagnostic + 30 days targeted pilot',
                'resources' => 'Calendar of closures, paydays, weather/local events, and prior promotions.',
                'budget' => 'Zero external spend for diagnostic phase.',
                'steps' => [
                    'Annotate your strongest period ('.($fin['peak_period']['period'] ?? 'peak').') and weakest period ('.($fin['lowest_period']['period'] ?? 'trough').') with closures, stockouts, or past promotions.',
                    'Separate preventable operational drops (stockouts, unannounced closures) from natural demand dips.',
                    'Schedule one low-cost promotional highlight during the next historically softer window and measure lift against baseline.',
                ],
                'measurable_objectives' => ['Document root causes of top 3 trough periods and narrow trough-to-average gap'],
                'kpi_summary' => 'Period revenue CV %, trough period revenue vs. rolling average, and documented operating days',
                'potential_benefits' => 'Steadier cash generation, better staffing fit, and lower forecast error.',
                'risk' => 'Over-reacting to a one-off holiday or closure with unnecessary price cuts.',
                'risk_mitigation' => 'Verify operating days and completeness before attributing a dip to weak demand.',
                'dependencies' => 'Operating calendar notes alongside CSV exports.',
                'decision_rule' => 'Apply demand-smoothing campaigns only to recurring slow periods verified to have normal operating hours.',
                'review_schedule' => 'Monthly review.',
                'data_limitations' => 'One year of data shows within-year variation but does not confirm multi-year seasonality.',
                'supporting' => ['sales.volatility', 'sales.revenue', 'data.coverage'],
            ],
            'test_product_visibility', 'compare_product_visibility' => [
                'title' => 'Run a measured product visibility experiment',
                'category' => 'Marketing',
                'opportunity' => 'Test structured placement lift on leading revenue generator '.$leadName.' using a matched comparison item.',
                'why_it_matters' => 'Controlled A/B-style merchandising tests isolate real demand lift from weekly traffic noise.',
                'objective' => 'Test whether a small change in visibility improves sales of '.$leadName,
                'owner' => match ($industry) {
                    'restaurant' => 'Menu or front-of-house lead',
                    'e-commerce' => 'Storefront merchandiser',
                    default => 'Sales channel lead',
                },
                'effort' => 'Moderate',
                'readiness' => $costsMissing ? 'Requires additional information' : 'Pilot or controlled experiment',
                'duration' => 'Record a baseline week, run one comparable test week and review the following week',
                'resources' => 'An existing placement in the chosen sales channel and weekly tracking.',
                'budget' => 'Minimal — placement change only (no mandatory discount).',
                'steps' => [
                    'For '.$leadName.', record units, revenue and stock availability on comparable weekdays. Choose one similar item to leave unchanged as a comparison.',
                    match ($industry) {
                        'restaurant' => 'Move the item to a more visible menu position for the test. Keep the price, portion and serving schedule consistent.',
                        'e-commerce' => 'Change one category or product listing position for the test. Keep the price, discounts and marketing spend consistent.',
                        default => 'Give the item a more visible placement in the verified sales channel. Keep price and promotional terms consistent.',
                    },
                    'Compare units and revenue against the baseline and the comparison item. Record stockouts, traffic changes and any difference in gross profit where costs are available.',
                ],
                'measurable_objectives' => ['Measure percentage change in units and gross profit of '.$leadName.' relative to the unchanged control item'],
                'kpi_summary' => 'Units, net revenue, stockout days and gross profit for the same item and matched comparison periods',
                'potential_benefits' => 'Repeatable, zero-discount merchandising lift validated by internal sales evidence.',
                'risk' => 'Stockouts, different customer traffic and other changes can explain an apparent improvement.',
                'risk_mitigation' => 'Hold prices constant during the test week and benchmark against an unchanged control SKU.',
                'dependencies' => 'Adequate physical stock on both test and control items.',
                'decision_rule' => 'Repeat the test before rolling out. Expand only if an improvement repeats in comparable periods and verified gross profit holds up.',
                'review_schedule' => 'End of Test Week and End of Repeat Confirmation Week.',
                'data_limitations' => 'Requires matched control tracking because external foot traffic is not recorded in CSVs.',
                'supporting' => ['product.leading_units', 'data.coverage', 'data.cost_coverage'],
            ],
            'promote_high_margin_products' => [
                'title' => 'Launch a 14-day high-margin product spotlight campaign',
                'category' => 'Marketing',
                'opportunity' => sprintf('Promote high-margin item %s (%s%% gross margin) with capped offers to maximize incremental gross profit.', $oppName, $oppProd['gross_margin_pct'] ?? 'n/a'),
                'why_it_matters' => 'Promoting above-median margin items returns significantly more gross profit per sale than promoting thin-margin staples.',
                'objective' => 'Drive incremental unit sales and gross profit on verified high-margin products',
                'owner' => $industry === 'e-commerce' ? 'Storefront marketing lead' : 'Store or marketing lead',
                'effort' => 'Moderate',
                'readiness' => 'Pilot or controlled experiment',
                'duration' => '14-day campaign (+ 7-day baseline)',
                'resources' => 'Use a placement or outreach tool already available in the verified channel.',
                'budget' => 'Owner-defined low-cost pilot; verify break-even in Scenario Planner before paid spend.',
                'steps' => [
                    'Establish a clean 14-day baseline for '.$oppName.' (units, revenue, and gross profit) plus one control item.',
                    'Launch a 14-day spotlight highlighting product value; if discounting, cap the discount strictly so net margin stays strong.',
                    'Compare incremental gross profit minus promotional cost against baseline on Day 7 and Day 15.',
                ],
                'measurable_objectives' => ['Positive net incremental gross profit after all promotional costs over 14 days'],
                'kpi_summary' => 'Incremental units, incremental gross profit, campaign ROI vs. break-even threshold',
                'potential_benefits' => 'Directly grows gross profit while keeping marketing risk strictly capped.',
                'risk' => 'Deep discounts or stockouts could neutralize campaign gains.',
                'risk_mitigation' => 'Check physical stock pre-launch and enforce a strict discount cap.',
                'dependencies' => 'Verified unit costs and stock readiness.',
                'decision_rule' => 'Continue or rotate to similar high-margin SKUs only if incremental gross profit exceeds campaign expenses.',
                'review_schedule' => 'Review at Day 45 after the 14-day pilot (with a Day 38 mid-check).',
                'data_limitations' => 'Target audience is a hypothesis until customer-level data is available.',
                'supporting' => ['product.profit_opportunity', 'sales.gross_margin', 'data.cost_coverage'],
            ],
            'launch_period_demand_campaign' => [
                'title' => 'Run a targeted slow-day demand campaign',
                'category' => 'Marketing',
                'opportunity' => ! empty($weekday['weakest_day'])
                    ? sprintf('%s is the softest recorded day (%s %s avg vs. %s %s %s avg).', $weekday['weakest_day']['weekday'], $cur, $this->fmt($weekday['weakest_day']['average_revenue']), $weekday['strongest_day']['weekday'] ?? 'peak', $cur, $this->fmt($weekday['strongest_day']['average_revenue'] ?? null))
                    : 'Address recurring weekday/weekend demand gaps.',
                'why_it_matters' => 'Lifting slower-day revenue improves fixed-cost absorption (rent and staff hours already paid for).',
                'objective' => 'Test whether a focused slow-day feature increases weekly net revenue and gross profit',
                'owner' => 'Owner or store lead',
                'effort' => 'Low',
                'readiness' => 'Pilot or controlled experiment',
                'duration' => '4 consecutive weeks',
                'resources' => 'Announcement in an existing customer channel and weekly sales tracking.',
                'budget' => 'Low-cost organic announcement; no mandatory paid ads.',
                'steps' => [
                    'Record the prior 4 weeks of daily revenue for your weakest and strongest weekdays.',
                    'Run a consistent '.($weekday['weakest_day']['weekday'] ?? 'mid-week').'-only spotlight on high-margin items for 4 weeks.',
                    'Measure both target-day lift AND total 7-day weekly gross profit to ensure demand is genuinely incremental.',
                ],
                'measurable_objectives' => ['Measurable lift on slow-day average revenue without lowering total weekly gross profit'],
                'kpi_summary' => 'Slow-day average revenue, total weekly net revenue, and weekly gross margin %',
                'potential_benefits' => 'Smooths weekly cash inflows and improves staff utilization on slower days.',
                'risk' => 'Existing buyers might shift purchases from regular days to the promotional day.',
                'risk_mitigation' => 'Evaluate total weekly gross profit rather than the single promoted day.',
                'dependencies' => 'Consistent operating hours on the targeted weekday.',
                'decision_rule' => 'Keep the slow-day feature only if total 7-day weekly gross profit improves across at least 3 of 4 weeks.',
                'review_schedule' => 'Every Monday for 4 weeks.',
                'data_limitations' => ($weekday['basis'] ?? 'recorded') === 'recorded' ? 'Weekday averages are provisional until completeness is confirmed.' : 'Based on confirmed calendar days.',
                'supporting' => ['sales.weekday_pattern', 'sales.revenue'],
            ],
            'test_bundle_experiment' => [
                'title' => 'Pilot an anchor + companion product bundle',
                'category' => 'Marketing',
                'opportunity' => 'Test pairing top revenue/profit driver '.$topProfitName.' with a complementary item to grow order value.'.(! empty($quality['synthetic_transactions']) ? ' Framed as a controlled experiment because receipt-level basket grouping is unavailable.' : ''),
                'why_it_matters' => 'Targeted bundles introduce existing buyers to high-margin companion items without lowering standalone prices.',
                'objective' => 'Test whether a curated product pairing raises companion volume and combined gross profit',
                'owner' => $industry === 'restaurant' ? 'Front-of-house or menu lead' : 'Store or merchandising lead',
                'effort' => 'Low',
                'readiness' => 'Pilot or controlled experiment',
                'duration' => '14-day controlled pilot',
                'resources' => 'Adjacent display placement and simple staff/POS bundle tracking.',
                'budget' => 'Minimal — any small bundle incentive must remain fully gross-profit positive.',
                'steps' => [
                    'Log 14 days of standalone baseline sales for both the anchor item and companion item.',
                    'Offer both items together through a verified channel and track the offer terms separately.',
                    'Track combined gross profit and companion unit sales over 14 days before deciding whether to keep the pairing.',
                ],
                'measurable_objectives' => ['Increase companion item unit volume while growing combined gross profit over 14 days'],
                'kpi_summary' => 'Bundle redemptions, companion SKU units, and combined gross profit',
                'potential_benefits' => 'Higher revenue and gross profit per buyer visit.',
                'risk' => 'Giving away margin on items customers already bought together.',
                'risk_mitigation' => 'Keep bundle savings modest and apply only to the higher-margin companion item.',
                'dependencies' => 'Physical stock availability on both items.',
                'decision_rule' => 'Keep the pairing only when combined gross profit exceeds the 14-day standalone baseline.',
                'review_schedule' => 'Review at Day 45 after the 14-day pilot (with a Day 38 mid-check).',
                'data_limitations' => ! empty($quality['synthetic_transactions']) ? 'Receipt IDs were synthetic; co-purchase affinity is not pre-verified.' : 'Validate repeatability across a second 14-day cycle.',
                'supporting' => ['product.top_profit', 'product.leading_revenue'],
            ],
            'measure_order_baseline' => [
                'title' => 'Record a baseline before changing promotions',
                'category' => 'Sales operations',
                'opportunity' => 'Establish clean comparable period baselines while preparing item-level exports for future SKU marketing.',
                'why_it_matters' => 'Without a fair baseline, it is impossible to tell whether a promotion increased profit or merely discounted existing demand.',
                'objective' => 'Set up a fair comparison for a later promotion test',
                'owner' => 'Owner or sales lead',
                'effort' => 'Low',
                'readiness' => 'Ready to implement',
                'duration' => 'Record two comparable complete periods before testing a change',
                'resources' => 'Periodic BIZMIND analytics review and promotion log.',
                'budget' => 'Zero external spend.',
                'steps' => [
                    'Record periodic net revenue and order counts (where available) from the same source. Note closures, discounts and missing exports.',
                    'Choose comparable periods and keep a control period or item unchanged during any later test.',
                    'Record promotion costs and changes in net revenue and gross profit before deciding whether to repeat.',
                ],
                'measurable_objectives' => ['Two consecutive confirmed baseline periods logged'],
                'kpi_summary' => 'Net revenue, order count (where supported), promotion spend and verified gross profit',
                'potential_benefits' => 'Prevents wasted marketing spend and builds clean attribution discipline.',
                'risk' => 'Traffic changes and partial exports can create misleading comparisons.',
                'risk_mitigation' => 'Confirm reporting completeness before evaluating promotional lift.',
                'dependencies' => 'Consistent periodic CSV uploads.',
                'decision_rule' => 'Start a small promotion test once both baseline periods reconcile. Review incremental gross profit and promotion costs before repeating it.',
                'review_schedule' => 'End of each baseline period.',
                'data_limitations' => 'Aggregate datasets lack SKU breakdown until item-level exports are uploaded.',
                'supporting' => ['sales.revenue', 'data.coverage'],
            ],
            default => throw new LogicException('Unexpected validated recommendation: '.$id),
        };
    }

    private function channelRecommendation(string $id, array $intel, string $currency): array
    {
        $comparison = $intel['historical_context']['customers']['comparison'] ?? $intel['customer_intelligence']['comparison'] ?? [];
        $account = $comparison['largest_account_decline'] ?? [];
        $profitability = $account['current_profitability'] ?? [];
        $onlineProducts = [];
        foreach ($intel['customer_intelligence']['channel_products'] ?? [] as $channel => $products) {
            if (OperatingModel::describe(null, [(string) $channel])['key'] === 'ecommerce') {
                $onlineProducts = array_slice(array_values(array_unique([...$onlineProducts, ...$products])), 0, 3);
            }
        }
        $hotspots = $intel['shipping_risks']['hotspots'] ?? [];
        $hotspotSummary = $hotspots !== []
            ? ' Highest observed shipping ratios: '.implode('; ', array_map(
                fn (array $h) => sprintf('%s (%s%%, %s %s)', $h['label'], $h['shipping_rate_pct'] ?? 'n/a', $currency, $this->fmt($h['shipping'] ?? null)),
                array_slice($hotspots, 0, 2),
            )).'.'
            : '';
        $metrics = $intel['financials'] ?? [];
        $definitions = [
            'review_annual_decline' => [
                'title' => 'Investigate the annual revenue decline', 'category' => 'Revenue performance',
                'channel' => 'Recorded sales channels', 'owner' => 'Commercial lead', 'duration' => '14 days',
                'opportunity' => sprintf('Annual net revenue changed by %s %s (%s%%) across the two comparable recorded years.',
                    $currency, $this->fmt($comparison['change'] ?? null), $comparison['change_pct'] ?? 'unavailable'),
                'steps' => ['Reconcile both annual periods against accounting and mark coverage differences.',
                    'Review the largest drivers in each dimension separately. Start with the largest recorded channel or product loss.',
                    'Check purchasing frequency, realized prices and credit activity before selecting a recovery measure.'],
                'kpi_summary' => 'Net revenue by comparable period, purchase frequency, realized purchase value and credits',
                'target' => 'By day 14, reconcile the decline and agree on one measured response with an owner and a baseline.',
                'risk' => 'Multiple dimensions describe the same sales and can double-count the loss if added.',
                'decision_rule' => 'Start the response only after validating the baseline. Revisit it if sales or profitability weaken across the next two comparable closes.',
                'supporting' => ['sales.annual_change', 'sales.annual_growth_rate', 'data.coverage'],
                'force_priority' => 'High',
            ],
            'review_major_account' => [
                'title' => 'Review the largest observed account decline', 'category' => 'Account management',
                'channel' => 'Private account review', 'owner' => 'Account lead', 'duration' => '7 days',
                'opportunity' => sprintf('%s recorded a %s %s revenue change and represented %s%% of prior-year revenue.',
                    $account['label'] ?? 'The affected account', $currency, $this->fmt($account['change'] ?? null), $account['prior_share'] ?? 'unavailable')
                    .(isset($profitability['after_shipping'], $profitability['discount_rate']) ? sprintf(' In %s, gross profit after shipping was %s %s, and discounts were %s%% of gross sales.',
                        $profitability['period'], $currency, $this->fmt($profitability['after_shipping']), $profitability['discount_rate']) : ''),
                'steps' => ['Reconcile the account’s invoices and credits against the export and review its previous ordering cadence.',
                    'Ask the account owner to verify open orders, service issues, contract dates and any stated reason for reduced orders.',
                    'Compare recovery with a diversified replacement. Set a discount ceiling, an after-shipping margin floor and a maximum account share before making any offer.'],
                'kpi_summary' => 'Account net revenue, last purchase date, share of company revenue and gross profit after shipping',
                'target' => 'Verify the account’s status and decide on a recovery or diversification plan by Day 7.',
                'risk' => 'Inactivity may reflect incomplete data, seasonality or a change in ordering channel.',
                'decision_rule' => 'Review on Day 7. Pause recovery offers if the customer declines or the verified offer fails the approved profitability floor.',
                'supporting' => ['customer.account_decline', 'customer.prior_share', 'customer.other_change', 'sales.annual_change', 'customer.current_discount_rate', 'customer.current_after_shipping', 'customer.current_after_shipping_margin'],
                'force_priority' => 'High',
            ],
            'review_fulfillment_cost' => [
                'title' => 'Review shipping and fulfillment profitability', 'category' => 'Fulfillment',
                'channel' => 'Delivery and fulfillment', 'owner' => 'Operations lead',
                'opportunity' => sprintf('Recorded net revenue is %s %s with %s %s in mapped shipping (above the 5%% materiality threshold).%s', $currency, $this->fmt($metrics['net_revenue'] ?? null), $currency, $this->fmt($metrics['shipping'] ?? null), $hotspotSummary),
                'steps' => ['Reconcile shipping charges, credits and surcharges to carrier invoices and confirm the actual channel and regional allocation.',
                    'Collect shipment counts and parcel weights for the highest-rate regions or channels so per-shipment baselines can be established alongside shipping share of net revenue.',
                    'Pilot a carrier, minimum-order, or shipment consolidation change on one comparable lane while recording delivery time, claims and return costs.'],
                'kpi_summary' => 'Shipping share of net revenue (%), mapped shipping expense ('.$currency.'), and gross profit after shipping (establish per-shipment cost once shipment counts are collected)',
                'target' => 'Reduce shipping share of net revenue (%) and protect gross profit after shipping on the pilot lane while meeting the owner-approved delivery standard (collect shipment counts first if tracking per-shipment cost).',
                'risk' => 'A cheaper fulfillment option can increase delivery delays or damage claims.',
                'decision_rule' => 'Review at Day 60 after the Days 31–60 pilot. Stop if delivery service worsens or verified gross profit after shipping falls.',
                'supporting' => array_values(array_filter([
                    'sales.shipping_rate',
                    isset($hotspots[0]['dimension']) ? ($hotspots[0]['dimension'] === 'region' ? 'sales.shipping_hotspot_region' : 'sales.shipping_hotspot_channel') : null,
                    'sales.revenue',
                    'sales.gross_profit',
                ])),
                'force_priority' => 'High',
            ],
            'market_online_catalog' => [
                'title' => 'Test an online catalog improvement', 'category' => 'Channel growth',
                'products' => $onlineProducts,
                'channel' => 'E-commerce', 'owner' => 'E-commerce lead',
                'opportunity' => 'The operating model supports an online catalog test using existing traffic and verified item economics.',
                'steps' => ['Record two weeks of product visits, orders and gross profit after shipping for the item and a comparable control.',
                    $onlineProducts === [] ? 'Identify an eligible online listing from verified sales before starting a product test.'
                        : 'Update one verified listing from the listed items without changing price during the trial.',
                    'Reconcile test and control results with refunds and fulfillment costs before considering paid acquisition.'],
                'kpi_summary' => 'Comparable conversion, return rate and gross profit after shipping',
                'target' => 'Improve verified gross profit after shipping against the control without raising return rates.',
                'risk' => 'Traffic mix or stockouts can distort comparisons.',
                'decision_rule' => 'Review at Day 58 after the 28-day pilot. Stop if contribution deteriorates or sufficient comparable traffic is unavailable.',
                'supporting' => ['sales.revenue', 'sales.shipping_rate'],
            ],
            'diversify_b2b_accounts' => [
                'title' => 'Build a diversified wholesale account pipeline', 'category' => 'Account acquisition',
                'channel' => 'Wholesale / B2B', 'owner' => 'Commercial lead',
                'opportunity' => isset($account['prior_share'])
                    ? 'A major account represented '.$account['prior_share'].'% of prior-year revenue. Several smaller profitable accounts can reduce reliance on a single relationship.'
                    : 'Evaluate diversification using recorded wholesale sales and verified delivery economics.',
                'steps' => ['Set an owner-approved maximum account share and a minimum gross margin after shipping.',
                    'Use the verified wholesale mix to define eligible prospects and record outreach, qualified conversations and sample orders.',
                    'Compare realized gross profit after shipping and payment terms before increasing volume.'],
                'kpi_summary' => 'Qualified wholesale prospects, order conversion and verified gross profit after shipping',
                'target' => 'Set a qualified prospect target after the baseline review and approve only offers above the profitability floor.',
                'risk' => 'Discount-led acquisition can replace lost revenue while eroding profitability.',
                'decision_rule' => 'Review at Day 60 pipeline checkpoint and Day 90 conversion evaluation. Stop offers that miss the margin floor or increase account concentration beyond the approved limit.',
                'supporting' => ['customer.prior_share', 'customer.other_change', 'customer.current_after_shipping_margin'],
            ],
            'review_channel_delivery' => [
                'title' => 'Review commercial channel economics', 'category' => 'Channel performance',
                'channel' => $intel['operating_model']['label'] ?? 'Verified sales channel', 'owner' => 'Commercial lead',
                'opportunity' => 'The verified operating model supports channel-based reviews using reported sales, direct costs and delivery obligations.',
                'steps' => ['Group recent invoices by channel. Separate recurring work, one-off orders and credits where the source supports it.',
                    'Check current contract terms or service commitments and compare sales and attributable costs within each channel.',
                    'Run one owner-approved renewal, scheduling or channel offer pilot with a comparable baseline.'],
                'kpi_summary' => 'Channel net revenue, verified direct costs and on-time fulfillment or service',
                'target' => 'Identify one demonstrably profitable renewal or service improvement within the Days 31–60 pilot window.',
                'risk' => 'Different contracts, lead times or service effort can make channels hard to compare.',
                'decision_rule' => 'Review at Day 60. Expand only when the owner verifies profitability and applicable service obligations are met.',
                'supporting' => ['sales.revenue', 'sales.gross_profit'],
            ],
        ];
        $plan = $definitions[$id];
        $cp = $this->reviewCheckpoint($id);

        return $plan + [
            'duration' => $cp['duration'],
            'why_it_matters' => $plan['opportunity'],
            'objective' => rtrim((string) $plan['target'], '.'),
            'effort' => 'Medium',
            'readiness' => 'Ready for verification',
            'resources' => 'Owner-approved access to the private ledger, the sales channel and the records named in the steps.',
            'budget' => 'Record any incremental cost and obtain owner approval before committing funds.',
            'measurable_objectives' => [$plan['target']],
            'potential_benefits' => 'Test the proposed improvement against the same channel and reporting scope.',
            'risk_mitigation' => 'Reconcile the baseline and document operational constraints before making changes.',
            'dependencies' => 'Access to current sales and operating records.',
            'review_schedule' => $cp['review_schedule'],
            'data_limitations' => 'Review reporting completeness and omitted expenses. Recorded changes do not establish operational causes.',
        ];
    }

    private function investigation(string $id, array $trading, string $currency): array
    {
        $receipts = $trading['receipts'] ?? [];
        $cost = $trading['material_cost_pressure'] ?? ($trading['top_historical_cost_pressure'] ?? []);
        $costCat = $trading['top_historical_cost_category'] ?? null;
        $isHistoricalCost = ($trading['material_cost_pressure'] ?? null) === null && ($trading['top_historical_cost_pressure'] ?? null) !== null;
        $loss = $trading['loss_making_sales'][0] ?? [];
        $contribution = $trading['contribution_alert'] ?? [];
        $creditTop = $trading['credit_intelligence']['top_exposure'] ?? [];
        $creditTotals = $trading['credit_intelligence']['totals'] ?? [];
        $creditScope = $trading['credit_intelligence']['scope'] ?? [];
        $observed = $contribution['observed'] ?? [];
        $cp = $this->reviewCheckpoint($id);
        [$title, $category, $baseline, $owner, $steps, $metric, $support] = match ($id) {
            'investigate_contribution_loss' => [
                'Review contribution profitability for '.($contribution['channel'] ?? 'the affected channel'), 'Contribution profitability',
                sprintf('%s reported %s %s contribution profit. The preceding year reported %s %s. Net revenue was %s %s, versus %s %s. Discounts, fulfillment and marketing were %s %s, %s %s and %s %s. These are observed costs and revenue movements.',
                    $contribution['period'], $currency, $observed['contribution_profit'], $currency, $contribution['prior']['contribution_profit'] ?? 'unavailable',
                    $currency, $observed['net_revenue'], $currency, $contribution['prior']['net_revenue'] ?? 'unavailable',
                    $currency, $observed['discounts'] ?? 'unavailable', $currency, $observed['shipping'] ?? 'unavailable', $currency, $observed['marketing'] ?? 'unavailable'),
                'Finance and channel leads',
                ['Reconcile monthly discounts, refunds, marketing invoices and fulfillment charges against channel totals.', 'Compare the latest closed comparable months before changing spend. If the loss persists, test one discount or fulfillment change with a matched comparison period.', 'Review contribution after each closed month. Use marketing spend and sales together as observed figures until a controlled test supports attribution.'],
                'Channel contribution profit in the affected period. Proposed target for a pilot: positive incremental contribution after measured costs.',
                ['summary.contribution_loss', 'summary.shipping', 'summary.marketing', 'sales.discount_cost'],
            ],
            'investigate_receipt_decline' => [
                'Investigate the decline in average receipt value', 'Sales performance',
                sprintf('Comparable 90-day receipt value moved from %s %s to %s %s across %s and %s recorded receipts.',
                    $currency, $receipts['prior']['average_receipt'] ?? 'unavailable', $currency, $receipts['recent']['average_receipt'] ?? 'unavailable',
                    $receipts['prior']['receipts'] ?? 'unavailable', $receipts['recent']['receipts'] ?? 'unavailable'),
                'Store manager',
                ['Reconcile both periods against the POS export and check changes in units, mix and discounts.', 'Select a measured, margin-protected merchandising test with a comparable control.', 'Compare gross profit and average receipt value weekly before any expansion.'],
                'Average receipt value and gross profit per receipt versus the verified 90-day baseline',
                ['sales.growth_90d', 'trading.receipt_effect', 'trading.receipt_count_effect', 'trading.gross_profit_change'],
            ],
            'investigate_unit_cost' => [
                'Verify the cost and margin change for '.($cost['name'] ?? 'the affected SKU'), 'Gross profitability',
                sprintf(
                    'Annual weighted unit cost (eligible COGS ÷ positive units) moved from %s %s (%s) to %s %s (%s), a +%s%% change, while gross margin moved from %s%% to %s%%. At %s latest-year comparable units, the estimated annual cost impact is %s %s (modeled estimate, not a realized accounting loss)%s. Confirm supplier invoices, pack sizes, and costing updates before assuming supplier inflation.',
                    $currency,
                    $cost['earliest_unit_cost'] ?? 'unavailable',
                    $cost['comparable_period_before'] ?? ($cost['before']['from'] ?? 'earliest'),
                    $currency,
                    $cost['latest_unit_cost'] ?? 'unavailable',
                    $cost['comparable_period_after'] ?? ($cost['after']['to'] ?? 'latest'),
                    $cost['unit_cost_change_pct'] ?? 'unavailable',
                    $cost['before']['gross_margin_pct'] ?? 'unavailable',
                    $cost['after']['gross_margin_pct'] ?? 'unavailable',
                    $cost['comparable_units'] ?? 'observed',
                    $currency,
                    $this->fmt($cost['estimated_cost_impact'] ?? ($cost['higher_cost_at_observed_units'] ?? null)),
                    $costCat !== null && ($costCat['sku_count'] ?? 0) >= 2
                        ? sprintf('; across all %d affected SKUs in %s, combined estimated annual cost impact is %s %s', (int) $costCat['sku_count'], $costCat['category'], $currency, $this->fmt($costCat['estimated_cost_impact'] ?? null))
                        : '',
                ),
                'Purchasing lead',
                ['Compare dated supplier invoices, pack size, and costing methodology for the highest-materiality SKUs across the earliest and latest eligible years.', 'Check current list price, realized net price, and promotional discounts before approving volume offers or price adjustments.', 'Compare verified unit cost and gross profit per unit after confirming whether cost changes are permanent.'],
                'Annual weighted unit cost ('.$currency.' / unit) and gross margin % for the highest-materiality SKUs',
                array_values(array_filter([
                    $isHistoricalCost ? 'trading.historical_unit_cost_change' : 'trading.unit_cost_change',
                    $isHistoricalCost ? 'trading.historical_unit_cost_impact' : null,
                    'data.cost_coverage',
                ])),
            ],
            'investigate_credit_exposure' => [
                'Review credit-note concentration in '.($creditTop['label'] ?? 'the highest-exposure category'), 'Returns & credit control',
                sprintf(
                    'Across %s to %s, %s recorded %s category credit notes against %s category completed purchase documents (%s%% document ratio%s), compared with %s credit notes against %s completed purchases company-wide over the same multi-year span. Credit records do not establish operational root causes; verify quality, delivery, and billing logs.',
                    $creditScope['from'] ?? 'history start',
                    $creditScope['to'] ?? 'cutoff',
                    $creditTop['label'] ?? 'The affected category',
                    $creditTop['credit_notes'] ?? 'unavailable',
                    $creditTop['completed_purchases'] ?? 'unavailable',
                    $creditTop['credit_doc_ratio_pct'] ?? 'unavailable',
                    isset($creditTop['peak_year']['year'], $creditTop['peak_year']['credit_doc_ratio_pct'])
                        ? '; peak '.$creditTop['peak_year']['year'].' at '.$creditTop['peak_year']['credit_doc_ratio_pct'].'%'
                        : '',
                    $creditTotals['credit_notes'] ?? 'unavailable',
                    $creditTotals['completed_purchases'] ?? 'unavailable',
                ),
                'Operations & quality lead',
                ['Pull the original credit notes for the category and classify each into billing correction, delivery damage, product quality, or customer cancellation.', 'Verify whether recent periods already reflect an operational fix before launching new process changes.', 'Track category credit-note count divided by completed category purchase documents monthly alongside reversed net value.'],
                'Category credit-note ratio (category credit notes ÷ category completed purchase documents, %) for '.($creditTop['label'] ?? 'the affected category'),
                ['sales.credit_exposure_category', 'sales.credit_notes_history', 'sales.credit_notes'],
            ],
            'investigate_loss_sales' => [
                'Review below-cost sales for '.($loss['name'] ?? 'the affected SKU'), 'Gross profitability',
                sprintf('%s recorded lines with known costs contributed %s %s gross profit across the recent loss window.',
                    $loss['loss']['lines'] ?? 'Unavailable', $currency, $loss['loss']['gross_profit'] ?? 'unavailable'),
                'Pricing or store lead',
                ['Trace the identified loss-making lines to their POS discounts and verified landed unit costs.', 'Review whether promotion rules can allow a below-cost sale and seek owner approval for a price-floor test.', 'Measure below-cost line count and incremental gross profit against a comparable period.'],
                'Loss-making lines and gross profit on the affected SKU versus the recorded baseline',
                ['trading.loss_making_sales', 'sales.discount_cost', 'data.cost_coverage'],
            ],
            default => throw new LogicException('Unexpected investigation: '.$id),
        };

        return [
            'title' => $title, 'category' => $category, 'opportunity' => $baseline,
            'why_it_matters' => 'Close the identified evidence gap before making a pricing, promotion or purchasing commitment.',
            'objective' => rtrim($title, '.'), 'owner' => $owner, 'effort' => 'Low', 'force_priority' => 'High',
            'readiness' => 'Ready to investigate', 'duration' => $cp['duration'],
            'resources' => 'Dated POS export, product records and invoice or promotion records as applicable.',
            'budget' => 'Internal review. Set any pilot budget with the owner.',
            'steps' => $steps, 'supporting' => $support,
            'kpi_summary' => $metric, 'measurable_objectives' => [$metric],
            'potential_benefits' => 'Identify changes that can protect gross profit without committing to an unverified cause.',
            'risk' => 'Different coverage, pack sizes or operating conditions can distort the comparison.',
            'risk_mitigation' => 'Confirm source completeness and compare like-for-like records before acting.',
            'dependencies' => 'Verify affected source records before any pilot. Obtain owner approval for changes in spend or prices.',
            'decision_rule' => $id === 'investigate_contribution_loss'
                ? 'Stop or revise the pilot if incremental contribution is zero or negative, or source coverage is incomplete. Expand only after a repeat improvement in a comparable closed month and owner approval.'
                : 'Stop if source checks contradict the finding or the test reduces gross profit. Continue while evidence is consistent. Scale only after a repeated gross-profit improvement and owner approval.',
            'review_schedule' => $cp['review_schedule'],
            'data_limitations' => 'Recorded sales show observed financial changes. Confirm the cause with the original source records.',
        ];
    }

    private function fmt(mixed $val): string
    {
        if ($val === null || $val === '') {
            return 'Unavailable';
        }
        $num = (float) $val;
        $decimals = str_contains((string) $val, '.') ? min(2, strlen(explode('.', (string) $val)[1])) : 0;

        return number_format($num, $decimals);
    }

    private function fmtUnit(mixed $val): string
    {
        if ($val === null || $val === '') {
            return 'Unavailable';
        }
        $str = (string) $val;
        $decimals = str_contains($str, '.') ? min(4, strlen(explode('.', $str)[1])) : 2;

        return number_format((float) $val, $decimals);
    }
}

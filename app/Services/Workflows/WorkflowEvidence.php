<?php

namespace App\Services\Workflows;

use App\Enums\ForecastStatus;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Services\Analytics\AnalysisScope;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\BusinessIntelligenceEngine;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\SummaryDatasetImporter;
use App\Services\Forecasting\RevenueForecasts;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;

final class WorkflowEvidence
{
    public function __construct(
        private SalesAnalytics $analytics,
        private AnalyticsSnapshots $snapshots,
        private AnalysisScope $analysisScope,
        private RevenueForecasts $forecasts,
        private BusinessIntelligenceEngine $bi,
    ) {}

    /** @return array{analytics_result_id: int, forecast_id: int, evidence: array<string, mixed>} */
    public function prepare(AiWorkflow $workflow): array
    {
        $business = Business::query()->with('businessType')->findOrFail($workflow->business_id);
        $business->data_revision = $workflow->data_revision;
        $business->currency_code = $workflow->currency_code;
        $business->timezone = $workflow->business_timezone;

        $sources = $this->analytics->sources($business);
        $window = $this->snapshots->defaultWindow($business, null, $workflow->source_system);
        $scope = $this->storedScope($workflow);
        $inputImport = null;
        $inputFile = null;
        if ($workflow->input_import_id !== null) {
            $inputImport = $business->imports()->with('qualityReport')->findOrFail($workflow->input_import_id);
            $isSummary = SummaryDatasetImporter::isSummaryType((string) $inputImport->dataset_type);
            $span = $isSummary
                ? $this->analytics->committedSummaries($business, $workflow->source_system)
                    ->where('data_import_id', $inputImport->id)
                    ->selectRaw('MIN(period_start) AS start_date, MAX(period_end) AS end_date')->first()
                : $this->analytics->committedSales($business, $workflow->source_system)
                    ->where('data_import_id', $inputImport->id)
                    ->selectRaw('MIN(business_date) AS start_date, MAX(business_date) AS end_date')->first();
            if ($span?->start_date !== null && $span->end_date !== null) {
                $from = $isSummary ? (string) $span->start_date : ($inputImport->coverage_start ?? $span->start_date);
                $to = $isSummary ? (string) $span->end_date : ($inputImport->coverage_end ?? $span->end_date);
                $from = max($from, SalesWindow::date(SalesWindow::dayNumber($to) - 3659)->toDateString(), SalesWindow::FIRST_DATE);
                $days = SalesWindow::dayNumber($to) - SalesWindow::dayNumber($from) + 1;
                $window = $this->analysisScope->window($business, $from, $to, $days > 366 ? 'month' : 'day', $workflow->source_system, null);
                $group = $window->group;
                $scope = [
                    'preset' => 'import',
                    'label' => $isSummary ? 'Pinned summary reporting periods' : 'Pinned import coverage',
                    'from' => $from,
                    'to' => $to,
                    'days' => $days,
                    'group' => $group,
                    'range_label' => $from.' to '.$to,
                    'basis' => 'import',
                    'warnings' => [],
                ];
            }
            $inputFile = [
                'id' => $inputImport->id,
                'name' => $inputImport->original_name,
                'rows' => $inputImport->qualityReport?->validation_summary['rows'] ?? null,
                'dataset_type' => $inputImport->dataset_type,
                'completeness_status' => $inputImport->completeness_status,
                'reporting_frequency' => $inputImport->reporting_frequency,
                'quality_score' => $inputImport->ingestion_metadata['quality']['score'] ?? null,
                'quality_label' => $inputImport->ingestion_metadata['quality']['label'] ?? null,
            ];
        }
        if ($scope === null) {
            $scope = $this->legacyScope($window);
        } elseif ($workflow->input_import_id === null && $scope['from'] !== null && $scope['to'] !== null) {
            $group = in_array($scope['group'], SalesWindow::GROUPS, true) ? (string) $scope['group'] : 'day';
            $window = $this->analysisScope->window($business, (string) $scope['from'], (string) $scope['to'], $group, $workflow->source_system, $scope['preset']);
        }
        $snapshot = $this->snapshots->load($business, $window, $sources);

        $isUndatedOnly = $this->analytics->isUndatedProductSummaryOnly($business, $workflow->source_system);
        $isMonthlyOnly = ! $isUndatedOnly && $this->analytics->isMonthlySummaryOnly($business, $workflow->source_system);
        if ($isUndatedOnly) {
            $forecast = $this->forecasts->loadUnavailable($business, $workflow->source_system, $sources);
        } elseif ($isMonthlyOnly) {
            $forecast = $this->forecasts->loadMonthlySummary($business, $workflow->source_system, $sources, $window->to);
        } elseif (in_array($this->analytics->minimumSummaryGroup($business, $workflow->source_system), ['month', 'quarter', 'year'], true)) {
            $forecast = $this->forecasts->loadUnavailable($business, $workflow->source_system, $sources, undated: false);
        } else {
            $cutoff = min($workflow->forecast_cutoff, CarbonImmutable::parse($window->to, 'UTC')->startOfWeek(CarbonImmutable::SUNDAY)->toDateString());
            $forecast = $this->forecasts->load($business, $cutoff, $workflow->source_system, $sources);
            if ($forecast->status === ForecastStatus::InsufficientHistory) {
                $recordedSource = $workflow->source_system ?? (count($sources) === 1 ? $sources[0] : null);
                if ($recordedSource !== null) {
                    $recordedForecast = $this->forecasts->loadRecorded($business, $cutoff, $recordedSource, $sources);
                    if ($recordedForecast->status === ForecastStatus::Ready) {
                        $forecast = $recordedForecast;
                    }
                }
            }
        }

        // Build complete deterministic Business Intelligence dossier locally (zero AI calls)
        $dossier = $this->bi->analyze($business, $snapshot, $forecast, $inputImport);
        $fin = $dossier['financials'];
        $prodIntel = $dossier['products'];
        $weekday = $dossier['weekday_analysis'];
        $fcInterp = $dossier['forecast_interpretation'];

        $metrics = $snapshot->metrics_and_provenance;
        $summary = $metrics['summary'];
        $coverage = $metrics['coverage'] ?? [
            'status' => $metrics['current_coverage'] === $metrics['days'] ? 'confirmed' : 'awaiting_confirmation',
            'dataset_type' => 'detailed',
            'reporting_frequency' => 'daily',
            'recorded_days' => $metrics['current_coverage'],
            'recorded_pct' => $metrics['days'] > 0 ? round(($metrics['current_coverage'] / $metrics['days']) * 100, 1) : 0.0,
            'confirmed_days' => $metrics['current_coverage'],
            'confirmed_pct' => $metrics['days'] > 0 ? round(($metrics['current_coverage'] / $metrics['days']) * 100, 1) : 0.0,
            'synthetic_transactions' => false,
            'warnings' => [],
        ];
        $forecastData = $forecast->forecast_and_evaluation;
        $isMonthlyForecast = ($forecastData['granularity'] ?? 'week') === 'month';
        $forecastBasis = RevenueForecasts::isRecorded($forecast->forecast_spec_key)
            || (RevenueForecasts::isMonthly($forecast->forecast_spec_key) && ! ($forecastData['confirmed_complete'] ?? false))
            ? 'recorded'
            : 'confirmed';
        $calendar = $dossier['diagnostics']['forecast_freshness'];
        $projection = collect($calendar['periods'])->firstWhere('status', 'upcoming');
        $forecastModels = array_column($forecastData['models'], null, 'model');
        $holdoutMae = $forecastData['model'] === null ? null : ($forecastModels[$forecastData['model']]['mae'] ?? null);
        $product = $metrics['products']['entries'][0] ?? null;
        $isUndated = (bool) ($metrics['undated_summary'] ?? false);
        $period = $isUndated ? 'Reporting period not provided (undated product summary)' : $window->from.' to '.$window->to;
        $growthValue = $metrics['growth'] ?? ($metrics['provisional_growth'] ?? null);
        $growthLabel = match ($metrics['growth_status'] ?? null) {
            'confirmed', 'no_change' => 'Confirmed revenue growth vs prior period',
            'provisional' => 'Provisional revenue growth (unconfirmed completeness)',
            'new_revenue' => 'New revenue vs zero baseline',
            default => 'Revenue growth vs prior period',
        };

        $recentComp = null;
        foreach ($dossier['comparisons'] as $comp) {
            if ($comp['key'] !== 'full_window' && $comp['growth_pct'] !== null) {
                $recentComp = $comp;
                break;
            }
        }
        $horizonByKey = [];
        foreach ((array) ($dossier['diagnostics']['horizons']['items'] ?? []) as $horizon) {
            if (is_array($horizon) && isset($horizon['key'])) {
                $horizonByKey[(string) $horizon['key']] = $horizon;
            }
        }
        $forecastFreshness = $dossier['diagnostics']['forecast_freshness'] ?? null;
        $topProfitProd = $prodIntel['top_by_profit'][0] ?? null;
        $profitOppProd = $prodIntel['quadrants']['profit_opportunity'][0] ?? null;
        $reviewProd = $prodIntel['quadrants']['requires_review'][0] ?? null;
        $leadCategory = $prodIntel['categories'][0] ?? null;
        $trading = $dossier['trading'];
        $summaryTotals = $dossier['summary_performance']['total'][0] ?? [];
        $customers = $dossier['customer_intelligence'] ?? [];
        $annual = $dossier['historical_context']['customers']['comparison'] ?? $customers['comparison'] ?? [];
        $account = $annual['largest_account_decline'] ?? [];
        $annualPeriod = isset($annual['to_year']) ? $annual['from_year'].' to '.$annual['to_year'] : null;
        $shippingRate = $fin['shipping'] !== null && (float) ($summary['revenue'] ?? 0) > 0
            ? (string) BigDecimal::of($fin['shipping'])->multipliedBy(100)->dividedBy($summary['revenue'], 2, RoundingMode::HalfUp) : null;
        $contributionAlert = $dossier['contribution_alert'] ?? null;
        $receipt = $trading['receipts'] ?? null;
        $costPressure = $trading['material_cost_pressure'] ?? null;
        $histCostPressure = $trading['top_historical_cost_pressure'] ?? null;
        $loss = $trading['loss_making_sales'][0] ?? null;
        $firstPair = $receipt['recent']['observed_pairs'][0] ?? null;
        $shippingHotspots = $dossier['shipping_risks']['hotspots'] ?? [];
        $regionHotspot = collect($shippingHotspots)->firstWhere('dimension', 'region');
        $channelHotspot = collect($shippingHotspots)->firstWhere('dimension', 'channel');
        $creditTop = $dossier['credit_intelligence']['top_exposure'] ?? null;
        $creditTotals = $dossier['credit_intelligence']['totals'] ?? null;
        $creditScope = $dossier['credit_intelligence']['scope'] ?? null;
        $creditPeriod = isset($creditScope['from'], $creditScope['to']) ? $creditScope['from'].' to '.$creditScope['to'] : $period;
        $creditIsHistorical = isset($creditScope['from'], $creditScope['to']) && ($creditScope['from'] !== $window->from || $creditScope['to'] !== $window->to);
        $categoryAnnualGain = $annual['drivers']['category']['gains'][0] ?? null;

        // Note: Only value, unit, and period are sent to external AI providers — never raw product/file names.
        $items = [
            'trading.receipt_effect' => ['label' => 'Revenue change attributable to average receipt value', 'value' => $receipt['average_receipt_effect'] ?? null, 'unit' => $business->currency_code, 'period' => $receipt['current_period'] ?? null],
            'trading.receipt_count_effect' => ['label' => 'Revenue change attributable to receipt count', 'value' => $receipt['receipt_count_effect'] ?? null, 'unit' => $business->currency_code, 'period' => $receipt['current_period'] ?? null],
            'trading.gross_profit_change' => ['label' => 'Comparable 90-day gross profit change', 'value' => $receipt['gross_profit_change_pct'] ?? null, 'unit' => '%', 'period' => $receipt['current_period'] ?? null],
            'trading.unit_cost_change' => ['label' => 'Observed unit cost increase for '.($costPressure['name'] ?? 'the highest-revenue affected product'), 'value' => $costPressure['unit_cost_change_pct'] ?? null, 'unit' => '%', 'period' => $costPressure === null ? null : $costPressure['after']['from'].' to '.$costPressure['after']['to']],
            'trading.historical_unit_cost_change' => ['label' => 'Multi-year weighted unit-cost increase for '.($histCostPressure['name'] ?? 'the most affected product'), 'value' => $histCostPressure['unit_cost_change_pct'] ?? null, 'unit' => '%', 'period' => $histCostPressure === null ? null : $histCostPressure['before']['from'].' to '.$histCostPressure['after']['to']],
            'trading.historical_unit_cost_impact' => ['label' => 'Estimated annual cost impact (modeled at latest-year units) for '.($histCostPressure['name'] ?? 'the most affected product'), 'value' => $histCostPressure['estimated_cost_impact'] ?? null, 'unit' => $business->currency_code, 'period' => $histCostPressure === null ? null : ($histCostPressure['comparable_period_after'] ?? $period)],
            'trading.loss_making_sales' => ['label' => 'Gross profit on loss-making lines for '.($loss['name'] ?? 'the most affected product'), 'value' => $loss['loss']['gross_profit'] ?? null, 'unit' => $business->currency_code, 'period' => $loss === null ? null : $trading['recent_from'].' to '.$trading['recent_to']],
            'trading.observed_pair' => ['label' => 'Receipts containing the most frequently observed pair', 'value' => $firstPair['receipts'] ?? null, 'unit' => 'receipts', 'period' => $receipt['current_period'] ?? null],
            'sales.revenue' => ['label' => 'Recorded net revenue', 'value' => $summary['revenue'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.gross_sales' => ['label' => 'Gross sales before discounts', 'value' => $fin['gross_sales'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.discount_rate' => ['label' => 'Average line discount rate', 'value' => $fin['discount_rate_pct'], 'unit' => '%', 'period' => $period],
            'sales.average_order' => ['label' => $fin['synthetic_transactions'] ? 'Recorded average sales-line value' : 'Recorded average sale value', 'value' => $summary['average_transaction_value'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.transactions' => ['label' => $fin['synthetic_transactions'] ? 'Estimated sales-line records (synthetic IDs)' : 'Recorded sales transactions', 'value' => $summary['transactions'], 'unit' => $fin['synthetic_transactions'] ? 'lines' : 'sales', 'period' => $period],
            'sales.credit_notes' => ['label' => 'Company-wide credit notes (selected period)', 'value' => $fin['credit_notes'], 'unit' => 'credit notes', 'period' => $period],
            'sales.credit_notes_history' => ['label' => 'Company-wide credit notes (multi-year history)', 'value' => $creditIsHistorical ? ($creditTotals['credit_notes'] ?? null) : null, 'unit' => $creditIsHistorical && isset($creditTotals['completed_purchases']) ? 'of '.$creditTotals['completed_purchases'].' purchases' : 'credit notes', 'period' => $creditIsHistorical ? $creditPeriod : null],
            'sales.signed_credit_net' => ['label' => 'Net sales reversed by credit notes (included in net revenue)', 'value' => $fin['signed_credit_net'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.completed_sales_net' => ['label' => 'Net revenue on completed sales before credit notes', 'value' => $fin['completed_sales_net'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.shipping' => ['label' => 'Reported shipping and fulfillment expense', 'value' => $fin['shipping'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.shipping_rate' => ['label' => 'Reported shipping expense share of net sales', 'value' => $shippingRate, 'unit' => '%', 'period' => $period],
            'sales.shipping_hotspot_region' => ['label' => 'Highest regional shipping share of net sales'.($regionHotspot !== null ? ' ('.$regionHotspot['label'].')' : ''), 'value' => $regionHotspot['shipping_rate_pct'] ?? null, 'unit' => '%', 'period' => $period],
            'sales.shipping_hotspot_channel' => ['label' => 'Highest channel shipping share of net sales'.($channelHotspot !== null ? ' ('.$channelHotspot['label'].')' : ''), 'value' => $channelHotspot['shipping_rate_pct'] ?? null, 'unit' => '%', 'period' => $period],
            'sales.credit_exposure_category' => ['label' => $creditTop !== null ? sprintf('Category credit-note ratio: %s (%s credits / %s purchases)', $creditTop['label'], $creditTop['credit_notes'], $creditTop['completed_purchases']) : 'Highest category credit-note ratio vs completed purchase documents', 'value' => $creditTop['credit_doc_ratio_pct'] ?? null, 'unit' => '%', 'period' => $creditTop === null ? null : $creditPeriod],
            'sales.annual_change' => ['label' => 'Latest comparable annual net revenue change', 'value' => $annual['change'] ?? null, 'unit' => $business->currency_code, 'period' => $annualPeriod],
            'sales.annual_growth_rate' => ['label' => 'Latest comparable annual net revenue change rate', 'value' => $annual['change_pct'] ?? null, 'unit' => '%', 'period' => $annualPeriod],
            'sales.channel_annual_gain' => ['label' => 'Largest recorded annual channel revenue gain', 'value' => $annual['drivers']['channel']['gains'][0]['change'] ?? null, 'unit' => $business->currency_code, 'period' => $annualPeriod],
            'sales.category_annual_gain' => ['label' => 'Largest recorded annual category revenue gain', 'value' => $categoryAnnualGain['change'] ?? null, 'unit' => $business->currency_code, 'period' => $annualPeriod],
            'customer.observed_count' => ['label' => 'Observed source-scoped customer count', 'value' => $customers['observed_customers'] ?? null, 'unit' => 'customers', 'period' => $period],
            'customer.account_decline' => ['label' => 'Largest observed account revenue decline', 'value' => $account['change'] ?? null, 'unit' => $business->currency_code, 'period' => $annualPeriod],
            'customer.prior_share' => ['label' => 'Prior-year revenue share of the declining account', 'value' => $account['prior_share'] ?? null, 'unit' => '%', 'period' => $annualPeriod],
            'customer.other_change' => ['label' => 'Revenue change from all other accounts and unassigned sales', 'value' => $account['other_accounts_change'] ?? null, 'unit' => $business->currency_code, 'period' => $annualPeriod],
            'customer.current_discount_rate' => ['label' => 'Declining account discount share of gross sales', 'value' => $account['current_profitability']['discount_rate'] ?? null, 'unit' => '%', 'period' => $account['current_profitability']['period'] ?? null],
            'customer.current_after_shipping' => ['label' => 'Declining account gross profit after mapped shipping', 'value' => $account['current_profitability']['after_shipping'] ?? null, 'unit' => $business->currency_code, 'period' => $account['current_profitability']['period'] ?? null],
            'customer.current_after_shipping_margin' => ['label' => 'Declining account gross profit after shipping as a share of net revenue', 'value' => $account['current_profitability']['after_shipping_margin'] ?? null, 'unit' => '%', 'period' => $account['current_profitability']['period'] ?? null],
            'sales.growth' => ['label' => $growthLabel, 'value' => $growthValue, 'unit' => '%', 'period' => $period],
            'sales.recent_growth' => ['label' => $recentComp !== null ? $recentComp['label'] : 'Short-term comparable growth', 'value' => $recentComp['growth_pct'] ?? null, 'unit' => '%', 'period' => $recentComp['current_period'] ?? null],
            'sales.growth_7d' => ['label' => $horizonByKey['7d']['label'] ?? 'Last 7 days vs prior 7 days', 'value' => $horizonByKey['7d']['growth_pct'] ?? null, 'unit' => '%', 'period' => $horizonByKey['7d']['current_period'] ?? null],
            'sales.growth_30d' => ['label' => $horizonByKey['30d']['label'] ?? 'Last 30 days vs prior 30 days', 'value' => $horizonByKey['30d']['growth_pct'] ?? null, 'unit' => '%', 'period' => $horizonByKey['30d']['current_period'] ?? null],
            'sales.growth_90d' => ['label' => $horizonByKey['90d']['label'] ?? 'Last 90 days vs prior 90 days', 'value' => $horizonByKey['90d']['growth_pct'] ?? null, 'unit' => '%', 'period' => $horizonByKey['90d']['current_period'] ?? null],
            'sales.discount_cost' => ['label' => 'Recorded discounts on sales', 'value' => $fin['discounts'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.returns_refunds' => ['label' => 'Reported returns and refunds', 'value' => $fin['returns_refunds'], 'unit' => $business->currency_code, 'period' => $period],
            'summary.shipping' => ['label' => 'Summary shipping and fulfillment', 'value' => $summaryTotals['shipping'] ?? null, 'unit' => $business->currency_code, 'period' => $period],
            'summary.marketing' => ['label' => 'Summary marketing expenditure', 'value' => $summaryTotals['marketing'] ?? null, 'unit' => $business->currency_code, 'period' => $period],
            'summary.contribution' => ['label' => 'Summary contribution profit', 'value' => $summaryTotals['contribution_profit'] ?? null, 'unit' => $business->currency_code, 'period' => $period],
            'summary.contribution_loss' => ['label' => 'Largest observed annual channel contribution loss', 'value' => $contributionAlert['observed']['contribution_profit'] ?? null, 'unit' => $business->currency_code, 'period' => $contributionAlert['period'] ?? null],
            'summary.reported_orders' => ['label' => 'Sum of reported orders (may overlap across groups)', 'value' => $summaryTotals['order_counts'] ?? null, 'unit' => 'reported orders', 'period' => $period],
            'forecast.freshness' => ['label' => 'Forecast freshness status', 'value' => is_array($forecastFreshness) ? ($forecastFreshness['status'] ?? null) : null, 'unit' => 'status', 'period' => is_array($forecastFreshness) ? ($forecastFreshness['cutoff'] ?? null) : null],
            'sales.gross_profit' => ['label' => 'Gross profit (before operating expenses)', 'value' => $summary['gross_profit'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.gross_margin' => ['label' => 'Gross profit margin', 'value' => $summary['gross_margin'], 'unit' => '%', 'period' => $period],
            'sales.volatility' => ['label' => 'Period revenue volatility (CV)', 'value' => $fin['volatility_cv_pct'], 'unit' => '%', 'period' => $period],
            'sales.weekday_pattern' => ['label' => 'Material confirmed weekend vs. weekday demand difference', 'value' => ! empty($weekday['campaign_supported']) ? $weekday['weekend_lift_pct'] : null, 'unit' => '%', 'period' => $period],
            'data.coverage' => ['label' => $isUndated ? 'Reporting period status' : ($workflow->source_system === null ? 'Confirmed days for all sources' : 'Confirmed days for the selected source'), 'value' => $isUndated ? null : $metrics['current_coverage'], 'unit' => $isUndated ? 'undated' : 'of '.$metrics['days'].' days', 'period' => $period],
            'data.recorded_coverage' => ['label' => $isUndated ? 'Recorded reporting dates' : 'Recorded sales days in window', 'value' => $isUndated ? null : $coverage['recorded_days'], 'unit' => $isUndated ? 'not provided' : 'of '.$metrics['days'].' days ('.$coverage['recorded_pct'].'%)', 'period' => $period],
            'data.cost_coverage' => ['label' => $isUndated ? 'Product summary rows with known product cost' : 'Recorded sales lines with known unit cost', 'value' => $summary['costed_lines'], 'unit' => 'of '.$summary['line_count'].($isUndated ? ' rows' : ' lines'), 'period' => $period],
            'product.leading_revenue' => ['label' => $product === null ? 'Leading product revenue' : 'Recorded revenue for '.$product['name'], 'value' => $product['revenue'] ?? null, 'unit' => $business->currency_code, 'period' => $period],
            'product.leading_units' => ['label' => $product === null ? 'Leading product quantity' : 'Recorded quantity for '.$product['name'], 'value' => $product['quantity'] ?? null, 'unit' => 'units', 'period' => $period],
            'product.concentration_top3' => ['label' => 'Top 3 products revenue share', 'value' => $prodIntel['total_products'] >= 3 ? $prodIntel['concentration']['top3_pct'] : null, 'unit' => '%', 'period' => $period],
            'product.top_profit' => ['label' => $topProfitProd === null ? 'Leading gross profit product' : 'Gross profit for '.$topProfitProd['name'], 'value' => $topProfitProd['gross_profit'] ?? null, 'unit' => $business->currency_code, 'period' => $period],
            'product.profit_opportunity' => ['label' => $profitOppProd === null ? 'High-margin opportunity product' : 'Gross margin for '.$profitOppProd['name'], 'value' => $profitOppProd['gross_margin_pct'] ?? null, 'unit' => '%', 'period' => $period],
            'product.review_candidate' => ['label' => $reviewProd === null ? 'Lower-performing review candidate' : 'Recorded revenue for '.$reviewProd['name'], 'value' => $reviewProd['revenue'] ?? null, 'unit' => $business->currency_code, 'period' => $period],
            'category.leading' => ['label' => $leadCategory === null ? 'Leading category revenue share' : 'Revenue share for '.$leadCategory['name'], 'value' => $prodIntel['total_categories'] >= 2 ? ($leadCategory['revenue_share_pct'] ?? null) : null, 'unit' => '%', 'period' => $period],
            'forecast.holdout_mae' => ['label' => $isMonthlyForecast ? 'Historical two-month forecast MAE' : 'Historical four-week forecast MAE', 'value' => $holdoutMae, 'unit' => $business->currency_code, 'period' => null],
            'forecast.mape' => ['label' => 'Historical forecast MAPE', 'value' => $fcInterp['mape'], 'unit' => '%', 'period' => null],
            'forecast.next_week' => ['label' => $isMonthlyForecast ? 'Projected net revenue for the first upcoming month' : 'Projected net revenue for the first upcoming week', 'value' => $projection['value'] ?? null, 'unit' => $business->currency_code, 'period' => $projection === null ? null : $projection['from'].' to '.$projection['to']],
            'forecast.reviewable_periods' => ['label' => 'Saved projected periods for variance review', 'value' => $calendar['periods'] === [] ? null : count($calendar['periods']), 'unit' => 'periods', 'period' => $calendar['as_of']],
        ];

        return [
            'analytics_result_id' => $snapshot->id,
            'forecast_id' => $forecast->id,
            'evidence' => [
                'calculation' => [
                    'analytics_version' => $snapshot->calculation_version,
                    'forecast_analytics_version' => $forecast->analyticsResult->calculation_version,
                    'forecast_spec' => $forecast->forecast_spec_key,
                ],
                'items' => $items,
                'analysis_scope' => $scope,
                'input_file' => $inputFile,
                'capabilities' => $dossier['capabilities'],
                'intelligence' => $dossier,
                'planning' => [
                    'business_name' => $business->name,
                    'business_type' => $business->businessType->code,
                    'business_type_label' => $business->businessType->name,
                    'operating_model' => $dossier['operating_model'],
                    'currency' => $business->currency_code,
                    'timezone' => $business->timezone,
                    'leading_product' => $product === null ? null : ['name' => $product['name'], 'sku' => $product['sku']],
                ],
                'quality' => [
                    'confirmed_days' => $metrics['current_coverage'],
                    'recorded_days' => $coverage['recorded_days'],
                    'recorded_pct' => $coverage['recorded_pct'],
                    'confirmed_pct' => $coverage['confirmed_pct'],
                    'coverage_status' => $coverage['status'],
                    'dataset_type' => $coverage['dataset_type'],
                    'reporting_frequency' => $coverage['reporting_frequency'],
                    'synthetic_transactions' => (bool) ($coverage['synthetic_transactions'] ?? false),
                    'invoice_export_without_line_ids' => (bool) ($coverage['invoice_export_without_line_ids'] ?? false),
                    'undated_summary' => $isUndated,
                    'growth_status' => $metrics['growth_status'] ?? 'unavailable',
                    'provisional_growth' => $metrics['provisional_growth'] ?? null,
                    'growth_detail' => $metrics['growth_detail'] ?? null,
                    'growth_coverage' => $metrics['growth_coverage'] ?? null,
                    'warnings' => $coverage['warnings'] ?? [],
                    'simulated_data' => (bool) ($coverage['simulated_data'] ?? false),
                    'days' => $metrics['days'],
                    'source_count' => $workflow->source_system === null ? count($sources) : 1,
                    'costed_lines' => $summary['costed_lines'],
                    'sale_lines' => $summary['line_count'],
                ],
                'forecast' => [
                    'status' => $forecast->status->value,
                    'basis' => $forecastBasis,
                    'granularity' => $isUndated ? 'undated' : ($isMonthlyForecast ? 'month' : 'week'),
                    'reason' => $forecastData['reason'],
                    'model' => $forecastData['model_label'],
                    'eligible_weeks' => $forecastData['eligible_weeks'],
                    'required_weeks' => $forecastData['required_weeks'],
                ],
            ],
        ];
    }

    /**
     * Reconstruct the immutable scope stored when the workflow was started.
     *
     * @return array{preset: string, label: string, from: string|null, to: string|null, days: int, group: string|null, range_label: string|null, basis: string, warnings: list<string>}|null
     */
    private function storedScope(AiWorkflow $workflow): ?array
    {
        if ($workflow->analysis_preset === null) {
            return null;
        }
        $from = $workflow->analysis_from !== null ? (string) $workflow->analysis_from : null;
        $to = $workflow->analysis_to !== null ? (string) $workflow->analysis_to : null;

        return [
            'preset' => (string) $workflow->analysis_preset,
            'label' => (string) ($workflow->analysis_label ?? (AnalysisScope::LABELS[$workflow->analysis_preset] ?? 'Analysis period')),
            'from' => $from,
            'to' => $to,
            'days' => (int) ($workflow->analysis_days ?? 0),
            'group' => $workflow->analysis_group !== null ? (string) $workflow->analysis_group : null,
            'range_label' => $from !== null && $to !== null ? $from.' to '.$to : null,
            'basis' => 'stored',
            'warnings' => [],
        ];
    }

    /** @return array{preset: string, label: string, from: string, to: string, days: int, group: string, range_label: string, basis: string, warnings: list<string>} */
    private function legacyScope(SalesWindow $window): array
    {
        return [
            'preset' => 'legacy',
            'label' => 'Default '.$window->days.'-day window',
            'from' => $window->from,
            'to' => $window->to,
            'days' => $window->days,
            'group' => $window->group,
            'range_label' => $window->from.' to '.$window->to,
            'basis' => 'legacy',
            'warnings' => [],
        ];
    }
}

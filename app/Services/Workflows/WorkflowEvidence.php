<?php

namespace App\Services\Workflows;

use App\Enums\ForecastStatus;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\BusinessIntelligenceEngine;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\SummaryDatasetImporter;
use App\Services\Forecasting\RevenueForecasts;

final class WorkflowEvidence
{
    public function __construct(
        private SalesAnalytics $analytics,
        private AnalyticsSnapshots $snapshots,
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
                $from = $inputImport->coverage_start ?? $span->start_date;
                $to = $inputImport->coverage_end ?? $span->end_date;
                $from = max($from, SalesWindow::date(SalesWindow::dayNumber($to) - 3659)->toDateString(), SalesWindow::FIRST_DATE);
                $days = SalesWindow::dayNumber($to) - SalesWindow::dayNumber($from) + 1;
                $group = $isSummary && $inputImport->reporting_frequency === 'monthly' ? 'month' : ($days > 366 ? 'month' : 'day');
                $window = new SalesWindow($from, $to, $group, $workflow->source_system);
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
        $snapshot = $this->snapshots->load($business, $window, $sources);

        $isUndatedOnly = $this->analytics->isUndatedProductSummaryOnly($business, $workflow->source_system);
        $isMonthlyOnly = ! $isUndatedOnly && $this->analytics->isMonthlySummaryOnly($business, $workflow->source_system);
        if ($isUndatedOnly) {
            $forecast = $this->forecasts->loadUndatedUnavailable($business, $workflow->source_system, $sources);
        } elseif ($isMonthlyOnly) {
            $forecast = $this->forecasts->loadMonthlySummary($business, $workflow->source_system, $sources);
        } else {
            $forecast = $this->forecasts->load($business, $workflow->forecast_cutoff, $workflow->source_system, $sources);
            if ($forecast->status === ForecastStatus::InsufficientHistory) {
                $recordedSource = $workflow->source_system ?? (count($sources) === 1 ? $sources[0] : null);
                if ($recordedSource !== null) {
                    $recordedForecast = $this->forecasts->loadRecorded($business, $workflow->forecast_cutoff, $recordedSource, $sources);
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
        $forecastBasis = $forecast->forecast_spec_key === RevenueForecasts::RECORDED_SPEC
            || ($forecast->forecast_spec_key === RevenueForecasts::MONTHLY_SPEC && ! ($forecastData['confirmed_complete'] ?? false))
            ? 'recorded'
            : 'confirmed';
        $projection = $forecastData['projection'][0] ?? null;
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
        $topProfitProd = $prodIntel['top_by_profit'][0] ?? null;
        $profitOppProd = $prodIntel['quadrants']['profit_opportunity'][0] ?? null;
        $reviewProd = $prodIntel['quadrants']['requires_review'][0] ?? null;
        $leadCategory = $prodIntel['categories'][0] ?? null;

        // Note: Only value, unit, and period are sent to external AI providers — never raw product/file names.
        $items = [
            'sales.revenue' => ['label' => 'Recorded net revenue', 'value' => $summary['revenue'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.gross_sales' => ['label' => 'Gross sales before discounts', 'value' => $fin['gross_sales'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.discount_rate' => ['label' => 'Average line discount rate', 'value' => $fin['discount_rate_pct'], 'unit' => '%', 'period' => $period],
            'sales.average_order' => ['label' => $fin['synthetic_transactions'] ? 'Recorded average sales-line value' : 'Recorded average sale value', 'value' => $summary['average_transaction_value'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.transactions' => ['label' => $fin['synthetic_transactions'] ? 'Estimated sales-line records (synthetic IDs)' : 'Recorded sales transactions', 'value' => $summary['transactions'], 'unit' => $fin['synthetic_transactions'] ? 'lines' : 'sales', 'period' => $period],
            'sales.growth' => ['label' => $growthLabel, 'value' => $growthValue, 'unit' => '%', 'period' => $period],
            'sales.recent_growth' => ['label' => $recentComp !== null ? $recentComp['label'] : 'Short-term comparable growth', 'value' => $recentComp['growth_pct'] ?? null, 'unit' => '%', 'period' => $recentComp['current_period'] ?? null],
            'sales.gross_profit' => ['label' => 'Gross profit (before operating expenses)', 'value' => $summary['gross_profit'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.gross_margin' => ['label' => 'Gross profit margin', 'value' => $summary['gross_margin'], 'unit' => '%', 'period' => $period],
            'sales.volatility' => ['label' => 'Period revenue volatility (CV)', 'value' => $fin['volatility_cv_pct'], 'unit' => '%', 'period' => $period],
            'sales.weekday_pattern' => ['label' => 'Weekend vs. weekday demand difference', 'value' => $weekday['supported'] ? $weekday['weekend_lift_pct'] : null, 'unit' => '%', 'period' => $period],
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
            'forecast.next_week' => ['label' => $isMonthlyForecast ? 'Projected net revenue for the first month' : 'Projected net revenue for the first week', 'value' => $projection['value'] ?? null, 'unit' => $business->currency_code, 'period' => $projection === null ? null : $projection['from'].' to '.$projection['to']],
        ];

        return [
            'analytics_result_id' => $snapshot->id,
            'forecast_id' => $forecast->id,
            'evidence' => [
                'items' => $items,
                'input_file' => $inputFile,
                'capabilities' => $dossier['capabilities'],
                'intelligence' => $dossier,
                'planning' => [
                    'business_name' => $business->name,
                    'business_type' => $business->businessType->code,
                    'business_type_label' => $business->businessType->name,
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
                    'undated_summary' => $isUndated,
                    'growth_status' => $metrics['growth_status'] ?? 'unavailable',
                    'provisional_growth' => $metrics['provisional_growth'] ?? null,
                    'warnings' => $coverage['warnings'] ?? [],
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
}

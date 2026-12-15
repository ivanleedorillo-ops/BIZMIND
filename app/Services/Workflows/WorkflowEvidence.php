<?php

namespace App\Services\Workflows;

use App\Enums\ForecastStatus;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Services\Analytics\AnalyticsSnapshots;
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
    ) {}

    /** @return array{analytics_result_id: int, forecast_id: int, evidence: array<string, mixed>} */
    public function prepare(AiWorkflow $workflow): array
    {
        $business = Business::query()->findOrFail($workflow->business_id);
        $business->data_revision = $workflow->data_revision;
        $business->currency_code = $workflow->currency_code;
        $business->timezone = $workflow->business_timezone;

        $sources = $this->analytics->sources($business);
        $window = $this->snapshots->defaultWindow($business, null, $workflow->source_system);
        $inputFile = null;
        if ($workflow->input_import_id !== null) {
            $import = $business->imports()->with('qualityReport')->findOrFail($workflow->input_import_id);
            $isSummary = SummaryDatasetImporter::isSummaryType((string) $import->dataset_type);
            $span = $isSummary
                ? $this->analytics->committedSummaries($business, $workflow->source_system)
                    ->where('data_import_id', $import->id)
                    ->selectRaw('MIN(period_start) AS start_date, MAX(period_end) AS end_date')->first()
                : $this->analytics->committedSales($business, $workflow->source_system)
                    ->where('data_import_id', $import->id)
                    ->selectRaw('MIN(business_date) AS start_date, MAX(business_date) AS end_date')->first();
            if ($span?->start_date !== null && $span->end_date !== null) {
                $from = $import->coverage_start ?? $span->start_date;
                $to = $import->coverage_end ?? $span->end_date;
                $from = max($from, SalesWindow::date(SalesWindow::dayNumber($to) - 3659)->toDateString(), SalesWindow::FIRST_DATE);
                $days = SalesWindow::dayNumber($to) - SalesWindow::dayNumber($from) + 1;
                $group = $isSummary && $import->reporting_frequency === 'monthly' ? 'month' : ($days > 366 ? 'month' : 'day');
                $window = new SalesWindow($from, $to, $group, $workflow->source_system);
            }
            $inputFile = [
                'id' => $import->id,
                'name' => $import->original_name,
                'rows' => $import->qualityReport?->validation_summary['rows'] ?? null,
                'dataset_type' => $import->dataset_type,
                'completeness_status' => $import->completeness_status,
                'reporting_frequency' => $import->reporting_frequency,
            ];
        }
        $snapshot = $this->snapshots->load($business, $window, $sources);

        $isMonthlyOnly = $this->analytics->isMonthlySummaryOnly($business, $workflow->source_system);
        if ($isMonthlyOnly) {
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
        $period = $window->from.' to '.$window->to;
        $growthValue = $metrics['growth'] ?? ($metrics['provisional_growth'] ?? null);
        $growthLabel = match ($metrics['growth_status'] ?? null) {
            'confirmed', 'no_change' => 'Confirmed revenue growth vs prior period',
            'provisional' => 'Provisional revenue growth (unconfirmed completeness)',
            'new_revenue' => 'New revenue vs zero baseline',
            default => 'Revenue growth vs prior period',
        };

        $items = [
            'sales.revenue' => ['label' => 'Recorded net revenue', 'value' => $summary['revenue'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.average_order' => ['label' => 'Recorded average sale value', 'value' => $summary['average_transaction_value'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.transactions' => ['label' => 'Recorded sales transactions', 'value' => $summary['transactions'], 'unit' => 'sales', 'period' => $period],
            'sales.growth' => ['label' => $growthLabel, 'value' => $growthValue, 'unit' => '%', 'period' => $period],
            'data.coverage' => ['label' => $workflow->source_system === null ? 'Confirmed days for all sources' : 'Confirmed days for the selected source', 'value' => $metrics['current_coverage'], 'unit' => 'of '.$metrics['days'].' days', 'period' => $period],
            'data.recorded_coverage' => ['label' => 'Recorded sales days in window', 'value' => $coverage['recorded_days'], 'unit' => 'of '.$metrics['days'].' days ('.$coverage['recorded_pct'].'%)', 'period' => $period],
            'data.cost_coverage' => ['label' => 'Recorded sales lines with known unit cost', 'value' => $summary['costed_lines'], 'unit' => 'of '.$summary['line_count'].' lines', 'period' => $period],
            'sales.gross_profit' => ['label' => 'Gross profit', 'value' => $summary['gross_profit'], 'unit' => $business->currency_code, 'period' => $period],
            'product.leading_revenue' => ['label' => $product === null ? 'Leading product revenue' : 'Recorded revenue for '.$product['name'], 'value' => $product['revenue'] ?? null, 'unit' => $business->currency_code, 'period' => $period],
            'product.leading_units' => ['label' => $product === null ? 'Leading product quantity' : 'Recorded quantity for '.$product['name'], 'value' => $product['quantity'] ?? null, 'unit' => 'units', 'period' => $period],
            'forecast.holdout_mae' => ['label' => $isMonthlyForecast ? 'Historical two-month forecast MAE' : 'Historical four-week forecast MAE', 'value' => $holdoutMae, 'unit' => $business->currency_code, 'period' => null],
            'forecast.next_week' => ['label' => $isMonthlyForecast ? 'Projected net revenue for the first month' : 'Projected net revenue for the first week', 'value' => $projection['value'] ?? null, 'unit' => $business->currency_code, 'period' => $projection === null ? null : $projection['from'].' to '.$projection['to']],
        ];

        return [
            'analytics_result_id' => $snapshot->id,
            'forecast_id' => $forecast->id,
            'evidence' => [
                'items' => $items,
                'input_file' => $inputFile,
                'planning' => [
                    'business_type' => $business->businessType->code,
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
                    'granularity' => $isMonthlyForecast ? 'month' : 'week',
                    'reason' => $forecastData['reason'],
                    'model' => $forecastData['model_label'],
                    'eligible_weeks' => $forecastData['eligible_weeks'],
                    'required_weeks' => $forecastData['required_weeks'],
                ],
            ],
        ];
    }
}

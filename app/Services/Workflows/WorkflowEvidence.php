<?php

namespace App\Services\Workflows;

use App\Models\AiWorkflow;
use App\Models\Business;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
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
        $window = $this->snapshots->defaultWindow($business, 'day', $workflow->source_system);
        $inputFile = null;
        if ($workflow->input_import_id !== null) {
            $import = $business->imports()->with('qualityReport')->findOrFail($workflow->input_import_id);
            $span = $this->analytics->committedSales($business, $workflow->source_system)
                ->where('data_import_id', $import->id)
                ->selectRaw('MIN(business_date) AS start_date, MAX(business_date) AS end_date')->first();
            if ($span?->start_date !== null && $span->end_date !== null) {
                $from = $import->coverage_start ?? $span->start_date;
                $to = $import->coverage_end ?? $span->end_date;
                $from = max($from, SalesWindow::date(SalesWindow::dayNumber($to) - 3659)->toDateString(), SalesWindow::FIRST_DATE);
                $days = SalesWindow::dayNumber($to) - SalesWindow::dayNumber($from) + 1;
                $window = new SalesWindow($from, $to, $days > 366 ? 'month' : 'day', $workflow->source_system);
            }
            $inputFile = [
                'id' => $import->id, 'name' => $import->original_name,
                'rows' => $import->qualityReport?->validation_summary['rows'] ?? null,
            ];
        }
        $snapshot = $this->snapshots->load($business, $window, $sources);
        $forecast = $this->forecasts->load($business, $workflow->forecast_cutoff, $workflow->source_system, $sources);
        $metrics = $snapshot->metrics_and_provenance;
        $summary = $metrics['summary'];
        $forecastData = $forecast->forecast_and_evaluation;
        $projection = $forecastData['projection'][0] ?? null;
        $forecastModels = array_column($forecastData['models'], null, 'model');
        $holdoutMae = $forecastData['model'] === null ? null : ($forecastModels[$forecastData['model']]['mae'] ?? null);
        $product = $metrics['products']['entries'][0] ?? null;
        $period = $window->from.' to '.$window->to;

        $items = [
            'sales.revenue' => ['label' => 'Recorded net revenue', 'value' => $summary['revenue'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.average_order' => ['label' => 'Recorded average sale value', 'value' => $summary['average_transaction_value'], 'unit' => $business->currency_code, 'period' => $period],
            'sales.transactions' => ['label' => 'Recorded sales transactions', 'value' => $summary['transactions'], 'unit' => 'sales', 'period' => $period],
            'data.coverage' => ['label' => $workflow->source_system === null ? 'Confirmed days for all sources' : 'Confirmed days for the selected source', 'value' => $metrics['current_coverage'], 'unit' => 'of '.$metrics['days'].' days', 'period' => $period],
            'data.cost_coverage' => ['label' => 'Recorded sales lines with known unit cost', 'value' => $summary['costed_lines'], 'unit' => 'of '.$summary['line_count'].' lines', 'period' => $period],
            'sales.gross_profit' => ['label' => 'Gross profit', 'value' => $summary['gross_profit'], 'unit' => $business->currency_code, 'period' => $period],
            'product.leading_revenue' => ['label' => $product === null ? 'Leading product revenue' : 'Recorded revenue for '.$product['name'], 'value' => $product['revenue'] ?? null, 'unit' => $business->currency_code, 'period' => $period],
            'product.leading_units' => ['label' => $product === null ? 'Leading product quantity' : 'Recorded quantity for '.$product['name'], 'value' => $product['quantity'] ?? null, 'unit' => 'units', 'period' => $period],
            'forecast.holdout_mae' => ['label' => 'Historical four-week forecast MAE', 'value' => $holdoutMae, 'unit' => $business->currency_code, 'period' => null],
            'forecast.next_week' => ['label' => 'Projected net revenue for the first week', 'value' => $projection['value'] ?? null, 'unit' => $business->currency_code, 'period' => $projection === null ? null : $projection['from'].' to '.$projection['to']],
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
                    'confirmed_days' => $metrics['current_coverage'], 'days' => $metrics['days'],
                    'source_count' => $workflow->source_system === null ? count($sources) : 1, 'costed_lines' => $summary['costed_lines'], 'sale_lines' => $summary['line_count'],
                ],
                'forecast' => [
                    'status' => $forecast->status->value,
                    'reason' => $forecast->forecast_and_evaluation['reason'],
                    'model' => $forecast->forecast_and_evaluation['model_label'],
                    'eligible_weeks' => $forecast->forecast_and_evaluation['eligible_weeks'],
                    'required_weeks' => $forecast->forecast_and_evaluation['required_weeks'],
                ],
            ],
        ];
    }
}

<?php

namespace App\Services\Workflows;

use App\Enums\WorkflowRole;
use App\Models\AiTask;
use App\Models\AiWorkflow;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

final class WorkflowOutput
{
    public function request(AiWorkflow $workflow, AiTask $task): WorkflowRequest
    {
        $items = $workflow->evidence['items'] ?? [];
        $intel = $workflow->evidence['intelligence'] ?? [];
        $quality = $workflow->evidence['quality'] ?? [];
        $isUndated = ! empty($quality['undated_summary']);
        $missingCosts = max(0, (int) ($quality['sale_lines'] ?? 0) - (int) ($quality['costed_lines'] ?? 0));
        $totalProducts = (int) ($intel['products']['total_products'] ?? 0);

        $salesOptions = [
            'track_sales' => 'sales.revenue',
        ];
        if (! $isUndated || $missingCosts > 0) {
            $salesOptions['review_cost_coverage'] = 'data.cost_coverage';
        }
        if (($items['sales.gross_profit']['value'] ?? null) !== null) {
            $salesOptions['track_gross_profit'] = 'sales.gross_profit';
        }
        if (($items['forecast.next_week']['value'] ?? null) !== null) {
            $salesOptions['track_forecast'] = 'forecast.next_week';
        }
        if (($items['product.concentration_top3']['value'] ?? null) !== null && (float) $items['product.concentration_top3']['value'] >= 35.0) {
            $salesOptions['diversify_product_mix'] = 'product.concentration_top3';
        }
        if (($items['product.profit_opportunity']['value'] ?? null) !== null) {
            $salesOptions['optimize_product_margins'] = 'product.profit_opportunity';
        }
        if (($items['sales.volatility']['value'] ?? null) !== null && (float) $items['sales.volatility']['value'] >= 15.0) {
            $salesOptions['stabilize_sales_cadence'] = 'sales.volatility';
        }

        $marketingOptions = ($items['product.leading_revenue']['value'] ?? null) === null
            ? ['measure_order_baseline' => ($items['sales.transactions']['value'] ?? null) !== null ? 'sales.transactions' : 'sales.revenue']
            : [($task->revision_number === 0 ? 'test_product_visibility' : 'compare_product_visibility') => 'product.leading_revenue'];
        if (($items['product.profit_opportunity']['value'] ?? null) !== null) {
            $marketingOptions['promote_high_margin_products'] = 'product.profit_opportunity';
        }
        if (($items['sales.weekday_pattern']['value'] ?? null) !== null) {
            $marketingOptions['launch_period_demand_campaign'] = 'sales.weekday_pattern';
        }
        if (($items['product.top_profit']['value'] ?? null) !== null && $totalProducts >= 2) {
            $marketingOptions['test_bundle_experiment'] = 'product.top_profit';
        }

        $options = match ($task->role_code) {
            WorkflowRole::Sales => $salesOptions,
            WorkflowRole::Marketing => $marketingOptions,
            WorkflowRole::Review => $this->claims($workflow),
            WorkflowRole::Strategy => array_intersect_key($this->claims($workflow), array_flip($workflow->disposition['accepted'] ?? [])),
            WorkflowRole::Data => [],
        };
        $claims = in_array($task->role_code, [WorkflowRole::Review, WorkflowRole::Strategy], true)
            ? $this->latestFindings($workflow) : $options;
        $visibleEvidence = array_intersect_key($items, array_flip(array_values(array_intersect_key($claims, $options))));
        $evidence = array_map(static fn (array $item) => [
            'value' => $item['value'], 'unit' => $item['unit'], 'period' => $item['period'],
        ], $visibleEvidence);

        return new WorkflowRequest($workflow->workflow_version, $workflow->model, $task->role_code, $task->revision_number, $evidence, $options);
    }

    /** @return array<string, string> Mapping of finding ID to evidence ID. */
    public function latestFindings(AiWorkflow $workflow): array
    {
        return $this->analystReports($workflow, static fn (array $finding, AiTask $task) => $finding['evidence']);
    }

    /** @return array<string, string> Mapping of finding ID to role code. */
    private function claims(AiWorkflow $workflow): array
    {
        return $this->analystReports($workflow, static fn (array $finding, AiTask $task) => $task->role_code->value);
    }

    /**
     * @param  callable(array<string, mixed>, AiTask): string  $value
     * @return array<string, string>
     */
    private function analystReports(AiWorkflow $workflow, callable $value): array
    {
        $reports = [];
        foreach ([WorkflowRole::Sales, WorkflowRole::Marketing] as $role) {
            $task = $workflow->tasks()->where('role_code', $role->value)
                ->where('status', 'completed')->orderByDesc('revision_number')->first();
            if ($task === null) {
                continue;
            }
            foreach ($task->output['findings'] as $finding) {
                $reports[$finding['id']] = $value($finding, $task);
            }
        }

        return $reports;
    }

    /**
     * @param  array<string, mixed>  $output
     * @return array<string, mixed>
     */
    public function validate(WorkflowRequest $request, array $output): array
    {
        $ids = Rule::in(array_keys($request->options));
        $rules = match ($request->role) {
            WorkflowRole::Sales, WorkflowRole::Marketing => [
                'output' => 'required|array:findings',
                'output.findings' => 'required|list|min:1|max:8',
                'output.findings.*' => 'required|array:id,evidence',
                'output.findings.*.id' => ['required', 'string', 'distinct:strict', $ids],
                'output.findings.*.evidence' => ['required', 'string', Rule::in(array_values($request->options))],
            ],
            WorkflowRole::Review => [
                'output' => 'required|array:accepted,rejected,revise',
                'output.accepted' => 'present|list|max:12',
                'output.rejected' => 'present|list|max:12',
                'output.accepted.*' => ['required', 'string', 'distinct:strict', $ids],
                'output.rejected.*' => ['required', 'string', 'distinct:strict', $ids],
                'output.revise' => 'present|list|max:2',
                'output.revise.*' => ['required', 'string', 'distinct:strict', Rule::in([WorkflowRole::Sales->value, WorkflowRole::Marketing->value])],
            ],
            WorkflowRole::Strategy => [
                'output' => 'required|array:recommendations',
                'output.recommendations' => ['present', 'list', 'max:10', 'min:'.($request->options === [] ? 0 : 1)],
                'output.recommendations.*' => ['required', 'string', 'distinct:strict', $ids],
            ],
            WorkflowRole::Data => throw ValidationException::withMessages(['output' => 'Data preparation has no provider output.']),
        };
        Validator::make(['output' => $output], $rules)->validate();
        if (isset($output['findings'])) {
            foreach ($output['findings'] as $finding) {
                if ($request->options[$finding['id']] !== $finding['evidence']) {
                    throw ValidationException::withMessages(['output' => 'The finding references unrelated evidence.']);
                }
            }
        }
        if (isset($output['accepted'])) {
            $seen = [...$output['accepted'], ...$output['rejected']];
            $rejectedRoles = array_values(array_intersect_key($request->options, array_flip($output['rejected'])));
            if (count($seen) !== count($request->options) || count(array_unique($seen)) !== count($seen)
                || array_diff($output['revise'], $rejectedRoles) !== []) {
                throw ValidationException::withMessages(['output' => 'The review must disposition every finding and justify each revision.']);
            }
        }

        return $output;
    }
}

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
        $options = match ($task->role_code) {
            WorkflowRole::Sales => ['track_sales' => 'sales.revenue', 'review_cost_coverage' => 'data.cost_coverage']
                + ($items['sales.gross_profit']['value'] === null ? [] : ['track_gross_profit' => 'sales.gross_profit'])
                + ($items['forecast.next_week']['value'] === null ? [] : ['track_forecast' => 'forecast.next_week']),
            WorkflowRole::Marketing => $items['product.leading_revenue']['value'] === null
                ? ['measure_order_baseline' => 'sales.transactions']
                : [($task->revision_number === 0 ? 'test_product_visibility' : 'compare_product_visibility') => 'product.leading_revenue'],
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
                'output.findings' => 'required|list|min:1|max:4',
                'output.findings.*' => 'required|array:id,evidence',
                'output.findings.*.id' => ['required', 'string', 'distinct:strict', $ids],
                'output.findings.*.evidence' => ['required', 'string', Rule::in(array_values($request->options))],
            ],
            WorkflowRole::Review => [
                'output' => 'required|array:accepted,rejected,revise',
                'output.accepted' => 'present|list|max:8',
                'output.rejected' => 'present|list|max:8',
                'output.accepted.*' => ['required', 'string', 'distinct:strict', $ids],
                'output.rejected.*' => ['required', 'string', 'distinct:strict', $ids],
                'output.revise' => 'present|list|max:2',
                'output.revise.*' => ['required', 'string', 'distinct:strict', Rule::in([WorkflowRole::Sales->value, WorkflowRole::Marketing->value])],
            ],
            WorkflowRole::Strategy => [
                'output' => 'required|array:recommendations',
                'output.recommendations' => ['present', 'list', 'max:4', 'min:'.($request->options === [] ? 0 : 1)],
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

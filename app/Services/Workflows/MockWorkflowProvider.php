<?php

namespace App\Services\Workflows;

use App\Enums\WorkflowRole;
use LogicException;

final class MockWorkflowProvider implements WorkflowProvider
{
    public function run(WorkflowRequest $request): WorkflowProviderResult
    {
        $output = match ($request->role) {
            WorkflowRole::Data => throw new LogicException('Data preparation is deterministic.'),
            WorkflowRole::Sales, WorkflowRole::Marketing => [
                'findings' => array_map(static fn ($id, $evidence) => ['id' => $id, 'evidence' => $evidence],
                    array_keys($request->options), array_values($request->options)),
            ],
            WorkflowRole::Review => $this->review($request),
            WorkflowRole::Strategy => ['recommendations' => $this->prioritize($request)],
        };

        return new WorkflowProviderResult($output, $this->tokens($request), $this->tokens($output));
    }

    /** @return array{accepted: list<string>, rejected: list<string>, revise: list<string>} */
    private function review(WorkflowRequest $request): array
    {
        $reviseProduct = $request->revision === 0 && isset($request->options['test_product_visibility']);

        return [
            'accepted' => array_values(array_diff(array_keys($request->options), $reviseProduct ? ['test_product_visibility'] : [])),
            'rejected' => $reviseProduct ? ['test_product_visibility'] : [],
            'revise' => $reviseProduct ? [WorkflowRole::Marketing->value] : [],
        ];
    }

    private function tokens(mixed $value): int
    {
        return intdiv(strlen(json_encode($value, JSON_THROW_ON_ERROR)) + 3, 4);
    }

    /** @return list<string> */
    private function prioritize(WorkflowRequest $request): array
    {
        $sales = array_keys($request->options, WorkflowRole::Sales->value, true);
        $marketing = array_keys($request->options, WorkflowRole::Marketing->value, true);
        $material = array_values(array_filter($sales, fn (string $id) => str_starts_with($id, 'investigate_')));
        if ($material !== []) {
            $priority = [...$material, ...array_intersect($sales, ['track_forecast'])];

            return array_slice([...$priority, ...array_diff($sales, $priority), ...$marketing], 0, 10);
        }

        return array_slice([...array_slice($sales, 0, 2), ...$marketing, ...array_slice($sales, 2)], 0, 10);
    }
}

<?php

namespace App\Services\Workflows;

use App\Enums\WorkflowRole;

final readonly class WorkflowRequest
{
    /**
     * @param  array<string, array<string, mixed>>  $evidence
     * @param  array<string, string>  $options
     */
    public function __construct(
        public string $version,
        public string $model,
        public WorkflowRole $role,
        public int $revision,
        public array $evidence,
        public array $options,
        public array $capabilities = [],
    ) {}
}

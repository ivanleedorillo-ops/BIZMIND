<?php

namespace App\Services\Workflows;

interface WorkflowProvider
{
    public function run(WorkflowRequest $request): WorkflowProviderResult;
}

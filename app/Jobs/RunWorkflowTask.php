<?php

namespace App\Jobs;

use App\Services\Workflows\Workflows;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

final class RunWorkflowTask implements ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 45;

    public function __construct(public int $businessId, public int $workflowId, public int $taskId) {}

    public function handle(Workflows $workflows): void
    {
        $workflows->run($this->businessId, $this->workflowId, $this->taskId);
    }
}

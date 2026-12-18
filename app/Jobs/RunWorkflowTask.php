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

    public int $generation = 1;

    public ?int $expectedAttempt = null;

    public function __construct(public int $businessId, public int $workflowId, public int $taskId, int $generation = 1, ?int $expectedAttempt = null)
    {
        $this->generation = $generation;
        $this->expectedAttempt = $expectedAttempt;
    }

    public function handle(Workflows $workflows): void
    {
        $workflows->run($this->businessId, $this->workflowId, $this->taskId, $this->generation, $this->expectedAttempt ?? 1);
    }
}

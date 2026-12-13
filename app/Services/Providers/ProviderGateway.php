<?php

namespace App\Services\Providers;

use App\Models\AiTask;
use App\Models\AiWorkflow;
use App\Services\Workflows\WorkflowProvider;
use App\Services\Workflows\WorkflowProviderResult;
use App\Services\Workflows\WorkflowRequest;

final class ProviderGateway
{
    public function __construct(private ProviderConfiguration $configuration, private WorkflowProvider $mock) {}

    public function run(AiWorkflow $workflow, AiTask $task, WorkflowRequest $request): WorkflowProviderResult
    {
        if ($workflow->provider === 'mock') {
            return $this->mock->run($request);
        }
        $provider = $this->configuration->enabledProvider($workflow);
        $settings = $workflow->provider_settings;
        $credential = $provider?->credentials()->whereNull('revoked_at')->whereNotNull('secret')->find($workflow->ai_credential_id);
        if ($settings === null || $credential?->secret === null) {
            return new WorkflowProviderResult(null, 0, 0, 'provider_disabled');
        }
        $maySend = fn () => $this->configuration->enabledProvider($workflow) !== null
            && AiWorkflow::query()->whereKey($workflow->id)->where('business_id', $workflow->business_id)->whereIn('status', AiWorkflow::ACTIVE)->exists()
            && $workflow->tasks()->whereKey($task->id)->where('status', 'running')
                ->where('lease_token', $task->lease_token)->where('lease_until', '>', now())->exists();

        return (new OpenAiWorkflowProvider(
            $credential->secret, $settings['max_output_tokens'], $settings['timeout_seconds'], $settings['reasoning_effort'], $maySend,
        ))->run($request);
    }
}

<?php

namespace App\Services\Workflows;

use App\Events\HqActivityAvailable;
use App\Models\AiTask;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Models\BusinessMember;
use App\Models\User;
use Illuminate\Support\Facades\Log;
use Throwable;

final class HqActivity
{
    public const CHANNEL = 'biz.{businessId}.workflow.{workflowId}.{audience}';

    public function __construct(private WorkflowBudget $budget) {}

    public function enabled(): bool
    {
        return config('hq.enabled') === true;
    }

    public function realtime(): bool
    {
        return $this->enabled() && config('hq.realtime') === true
            && filled(config('broadcasting.connections.reverb.key'))
            && filled(config('broadcasting.connections.reverb.secret'))
            && filled(config('broadcasting.connections.reverb.app_id'));
    }

    public function channel(int $businessId, int $workflowId): string
    {
        $members = BusinessMember::query()->where('business_id', $businessId)->orderBy('id')->pluck('id')->implode(',');
        $audience = substr(hash_hmac('sha256', $businessId.':'.$workflowId.':'.$members, (string) config('app.key')), 0, 24);

        return 'biz.'.$businessId.'.workflow.'.$workflowId.'.'.$audience;
    }

    public function authorize(User $user, string $businessId, string $workflowId, string $audience): bool
    {
        $business = Business::query()->accessibleBy($user)->find($businessId);

        return $business !== null && $business->workflows()->whereKey($workflowId)->exists()
            && hash_equals($this->channel($business->id, (int) $workflowId), 'biz.'.$businessId.'.workflow.'.$workflowId.'.'.$audience);
    }

    public function notify(int $businessId, int $workflowId): void
    {
        try {
            event(new HqActivityAvailable($this->channel($businessId, $workflowId)));
        } catch (Throwable) {
            Log::notice('HQ realtime notification unavailable.', ['workflow_id' => $workflowId]);
        }
    }

    /** @return array{key: string, host: string, port: int, secure: bool, authUrl: string}|null */
    public function socket(): ?array
    {
        return $this->realtime() ? [
            'key' => (string) config('broadcasting.connections.reverb.key'),
            'host' => (string) config('hq.socket.host'),
            'port' => (int) config('hq.socket.port'),
            'secure' => config('hq.socket.scheme') === 'https',
            'authUrl' => route('hq.broadcast.auth', absolute: false),
        ] : null;
    }

    /** @return array<string, mixed> */
    public function snapshot(Business $business, AiWorkflow $workflow): array
    {
        $tasks = $workflow->tasks()->orderBy('id')->get()->map(fn (AiTask $task) => [
            'id' => $task->id, 'role_code' => $task->role_code->value, 'revision' => $task->revision_number,
            'status' => $task->status, 'attempts' => $task->attempts, 'code' => $task->failure_code,
        ])->all();

        return [
            'status' => $workflow->status,
            'input_file' => $workflow->evidence['input_file'] ?? null,
            'channel' => $this->realtime() ? $this->channel($business->id, $workflow->id) : null,
            'tasks' => $tasks,
            'usage' => $this->budget->totals($workflow, includeTokens: true),
            'review_round' => $workflow->review_round,
            'disposition' => $workflow->disposition,
            'documents' => $this->documents($business, $workflow),
        ];
    }

    /** @return array{analytics: string|null, forecast: string|null, report: string|null} */
    public function documents(Business $business, AiWorkflow $workflow): array
    {
        $report = $business->reports()->where('ai_workflow_id', $workflow->id)->value('id');

        return [
            'analytics' => $workflow->analytics_result_id === null ? null : route('businesses.analytics.show', [$business, $workflow->analytics_result_id]),
            'forecast' => $workflow->forecast_id === null ? null : route('businesses.forecasts.show', [$business, $workflow->forecast_id]),
            'report' => $report === null ? null : route('businesses.reports.show', [$business, $report]),
        ];
    }
}

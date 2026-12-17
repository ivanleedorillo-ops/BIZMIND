<?php

namespace App\Services\Workflows;

use App\Enums\BusinessRole;
use App\Enums\ImportStatus;
use App\Enums\WorkflowRole;
use App\Jobs\RunWorkflowTask;
use App\Models\AiTask;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Models\StrategicPlan;
use App\Models\User;
use App\Services\Analytics\AnalysisScope;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Forecasting\RevenueForecasts;
use App\Services\Providers\ProviderConfiguration;
use App\Services\Providers\ProviderGateway;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

final class Workflows
{
    public const VERSION = 'mock-workflow-v1';

    private const MAX_ATTEMPTS = 2;

    private const MAX_REVISIONS = 2;

    private const LEASE_SECONDS = 60;

    private const REDISPATCH_SECONDS = 90;

    private const READY = ['queued', 'waiting'];

    public function __construct(
        private SalesAnalytics $analytics,
        private RevenueForecasts $forecasts,
        private WorkflowEvidence $evidence,
        private ProviderGateway $provider,
        private ProviderConfiguration $configuration,
        private WorkflowBudget $budget,
        private WorkflowOutput $output,
        private WorkflowPlan $plans,
        private HqActivity $hq,
        private AnalysisScope $scope,
    ) {}

    public function start(
        Business $business,
        User $owner,
        ?string $mode = null,
        bool $diagnostic = false,
        ?string $source = null,
        ?int $inputImportId = null,
        ?string $period = null,
        ?string $from = null,
        ?string $to = null,
    ): AiWorkflow {
        return DB::transaction(function () use ($business, $owner, $mode, $diagnostic, $source, $inputImportId, $period, $from, $to) {
            $business = Business::query()->lockForUpdate()->findOrFail($business->id);
            $this->requireOwner($business, $owner);
            $purpose = $diagnostic ? 'diagnostic' : 'analysis';
            abort_if($diagnostic && (! $owner->is_platform_admin || $inputImportId !== null), 403);
            if ($inputImportId !== null) {
                $input = $business->imports()->findOrFail($inputImportId);
                if ($input->superseded_revision !== null) {
                    throw ValidationException::withMessages(['input_import' => 'This import was replaced by a corrected revision. Select the current sales source or corrected import.']);
                }
                if ($input->status !== ImportStatus::Committed || $input->source_system === null) {
                    throw ValidationException::withMessages(['input_import' => 'Commit the file before sending it to the Data Engineer.']);
                }
                $source = $input->source_system;
            }

            $active = $business->workflows()->whereIn('status', AiWorkflow::ACTIVE)->latest('id')->first();
            if (! $diagnostic && ! $this->analytics->hasCommittedData($business, $source)) {
                throw ValidationException::withMessages(['workflow' => $source === null ? 'Commit a sales CSV before starting an analysis.' : 'The selected source has no committed sales.']);
            }

            // Pin the selected strategic period before any work starts. Import-pinned runs keep
            // the import's own coverage and diagnostics never carry an analysis scope.
            $scope = $diagnostic || $inputImportId !== null
                ? null
                : $this->scope->resolve($business, $period, $from, $to, $source);

            if ($active !== null) {
                $sameScope = $scope === null
                    ? $active->analysis_preset === null
                    : ($active->analysis_preset === $scope['preset']
                        && (string) $active->analysis_from === (string) $scope['from']
                        && (string) $active->analysis_to === (string) $scope['to']);
                if ($active->purpose !== $purpose || $active->source_system !== $source || $active->input_import_id !== $inputImportId || ($mode !== null && $active->provider !== $mode) || ! $sameScope) {
                    throw ValidationException::withMessages(['workflow' => 'Another analysis or diagnostic is already in progress for this business.']);
                }

                return $active;
            }

            if ($scope !== null && ! $this->scope->hasData($business, $scope, $source)) {
                throw ValidationException::withMessages(['period' => 'No committed sales exist in the selected analysis period.']);
            }

            $cutoffs = $diagnostic ? [] : $this->forecasts->suggestedCutoffs($business, $this->analytics->sources($business));
            $cutoff = $cutoffs[$source ?? ''] ?? $this->forecasts->latestClosedWeek($business);
            $pin = $this->configuration->pin($business, $mode, $diagnostic);
            $version = match ($pin['provider']) {
                'mock' => self::VERSION,
                'gemini' => 'gemini-workflow-v1',
                default => 'openai-workflow-v1',
            };
            $fingerprintInput = [
                $business->data_revision, $business->currency_code, $business->timezone,
                $cutoff, $version, $pin['provider'], $pin['model'],
            ];
            if (! $diagnostic) {
                $fingerprintInput[] = WorkflowPlan::VERSION;
                $fingerprintInput[] = SalesAnalytics::VERSION;
            }
            if ($source !== null) {
                $fingerprintInput[] = $source;
            }
            if ($inputImportId !== null) {
                $fingerprintInput[] = ['import' => $inputImportId];
            }
            if ($scope !== null) {
                $fingerprintInput[] = ['scope' => $scope['preset'], $scope['from'], $scope['to'], $scope['group']];
            }
            if ($pin['provider'] !== 'mock') {
                $fingerprintInput[] = [$purpose, $pin['ai_credential_id'], $pin['provider_settings']];
            }
            $fingerprint = hash('sha256', json_encode($fingerprintInput, JSON_THROW_ON_ERROR));
            $completed = $diagnostic ? null : $business->workflows()->where('fingerprint', $fingerprint)->where('status', 'completed')->latest('id')->first();
            if ($completed !== null) {
                return $completed;
            }

            $workflow = $business->workflows()->create([
                'requested_by' => $owner->id, 'data_revision' => $business->data_revision,
                'currency_code' => $business->currency_code, 'business_timezone' => $business->timezone,
                'forecast_cutoff' => $cutoff, 'workflow_version' => $version, 'fingerprint' => $fingerprint,
                'status' => 'queued', 'review_round' => 0, 'purpose' => $purpose, 'source_system' => $source, 'input_import_id' => $inputImportId,
                'analysis_preset' => $scope['preset'] ?? null, 'analysis_label' => $scope['label'] ?? null,
                'analysis_from' => $scope['from'] ?? null, 'analysis_to' => $scope['to'] ?? null,
                'analysis_group' => $scope['group'] ?? null, 'analysis_days' => $scope['days'] ?? null,
                'started_at_ms' => $this->nowMs(),
                ...$pin,
            ]);
            $this->event($workflow, 'workflow_started');
            $this->assign($workflow, $diagnostic ? WorkflowRole::Strategy : WorkflowRole::Data);

            return $workflow;
        }, 3);
    }

    public function cancel(Business $business, AiWorkflow $workflow, User $owner): void
    {
        DB::transaction(function () use ($business, $workflow, $owner) {
            $business = Business::query()->lockForUpdate()->findOrFail($business->id);
            $this->requireOwner($business, $owner);
            $locked = $business->workflows()->lockForUpdate()->findOrFail($workflow->id);
            if ($locked->isActive()) {
                $this->terminate($locked, 'cancelled');
            }
        }, 3);
    }

    private function requireOwner(Business $business, User $owner): void
    {
        $role = $business->roleFor($owner);
        abort_if($role === null, 404);
        abort_unless($role === BusinessRole::Owner, 403);
    }

    public function run(int $businessId, int $workflowId, int $taskId): void
    {
        $claim = $this->claim($businessId, $workflowId, $taskId);
        if ($claim === null) {
            return;
        }
        [$workflow, $task] = $claim;
        $usage = null;
        $data = [];
        $failure = null;

        try {
            if ($task->role_code === WorkflowRole::Data) {
                $data = $this->evidence->prepare($workflow);
            } else {
                $request = $workflow->purpose === 'diagnostic'
                    ? new WorkflowRequest($workflow->workflow_version, $workflow->model, WorkflowRole::Strategy, 0, [], [])
                    : $this->output->request($workflow, $task);
                $usage = $this->provider->run($workflow, $task, $request);
                $failure = $this->providerFailure($workflow, $usage);
                if ($failure === null && $usage->output !== null) {
                    $data = $this->output->validate($request, $usage->output);
                }
            }
        } catch (ValidationException) {
            $failure = 'invalid_output';
        } catch (Throwable) {
            $failure = $task->role_code === WorkflowRole::Data ? 'processing_error' : 'usage_unknown';
        }

        DB::transaction(function () use ($businessId, $workflowId, $task, $data, $usage, $failure) {
            $this->budget->lock();
            $workflow = $this->lockedWorkflow($businessId, $workflowId);
            $current = $workflow?->tasks()->lockForUpdate()->find($task->id);
            if ($workflow === null || $current === null || $current->status !== 'running' || $current->lease_token !== $task->lease_token) {
                return;
            }
            if ($task->role_code !== WorkflowRole::Data) {
                $this->budget->settle($workflow, $current, $usage ?? new WorkflowProviderResult(null, null, null), $failure);
            }
            if (! $workflow->isActive()) {
                $current->update(['status' => 'cancelled', 'lease_token' => null, 'lease_until' => null]);
            } elseif ($current->lease_until === null || ! $current->lease_until->isFuture()) {
                $this->failTask($workflow, $current, 'worker_interrupted', $workflow->provider === 'mock');
            } elseif ($failure !== null) {
                $retry = in_array($failure, ['rate_limited', 'timeout', 'processing_error'], true);
                $this->failTask($workflow, $current, $failure, $retry);
            } else {
                $this->completeTask($workflow, $current, $data);
            }
        }, 3);
    }

    private function providerFailure(AiWorkflow $workflow, WorkflowProviderResult $result): ?string
    {
        if (! $this->budget->withinReservation($workflow, $result)) {
            return $result->inputTokens === null || $result->outputTokens === null ? 'usage_unknown' : 'usage_out_of_bounds';
        }
        if ($result->code !== null) {
            return in_array($result->code, [
                'rate_limited', 'timeout', 'provider_refused', 'provider_auth', 'provider_model', 'provider_quota',
                'input_limit', 'provider_disabled', 'provider_rejected', 'incomplete_output', 'invalid_output',
            ], true) ? $result->code : 'provider_error';
        }

        return $result->output === null ? 'invalid_output' : null;
    }

    /** @return array{AiWorkflow, AiTask}|null */
    private function claim(int $businessId, int $workflowId, int $taskId): ?array
    {
        return DB::transaction(function () use ($businessId, $workflowId, $taskId) {
            $this->budget->lock();
            $workflow = $this->lockedWorkflow($businessId, $workflowId);
            $task = $workflow?->tasks()->lockForUpdate()->find($taskId);
            if ($workflow === null || $task === null || ! $workflow->isActive() || ! in_array($task->status, self::READY, true) || $task->available_at->isFuture()) {
                return null;
            }

            $attempt = $task->attempts + 1;
            if ($task->role_code !== WorkflowRole::Data && $workflow->provider !== 'mock'
                && $this->configuration->enabledProvider($workflow) === null) {
                $this->failTask($workflow, $task, 'provider_disabled', false);

                return null;
            }
            if ($task->role_code !== WorkflowRole::Data && ! $this->budget->reserve($workflow, $task, $attempt)) {
                $this->failTask($workflow, $task, 'budget_limit', false);

                return null;
            }
            $task->update([
                'status' => 'running', 'attempts' => $attempt, 'failure_code' => null,
                'started_at_ms' => $task->started_at_ms ?? $this->nowMs(),
                'lease_token' => (string) Str::uuid(), 'lease_until' => now()->addSeconds(self::LEASE_SECONDS),
            ]);
            $workflow->update(['status' => $workflow->review_round > 0 || $task->role_code === WorkflowRole::Review ? 'reviewing' : 'running']);
            $this->event($workflow, 'task_started', $task);
            $this->event($workflow, $task->role_code === WorkflowRole::Review ? 'meeting_started' : 'analysis_started', $task);

            return [$workflow, $task];
        }, 3);
    }

    private function lockedWorkflow(int $businessId, int $workflowId): ?AiWorkflow
    {
        return AiWorkflow::query()->where('business_id', $businessId)->lockForUpdate()->find($workflowId);
    }

    /** @param array<string, mixed> $data */
    private function completeTask(AiWorkflow $workflow, AiTask $task, array $data): void
    {
        $task->update([
            'status' => 'completed', 'lease_token' => null, 'lease_until' => null,
            'completed_at_ms' => $this->nowMs(),
            'output' => $task->role_code === WorkflowRole::Data ? $data['evidence']['quality'] : $data,
        ]);
        $this->event($workflow, 'task_completed', $task);
        if ($workflow->purpose === 'diagnostic') {
            $this->terminate($workflow, 'completed');

            return;
        }
        if (in_array($task->role_code, [WorkflowRole::Sales, WorkflowRole::Marketing], true)) {
            $this->event($workflow, 'report_created', $task);
        }

        match ($task->role_code) {
            WorkflowRole::Data => $this->assignAnalysts($workflow, $data),
            WorkflowRole::Sales, WorkflowRole::Marketing => $this->reviewWhenReady($workflow),
            WorkflowRole::Review => $this->resolveReview($workflow, $task, $data),
            WorkflowRole::Strategy => $this->publish($workflow, $data['recommendations']),
        };
    }

    /** @param array<string, mixed> $data */
    private function assignAnalysts(AiWorkflow $workflow, array $data): void
    {
        $workflow->update($data);
        $this->assign($workflow, WorkflowRole::Sales);
        $this->assign($workflow, WorkflowRole::Marketing);
    }

    private function reviewWhenReady(AiWorkflow $workflow): void
    {
        $pending = $workflow->tasks()->whereIn('role_code', [WorkflowRole::Sales->value, WorkflowRole::Marketing->value])
            ->whereIn('status', ['queued', 'running', 'waiting'])->exists();
        if (! $pending) {
            $workflow->update(['status' => 'reviewing']);
            $this->assign($workflow, WorkflowRole::Review);
            $this->event($workflow, 'report_sent');
        }
    }

    /** @param array<string, mixed> $data */
    private function resolveReview(AiWorkflow $workflow, AiTask $task, array $data): void
    {
        if ($data['revise'] !== [] && $workflow->review_round < self::MAX_REVISIONS) {
            $workflow->increment('review_round');
            $this->event($workflow, 'revision_requested', $task);
            foreach ($data['revise'] as $role) {
                $this->assign($workflow, WorkflowRole::from($role));
            }

            return;
        }

        $workflow->update(['disposition' => [
            'accepted' => $data['accepted'], 'rejected' => $data['rejected'], 'unresolved_roles' => $data['revise'],
        ]]);
        $this->assign($workflow, WorkflowRole::Strategy);
    }

    /** @param list<string> $recommendations */
    private function publish(AiWorkflow $workflow, array $recommendations): void
    {
        try {
            $content = $this->plans->assemble($workflow, $recommendations);
        } catch (\DomainException) {
            $this->terminate($workflow, 'failed', 'financial_evidence_conflict');

            return;
        }
        StrategicPlan::query()->create([
            'business_id' => $workflow->business_id, 'ai_workflow_id' => $workflow->id,
            'schema_version' => WorkflowPlan::VERSION, 'content' => $content,
        ]);
        $this->event($workflow, 'report_created');
        $this->terminate($workflow, 'completed');
    }

    private function assign(AiWorkflow $workflow, WorkflowRole $role): void
    {
        $task = $workflow->tasks()->create([
            'business_id' => $workflow->business_id, 'role_code' => $role,
            'revision_number' => $workflow->review_round, 'status' => 'queued', 'available_at' => now(),
        ]);
        $this->event($workflow, 'task_assigned', $task);
        $this->dispatch($task);
    }

    private function failTask(AiWorkflow $workflow, AiTask $task, string $code, bool $retry): void
    {
        $maxAttempts = $task->role_code === WorkflowRole::Data || $workflow->provider === 'mock'
            ? self::MAX_ATTEMPTS : 1 + ($workflow->provider_settings['retry_limit'] ?? 0);
        $retry = $retry && $task->attempts < $maxAttempts;
        $task->update([
            'status' => $retry ? 'waiting' : 'failed', 'failure_code' => $code,
            'lease_token' => null, 'lease_until' => null,
            'available_at' => $retry ? now()->addSeconds(10) : $task->available_at,
        ]);
        $this->event($workflow, 'task_failed', $task, $code);
        if ($retry) {
            $workflow->update(['status' => 'waiting']);
            $this->dispatch($task);
        } else {
            $this->terminate($workflow, 'failed', $code);
        }
    }

    private function terminate(AiWorkflow $workflow, string $status, ?string $code = null): void
    {
        $workflow->update([
            'status' => $status,
            'failure_code' => $code,
            'finished_at' => now(),
            'finished_at_ms' => $this->nowMs(),
        ]);
        $workflow->tasks()->whereIn('status', self::READY)->update(['status' => 'cancelled']);
        $this->event($workflow, 'workflow_'.$status, code: $code);
    }

    private function event(AiWorkflow $workflow, string $type, ?AiTask $task = null, ?string $code = null): void
    {
        $workflow->events()->create([
            'business_id' => $workflow->business_id, 'ai_task_id' => $task?->id,
            'sequence_no' => (int) $workflow->events()->lockForUpdate()->max('sequence_no') + 1,
            'type' => $type, 'status' => $task->status ?? $workflow->status, 'role_code' => $task?->role_code->value,
            'code' => $code, 'occurred_at_ms' => $this->nowMs(),
        ]);
        if ($this->hq->realtime() && in_array($type, [
            'workflow_started', 'task_assigned', 'task_started', 'meeting_started',
            'task_completed', 'task_failed', 'revision_requested',
            'workflow_completed', 'workflow_failed', 'workflow_cancelled',
        ], true)) {
            DB::afterCommit(fn () => $this->hq->notify($workflow->business_id, $workflow->id));
        }
    }

    private function nowMs(): int
    {
        return (int) round(microtime(true) * 1000);
    }

    private function dispatch(AiTask $task): void
    {
        $task->update(['dispatched_at' => now()]);
        RunWorkflowTask::dispatch($task->business_id, $task->ai_workflow_id, $task->id)
            ->onQueue('workflows')->delay($task->available_at)->afterCommit();
    }

    public function recover(): void
    {
        AiTask::query()->where('status', 'running')->where('lease_until', '<=', now())->chunkById(100, function ($tasks) {
            foreach ($tasks as $task) {
                $this->recoverLease($task);
            }
        });
        AiTask::query()->whereIn('status', self::READY)->where('available_at', '<=', now())
            ->where(fn ($query) => $query->whereNull('dispatched_at')->orWhere('dispatched_at', '<=', now()->subSeconds(self::REDISPATCH_SECONDS)))
            ->chunkById(100, function ($tasks) {
                foreach ($tasks as $task) {
                    DB::transaction(function () use ($task) {
                        $workflow = $this->lockedWorkflow($task->business_id, $task->ai_workflow_id);
                        $current = $workflow?->tasks()->lockForUpdate()->find($task->id);
                        if ($workflow?->isActive() && $current !== null && in_array($current->status, self::READY, true) && ! $current->available_at->isFuture()
                            && ($current->dispatched_at === null || $current->dispatched_at->lessThanOrEqualTo(now()->subSeconds(self::REDISPATCH_SECONDS)))) {
                            $this->dispatch($current);
                        }
                    }, 3);
                }
            });
    }

    private function recoverLease(AiTask $task): void
    {
        DB::transaction(function () use ($task) {
            $this->budget->lock();
            $workflow = $this->lockedWorkflow($task->business_id, $task->ai_workflow_id);
            $current = $workflow?->tasks()->lockForUpdate()->find($task->id);
            if ($workflow === null || $current === null || $current->status !== 'running' || $current->lease_until === null || $current->lease_until->isFuture()) {
                return;
            }
            $safeToRetry = $workflow->provider === 'mock' || $current->role_code === WorkflowRole::Data;
            if ($safeToRetry) {
                $this->budget->interrupt($current);
            } else {
                $this->budget->abandon($current);
            }
            if ($workflow->isActive()) {
                $this->failTask($workflow, $current, 'worker_interrupted', $safeToRetry);
            } else {
                $current->update(['status' => 'cancelled', 'lease_token' => null, 'lease_until' => null]);
            }
        }, 3);
    }
}

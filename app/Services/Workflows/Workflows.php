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

    private const TRANSIENT = ['rate_limited', 'provider_unavailable', 'timeout', 'processing_error'];

    private const RESUMABLE = [...self::TRANSIENT, 'invalid_json', 'invalid_output', 'invalid_evidence', 'incomplete_output', 'truncated_output'];

    private const MAX_AUTOMATIC_RETRY_DELAY = 300;

    private const MAX_TRACKED_COOLDOWN = 604800;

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
        ?AiWorkflow $restartOf = null,
        ?string $restartKey = null,
        ?string $restartConfirmation = null,
    ): AiWorkflow {
        return DB::transaction(function () use ($business, $owner, $mode, $diagnostic, $source, $inputImportId, $period, $from, $to, $restartOf, $restartKey, $restartConfirmation) {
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
                if ($restartOf !== null || ! $active->canExecute() || $active->purpose !== $purpose || $active->source_system !== $source || $active->input_import_id !== $inputImportId || ($mode !== null && $active->provider !== $mode) || ! $sameScope) {
                    throw ValidationException::withMessages(['workflow' => 'Another analysis or diagnostic is already in progress for this business.']);
                }

                return $active;
            }

            if (AiTask::query()->where('business_id', $business->id)->where('status', 'running')->exists()
                || DB::table('api_usage_logs')->where('business_id', $business->id)->where('status', 'reserved')->exists()) {
                throw ValidationException::withMessages(['workflow' => 'Previous execution is still settling. Wait for its outstanding work to finish.']);
            }

            if ($scope !== null && ! $this->scope->hasData($business, $scope, $source)) {
                throw ValidationException::withMessages(['period' => 'No committed sales exist in the selected analysis period.']);
            }

            $cutoffs = $diagnostic ? [] : $this->forecasts->suggestedCutoffs($business, $this->analytics->sources($business));
            $cutoff = $cutoffs[$source ?? ''] ?? $this->forecasts->latestClosedWeek($business);
            $pin = $this->configuration->pin($business, $mode, $diagnostic);
            if ($restartOf !== null && ! hash_equals($this->restartDigest($business, $restartOf, $scope, $pin), (string) $restartConfirmation)) {
                throw ValidationException::withMessages(['restart' => 'The configuration changed. Refresh and confirm the current settings.']);
            }
            $version = $this->workflowVersion($pin['provider']);
            $fingerprintInput = [
                $business->data_revision, $business->currency_code, $business->timezone,
                $cutoff, $version, $pin['provider'], $pin['model'],
            ];
            $calculationVersion = $diagnostic ? null : SalesAnalytics::VERSION;
            if ($calculationVersion !== null) {
                $fingerprintInput[] = WorkflowPlan::VERSION;
                $fingerprintInput[] = $calculationVersion;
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
            $completed = $calculationVersion === null || $restartOf !== null ? null : $business->workflows()
                ->where('fingerprint', $fingerprint)->where('status', 'completed')
                ->withEvidenceCalculation($calculationVersion)->latest('id')->first();
            if ($completed !== null) {
                return $completed;
            }

            $workflow = $business->workflows()->create([
                'requested_by' => $owner->id, 'data_revision' => $business->data_revision,
                'calculation_version' => $calculationVersion,
                'plan_version' => $diagnostic ? null : WorkflowPlan::VERSION,
                'restarted_from_id' => $restartOf?->id, 'restart_key' => $restartKey,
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
            if ($locked->canExecute()) {
                $locked->update(['cancel_requested_at' => now(), 'status' => 'cancelling']);
                $locked->tasks()->whereIn('status', self::READY)->update(['status' => 'cancelled']);
                $this->event($locked, 'cancellation_requested');
                $this->auditLifecycle($business, $locked, $owner, 'workflow.cancellation_requested');
                $this->finishCancellation($locked);
            }
        }, 3);
    }

    private function requireOwner(Business $business, User $owner): void
    {
        $role = $business->roleFor($owner);
        abort_if($role === null, 404);
        abort_unless($role === BusinessRole::Owner, 403);
    }

    private function auditLifecycle(Business $business, AiWorkflow $workflow, User $owner, string $action): void
    {
        $business->auditLogs()->create(['actor_user_id' => $owner->id, 'action' => $action, 'occurred_at' => now(),
            'safe_metadata' => ['workflow_id' => $workflow->id, 'restarted_from_id' => $workflow->restarted_from_id]]);
    }

    private function workflowVersion(string $provider): string
    {
        return match ($provider) {
            'mock' => self::VERSION,
            'gemini' => 'gemini-workflow-v1',
            default => 'openai-workflow-v1',
        };
    }

    private function hasOutstandingExecution(AiWorkflow $workflow): bool
    {
        return $workflow->tasks()->where('status', 'running')->exists()
            || DB::table('api_usage_logs')->where('business_id', $workflow->business_id)->where('ai_workflow_id', $workflow->id)->where('status', 'reserved')->exists();
    }

    private function finishCancellation(AiWorkflow $workflow): void
    {
        if ($workflow->status === 'cancelling' && ! $this->hasOutstandingExecution($workflow)) {
            $this->terminate($workflow, 'cancelled');
        }
    }

    public function historyActions(Business $business, AiWorkflow $workflow, bool $canRun): array
    {
        $eligible = $canRun && in_array($workflow->status, ['failed', 'cancelled'], true);
        $settling = $this->hasOutstandingExecution($workflow);
        $available = $eligible && ! $settling && $workflow->archived_at === null;
        $deleteReason = $this->deleteBlock($business, $workflow, $canRun);

        return [
            'archive_url' => $available ? route('businesses.workflows.archive', [$business, $workflow]) : null,
            'restore_url' => $eligible && $workflow->archived_at !== null ? route('businesses.workflows.restore', [$business, $workflow]) : null,
            'archive_reason' => $eligible && $settling ? 'Wait until all executing tasks and usage reservations have settled.' : null,
            'can_delete' => $deleteReason === null,
            'delete_url' => $deleteReason === null ? route('businesses.workflows.destroy', [$business, $workflow]) : null,
            'delete_reason' => $deleteReason,
            'restart' => $available && $workflow->purpose === 'analysis' ? $this->restartConfiguration($business, $workflow) : null,
        ];
    }

    /** @return array{cancel_url: string|null, archive_url: string|null, restore_url: string|null, delete_url: string|null, delete_reason: string|null, report_url: string|null} */
    public function rowActions(Business $business, AiWorkflow $workflow, bool $canRun, bool $office = false, ?int $reportId = null): array
    {
        $params = $office ? ['business' => $business, 'workflow' => $workflow, 'office' => 1] : [$business, $workflow];
        $eligible = $canRun && in_array($workflow->status, ['failed', 'cancelled'], true);
        $settling = $eligible && $this->hasOutstandingExecution($workflow);
        $canArchive = $eligible && ! $settling && $workflow->archived_at === null;
        $canRestore = $eligible && ! $settling && $workflow->archived_at !== null;
        $deleteReason = $canRun ? $this->deleteBlock($business, $workflow, true) : null;

        return [
            'cancel_url' => $canRun && $workflow->canExecute() ? route('businesses.workflows.cancel', $params) : null,
            'archive_url' => $canArchive ? route('businesses.workflows.archive', $params) : null,
            'restore_url' => $canRestore ? route('businesses.workflows.restore', $params) : null,
            'delete_url' => $canRun && $deleteReason === null ? route('businesses.workflows.destroy', $params) : null,
            'delete_reason' => $canRun ? $deleteReason : null,
            'report_url' => $reportId === null ? null : route('businesses.reports.show', [$business, $reportId]),
        ];
    }

    public function deleteBlock(Business $business, AiWorkflow $workflow, bool $canRun): ?string
    {
        if (! $canRun) {
            return 'Only business owners can delete analysis runs.';
        }
        if ($workflow->isActive()) {
            return 'Active or cancelling analyses cannot be deleted. Cancel the run and wait for running tasks to settle first.';
        }
        if ($workflow->status === 'completed'
            || StrategicPlan::query()->where('business_id', $business->id)->where('ai_workflow_id', $workflow->id)->exists()) {
            return 'Completed analyses with strategic plans cannot be deleted.';
        }
        if (! in_array($workflow->status, ['failed', 'cancelled'], true)) {
            return 'Only settled failed or cancelled analyses can be permanently deleted.';
        }
        if ($this->hasOutstandingExecution($workflow)) {
            return 'Waiting for executing tasks and provider usage reservations to settle before this run can be deleted.';
        }
        if ($workflow->provider !== 'mock' && empty($workflow->provider_settings['free_tier'])
            && DB::table('api_usage_logs')->where('business_id', $business->id)->where('ai_workflow_id', $workflow->id)->where('status', 'unknown')->exists()) {
            return 'This run has unconfirmed paid provider usage awaiting billing reconciliation. Archive it instead of deleting.';
        }

        return null;
    }

    public function delete(Business $business, AiWorkflow $workflow, User $owner): void
    {
        DB::transaction(function () use ($business, $workflow, $owner) {
            $business = Business::query()->lockForUpdate()->findOrFail($business->id);
            $this->budget->lock();
            $this->requireOwner($business, $owner);
            $locked = $business->workflows()->lockForUpdate()->findOrFail($workflow->id);
            $reason = $this->deleteBlock($business, $locked, true);
            if ($reason !== null) {
                throw ValidationException::withMessages(['delete' => $reason]);
            }

            $usage = $this->budget->totals($locked, includeTokens: true);
            $metadata = [
                'workflow_id' => $locked->id,
                'status' => $locked->status,
                'was_archived' => $locked->archived_at !== null,
                'provider' => $locked->provider,
                'model' => $locked->model,
                'purpose' => $locked->purpose,
                'data_revision' => $locked->data_revision,
                'source_system' => $locked->source_system,
                'failure_code' => $locked->failure_code,
                'restarted_from_id' => $locked->restarted_from_id,
                'attempts' => $usage['attempts'],
                'estimated_microusd' => $usage['estimated_microusd'],
                'simulated_microusd' => $usage['simulated_microusd'],
                'input_tokens' => $usage['input_tokens'] ?? 0,
                'output_tokens' => $usage['output_tokens'] ?? 0,
            ];

            // Preserve tenant + platform usage accounting before removing restrictive workflow rows.
            $this->budget->preserveWorkflowUsage($locked);

            DB::table('api_usage_logs')->where('business_id', $business->id)->where('ai_workflow_id', $locked->id)->delete();
            DB::table('ai_workflow_events')->where('business_id', $business->id)->where('ai_workflow_id', $locked->id)->delete();
            DB::table('ai_tasks')->where('business_id', $business->id)->where('ai_workflow_id', $locked->id)->delete();
            DB::table('ai_workflows')->where('business_id', $business->id)->where('id', $locked->id)->delete();

            $business->auditLogs()->create([
                'actor_user_id' => $owner->id,
                'action' => 'workflow.deleted',
                'occurred_at' => now(),
                'safe_metadata' => $metadata,
            ]);
        }, 3);
    }

    public function archive(Business $business, AiWorkflow $workflow, User $owner, bool $restore = false): void
    {
        DB::transaction(function () use ($business, $workflow, $owner, $restore) {
            $business = Business::query()->lockForUpdate()->findOrFail($business->id);
            $this->requireOwner($business, $owner);
            $locked = $business->workflows()->lockForUpdate()->findOrFail($workflow->id);
            if (! in_array($locked->status, ['failed', 'cancelled'], true) || $this->hasOutstandingExecution($locked)) {
                throw ValidationException::withMessages(['archive' => 'Only settled failed or cancelled analyses can be archived or restored.']);
            }
            if ($restore === ($locked->archived_at !== null)) {
                $locked->update(['archived_at' => $restore ? null : now()]);
                $this->event($locked, $restore ? 'workflow_restored' : 'workflow_archived');
                $this->auditLifecycle($business, $locked, $owner, $restore ? 'workflow.restored' : 'workflow.archived');
            }
        }, 3);
    }

    private function restartConfiguration(Business $business, AiWorkflow $workflow): array
    {
        if ($business->workflows()->whereIn('status', AiWorkflow::ACTIVE)->exists()
            || AiTask::query()->where('business_id', $business->id)->where('status', 'running')->exists()
            || DB::table('api_usage_logs')->where('business_id', $business->id)->where('status', 'reserved')->exists()) {
            return ['reason' => 'Another analysis is executing or settling. Wait for it to finish before restarting.'];
        }
        if ($workflow->provider !== 'mock' && ($workflow->tasks()->whereIn('status', ['failed', 'cancelled'])->where('available_at', '>', now())->exists()
            || DB::table('api_usage_logs')->where('ai_workflow_id', $workflow->id)->where('retry_after_seconds', '>', self::MAX_TRACKED_COOLDOWN)->exists())) {
            return ['reason' => 'The provider requested a cooldown. Wait or review provider availability before starting another analysis.'];
        }
        if ($workflow->provider !== 'mock' && empty($workflow->provider_settings['free_tier'])
            && DB::table('api_usage_logs')->where('ai_workflow_id', $workflow->id)->where('status', 'unknown')->exists()) {
            return ['reason' => 'The previous paid attempt has unconfirmed usage. Review provider billing before starting a new analysis.'];
        }
        try {
            if ($workflow->input_import_id !== null) {
                $import = $business->imports()->findOrFail($workflow->input_import_id);
                if ($import->superseded_revision !== null || $import->status !== ImportStatus::Committed) {
                    return ['reason' => 'The original import was replaced or is unavailable. Select the current sales source in a new analysis.'];
                }
            }
            $pin = $this->configuration->pin($business, $workflow->provider, false);
            if (! $this->analytics->hasCommittedData($business, $workflow->source_system)) {
                return ['reason' => 'The original sales source is unavailable. Select a source in a new analysis.'];
            }
            $period = $workflow->analysis_preset ?? 'auto';
            $scope = $workflow->input_import_id === null ? $this->scope->resolve($business, $period, $workflow->analysis_from, $workflow->analysis_to, $workflow->source_system) : null;
            if ($scope !== null && ! $this->scope->hasData($business, $scope, $workflow->source_system)) {
                return ['reason' => 'No committed sales exist in the original analysis period. Select a new period.'];
            }
        } catch (ValidationException) {
            return ['reason' => 'The original provider or analysis configuration is unavailable. Review the current settings and start a new analysis.'];
        }
        $configuration = [
            'revision' => $business->data_revision, 'source' => $workflow->source_system,
            'period' => $scope['label'] ?? 'Pinned import coverage', 'from' => $scope['from'] ?? null, 'to' => $scope['to'] ?? null,
            'provider' => $pin['provider'], 'model' => $pin['model'], 'calculation_version' => SalesAnalytics::VERSION,
            'billing' => $pin['provider'] === 'mock' ? 'Mock usage only' : (! empty($pin['provider_settings']['free_tier']) ? 'Free tier' : 'Paid usage within approved budget'),
        ];
        $changes = [];
        if ($business->data_revision !== $workflow->data_revision) {
            $changes[] = 'Dataset revision changed from '.$workflow->data_revision.' to '.$business->data_revision.'.';
        }
        if ($pin['model'] !== $workflow->model) {
            $changes[] = 'Model changed from '.$workflow->model.' to '.$pin['model'].'.';
        }
        if ($scope !== null && ($scope['from'] !== $workflow->analysis_from || $scope['to'] !== $workflow->analysis_to)) {
            $changes[] = 'The resolved reporting dates changed.';
        }
        if ($pin != $workflow->only(array_keys($pin))) {
            $changes[] = 'Provider settings or credential changed. The currently configured credential and budget will be used.';
        }
        if ($workflow->calculation_version !== SalesAnalytics::VERSION || $workflow->plan_version !== WorkflowPlan::VERSION) {
            $changes[] = 'The calculation or report compatibility version differs or was not recorded.';
        }

        return ['reason' => null, 'configuration' => $configuration, 'changes' => $changes,
            'confirmation' => $this->restartDigest($business, $workflow, $scope, $pin),
            'key' => (string) Str::uuid(),
            'url' => route('businesses.workflows.restart', [$business, $workflow])];
    }

    private function restartDigest(Business $business, AiWorkflow $workflow, ?array $scope, array $pin): string
    {
        return hash('sha256', json_encode([$workflow->id, $business->data_revision, $workflow->source_system, $workflow->input_import_id,
            $scope, $pin, $business->currency_code, $business->timezone, SalesAnalytics::VERSION, WorkflowPlan::VERSION], JSON_THROW_ON_ERROR));
    }

    public function restart(Business $business, AiWorkflow $workflow, User $owner, string $confirmation, string $key): AiWorkflow
    {
        return DB::transaction(function () use ($business, $workflow, $owner, $confirmation, $key) {
            $business = Business::query()->lockForUpdate()->findOrFail($business->id);
            $this->requireOwner($business, $owner);
            $locked = $business->workflows()->lockForUpdate()->findOrFail($workflow->id);
            $existing = $business->workflows()->where('restart_key', $key)->first();
            if ($existing !== null && $existing->restarted_from_id === $locked->id) {
                return $existing;
            }
            if ($existing !== null || $locked->purpose !== 'analysis' || $locked->archived_at !== null
                || ! in_array($locked->status, ['failed', 'cancelled'], true) || $this->hasOutstandingExecution($locked)) {
                throw ValidationException::withMessages(['restart' => 'This analysis cannot be restarted while archived or execution is unresolved.']);
            }
            $preview = $this->restartConfiguration($business, $locked);
            if ($preview['reason'] !== null || ! hash_equals($preview['confirmation'], $confirmation)) {
                throw ValidationException::withMessages(['restart' => $preview['reason'] ?? 'The configuration changed. Refresh and review the new configuration before restarting.']);
            }

            $fresh = $this->start($business, $owner, $locked->provider, source: $locked->source_system, inputImportId: $locked->input_import_id,
                period: $locked->analysis_preset, from: $locked->analysis_from, to: $locked->analysis_to, restartOf: $locked, restartKey: $key, restartConfirmation: $confirmation);
            $this->auditLifecycle($business, $fresh, $owner, 'workflow.restarted');

            return $fresh;
        }, 3);
    }

    public function resume(Business $business, AiWorkflow $workflow, User $owner): void
    {
        DB::transaction(function () use ($business, $workflow, $owner) {
            $lockedBusiness = Business::query()->lockForUpdate()->findOrFail($business->id);
            $this->requireOwner($lockedBusiness, $owner);
            $locked = $lockedBusiness->workflows()->lockForUpdate()->findOrFail($workflow->id);
            $task = $this->recoveryTask($locked);
            if (($reason = $this->resumeBlock($lockedBusiness, $locked, $task)) !== null) {
                throw ValidationException::withMessages(['resume' => $reason]);
            }
            $cancelled = $locked->status === 'cancelled';
            $locked->update(['status' => 'queued', 'failure_code' => null, 'finished_at' => null, 'finished_at_ms' => null,
                'resumed_at' => now(), 'execution_generation' => $locked->execution_generation + 1, 'cancel_requested_at' => null]);
            $this->event($locked, 'workflow_resumed', $task);
            $this->auditLifecycle($lockedBusiness, $locked, $owner, 'workflow.resumed');
            $tasks = $locked->tasks()->where('revision_number', $task->revision_number)->where(function ($query) use ($task, $cancelled) {
                $query->whereKey($task->id)->orWhere(fn ($peer) => $peer->where('status', 'cancelled')->when(! $cancelled, fn ($q) => $q->where('attempts', 0)));
            })->lockForUpdate()->get();
            foreach ($tasks as $ready) {
                $ready->update(['status' => 'queued', 'available_at' => now(), 'failure_code' => null]);
                $this->dispatch($ready);
            }
        }, 3);
    }

    public function recoveryDetails(Business $business, AiWorkflow $workflow, bool $canRun): ?array
    {
        if (! in_array($workflow->status, ['failed', 'cancelled'], true)) {
            return null;
        }
        $task = $this->recoveryTask($workflow);
        $reason = $canRun ? $this->resumeBlock($business, $workflow, $task) : 'Only a business owner can resume an analysis.';

        return ['reason' => $reason, 'stage' => $task?->role_code->label(),
            'url' => $reason === null ? route('businesses.workflows.resume', [$business, $workflow]) : null];
    }

    private function recoveryTask(AiWorkflow $workflow): ?AiTask
    {
        return $workflow->status === 'cancelled'
            ? $workflow->tasks()->where('status', 'cancelled')->orderBy('revision_number')->orderBy('id')->first()
            : $this->failedTask($workflow);
    }

    public function failureDetails(Business $business, AiWorkflow $workflow, bool $canRun): ?array
    {
        if ($workflow->status !== 'failed') {
            return null;
        }
        $task = $this->failedTask($workflow);
        $attempt = $task === null ? null : DB::table('api_usage_logs')->where('business_id', $business->id)
            ->where('ai_workflow_id', $workflow->id)->where('ai_task_id', $task->id)->latest('attempt_no')->first(['http_status', 'finish_reason']);
        $reason = $canRun ? $this->resumeBlock($business, $workflow, $task) : 'Only a business owner can resume an analysis.';

        return [
            'agent' => match ($task?->role_code) {
                WorkflowRole::Data => 'Mira', WorkflowRole::Sales => 'Jon', WorkflowRole::Marketing => 'Lina',
                WorkflowRole::Review => 'Amara', WorkflowRole::Strategy => 'Dev', default => null,
            },
            'stage' => $task?->role_code->label(),
            'attempts' => $task?->attempts,
            'review_round' => $task?->revision_number,
            'http_status' => $attempt?->http_status,
            'finish_reason' => $attempt?->finish_reason,
            'resume_reason' => $reason,
            'resume_url' => $reason === null ? route('businesses.workflows.resume', [$business, $workflow]) : null,
        ];
    }

    private function failedTask(AiWorkflow $workflow): ?AiTask
    {
        return $workflow->tasks()->where('status', 'failed')->where('failure_code', $workflow->failure_code)->latest('id')->first();
    }

    private function resumeBlock(Business $business, AiWorkflow $workflow, ?AiTask $task): ?string
    {
        $cancelled = $workflow->status === 'cancelled';
        if ($workflow->archived_at !== null) {
            return 'Restore this analysis from the archive first.';
        }
        if ($workflow->purpose !== 'analysis' || ! in_array($workflow->status, ['failed', 'cancelled'], true) || $task === null
            || (! $cancelled && ! in_array($task->failure_code, self::RESUMABLE, true))) {
            return 'This failure cannot be resumed. Follow the next action before starting a new analysis.';
        }
        if ($cancelled && ($workflow->cancel_requested_at === null || $workflow->plan_version === null)) {
            return 'This older cancellation lacks execution compatibility metadata. Restart it to create a new analysis.';
        }
        if ($workflow->resumed_at !== null) {
            return 'This run has used its manual resume attempt. Start a new analysis when ready.';
        }
        if (! $this->budget->hasAttemptCapacity($workflow)) {
            return 'This run reached its provider attempt limit. Review the failure before starting another analysis.';
        }
        if ($business->data_revision !== $workflow->data_revision || $workflow->calculation_version !== SalesAnalytics::VERSION) {
            return 'The dataset or calculation version changed. Start a new analysis using the current data.';
        }
        if ($workflow->currency_code !== $business->currency_code || $workflow->business_timezone !== $business->timezone) {
            return 'The business currency or timezone changed. Restart to use the current business configuration.';
        }
        if ($workflow->workflow_version !== $this->workflowVersion($workflow->provider) || ($workflow->plan_version !== null && $workflow->plan_version !== WorkflowPlan::VERSION)) {
            return 'The workflow or report schema version changed. Restart using the current compatible version.';
        }
        if ($task->role_code !== WorkflowRole::Data && ! $this->hasCurrentEvidence($workflow)) {
            return 'The saved analytics or forecast calculation version is unavailable or outdated. Start a new analysis.';
        }
        if ($workflow->tasks()->where('status', 'completed')->whereNull('output')->exists()
            || ($task->role_code !== WorkflowRole::Data && ! $this->resumeEvidenceCompatible($workflow))) {
            return 'The saved completed stages or analytical snapshots are unavailable or incompatible. Start a new analysis.';
        }
        if ($workflow->provider === 'gemini' && $workflow->ai_credential_id === null && empty($workflow->provider_settings['credential_fingerprint'])) {
            return 'This older run did not record which environment credential it used. Start a new analysis with the configured Gemini credential.';
        }
        try {
            if ($workflow->provider !== 'mock' && $this->configuration->enabledProvider($workflow) === null) {
                throw ValidationException::withMessages(['resume' => 'Provider unavailable.']);
            }
            $provider = $this->configuration->pin($business, $workflow->provider, false);
        } catch (ValidationException) {
            return 'The original provider is unavailable or its configuration changed. Review the AI settings and start a new analysis.';
        }
        if ($provider != $workflow->only(array_keys($provider))) {
            return 'The provider configuration or credential differs from what this run saved. Start a new analysis.';
        }
        $cooldown = $workflow->tasks()->whereIn('status', ['failed', 'cancelled'])->where('available_at', '>', now())->max('available_at');
        if ($cooldown !== null) {
            return 'The provider asked BIZMIND to wait until '.$cooldown.' UTC. Reopen this run after that time.';
        }
        if (DB::table('api_usage_logs')->where('ai_workflow_id', $workflow->id)
            ->where('retry_after_seconds', '>', self::MAX_TRACKED_COOLDOWN)->exists()) {
            return 'The provider requested an extended cooldown. Check provider availability before starting a new analysis.';
        }
        if ($business->workflows()->whereIn('status', AiWorkflow::ACTIVE)->exists()
            || AiTask::query()->where('business_id', $business->id)->where('status', 'running')->exists()
            || DB::table('api_usage_logs')->where('business_id', $business->id)->where('status', 'reserved')->exists()
            || $this->hasOutstandingExecution($workflow)
            || (! $cancelled && $workflow->tasks()->where('status', 'cancelled')->where('attempts', '>', 0)->exists())
            || $business->reports()->where('ai_workflow_id', $workflow->id)->exists()) {
            return 'Wait for any active work to finish. Start a new analysis if this stage cannot be safely resumed.';
        }
        if ($workflow->provider !== 'mock' && empty($workflow->provider_settings['free_tier'])
            && DB::table('api_usage_logs')->where('ai_workflow_id', $workflow->id)->where('status', 'unknown')->exists()) {
            return 'The previous paid attempt has unconfirmed usage. Review provider usage before starting another analysis.';
        }

        return null;
    }

    private function hasCurrentEvidence(AiWorkflow $workflow): bool
    {
        return AiWorkflow::query()->whereKey($workflow->id)->withEvidenceCalculation(SalesAnalytics::VERSION)->exists();
    }

    private function resumeEvidenceCompatible(AiWorkflow $workflow): bool
    {
        $analytics = $workflow->analyticsResult;
        $forecastAnalytics = $workflow->forecast?->analyticsResult;
        if ($analytics === null || $forecastAnalytics === null || $workflow->evidence === null) {
            return false;
        }
        foreach ([$analytics, $forecastAnalytics] as $snapshot) {
            if ($snapshot->business_id !== $workflow->business_id || $snapshot->data_revision !== $workflow->data_revision
                || $snapshot->currency_code !== $workflow->currency_code || $snapshot->business_timezone !== $workflow->business_timezone) {
                return false;
            }
        }

        return $analytics->source_system === $workflow->source_system
            && ($workflow->analysis_from === null || $analytics->date_from === $workflow->analysis_from)
            && ($workflow->analysis_to === null || $analytics->date_to === $workflow->analysis_to);
    }

    private function hasUncertainPaidUsage(AiWorkflow $workflow, AiTask $task): bool
    {
        return $workflow->provider !== 'mock' && empty($workflow->provider_settings['free_tier'])
            && DB::table('api_usage_logs')->where('ai_workflow_id', $workflow->id)->where('ai_task_id', $task->id)->where('status', 'unknown')->exists();
    }

    public function run(int $businessId, int $workflowId, int $taskId, ?int $generation = null, ?int $expectedAttempt = null): void
    {
        $claim = $this->claim($businessId, $workflowId, $taskId, $generation, $expectedAttempt);
        if ($claim === null) {
            return;
        }
        [$workflow, $task] = $claim;
        $usage = null;
        $providerInvoked = false;
        $data = [];
        $failure = null;

        try {
            if ($task->role_code === WorkflowRole::Data) {
                $data = $this->evidence->prepare($workflow);
            } else {
                $request = $workflow->purpose === 'diagnostic'
                    ? new WorkflowRequest($workflow->workflow_version, $workflow->model, WorkflowRole::Strategy, 0, [], [])
                    : $this->output->request($workflow, $task);
                if (! $this->maySendProviderRequest($workflow, $task)) {
                    return;
                }
                $providerInvoked = true;
                $usage = $this->provider->run($workflow, $task, $request);
                $failure = $this->providerFailure($workflow, $usage);
                if ($failure === null && $usage->output !== null) {
                    $data = $this->output->validate($request, $usage->output);
                }
            }
        } catch (ValidationException $exception) {
            $failure = isset($exception->errors()['evidence']) ? 'invalid_evidence' : 'invalid_output';
        } catch (Throwable) {
            $failure = $task->role_code === WorkflowRole::Data ? 'processing_error' : 'usage_unknown';
        }

        DB::transaction(function () use ($businessId, $workflowId, $task, $data, $usage, $failure, $providerInvoked) {
            $this->budget->lock();
            $workflow = $this->lockedWorkflow($businessId, $workflowId);
            $current = $workflow?->tasks()->lockForUpdate()->find($task->id);
            if ($workflow === null || $current === null || $current->status !== 'running' || $current->lease_token !== $task->lease_token) {
                if ($workflow !== null && $current !== null && $usage !== null) {
                    $this->budget->settle($workflow, $task, $usage, $failure, late: true);
                }

                return;
            }
            if ($task->role_code !== WorkflowRole::Data) {
                if ($providerInvoked) {
                    $this->budget->settle($workflow, $current, $usage ?? new WorkflowProviderResult(null, null, null), $failure);
                } else {
                    $this->budget->interrupt($current);
                }
            }
            if (! $workflow->canExecute()) {
                $current->update(['status' => 'cancelled', 'lease_token' => null, 'lease_until' => null,
                    'failure_code' => $failure,
                    'available_at' => $usage?->retryAfter !== null && $usage->retryAfter <= self::MAX_TRACKED_COOLDOWN
                        ? now()->addSeconds($usage->retryAfter) : $current->available_at]);
                $this->event($workflow, 'task_cancelled', $current);
                $this->finishCancellation($workflow);
            } elseif ($current->lease_until === null || ! $current->lease_until->isFuture()) {
                $this->failTask($workflow, $current, 'worker_interrupted', $workflow->provider === 'mock');
            } elseif ($failure !== null) {
                $this->failTask($workflow, $current, $failure, in_array($failure, self::TRANSIENT, true), $usage?->retryAfter);
            } else {
                $this->completeTask($workflow, $current, $data);
            }
        }, 3);
    }

    private function maySendProviderRequest(AiWorkflow $claimed, AiTask $task): bool
    {
        return DB::transaction(function () use ($claimed, $task) {
            $this->budget->lock();
            $workflow = $this->lockedWorkflow($claimed->business_id, $claimed->id);
            $current = $workflow?->tasks()->lockForUpdate()->find($task->id);
            if ($workflow === null || $current === null || $current->status !== 'running' || $current->lease_token !== $task->lease_token) {
                return false;
            }
            if ($workflow->canExecute() && $current->lease_until?->isFuture()) {
                return true;
            }
            $this->budget->interrupt($current);
            if ($workflow->canExecute()) {
                $this->failTask($workflow, $current, 'worker_interrupted', true);

                return false;
            }
            $current->update(['status' => 'cancelled', 'lease_token' => null, 'lease_until' => null]);
            $this->event($workflow, 'task_cancelled', $current);
            $this->finishCancellation($workflow);

            return false;
        }, 3);
    }

    private function providerFailure(AiWorkflow $workflow, WorkflowProviderResult $result): ?string
    {
        if ($workflow->provider === 'mock' && ! $this->budget->withinReservation($workflow, $result)
            && ($result->inputTokens === null || $result->outputTokens === null)) {
            return 'usage_unknown';
        }
        if ($result->inputTokens !== null && $result->outputTokens !== null && ! $this->budget->withinReservation($workflow, $result)) {
            return 'usage_out_of_bounds';
        }
        if ($result->code !== null) {
            return in_array($result->code, [
                'rate_limited', 'provider_unavailable', 'timeout', 'provider_refused', 'provider_auth', 'provider_model', 'provider_quota',
                'input_limit', 'provider_disabled', 'provider_rejected', 'incomplete_output', 'truncated_output', 'invalid_output', 'invalid_json', 'usage_unknown',
            ], true) ? $result->code : 'provider_error';
        }

        if (! $this->budget->withinReservation($workflow, $result)) {
            return 'usage_unknown';
        }

        return $result->output === null ? 'invalid_output' : null;
    }

    /** @return array{AiWorkflow, AiTask}|null */
    private function claim(int $businessId, int $workflowId, int $taskId, ?int $generation, ?int $expectedAttempt): ?array
    {
        return DB::transaction(function () use ($businessId, $workflowId, $taskId, $generation, $expectedAttempt) {
            $this->budget->lock();
            $workflow = $this->lockedWorkflow($businessId, $workflowId);
            $task = $workflow?->tasks()->lockForUpdate()->find($taskId);
            if ($workflow === null || $task === null || ! $workflow->canExecute() || ! in_array($task->status, self::READY, true) || $task->available_at->isFuture()
                || ($generation !== null && $generation !== $workflow->execution_generation)
                || ($expectedAttempt !== null && $expectedAttempt !== $task->attempts + 1)) {
                return null;
            }

            if ($workflow->purpose === 'analysis' && (
                ($workflow->calculation_version !== null && $workflow->calculation_version !== SalesAnalytics::VERSION)
                || ($workflow->plan_version !== null && $workflow->plan_version !== WorkflowPlan::VERSION)
                || ($task->role_code !== WorkflowRole::Data && ! $this->hasCurrentEvidence($workflow))
            )) {
                $this->failTask($workflow, $task, 'calculation_version_mismatch', false);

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

    private function failTask(AiWorkflow $workflow, AiTask $task, string $code, bool $retry, ?int $retryAfter = null): void
    {
        $maxAttempts = $task->role_code === WorkflowRole::Data || $workflow->provider === 'mock'
            ? self::MAX_ATTEMPTS : 1 + ($workflow->provider_settings['retry_limit'] ?? 0);
        $delay = min(90, 5 * 2 ** min(4, max(0, $task->attempts - 1))) + random_int(0, 4);
        $retry = $retry && $task->attempts < $maxAttempts && ($retryAfter ?? 0) <= self::MAX_AUTOMATIC_RETRY_DELAY
            && ! $this->hasUncertainPaidUsage($workflow, $task);
        $task->update([
            'status' => $retry ? 'waiting' : 'failed', 'failure_code' => $code,
            'lease_token' => null, 'lease_until' => null,
            'available_at' => $retry || ($retryAfter !== null && $retryAfter <= self::MAX_TRACKED_COOLDOWN)
                ? now()->addSeconds(max($retryAfter ?? 0, $retry ? $delay : 0))
                : $task->available_at,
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
            'workflow_started', 'workflow_resumed', 'task_assigned', 'task_started', 'meeting_started',
            'task_completed', 'task_failed', 'revision_requested',
            'workflow_completed', 'workflow_failed', 'workflow_cancelled', 'cancellation_requested', 'task_cancelled', 'workflow_archived', 'workflow_restored',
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
        $generation = AiWorkflow::query()->whereKey($task->ai_workflow_id)->value('execution_generation');
        RunWorkflowTask::dispatch($task->business_id, $task->ai_workflow_id, $task->id, (int) $generation, $task->attempts + 1)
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
                        if ($workflow?->canExecute() && $current !== null && in_array($current->status, self::READY, true) && ! $current->available_at->isFuture()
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
            if ($workflow->canExecute()) {
                $this->failTask($workflow, $current, 'worker_interrupted', $safeToRetry);
            } else {
                $current->update(['status' => 'cancelled', 'lease_token' => null, 'lease_until' => null]);
                $this->event($workflow, 'task_cancelled', $current, 'worker_interrupted');
                $this->finishCancellation($workflow);
            }
        }, 3);
    }
}

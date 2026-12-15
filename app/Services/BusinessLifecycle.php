<?php

namespace App\Services;

use App\Models\AiTask;
use App\Models\AiWorkflow;
use App\Models\AuditLog;
use App\Models\Business;
use App\Models\User;
use App\Services\Workflows\WorkflowBudget;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class BusinessLifecycle
{
    // Keep the existing restrictive foreign keys. Remove tenant records in dependency order.
    private const TENANT_TABLES = [
        'api_usage_logs', 'ai_workflow_events', 'strategic_plans', 'ai_tasks', 'ai_workflows',
        'forecasts', 'analytics_results', 'sales_summaries', 'transaction_items', 'transactions', 'data_quality_reports',
        'sales_import_review_rows', 'data_imports', 'import_profiles', 'product_name_aliases', 'products', 'categories',
        'business_invitations', 'audit_logs', 'business_members',
    ];

    public function __construct(private WorkflowBudget $budget, private BusinessUploadPurge $uploads) {}

    public function archive(Business $business, User $actor): void
    {
        DB::transaction(function () use ($business, $actor) {
            $locked = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::forUser($actor)->authorize('archive', $locked);
            $this->requireIdle($locked);
            $this->audit($locked, $actor, 'business.archived');
            if (! $locked->delete()) {
                throw ValidationException::withMessages(['business' => 'The business could not be archived. Try again.']);
            }
        }, 3);
    }

    public function restore(Business $business, User $actor): void
    {
        DB::transaction(function () use ($business, $actor) {
            $locked = Business::withTrashed()->lockForUpdate()->findOrFail($business->id);
            Gate::forUser($actor)->authorize('restore', $locked);
            if ($locked->trashed()) {
                if (! $locked->restore()) {
                    throw ValidationException::withMessages(['business' => 'The business could not be restored. Try again.']);
                }
                $this->audit($locked, $actor, 'business.restored');
            }
        }, 3);
    }

    public function deletePermanently(Business $business, User $actor, string $confirmation): bool
    {
        $uploadsRemoved = false;
        try {
            DB::transaction(function () use ($business, $actor, $confirmation, &$uploadsRemoved) {
                $locked = Business::withTrashed()->lockForUpdate()->findOrFail($business->id);
                $this->budget->lock();
                Gate::forUser($actor)->authorize('forceDelete', $locked);
                if (! hash_equals($locked->name, $confirmation)) {
                    throw ValidationException::withMessages(['confirmation' => 'Enter the business name exactly as shown.']);
                }
                $this->requireIdle($locked);

                $businessId = $locked->id;
                $this->budget->preservePlatformUsage($businessId);
                foreach (self::TENANT_TABLES as $table) {
                    DB::table($table)->where('business_id', $businessId)->delete();
                }

                if (! $locked->forceDelete()) {
                    throw ValidationException::withMessages(['confirmation' => 'The business could not be deleted. Try again.']);
                }

                $this->audit(null, $actor, 'business.permanently_deleted');
                DB::table('business_upload_purges')->insert(['business_id' => $businessId]);
                DB::afterCommit(function () use ($businessId, &$uploadsRemoved) {
                    $uploadsRemoved = $this->uploads->purge($businessId);
                });
            }, 3);
        } catch (QueryException $exception) {
            report($exception);
            throw ValidationException::withMessages(['confirmation' => 'The business could not be deleted. Try again.']);
        }

        return $uploadsRemoved;
    }

    public function hasActiveAnalysis(Business $business, bool $lock = false): bool
    {
        $workflows = $business->workflows()->whereIn('status', AiWorkflow::ACTIVE);
        // A cancelled workflow can still have an in-flight task finalizing its usage.
        $tasks = AiTask::query()->where('business_id', $business->id)->where('status', 'running');

        return $lock
            ? $workflows->lockForUpdate()->first(['id']) !== null || $tasks->lockForUpdate()->first(['id']) !== null
            : $workflows->exists() || $tasks->exists();
    }

    private function requireIdle(Business $business): void
    {
        if ($this->hasActiveAnalysis($business, lock: true)) {
            throw ValidationException::withMessages(['analysis' => 'An AI analysis is still active. Wait for it to finish, or cancel it under Analysis workflows and wait for any running tasks to settle.']);
        }
    }

    private function audit(?Business $business, User $actor, string $action): void
    {
        $attributes = ['actor_user_id' => $actor->id, 'action' => $action, 'occurred_at' => now(), 'safe_metadata' => []];
        if ($business === null) {
            AuditLog::query()->create($attributes);
        } else {
            $business->auditLogs()->create($attributes);
        }
    }
}

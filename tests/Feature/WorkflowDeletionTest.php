<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Enums\ImportStatus;
use App\Enums\WorkflowRole;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Models\BusinessMember;
use App\Models\StrategicPlan;
use App\Models\User;
use App\Services\Workflows\WorkflowBudget;
use App\Services\Workflows\WorkflowPlan;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class WorkflowDeletionTest extends TestCase
{
    use RefreshDatabase;

    private function seedBusinessWithImport(): array
    {
        $owner = User::factory()->create();
        $member = BusinessMember::factory()->for($owner)->create(['role' => BusinessRole::Owner]);
        $business = $member->business;
        $business->forceFill(['data_revision' => 2])->save();

        $import = $business->imports()->create([
            'uploaded_by' => $owner->id,
            'original_name' => 'sales.csv',
            'private_storage_key' => 'imports/sales.csv',
            'file_hash' => hash('sha256', 'sales-csv'),
            'headers' => ['date', 'sku', 'qty', 'price'],
            'source_system' => 'pos',
            'currency_code' => $business->currency_code,
            'status' => ImportStatus::Committed,
            'committed_revision' => 2,
            'committed_at' => now()->subHour(),
        ]);

        $category = $business->categories()->create(['name' => 'Beverages', 'name_key' => 'beverages']);
        $product = $business->products()->create([
            'category_id' => $category->id,
            'sku' => 'SKU-01',
            'name' => 'Cold Brew',
        ]);

        return [$owner, $business, $import, $product];
    }

    private function createWorkflow(
        Business $business,
        User $owner,
        string $status,
        string $provider = 'mock',
        array $overrides = [],
    ): AiWorkflow {
        return $business->workflows()->create(array_merge([
            'requested_by' => $owner->id,
            'data_revision' => $business->data_revision,
            'calculation_version' => 4,
            'currency_code' => $business->currency_code,
            'business_timezone' => $business->timezone,
            'forecast_cutoff' => '2026-12-14',
            'fingerprint' => hash('sha256', 'fp-'.uniqid('', true)),
            'workflow_version' => $provider === 'mock' ? 'mock-workflow-v1' : 'gemini-workflow-v1',
            'plan_version' => WorkflowPlan::VERSION,
            'provider' => $provider,
            'model' => $provider === 'mock' ? 'mock-deterministic-v1' : 'gemini-2.5-flash',
            'budget_microusd' => 1_000_000,
            'status' => $status,
            'review_round' => 0,
            'purpose' => 'analysis',
            'source_system' => 'pos',
            'started_at_ms' => (int) round(microtime(true) * 1000) - 5000,
            'finished_at_ms' => in_array($status, ['completed', 'failed', 'cancelled'], true)
                ? (int) round(microtime(true) * 1000)
                : null,
            'finished_at' => in_array($status, ['completed', 'failed', 'cancelled'], true) ? now() : null,
        ], $overrides));
    }

    public function test_owner_can_permanently_delete_settled_cancelled_failed_and_archived_runs_while_preserving_data_and_accounting(): void
    {
        [$owner, $business, $import, $product] = $this->seedBusinessWithImport();

        // Keep an unrelated completed run with a published strategic plan
        $completed = $this->createWorkflow($business, $owner, 'completed');
        $plan = StrategicPlan::query()->create([
            'business_id' => $business->id,
            'ai_workflow_id' => $completed->id,
            'schema_version' => WorkflowPlan::VERSION,
            'content' => ['executive_summary' => 'Retained plan'],
        ]);

        // Settled cancelled run with usage logs, tasks, and events
        $cancelled = $this->createWorkflow($business, $owner, 'cancelled', 'mock', [
            'failure_code' => 'cancelled_by_owner',
            'cancel_requested_at' => now()->subMinutes(5),
        ]);
        $task = $cancelled->tasks()->create([
            'business_id' => $business->id,
            'role_code' => WorkflowRole::Sales,
            'revision_number' => 1,
            'status' => 'completed',
            'attempts' => 1,
            'available_at' => now(),
        ]);
        DB::table('api_usage_logs')->insert([
            'business_id' => $business->id,
            'ai_workflow_id' => $cancelled->id,
            'ai_task_id' => $task->id,
            'attempt_no' => 1,
            'provider' => 'mock',
            'model' => 'mock-deterministic-v1',
            'price_version' => 'mock-usd-v1',
            'status' => 'settled',
            'reserved_microusd' => 5000,
            'accounted_microusd' => 2500,
            'input_tokens' => 1400,
            'output_tokens' => 380,
            'created_at' => now(),
            'settled_at' => now(),
        ]);
        $cancelled->events()->create([
            'business_id' => $business->id,
            'ai_task_id' => $task->id,
            'sequence_no' => 1,
            'type' => 'workflow_cancelled',
            'status' => 'cancelled',
            'occurred_at_ms' => (int) round(microtime(true) * 1000),
        ]);

        // Archived failed run
        $archivedFailed = $this->createWorkflow($business, $owner, 'failed', 'mock', [
            'failure_code' => 'provider_unavailable',
            'archived_at' => now()->subHour(),
        ]);

        // Delete cancelled run
        $this->actingAs($owner)
            ->delete(route('businesses.workflows.destroy', [$business, $cancelled]), ['confirmed' => true])
            ->assertRedirect(route('businesses.workflows.index', $business));

        $this->assertDatabaseMissing('ai_workflows', ['id' => $cancelled->id]);
        $this->assertDatabaseMissing('ai_tasks', ['ai_workflow_id' => $cancelled->id]);
        $this->assertDatabaseMissing('ai_workflow_events', ['ai_workflow_id' => $cancelled->id]);
        $this->assertDatabaseMissing('api_usage_logs', ['ai_workflow_id' => $cancelled->id]);

        // Usage rollup preserved for both platform and business budget accounting
        $this->assertDatabaseHas('platform_usage_rollups', [
            'business_id' => $business->id,
            'ai_workflow_id' => $cancelled->id,
            'provider' => 'mock',
            'status' => 'settled',
            'attempts' => 1,
            'accounted_microusd' => 2500,
            'input_tokens' => 1400,
            'output_tokens' => 380,
        ]);

        // Verify tenant budget ledger STILL counts the deleted run's spend
        $budget = app(WorkflowBudget::class);
        $tenantTotal = (int) $budget->tenantUsage('mock', $business->id, now('UTC')->startOfMonth())->sum('accounted_microusd');
        $platformTotal = (int) $budget->platformUsage('mock', now('UTC')->startOfMonth())->sum('accounted_microusd');
        $this->assertSame(2500, $tenantTotal);
        $this->assertSame(2500, $platformTotal);

        // Durable audit log entry written
        $audit = $business->auditLogs()->where('action', 'workflow.deleted')->latest('id')->first();
        $this->assertNotNull($audit);
        $this->assertSame($cancelled->id, $audit->safe_metadata['workflow_id']);
        $this->assertSame('cancelled', $audit->safe_metadata['status']);
        $this->assertSame(1, $audit->safe_metadata['attempts']);
        $this->assertSame(1400, $audit->safe_metadata['input_tokens']);

        // Delete archived failed run -> redirects back to archived tab
        $this->actingAs($owner)
            ->delete(route('businesses.workflows.destroy', [$business, $archivedFailed]), ['confirmed' => true])
            ->assertRedirect(route('businesses.workflows.index', ['business' => $business, 'archived' => 1]));
        $this->assertDatabaseMissing('ai_workflows', ['id' => $archivedFailed->id]);

        // Repeated delete on already deleted run returns 404 safely
        $this->actingAs($owner)
            ->delete(route('businesses.workflows.destroy', [$business, $archivedFailed->id]), ['confirmed' => true])
            ->assertNotFound();

        // Business data, imports, catalog, revision, and unrelated completed strategic plan remain untouched
        $this->assertDatabaseHas('data_imports', ['id' => $import->id]);
        $this->assertDatabaseHas('products', ['id' => $product->id]);
        $this->assertDatabaseHas('ai_workflows', ['id' => $completed->id]);
        $this->assertDatabaseHas('strategic_plans', ['id' => $plan->id]);
        $this->assertSame(2, $business->fresh()->data_revision);

        // HQ Follow latest run never returns a deleted run
        $this->actingAs($owner)
            ->getJson(route('businesses.headquarters.current', $business))
            ->assertOk()
            ->assertJson(['workflow_id' => $completed->id]);
    }

    public function test_prohibits_deleting_active_cancelling_completed_unsettled_and_unconfirmed_paid_runs(): void
    {
        [$owner, $business] = $this->seedBusinessWithImport();

        // Active states + cancelling
        foreach (['queued', 'running', 'waiting', 'reviewing', 'cancelling'] as $activeStatus) {
            $run = $this->createWorkflow($business, $owner, $activeStatus);
            $this->actingAs($owner)
                ->delete(route('businesses.workflows.destroy', [$business, $run]), ['confirmed' => true])
                ->assertSessionHasErrors('delete');
            $this->assertDatabaseHas('ai_workflows', ['id' => $run->id]);
        }

        // Completed run with strategic plan
        $completed = $this->createWorkflow($business, $owner, 'completed');
        StrategicPlan::query()->create([
            'business_id' => $business->id,
            'ai_workflow_id' => $completed->id,
            'schema_version' => WorkflowPlan::VERSION,
            'content' => ['executive_summary' => 'Keep me'],
        ]);
        $this->actingAs($owner)
            ->delete(route('businesses.workflows.destroy', [$business, $completed]), ['confirmed' => true])
            ->assertSessionHasErrors('delete');
        $this->assertDatabaseHas('ai_workflows', ['id' => $completed->id]);

        // Failed run with still-running task (unsettled)
        $unsettledTaskRun = $this->createWorkflow($business, $owner, 'failed');
        $unsettledTaskRun->tasks()->create([
            'business_id' => $business->id,
            'role_code' => WorkflowRole::Sales,
            'revision_number' => 1,
            'status' => 'running',
            'attempts' => 1,
            'available_at' => now(),
        ]);
        $this->actingAs($owner)
            ->delete(route('businesses.workflows.destroy', [$business, $unsettledTaskRun]), ['confirmed' => true])
            ->assertSessionHasErrors('delete');
        $this->assertDatabaseHas('ai_workflows', ['id' => $unsettledTaskRun->id]);

        // Failed run with reserved api_usage_logs (unsettled)
        $reservedUsageRun = $this->createWorkflow($business, $owner, 'failed');
        $reservedTask = $reservedUsageRun->tasks()->create([
            'business_id' => $business->id,
            'role_code' => WorkflowRole::Sales,
            'revision_number' => 1,
            'status' => 'failed',
            'attempts' => 1,
            'available_at' => now(),
        ]);
        DB::table('api_usage_logs')->insert([
            'business_id' => $business->id,
            'ai_workflow_id' => $reservedUsageRun->id,
            'ai_task_id' => $reservedTask->id,
            'attempt_no' => 1,
            'provider' => 'mock',
            'model' => 'mock-deterministic-v1',
            'price_version' => 'mock-usd-v1',
            'status' => 'reserved',
            'reserved_microusd' => 1000,
            'accounted_microusd' => 1000,
            'created_at' => now(),
        ]);
        $this->actingAs($owner)
            ->delete(route('businesses.workflows.destroy', [$business, $reservedUsageRun]), ['confirmed' => true])
            ->assertSessionHasErrors('delete');
        $this->assertDatabaseHas('ai_workflows', ['id' => $reservedUsageRun->id]);

        // Paid live run with unconfirmed unknown usage (cannot delete, but CAN archive)
        $paidUnknownRun = $this->createWorkflow($business, $owner, 'failed', 'openai', [
            'model' => 'gpt-6-luna',
            'provider_settings' => ['free_tier' => false],
        ]);
        $unknownTask = $paidUnknownRun->tasks()->create([
            'business_id' => $business->id,
            'role_code' => WorkflowRole::Sales,
            'revision_number' => 1,
            'status' => 'failed',
            'attempts' => 1,
            'available_at' => now(),
        ]);
        DB::table('api_usage_logs')->insert([
            'business_id' => $business->id,
            'ai_workflow_id' => $paidUnknownRun->id,
            'ai_task_id' => $unknownTask->id,
            'attempt_no' => 1,
            'provider' => 'openai',
            'model' => 'gpt-6-luna',
            'price_version' => 'openai-v1',
            'status' => 'unknown',
            'reserved_microusd' => 5000,
            'accounted_microusd' => 5000,
            'created_at' => now(),
            'settled_at' => now(),
        ]);
        $this->actingAs($owner)
            ->delete(route('businesses.workflows.destroy', [$business, $paidUnknownRun]), ['confirmed' => true])
            ->assertSessionHasErrors('delete');
        $this->assertDatabaseHas('ai_workflows', ['id' => $paidUnknownRun->id]);

        // Archive still works for paid unknown run
        $this->actingAs($owner)
            ->post(route('businesses.workflows.archive', [$business, $paidUnknownRun]), ['confirmed' => true])
            ->assertRedirect();
        $this->assertNotNull($paidUnknownRun->fresh()->archived_at);
    }

    public function test_enforces_authorization_tenant_scoping_and_confirmation_on_delete(): void
    {
        [$owner, $business] = $this->seedBusinessWithImport();
        $cancelled = $this->createWorkflow($business, $owner, 'cancelled');

        // Missing confirmation
        $this->actingAs($owner)
            ->delete(route('businesses.workflows.destroy', [$business, $cancelled]))
            ->assertSessionHasErrors('confirmed');

        // Staff and viewer rejected with 403
        foreach ([BusinessRole::Staff, BusinessRole::Viewer] as $role) {
            $user = User::factory()->create();
            $business->members()->create(['user_id' => $user->id, 'role' => $role]);
            $this->actingAs($user)
                ->delete(route('businesses.workflows.destroy', [$business, $cancelled]), ['confirmed' => true])
                ->assertForbidden();
        }

        // Cross-business rejected with 404
        $otherMember = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);
        $this->actingAs($otherMember->user)
            ->delete(route('businesses.workflows.destroy', [$otherMember->business, $cancelled]), ['confirmed' => true])
            ->assertNotFound();

        $this->assertDatabaseHas('ai_workflows', ['id' => $cancelled->id]);
    }

    public function test_index_supports_search_status_filter_counts_and_contextual_row_actions(): void
    {
        [$owner, $business] = $this->seedBusinessWithImport();
        $completed = $this->createWorkflow($business, $owner, 'completed', 'mock');
        $failed = $this->createWorkflow($business, $owner, 'failed', 'gemini', ['model' => 'gemini-2.5-flash']);
        $archived = $this->createWorkflow($business, $owner, 'cancelled', 'mock', ['archived_at' => now()]);

        // Status filter + counts + row actions
        $this->actingAs($owner)
            ->get(route('businesses.workflows.index', ['business' => $business, 'status' => 'failed']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('counts.active', 2)
                ->where('counts.archived', 1)
                ->where('filters.status', 'failed')
                ->has('runs.data', 1)
                ->where('runs.data.0.id', $failed->id)
                ->where('runs.data.0.actions.delete_url', route('businesses.workflows.destroy', [$business, $failed]))
                ->where('runs.data.0.actions.archive_url', route('businesses.workflows.archive', [$business, $failed])));

        // Search by run ID
        $this->actingAs($owner)
            ->get(route('businesses.workflows.index', ['business' => $business, 'q' => '#'.$completed->id]))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->has('runs.data', 1)
                ->where('runs.data.0.id', $completed->id)
                ->where('runs.data.0.actions.delete_url', null));

        // Archived view shows restore & delete actions
        $this->actingAs($owner)
            ->get(route('businesses.workflows.index', ['business' => $business, 'archived' => 1]))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->has('runs.data', 1)
                ->where('runs.data.0.id', $archived->id)
                ->where('runs.data.0.actions.restore_url', route('businesses.workflows.restore', [$business, $archived]))
                ->where('runs.data.0.actions.delete_url', route('businesses.workflows.destroy', [$business, $archived])));
    }
}

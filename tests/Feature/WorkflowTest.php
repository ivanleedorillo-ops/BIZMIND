<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Enums\WorkflowRole;
use App\Jobs\RunWorkflowTask;
use App\Models\AiTask;
use App\Models\AiWorkflow;
use App\Models\AnalyticsResult;
use App\Models\Business;
use App\Models\User;
use App\Services\Analytics\SalesAnalytics;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\MockWorkflowProvider;
use App\Services\Workflows\WorkflowPlan;
use App\Services\Workflows\WorkflowProvider;
use App\Services\Workflows\WorkflowProviderResult;
use App\Services\Workflows\WorkflowRequest;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class WorkflowTest extends TestCase
{
    use RefreshDatabase;

    protected function beforeRefreshingDatabase(): void
    {
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-12 12:00:00', 'Asia/Singapore'));
        Queue::fake();
        Storage::fake('sales_imports');
    }

    public function test_workflow_pins_input_reuses_equivalent_work_and_publishes_one_plan(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner, 'synthetic-weekly-forecast.csv', 'weekly', ['2025-12-08', '2026-12-06']);
        $workflow = $this->start($business);
        $view = route('businesses.workflows.show', [$business, $workflow]);
        $this->post(route('businesses.workflows.store', $business))->assertRedirect($view);
        Queue::assertPushed(RunWorkflowTask::class, 1);
        $this->import($business, $owner, 'synthetic-retail.csv', 'retail');

        $this->drain($workflow);
        $workflow->refresh();
        $plan = $business->reports()->sole();
        $this->assertSame('completed', $workflow->status);
        $this->assertSame(1, $workflow->data_revision);
        $this->assertSame(1, $workflow->review_round);
        $this->assertSame('ready', $plan->content['evidence']['forecast']['status']);
        $this->assertSame(52, $plan->content['evidence']['forecast']['eligible_weeks']);
        $this->assertSame(7, $workflow->tasks()->count());
        $this->assertDatabaseCount('api_usage_logs', 6);
        $this->assertSame(6, DB::table('api_usage_logs')->where('status', 'settled')->count());
        $this->assertNotEmpty($plan->content['actions']);
        $this->assertSame('strategic-plan-v2', $plan->schema_version);
        $this->assertSame('Data checks come first', $plan->content['readiness']['title']);
        $actions = collect($plan->content['actions'])->keyBy('id');
        $first = $plan->content['actions'][0];
        $this->assertSame('review_cost_coverage', $first['id']);
        $this->assertSame('Owner or bookkeeper', $first['owner']);
        $this->assertContains('data.coverage', $first['evidence_ids']);
        $this->assertSame('After data checks', $actions['compare_product_visibility']['stage']);
        $this->assertStringContainsString('FORECAST-SAMPLE', $actions['compare_product_visibility']['steps'][0]);
        $this->assertStringContainsString('verified gross profit', $actions['compare_product_visibility']['decision']);
        $this->assertSame(1, $business->analyticsResults()->whereKey($workflow->analytics_result_id)->sole()->data_revision);

        $this->get(route('businesses.reports.show', [$business, $plan]))->assertInertia(fn (AssertableInertia $page) => $page
            ->component('businesses/workflows/report')->where('workflow.revision', 1)
            ->where('report.evidence.forecast.status', 'ready')
            ->where('report.readiness.title', 'Data checks come first')
            ->where('latestRevision', 2));
        $this->get($view)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workflow.status', 'completed')->where('usage.attempts', 6)->where('usage.billed_microusd', 0));

        $eventsUrl = route('businesses.workflows.events', [$business, $workflow]);
        $events = $this->getJson($eventsUrl)->assertOk()->json('events');
        $this->assertSame(range(1, count($events)), array_column($events, 'sequence'));
        $this->assertSame('workflow_completed', end($events)['type']);
        $this->getJson($eventsUrl.'?after=3')->assertOk()->assertJsonPath('events.0.sequence', 4)
            ->assertJsonPath('next_after', count($events));
        $this->getJson($eventsUrl.'?after='.count($events))->assertJsonCount(0, 'events');
        $this->getJson($eventsUrl.'?after=-1')->assertUnprocessable();
        $this->runTask($workflow, $workflow->tasks()->firstOrFail());
        $this->assertDatabaseCount('strategic_plans', 1);
        $this->assertSame(count($events), $workflow->events()->count());

        $next = $this->start($business);
        $this->drain($next);
        $this->post(route('businesses.workflows.store', $business))
            ->assertRedirect(route('businesses.workflows.show', [$business, $next]));
        $this->assertSame(2, $business->workflows()->count());
    }

    public function test_office_tracks_a_source_specific_run_and_its_pinned_results(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner, 'synthetic-weekly-forecast.csv', 'weekly', ['2025-12-08', '2026-12-06']);
        $this->import($business, $owner, 'synthetic-retail.csv', 'retail');
        $this->post(route('businesses.workflows.store', ['business' => $business, 'office' => 1]), ['source' => 'unknown'])
            ->assertSessionHasErrors('workflow');
        $import = $business->imports()->where('source_system', 'weekly')->sole();
        $start = $this->post(route('businesses.workflows.store', ['business' => $business, 'office' => 1]), ['input_import' => $import->id]);
        $workflow = $business->workflows()->sole();
        $runUrl = route('businesses.headquarters', ['business' => $business, 'panel' => 'runs', 'run' => $workflow->id]);
        $start->assertRedirect($runUrl);
        $this->get($runUrl)->assertInertia(fn (AssertableInertia $page) => $page
            ->component('businesses/workflows/headquarters')
            ->where('workspace.panel', 'runs')->where('workflow.status', 'queued')->where('workflow.source', 'weekly'));

        $this->drain($workflow);
        $this->assertSame($import->id, $workflow->refresh()->input_import_id);
        $this->getJson(route('businesses.workflows.events', ['business' => $business, 'workflow' => $workflow, 'hq' => 1]))
            ->assertJsonPath('hq.input_file.name', 'synthetic-weekly-forecast.csv')
            ->assertJsonPath('hq.input_file.rows', 52);
        $plan = $business->reports()->sole();
        $filters = ['panel' => 'plan', 'report' => $plan->id, 'run' => $workflow->id];
        $this->get(route('businesses.headquarters', ['business' => $business, ...$filters]))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('workspace.content.workflow.source', 'weekly')
                ->where('workspace.guide.hasSales', true)
                ->where('workspace.guide.canRun', true)
                ->where('workspace.content.context.sources.0.system', 'weekly')
                ->has('workspace.content.context.sources', 1)
                ->where('workspace.content.report.evidence.forecast.status', 'ready'));

        [$other] = $this->tenant();
        $this->post(route('businesses.workflows.store', ['business' => $other, 'office' => 1]), ['input_import' => $import->id])->assertNotFound();
        $this->get(route('businesses.headquarters', ['business' => $other, ...$filters]))->assertNotFound();
        $this->get(route('businesses.headquarters', ['business' => $other, 'panel' => 'plan', 'report' => $plan->id]))->assertNotFound();
    }

    public function test_a_current_fingerprint_cannot_reuse_a_report_with_old_calculations(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner, 'synthetic-weekly-forecast.csv', 'weekly', ['2025-12-08', '2026-12-06']);
        $first = $this->start($business);
        $this->drain($first);
        $first->refresh();
        $report = $business->reports()->sole();
        $url = route('businesses.reports.show', [$business, $report]);
        $saved = $report->content;

        $this->assertSame(SalesAnalytics::VERSION, $first->calculation_version);
        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workflow.revision', 1)->where('latestRevision', 1)
            ->where('historicalCalculation', false)
            ->where('report.evidence.calculation.analytics_version', SalesAnalytics::VERSION)
            ->where('report.evidence.calculation.forecast_analytics_version', SalesAnalytics::VERSION));

        // Reproduce a worker that saved an older forecast snapshot under a new request fingerprint.
        $forecast = $first->forecast->replicate();
        $forecast->analytics_result_id = $this->olderSnapshot($first->forecast->analyticsResult)->id;
        $forecast->save();
        $first->update(['forecast_id' => $forecast->id]);
        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workflow.revision', 1)->where('latestRevision', 1)->where('historicalCalculation', true));

        $first->update(['analytics_result_id' => $this->olderSnapshot($first->analyticsResult)->id, 'calculation_version' => null]);
        $replacement = $this->start($business);
        $this->assertNotSame($first->id, $replacement->id);
        $this->assertSame($first->fingerprint, $replacement->fingerprint);
        $this->drain($replacement);
        $this->assertSame('completed', $replacement->refresh()->status);
        $this->post(route('businesses.workflows.store', $business))
            ->assertRedirect(route('businesses.workflows.show', [$business, $replacement]));
        $this->assertSame(2, $business->workflows()->count());
        $this->assertSame($saved, $report->refresh()->content);
        $this->assertSame('completed', $first->refresh()->status);

        $current = $business->reports()->where('ai_workflow_id', $replacement->id)->sole();
        $this->import($business, $owner, 'synthetic-retail.csv', 'retail');
        $this->get(route('businesses.reports.show', [$business, $current]))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workflow.revision', 1)->where('latestRevision', 2)->where('historicalCalculation', false));
        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workflow.revision', 1)->where('latestRevision', 2)->where('historicalCalculation', true));
    }

    public function test_a_worker_cannot_run_tasks_for_a_different_calculation_version(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $workflow = $this->start($business);
        $workflow->update(['calculation_version' => SalesAnalytics::VERSION + 1]);
        $this->runTask($workflow, $workflow->tasks()->sole());
        $this->assertSame('calculation_version_mismatch', $workflow->refresh()->failure_code);
        $this->assertNull($workflow->analytics_result_id);
        $this->assertSame('failed', $workflow->status);

        $replacement = $this->start($business);
        $this->runTask($replacement, $replacement->tasks()->sole());
        $replacement->refresh()->update(['analytics_result_id' => $this->olderSnapshot($replacement->analyticsResult)->id]);
        $this->drain($replacement);

        $this->assertSame('calculation_version_mismatch', $replacement->refresh()->failure_code);
        $this->assertSame('failed', $replacement->status);
        $this->assertDatabaseCount('api_usage_logs', 0);
        $this->assertDatabaseCount('strategic_plans', 0);
    }

    public function test_only_owner_can_start_or_cancel_and_membership_scopes_replay_and_plans(): void
    {
        [$business, $owner] = $this->tenant();
        $start = route('businesses.workflows.store', $business);
        $this->post($start)->assertSessionHasErrors('workflow');
        $this->assertDatabaseCount('ai_workflows', 0);
        $this->import($business, $owner);
        $workflow = $this->start($business);
        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $show = route('businesses.workflows.show', [$business, $workflow]);
        $events = route('businesses.workflows.events', [$business, $workflow]);
        $cancel = route('businesses.workflows.cancel', [$business, $workflow]);
        $this->actingAs($viewer)->get($show)->assertOk();
        $this->get(route('businesses.headquarters', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workspace.guide.canRun', false)->where('workspace.guide.draftUrl', null)
            ->where('workspace.uploadUrl', null));
        $this->getJson($events)->assertOk();
        $this->post($start)->assertForbidden();
        $this->post($cancel)->assertForbidden();

        $admin = User::factory()->create(['is_platform_admin' => true]);
        $this->actingAs($admin)->getJson($events)->assertNotFound();
        [$other] = $this->tenant();
        $this->get(route('businesses.workflows.show', [$other, $workflow]))->assertNotFound();
        $this->actingAs($owner)->post($cancel)->assertRedirect($show);
        $this->runTask($workflow, $workflow->tasks()->sole());
        $this->assertSame('cancelled', $workflow->refresh()->status);
        $this->assertDatabaseCount('api_usage_logs', 0);
        $this->assertDatabaseCount('strategic_plans', 0);

        $next = $this->start($business);
        $this->drain($next);
        $plan = $business->reports()->sole();
        $this->actingAs($viewer)->get(route('businesses.reports.show', [$business, $plan]))->assertOk();
        $this->actingAs($admin)->get(route('businesses.reports.show', [$business, $plan]))->assertNotFound();
    }

    public function test_rejects_an_unknown_evidence_id_and_settles_mock_usage(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $this->provider(fn (WorkflowRequest $request) => new WorkflowProviderResult([
            'findings' => [['id' => 'track_sales', 'evidence' => 'another.tenant']],
        ], 40, 20));

        $workflow = $this->start($business);
        $this->drain($workflow);
        $this->assertSame('invalid_evidence', $workflow->refresh()->failure_code);
        $this->assertSame('failed', $workflow->status);
        $this->assertDatabaseHas('api_usage_logs', ['status' => 'settled', 'accounted_microusd' => 14]);
        $this->assertDatabaseCount('strategic_plans', 0);
    }

    public function test_two_revision_rounds_cap_review_and_exclude_unresolved_findings(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $this->provider(fn (WorkflowRequest $request) => $request->role === WorkflowRole::Review
            ? new WorkflowProviderResult(['accepted' => [], 'rejected' => array_keys($request->options), 'revise' => ['A02', 'A03']], 40, 20)
            : (new MockWorkflowProvider)->run($request));

        $workflow = $this->start($business);
        $this->drain($workflow);
        $this->assertSame(2, $workflow->refresh()->review_round);
        $this->assertSame('completed', $workflow->status);
        $this->assertSame(11, $workflow->tasks()->count());
        $this->assertSame(2, $workflow->events()->where('type', 'revision_requested')->count());
        $this->assertDatabaseCount('api_usage_logs', 10);
        $plan = $business->reports()->sole();
        $this->assertSame([], $plan->content['actions']);
        $this->assertSame(['A02', 'A03'], $plan->content['review']['unresolved_roles']);
        $this->assertSame('insufficient_history', $plan->content['evidence']['forecast']['status']);
    }

    public function test_recovery_redispatches_lost_jobs_and_retries_a_lease_only_once(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $workflow = $this->start($business);
        $data = $workflow->tasks()->sole();
        $data->update(['dispatched_at' => null]);
        $this->artisan('workflows:recover')->assertSuccessful();
        Queue::assertPushed(RunWorkflowTask::class, 2);
        $this->runTask($workflow, $data);
        $sales = $workflow->tasks()->where('role_code', 'A02')->sole();
        $this->provider(function (WorkflowRequest $request) use ($sales): WorkflowProviderResult {
            $sales->update(['lease_until' => now()->subSecond()]);
            app(Workflows::class)->recover();

            return (new MockWorkflowProvider)->run($request);
        });

        $this->runTask($workflow, $sales);
        $this->assertSame('waiting', $sales->refresh()->status);
        $this->assertSame('worker_interrupted', $sales->failure_code);
        $this->assertDatabaseHas('api_usage_logs', ['ai_task_id' => $sales->id, 'attempt_no' => 1, 'status' => 'interrupted']);
        $this->runTask($workflow, $sales);
        $this->assertSame(1, $sales->refresh()->attempts);
        $this->travel(11)->seconds();
        $this->runTask($workflow, $sales);
        $this->assertSame(2, $sales->refresh()->attempts);
        $this->assertSame('failed', $workflow->refresh()->status);
        $this->assertDatabaseCount('strategic_plans', 0);
    }

    public function test_retryable_failure_backs_off_and_a_later_attempt_can_publish(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $first = true;
        $this->provider(function (WorkflowRequest $request) use (&$first): WorkflowProviderResult {
            if ($first) {
                $first = false;

                return new WorkflowProviderResult(null, 0, 0, 'rate_limited');
            }

            return (new MockWorkflowProvider)->run($request);
        });
        $workflow = $this->start($business);
        $this->drain($workflow);
        $this->assertTrue($workflow->refresh()->isActive());
        $this->assertDatabaseHas('ai_tasks', ['status' => 'waiting', 'failure_code' => 'rate_limited']);
        $this->travel(11)->seconds();
        $this->drain($workflow);
        $this->assertSame('completed', $workflow->refresh()->status);
        $this->assertDatabaseCount('api_usage_logs', 7);
    }

    public function test_shared_budget_denies_another_tenant_before_a_provider_attempt(): void
    {
        config(['workflows.mock_budget.platform_day' => 900]);
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $first = $this->start($business);
        $this->drain($first);
        $this->assertSame('budget_limit', $first->refresh()->failure_code);
        $this->assertDatabaseCount('api_usage_logs', 1);

        [$other, $otherOwner] = $this->tenant();
        $this->import($other, $otherOwner);
        $next = $this->start($other);
        $this->drain($next);
        $this->assertSame('budget_limit', $next->refresh()->failure_code);
        $this->assertDatabaseCount('api_usage_logs', 1);
        $this->assertDatabaseCount('strategic_plans', 0);
    }

    public function test_unknown_attempt_usage_keeps_the_reservation_and_is_not_retried(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $this->provider(fn (WorkflowRequest $request) => new WorkflowProviderResult(null, null, null, 'timeout'));
        $workflow = $this->start($business);
        $this->drain($workflow);
        $this->assertSame('usage_unknown', $workflow->refresh()->failure_code);
        $this->assertDatabaseHas('api_usage_logs', ['status' => 'unknown', 'accounted_microusd' => 900]);
        $this->assertDatabaseCount('api_usage_logs', 1);
        $this->get(route('businesses.workflows.show', [$business, $workflow]))->assertInertia(
            fn (AssertableInertia $page) => $page->where('usage.attempts', 1)
                ->where('usage.reserved_or_unknown', 900)->where('usage.simulated_microusd', 0),
        );
    }

    public function test_owner_cancellation_during_final_attempt_settles_usage_without_publication(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $workflow = $this->start($business);
        $this->provider(function (WorkflowRequest $request) use ($business, $workflow, $owner): WorkflowProviderResult {
            if ($request->role === WorkflowRole::Strategy) {
                app(Workflows::class)->cancel($business, $workflow, $owner);
            }

            return (new MockWorkflowProvider)->run($request);
        });
        $this->drain($workflow);
        $this->assertSame('cancelled', $workflow->refresh()->status);
        $this->assertDatabaseCount('strategic_plans', 0);
        $this->assertSame(6, DB::table('api_usage_logs')->where('status', 'settled')->count());
        $this->assertSame('cancelled', $workflow->tasks()->where('role_code', 'A05')->sole()->status);
    }

    public function test_cancelled_history_has_details_and_old_delivery_cannot_claim_a_continued_task(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $workflow = $this->start($business);
        $task = $workflow->tasks()->sole();
        $old = new RunWorkflowTask($business->id, $workflow->id, $task->id, 1, 1);
        $cancel = route('businesses.workflows.cancel', [$business, $workflow]);
        $resume = route('businesses.workflows.resume', [$business, $workflow]);
        $details = route('businesses.workflows.show', [$business, $workflow]);
        $this->post($cancel)->assertRedirect($details);
        $this->post($cancel)->assertRedirect($details);
        $this->assertSame(1, $workflow->events()->where('type', 'cancellation_requested')->count());
        $this->assertSame('cancelled', $workflow->fresh()->status);
        $this->get(route('businesses.headquarters', ['business' => $business, 'panel' => 'runs', 'run' => $workflow->id]))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('workspace.content.runs.data.0.details_url', $details)->where('followUrl', null));
        $this->get($details)->assertInertia(fn (AssertableInertia $page) => $page->where('workflow.status', 'cancelled')->where('recovery.url', $resume));
        $old->handle(app(Workflows::class));
        $this->assertSame(0, $task->fresh()->attempts);
        $this->post($resume)->assertRedirect($details);
        $old->handle(app(Workflows::class));
        $this->assertSame(0, $task->fresh()->attempts);
        $this->assertSame(2, $workflow->fresh()->execution_generation);
        $this->drain($workflow);
        $this->assertSame('completed', $workflow->fresh()->status);
        $this->assertSame(1, $business->reports()->count());
        $this->assertSame(1, $task->fresh()->attempts);
        $this->post($resume)->assertSessionHasErrors('resume');
    }

    public function test_legacy_cancelled_run_and_exhausted_continuation_limit_do_not_reactivate(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $run = $this->start($business);
        $engine = app(Workflows::class);
        $engine->cancel($business, $run, $owner);
        $cancelledAt = $run->fresh()->cancel_requested_at;
        $run->update(['cancel_requested_at' => null, 'plan_version' => null]);
        $url = route('businesses.workflows.resume', [$business, $run]);
        $this->post($url)->assertSessionHasErrors('resume');
        $this->get(route('businesses.workflows.show', [$business, $run]))->assertInertia(fn (AssertableInertia $page) => $page->where('recovery.url', null)->where('historyActions.restart.reason', null));
        $run->update(['cancel_requested_at' => $cancelledAt, 'plan_version' => WorkflowPlan::VERSION]);
        $this->post($url)->assertSessionHasNoErrors();
        $engine->cancel($business, $run, $owner);
        $this->post($url)->assertSessionHasErrors('resume');
        $this->assertSame('cancelled', $run->fresh()->status);
        $this->assertSame(2, $run->fresh()->execution_generation);
        $this->assertDatabaseCount('api_usage_logs', 0);
    }

    public function test_cancel_during_provider_request_preserves_completed_stages_and_blocks_actions_until_settled(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $workflow = $this->start($business);
        $this->runTask($workflow, $workflow->tasks()->sole());
        $data = $workflow->tasks()->where('role_code', 'A01')->sole();
        $sales = $workflow->tasks()->where('role_code', 'A02')->sole();
        $completed = $data->output;
        $this->provider(function (WorkflowRequest $request) use ($business, $owner, $workflow): WorkflowProviderResult {
            app(Workflows::class)->cancel($business, $workflow, $owner);
            $this->assertSame('cancelling', $workflow->fresh()->status);
            $this->assertSame('reserved', DB::table('api_usage_logs')->where('ai_workflow_id', $workflow->id)->sole()->status);
            $this->post(route('businesses.workflows.archive', [$business, $workflow]), ['confirmed' => true])->assertSessionHasErrors('archive');
            $this->post(route('businesses.workflows.resume', [$business, $workflow]))->assertSessionHasErrors('resume');
            $this->assertSame('cancelled', $workflow->tasks()->where('role_code', 'A03')->sole()->status);

            return (new MockWorkflowProvider)->run($request);
        });
        $this->runTask($workflow, $sales);
        $this->assertSame('cancelled', $workflow->fresh()->status);
        $this->assertNull($sales->fresh()->output);
        $this->assertDatabaseHas('api_usage_logs', ['ai_task_id' => $sales->id, 'attempt_no' => 1, 'status' => 'settled']);
        $this->provider(fn (WorkflowRequest $request) => (new MockWorkflowProvider)->run($request));
        $this->post(route('businesses.workflows.resume', [$business, $workflow]))->assertSessionHasNoErrors();
        $this->drain($workflow);
        $this->assertSame('completed', $workflow->fresh()->status);
        $this->assertSame($completed, $data->fresh()->output);
        $this->assertSame(1, $data->fresh()->attempts);
        $this->assertSame(2, $sales->fresh()->attempts);
        $this->assertSame(1, $business->reports()->count());
    }

    public function test_worker_recovery_finishes_a_pending_cancellation_without_accepting_late_output(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $workflow = $this->start($business);
        $this->runTask($workflow, $workflow->tasks()->sole());
        $sales = $workflow->tasks()->where('role_code', 'A02')->sole();
        $this->provider(function (WorkflowRequest $request) use ($business, $owner, $workflow, $sales): WorkflowProviderResult {
            app(Workflows::class)->cancel($business, $workflow, $owner);
            $sales->update(['lease_until' => now()->subSecond()]);
            app(Workflows::class)->recover();
            $this->assertSame('cancelled', $workflow->fresh()->status);

            return (new MockWorkflowProvider)->run($request);
        });
        $this->runTask($workflow, $sales);
        $this->assertNull($sales->fresh()->output);
        $this->assertDatabaseHas('api_usage_logs', ['ai_task_id' => $sales->id, 'status' => 'interrupted']);
        $this->assertDatabaseCount('strategic_plans', 0);
        $this->assertSame(0, DB::table('api_usage_logs')->where('status', 'reserved')->count());
    }

    public function test_archival_restore_and_confirmed_idempotent_restart_preserve_sales_and_history(): void
    {
        [$business, $owner] = $this->tenant();
        $this->import($business, $owner);
        $workflow = $this->start($business);
        $this->runTask($workflow, $workflow->tasks()->sole());
        $sales = $workflow->tasks()->where('role_code', 'A02')->sole();
        $this->runTask($workflow, $sales);
        app(Workflows::class)->cancel($business, $workflow, $owner);
        $salesCount = $business->sales()->count();
        $usage = DB::table('api_usage_logs')->where('ai_workflow_id', $workflow->id)->get()->toArray();
        $archiveUrl = route('businesses.workflows.archive', [$business, $workflow]);
        $restoreUrl = route('businesses.workflows.restore', [$business, $workflow]);
        $this->post($archiveUrl)->assertSessionHasErrors('confirmed');
        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $this->actingAs($viewer)->post($archiveUrl, ['confirmed' => true])->assertForbidden();
        [$other, $otherOwner] = $this->tenant();
        $this->post(route('businesses.workflows.archive', [$other, $workflow]), ['confirmed' => true])->assertNotFound();
        $this->post(route('businesses.workflows.restore', [$business, $workflow]))->assertNotFound();
        $this->post(route('businesses.workflows.restart', [$other, $workflow]), ['confirmed' => true, 'confirmation' => str_repeat('a', 64), 'key' => (string) Str::uuid()])->assertNotFound();
        $this->actingAs($owner)->post($archiveUrl, ['confirmed' => true])->assertRedirect();
        $this->get(route('businesses.workflows.index', $business))->assertInertia(fn (AssertableInertia $page) => $page->has('runs.data', 0));
        $this->get(route('businesses.workflows.index', ['business' => $business, 'archived' => 1]))->assertInertia(fn (AssertableInertia $page) => $page->where('runs.data.0.id', $workflow->id));
        $this->post($restoreUrl)->assertRedirect();
        $this->assertNull($workflow->fresh()->archived_at);
        $this->assertEquals($usage, DB::table('api_usage_logs')->where('ai_workflow_id', $workflow->id)->get()->toArray());
        $preview = app(Workflows::class)->historyActions($business->fresh(), $workflow->fresh(), true)['restart'];
        $business->increment('data_revision');
        $this->post(route('businesses.workflows.resume', [$business, $workflow]))->assertSessionHasErrors('resume');
        $key = (string) Str::uuid();
        $payload = ['confirmed' => true, 'confirmation' => $preview['confirmation'], 'key' => $key];
        $this->post($preview['url'], $payload)->assertSessionHasErrors('restart');
        $preview = app(Workflows::class)->historyActions($business->fresh(), $workflow->fresh(), true)['restart'];
        $payload['confirmation'] = $preview['confirmation'];
        $this->post($preview['url'], $payload)->assertRedirect()->assertSessionHasNoErrors();
        $fresh = $business->workflows()->latest('id')->firstOrFail();
        $this->assertNotSame($workflow->id, $fresh->id);
        $this->assertSame($workflow->id, $fresh->restarted_from_id);
        $this->post($preview['url'], $payload)->assertRedirect(route('businesses.workflows.show', [$business, $fresh]));
        $this->assertSame(2, $business->workflows()->count());
        $this->drain($fresh);
        $this->assertSame($salesCount, $business->sales()->count());
        $this->assertSame('cancelled', $workflow->fresh()->status);
        $this->assertSame(1, $business->reports()->count());
        $this->post($preview['url'], $payload)->assertRedirect(route('businesses.workflows.show', [$business, $fresh]));
        $this->assertSame(2, $business->workflows()->count());
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'actor_user_id' => $owner->id, 'action' => 'workflow.archived']);
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'actor_user_id' => $owner->id, 'action' => 'workflow.restarted']);
    }

    /** @return array{Business, User} */
    private function tenant(): array
    {
        $business = Business::factory()->create(['currency_code' => 'SGD', 'timezone' => 'Asia/Singapore']);
        $user = User::factory()->create();
        $business->members()->create(['user_id' => $user->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($user);

        return [$business, $user];
    }

    private function olderSnapshot(AnalyticsResult $snapshot): AnalyticsResult
    {
        $older = $snapshot->replicate()->fill([
            'snapshot_key' => hash('sha256', 'older-'.$snapshot->snapshot_key),
            'calculation_version' => SalesAnalytics::VERSION - 1,
        ]);
        $older->save();

        return $older;
    }

    /** @param array{string, string}|null $coverage */
    private function import(Business $business, User $owner, string $fixture = 'synthetic-retail.csv', string $source = 'retail', ?array $coverage = null): void
    {
        $service = app(SalesImports::class);
        $file = new UploadedFile(base_path('tests/Fixtures/Sales/'.$fixture), $fixture, 'text/csv', null, true);
        $import = $service->stage($business, $owner, $file);
        $service->preview($business, $import, new ImportOptions(
            $source, array_flip(array_keys(ImportOptions::FIELDS)), true, $coverage[0] ?? null, $coverage[1] ?? null,
        ));
        $service->commit($business, $import, $owner, $import->fresh()->preview_token);
    }

    private function start(Business $business): AiWorkflow
    {
        $this->post(route('businesses.workflows.store', $business))->assertRedirect()->assertSessionHasNoErrors();

        return $business->workflows()->latest('id')->firstOrFail();
    }

    private function drain(AiWorkflow $workflow): void
    {
        for ($step = 0; $step < 25; $step++) {
            $task = $workflow->tasks()->whereIn('status', ['queued', 'waiting'])
                ->where('available_at', '<=', now())->orderBy('id')->first();
            if ($task === null) {
                return;
            }
            $this->runTask($workflow, $task);
        }
        $this->fail('Workflow did not drain within its task and retry limits.');
    }

    private function runTask(AiWorkflow $workflow, AiTask $task): void
    {
        (new RunWorkflowTask($workflow->business_id, $workflow->id, $task->id, $workflow->fresh()->execution_generation, $task->fresh()->attempts + 1))->handle(app(Workflows::class));
    }

    /** @param Closure(WorkflowRequest): WorkflowProviderResult $run */
    private function provider(Closure $run): void
    {
        $this->app->instance(WorkflowProvider::class, new class($run) implements WorkflowProvider
        {
            public function __construct(private Closure $run) {}

            public function run(WorkflowRequest $request): WorkflowProviderResult
            {
                return ($this->run)($request);
            }
        });
    }
}

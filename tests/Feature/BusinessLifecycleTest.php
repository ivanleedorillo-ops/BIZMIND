<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Models\AiProvider;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Models\BusinessMember;
use App\Models\DataImport;
use App\Models\User;
use App\Services\BusinessInvitations;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\WorkflowBudget;
use App\Services\Workflows\Workflows;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Mockery;
use Tests\TestCase;

class BusinessLifecycleTest extends TestCase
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
        Storage::fake('sales_imports');
        Queue::fake();
        config(['ai-providers.live_enabled' => false]);
    }

    public function test_archive_hides_the_workspace_and_restore_recovers_its_existing_records(): void
    {
        [$business, $owner] = $this->workspace();
        $staff = $business->members()->create(['user_id' => User::factory()->create()->id, 'role' => BusinessRole::Staff])->user;
        $invitee = User::factory()->create();
        $invite = app(BusinessInvitations::class)->create($business, $owner, $invitee->email, BusinessRole::Viewer);
        $import = $this->import($business, $owner);
        $archived = route('businesses.index', ['status' => 'archived']);

        $this->post(route('businesses.select', $business))->assertSessionHas('active_business_id', $business->id);
        $this->post(route('businesses.archive', $business))->assertRedirect($archived)->assertSessionMissing('active_business_id');
        $this->assertSoftDeleted($business);
        Storage::disk('sales_imports')->assertExists($import->private_storage_key);
        $this->get(route('businesses.show', $business))->assertNotFound();
        $this->get(route('businesses.imports.show', [$business, $import]))->assertNotFound();
        $this->get(route('businesses.index'))->assertInertia(fn (AssertableInertia $page) => $page->has('businesses.data', 0));
        $this->get($archived)->assertInertia(fn (AssertableInertia $page) => $page->where('businesses.data.0.id', $business->id));
        $this->actingAs($staff)->get($archived)->assertInertia(fn (AssertableInertia $page) => $page->has('businesses.data', 0));
        $this->post(route('businesses.restore', $business))->assertForbidden();
        $this->actingAs($invitee)->get(route('invitations.show', $invite['invitation']->public_id))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('details', null));
        $this->post(route('invitations.accept', $invite['invitation']->public_id), ['token' => $invite['token']])
            ->assertSessionHasErrors('invitation_token');

        $this->actingAs($owner)->post(route('businesses.restore', $business))->assertRedirect(route('businesses.show', $business));
        $this->assertDatabaseHas('businesses', ['id' => $business->id, 'deleted_at' => null]);
        $this->assertSame(2, $business->sales()->count());
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'action' => 'business.restored']);
        $this->actingAs($staff)->get(route('businesses.imports.show', [$business, $import]))->assertOk();
    }

    public function test_permanent_deletion_requires_reauthentication_confirmation_and_ownership(): void
    {
        [$business, $owner] = $this->workspace();
        $review = route('businesses.deletion', $business);
        $destroy = route('businesses.destroy', $business);
        $staff = BusinessMember::factory()->for($business)->create(['role' => BusinessRole::Staff])->user;
        $administrator = User::factory()->create(['is_platform_admin' => true]);

        $this->actingAs($staff)->post(route('businesses.archive', $business))->assertForbidden();
        $this->get($review)->assertForbidden();
        $this->delete($destroy, ['confirmation' => $business->name])->assertForbidden();
        $this->actingAs($administrator)->get($review)->assertNotFound();
        $this->delete($destroy, ['confirmation' => $business->name])->assertNotFound();

        $this->actingAs($owner)->get($review)->assertRedirect(route('password.confirm'));
        $this->delete($destroy, ['confirmation' => $business->name])->assertRedirect(route('password.confirm'));
        $this->withSession(['auth.password_confirmed_at' => now()->unix()])->get($review)
            ->assertOk()->assertInertia(fn (AssertableInertia $page) => $page->component('businesses/delete')->where('businessName', $business->name));
        $this->delete($destroy)->assertSessionHasErrors('confirmation');
        $this->delete($destroy, ['confirmation' => 'Wrong name'])->assertSessionHasErrors('confirmation');
        $this->assertModelExists($business);
        $this->delete($destroy, ['confirmation' => $business->name])->assertRedirect(route('businesses.index'));
        $this->assertModelMissing($business);
    }

    public function test_deletion_removes_tenant_dependencies_and_keeps_other_workspaces_and_platform_usage(): void
    {
        [$target, $owner] = $this->workspace();
        [$other, $otherOwner] = $this->workspace();
        $targetImport = $this->import($target, $owner);
        $staged = $this->import($target, $owner, source: 'staged', commit: false);
        $otherImport = $this->import($other, $otherOwner);
        $targetRun = $this->completeAnalysis($target, $owner);
        $otherRun = $this->completeAnalysis($other, $otherOwner);
        app(BusinessInvitations::class)->create($target, $owner, 'sample-invite@example.test', BusinessRole::Viewer);
        $provider = AiProvider::query()->where('adapter_key', 'openai')->sole();
        $credential = $provider->credentials()->create(['secret' => 'synthetic-secret', 'last_four' => 'cret']);
        $budget = app(WorkflowBudget::class);
        $since = now()->startOfDay();
        $platformSpend = $budget->platformUsage('mock', $since)->sum('accounted_microusd');
        $this->assertGreaterThan(0, $platformSpend);

        $this->actingAs($owner)->post(route('businesses.archive', $target))->assertSessionHasNoErrors();
        $this->withSession(['auth.password_confirmed_at' => now()->unix()])
            ->delete(route('businesses.destroy', $target), ['confirmation' => $target->name])
            ->assertSessionHasNoErrors()->assertRedirect(route('businesses.index', ['status' => 'archived']));

        foreach (['api_usage_logs', 'ai_workflow_events', 'strategic_plans', 'ai_tasks', 'ai_workflows', 'forecasts',
            'analytics_results', 'transaction_items', 'transactions', 'data_quality_reports', 'data_imports', 'products',
            'categories', 'business_invitations', 'audit_logs', 'business_members'] as $table) {
            $this->assertDatabaseMissing($table, ['business_id' => $target->id]);
        }
        Storage::disk('sales_imports')->assertMissing([$targetImport->private_storage_key, $staged->private_storage_key]);
        Storage::disk('sales_imports')->assertExists($otherImport->private_storage_key);
        $this->assertModelMissing($target);
        $this->assertModelMissing($targetRun);
        $this->assertModelExists($otherRun);
        $this->assertModelExists($other);
        $this->assertModelExists($owner);
        $this->assertModelExists($otherOwner);
        $this->assertSame($provider->getAttributes(), $provider->refresh()->getAttributes());
        $this->assertSame('synthetic-secret', $credential->fresh()->secret);
        $this->assertEquals($platformSpend, $budget->platformUsage('mock', $since)->sum('accounted_microusd'));
        $this->assertDatabaseHas('audit_logs', ['business_id' => null, 'actor_user_id' => $owner->id, 'action' => 'business.permanently_deleted']);
        $this->assertDatabaseMissing('business_upload_purges', ['business_id' => $target->id]);
        $this->actingAs($otherOwner)->get(route('businesses.reports.show', [$other, $other->reports()->sole()]))->assertOk();
    }

    public function test_delete_and_archive_wait_for_running_tasks_even_after_cancellation(): void
    {
        [$business, $owner] = $this->workspace();
        $import = $this->import($business, $owner);
        $engine = app(Workflows::class);
        $workflow = $engine->start($business, $owner, 'mock');
        $task = $workflow->tasks()->sole();
        $destroy = route('businesses.destroy', $business);

        $this->withSession(['auth.password_confirmed_at' => now()->unix()])->delete($destroy, ['confirmation' => $business->name])->assertSessionHasErrors('analysis');
        $this->post(route('businesses.archive', $business))->assertSessionHasErrors('analysis');
        $task->update(['status' => 'running', 'lease_until' => now()->addMinute()]);
        $engine->cancel($business, $workflow, $owner);
        $this->assertSame('cancelling', $workflow->fresh()->status);
        $this->delete($destroy, ['confirmation' => $business->name])->assertSessionHasErrors('analysis');
        $this->assertModelExists($business);
        Storage::disk('sales_imports')->assertExists($import->private_storage_key);

        $task->update(['lease_until' => now()->subSecond()]);
        $engine->recover();
        $this->assertSame('cancelled', $workflow->fresh()->status);
        $this->delete($destroy, ['confirmation' => $business->name])->assertSessionHasNoErrors();
        $engine->run($business->id, $workflow->id, $task->id);
        $engine->recover();
        $this->assertModelMissing($business);
        $this->assertDatabaseCount('api_usage_logs', 0);
    }

    public function test_database_veto_rolls_back_children_and_storage(): void
    {
        [$business, $owner] = $this->workspace();
        $import = $this->import($business, $owner);
        Event::listen('eloquent.forceDeleting: '.Business::class, fn () => false);

        $this->withSession(['auth.password_confirmed_at' => now()->unix()])
            ->delete(route('businesses.destroy', $business), ['confirmation' => $business->name])->assertSessionHasErrors('confirmation');

        $this->assertModelExists($business);
        $this->assertModelExists($import);
        $this->assertSame(2, $business->sales()->count());
        $this->assertDatabaseCount('business_upload_purges', 0);
        Storage::disk('sales_imports')->assertExists($import->private_storage_key);
    }

    public function test_temporary_storage_failure_leaves_cleanup_for_a_safe_retry(): void
    {
        [$business, $owner] = $this->workspace();
        $import = $this->import($business, $owner);
        $disk = Storage::disk('sales_imports');
        $unavailable = Mockery::mock(FilesystemAdapter::class);
        $unavailable->shouldReceive('path')->with('')->andReturn($disk->path(''));
        $unavailable->shouldReceive('path')->with((string) $business->id)->andReturn($disk->path((string) $business->id));
        $unavailable->shouldReceive('deleteDirectory')->with((string) $business->id)->once()->andReturn(false);
        Storage::set('sales_imports', $unavailable);
        Exceptions::fake();

        $this->withSession(['auth.password_confirmed_at' => now()->unix()])
            ->delete(route('businesses.destroy', $business), ['confirmation' => $business->name])->assertSessionHasNoErrors();
        $this->assertModelMissing($business);
        $this->assertDatabaseHas('business_upload_purges', ['business_id' => $business->id]);
        $disk->assertExists($import->private_storage_key);

        Storage::set('sales_imports', $disk);
        $this->artisan('businesses:purge-uploads')->assertSuccessful();
        $this->artisan('businesses:purge-uploads')->assertSuccessful();
        $this->assertDatabaseMissing('business_upload_purges', ['business_id' => $business->id]);
        $disk->assertMissing($import->private_storage_key);
    }

    public function test_upload_cleanup_rejects_a_resolved_directory_owned_by_another_business(): void
    {
        [$business, $owner] = $this->workspace();
        [$foreign, $foreignOwner] = $this->workspace();
        $import = $this->import($foreign, $foreignOwner);
        $disk = Storage::disk('sales_imports');
        $misdirected = Mockery::mock(FilesystemAdapter::class);
        $misdirected->shouldReceive('path')->with('')->andReturn($disk->path(''));
        $misdirected->shouldReceive('path')->with((string) $business->id)->andReturn($disk->path((string) $foreign->id));
        $misdirected->shouldNotReceive('deleteDirectory');
        Storage::set('sales_imports', $misdirected);
        Exceptions::fake();

        $this->actingAs($owner)->withSession(['auth.password_confirmed_at' => now()->unix()])
            ->delete(route('businesses.destroy', $business), ['confirmation' => $business->name])->assertSessionHasNoErrors();
        $this->assertDatabaseHas('business_upload_purges', ['business_id' => $business->id]);
        $this->assertModelExists($foreign);
        $disk->assertExists($import->private_storage_key);
    }

    /** @return array{Business, User} */
    private function workspace(): array
    {
        $member = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);
        $this->actingAs($member->user);

        return [$member->business, $member->user];
    }

    private function import(Business $business, User $owner, string $source = 'synthetic', bool $commit = true): DataImport
    {
        $this->actingAs($owner);
        $imports = app(SalesImports::class);
        $name = 'synthetic-retail.csv';
        $file = new UploadedFile(base_path('tests/Fixtures/Sales/'.$name), $name, 'text/csv', null, true);
        $import = $imports->stage($business, $owner, $file);
        $imports->preview($business, $import, new ImportOptions($source, array_flip(array_keys(ImportOptions::FIELDS)), true, null, null));
        if ($commit) {
            $imports->commit($business, $import, $owner, $import->refresh()->preview_token);
        }

        return $import->refresh();
    }

    private function completeAnalysis(Business $business, User $owner): AiWorkflow
    {
        $engine = app(Workflows::class);
        $workflow = $engine->start($business, $owner, 'mock');
        for ($step = 0; $step < 7; $step++) {
            $task = $workflow->tasks()->where('status', 'queued')->orderBy('id')->firstOrFail();
            $engine->run($business->id, $workflow->id, $task->id);
        }
        $this->assertSame('completed', $workflow->refresh()->status);

        return $workflow;
    }
}

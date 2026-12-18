<?php

namespace Tests\Integration;

use App\Enums\BusinessRole;
use App\Jobs\RunWorkflowTask;
use App\Models\AiProvider;
use App\Models\Business;
use App\Models\BusinessMember;
use App\Models\BusinessType;
use App\Models\User;
use App\Services\BusinessLifecycle;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Illuminate\Database\Connection;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class BusinessMariaDbTest extends TestCase
{
    private ?Connection $database = null;

    protected function setUp(): void
    {
        parent::setUp();

        $this->assertSame('mariadb', config('database.default'));
        $this->assertSame('bizmind_test', config('database.connections.mariadb.database'));
        $this->assertSame('bizmind_test', DB::selectOne('SELECT DATABASE() AS database_name')->database_name);

        $this->database = DB::connection();
        $this->database->beginTransaction();
    }

    protected function tearDown(): void
    {
        try {
            $this->database?->rollBack();
        } finally {
            parent::tearDown();
        }
    }

    public function test_unique_membership_is_enforced_in_mariadb(): void
    {
        $member = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);

        $this->expectException(UniqueConstraintViolationException::class);
        $member->business->members()->create(['user_id' => $member->user_id, 'role' => BusinessRole::Staff]);
    }

    public function test_mariadb_workflow_keeps_an_owner_and_blocks_cross_tenant_access(): void
    {
        $firstOwner = User::factory()->create();
        $secondOwner = User::factory()->create();
        $first = BusinessMember::factory()->for($firstOwner)->create(['role' => BusinessRole::Owner]);
        $second = BusinessMember::factory()->for($first->business)->for($secondOwner)->create(['role' => BusinessRole::Owner]);
        $otherBusiness = BusinessMember::factory()->create()->business;

        $this->actingAs($firstOwner)->get(route('businesses.show', $otherBusiness))->assertNotFound();
        $this->patch(route('businesses.members.update', [$first->business, $first]), ['role' => 'staff'])
            ->assertRedirect(route('businesses.show', $first->business));

        $this->actingAs($secondOwner)->delete(route('businesses.members.destroy', [$first->business, $second]))
            ->assertSessionHasErrors('role');
        $this->assertSame(BusinessRole::Owner, $second->fresh()->role);
        $this->assertDatabaseHas('audit_logs', ['business_id' => $first->business_id, 'action' => 'member.role_changed']);
    }

    public function test_mariadb_commits_and_aggregates_csv_decimals_and_enforces_tenant_references(): void
    {
        Storage::fake('sales_imports');
        $owner = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);
        $business = $owner->business;
        $csv = implode(',', array_keys(ImportOptions::FIELDS))."\nMARIADB-SYNTHETIC,1,2026-11-30,SAMPLE,0.002,12345.6789,0.0001,0.3333,SGD,Sample item,Pantry\n";
        $this->actingAs($owner->user)->post(route('businesses.imports.store', $business), ['file' => UploadedFile::fake()->createWithContent('synthetic-mariadb.csv', $csv)])
            ->assertSessionHasNoErrors();
        $import = $business->imports()->sole();
        $this->post(route('businesses.imports.preview', [$business, $import]), [
            'source_system' => 'synthetic', 'mapping' => array_flip(array_keys(ImportOptions::FIELDS)), 'create_products' => true,
        ])->assertSessionHasNoErrors();
        $this->post(route('businesses.imports.commit', [$business, $import]), ['preview_token' => $import->fresh()->preview_token])->assertSessionHasNoErrors();

        $line = $business->sales()->sole()->lines()->sole();
        $this->assertSame('0.002', $line->quantity);
        $this->assertSame('12345.6789', $line->unit_price);
        $this->assertSame('0.0001', $line->line_discount);
        $this->assertSame('0.3333', $line->unit_cost);
        $this->assertSame(2, $line->source_row_number);

        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-30', 'to' => '2026-11-30']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.summary.revenue', '24.69')
                ->where('snapshot.data.summary.gross_profit', '24.69')
                ->where('snapshot.data.summary.gross_margin', '100.00')
                ->where('snapshot.data.summary.transactions', 1)
                ->where('snapshot.data.sources.0.id', $import->id));

        $foreign = BusinessMember::factory()->create()->business;
        $product = $foreign->products()->create(['sku' => 'FOREIGN', 'name' => 'Synthetic foreign item']);

        $this->expectException(QueryException::class);
        DB::table('transaction_items')->where('id', $line->id)->update(['product_id' => $product->id]);
    }

    public function test_mariadb_reuses_forecasts_and_enforces_snapshot_tenancy(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-12 12:00:00', 'Asia/Singapore'));
        Storage::fake('sales_imports');
        $owner = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);
        $business = $owner->business;
        $csv = base_path('tests/Fixtures/Sales/synthetic-weekly-forecast.csv');
        $this->actingAs($owner->user)->post(route('businesses.imports.store', $business), [
            'file' => new UploadedFile($csv, 'synthetic-weekly-forecast.csv', 'text/csv', null, true),
        ])->assertSessionHasNoErrors();
        $import = $business->imports()->sole();
        $this->post(route('businesses.imports.preview', [$business, $import]), [
            'source_system' => 'synthetic', 'mapping' => array_flip(array_keys(ImportOptions::FIELDS)), 'create_products' => true,
            'confirm_coverage' => true, 'coverage_start' => '2025-12-08', 'coverage_end' => '2026-12-06',
        ])->assertSessionHasNoErrors();
        $this->post(route('businesses.imports.commit', [$business, $import]), ['preview_token' => $import->fresh()->preview_token])->assertSessionHasNoErrors();

        $index = route('businesses.forecasts.index', $business);
        $this->get($index)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('forecast.status', 'ready')->where('forecast.data.eligible_weeks', 52)
            ->where('forecast.data.range_blocks', 9)->where('forecast.data.holdout.3.actual', '186.00'));
        $forecast = $business->forecasts()->sole();
        $this->get($index)->assertInertia(fn (AssertableInertia $page) => $page->where('forecast.id', $forecast->id));
        $this->get(route('businesses.forecasts.show', [$business, $forecast]))->assertOk();

        $foreign = BusinessMember::factory()->create()->business;
        $this->expectException(QueryException::class);
        DB::table('forecasts')->where('id', $forecast->id)->update(['business_id' => $foreign->id]);
    }

    /** @return array<string, array{string, string, string, string|null}> */
    public static function workflowIndustries(): array
    {
        return [
            'retail' => ['retail', 'synthetic-retail.csv', '39.69', null],
            'restaurant' => ['restaurant', 'synthetic-restaurant.csv', '17.70', '10.35'],
            'e-commerce' => ['e-commerce', 'synthetic-ecommerce.csv', '125.00', null],
        ];
    }

    #[DataProvider('workflowIndustries')]
    public function test_mariadb_persists_industry_reports_and_restricts_ledger_tenancy(string $type, string $filename, string $revenue, ?string $grossProfit): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-12 12:00:00', 'Asia/Singapore'));
        Queue::fake();
        Storage::fake('sales_imports');
        $industry = BusinessType::query()->firstOrCreate(['code' => $type], ['name' => BusinessType::INITIAL_TYPES[$type]]);
        $business = Business::factory()->for($industry)->create();
        $owner = BusinessMember::factory()->for($business)->create(['role' => BusinessRole::Owner]);
        $csv = base_path('tests/Fixtures/Sales/'.$filename);
        $this->actingAs($owner->user)->post(route('businesses.imports.store', $business), [
            'file' => new UploadedFile($csv, $filename, 'text/csv', null, true),
        ])->assertSessionHasNoErrors();
        $import = $business->imports()->sole();
        $this->post(route('businesses.imports.preview', [$business, $import]), [
            'source_system' => 'synthetic', 'mapping' => array_flip(array_keys(ImportOptions::FIELDS)), 'create_products' => true,
        ])->assertSessionHasNoErrors();
        $this->post(route('businesses.imports.commit', [$business, $import]), ['preview_token' => $import->fresh()->preview_token])->assertSessionHasNoErrors();

        $this->post(route('businesses.workflows.store', $business))->assertRedirect();
        $workflow = $business->workflows()->sole();
        $engine = app(Workflows::class);
        for ($step = 0; $step < 7; $step++) {
            $task = $workflow->tasks()->where('status', 'queued')->orderBy('id')->firstOrFail();
            (new RunWorkflowTask($business->id, $workflow->id, $task->id))->handle($engine);
        }
        $this->assertSame('completed', $workflow->refresh()->status);
        $report = $business->reports()->sole();
        $evidence = $report->content['evidence'];
        $this->assertSame($revenue, $evidence['items']['sales.revenue']['value']);
        $this->assertSame($grossProfit, $evidence['items']['sales.gross_profit']['value']);
        $this->assertSame('insufficient_history', $evidence['forecast']['status']);
        $settled = DB::table('api_usage_logs')->where('ai_workflow_id', $workflow->id)->where('status', 'settled')->get();
        $this->assertCount(6, $settled);
        $this->post(route('businesses.workflows.store', $business))->assertRedirect(route('businesses.workflows.show', [$business, $workflow]));
        $this->getJson(route('businesses.workflows.events', [$business, $workflow]))->assertOk()->assertJsonPath('status', 'completed');
        $this->getJson(route('businesses.workflows.events', [$business, $workflow, 'hq' => 1, 'after' => 2]))
            ->assertOk()->assertJsonPath('events.0.sequence', 3)->assertJsonPath('hq.usage.attempts', 6)
            ->assertJsonPath('hq.usage.input_tokens', $settled->sum('input_tokens'))
            ->assertJsonPath('hq.usage.output_tokens', $settled->sum('output_tokens'))
            ->assertJsonPath('hq.usage.simulated_microusd', $settled->sum('accounted_microusd'))
            ->assertJsonPath('hq.usage.reserved_or_unknown', 0)
            ->assertJsonPath('hq.tasks.6.status', 'completed');
        $this->get(route('businesses.reports.index', [$business, 'mode' => 'mock']))
            ->assertInertia(fn (AssertableInertia $page) => $page->has('reports.data', 1)->where('reports.data.0.revision', 1));

        $foreign = BusinessMember::factory()->create()->business;
        $this->get(route('businesses.reports.show', [$foreign, $report]))->assertNotFound();
        $this->expectException(QueryException::class);
        DB::table('api_usage_logs')->where('ai_workflow_id', $workflow->id)->update(['business_id' => $foreign->id]);
    }

    public function test_mariadb_stores_encrypted_credentials_and_enforces_provider_ownership_of_pinned_keys(): void
    {
        Queue::fake();
        $admin = User::factory()->create([
            'is_platform_admin' => true, 'two_factor_secret' => encrypt('INTEGRATION-ONLY'), 'two_factor_confirmed_at' => now(),
        ]);
        $business = BusinessMember::factory()->for($admin)->create(['role' => BusinessRole::Owner])->business;
        $budget = array_fill_keys(['run', 'business_day', 'business_month', 'platform_day', 'platform_month'], 10000);
        config([
            'ai-providers.live_enabled' => true, 'ai-providers.synthetic_business_id' => $business->id,
            'ai-providers.live_ceiling' => $budget,
        ]);
        $key = 'sk-mariadb-synthetic-test-4321';
        $this->actingAs($admin)->withSession(['auth.password_confirmed_at' => now()->timestamp])
            ->put(route('admin.ai.providers.credential'), ['api_key' => $key])->assertSessionHasNoErrors();
        $this->patch(route('admin.ai.providers.update'), [
            'enabled' => true, 'mode_a_default' => false, 'model' => 'gpt-6-luna', 'reasoning_effort' => 'none',
            'max_output_tokens' => 600, 'timeout_seconds' => 15, 'retry_limit' => 0, 'budget' => $budget,
        ])->assertSessionHasNoErrors();
        $provider = AiProvider::query()->where('adapter_key', 'openai')->sole();
        $credential = $provider->credentials()->whereNull('revoked_at')->sole();
        $this->assertSame($key, $credential->secret);
        $this->assertNotSame($key, $credential->getRawOriginal('secret'));
        $this->post(route('admin.ai.providers.diagnostic'))->assertRedirect()->assertSessionHasNoErrors();
        $workflow = $business->workflows()->sole();
        $this->assertSame('diagnostic', $workflow->purpose);
        $this->assertSame($credential->id, $workflow->ai_credential_id);

        $other = DB::table('ai_providers')->insertGetId([
            'adapter_key' => 'synthetic-fixture', 'model' => 'fixture', 'max_output_tokens' => 128, 'timeout_seconds' => 5, 'retry_limit' => 0,
        ]);
        $this->expectException(QueryException::class);
        DB::table('ai_workflows')->where('id', $workflow->id)->update(['ai_provider_id' => $other]);
    }

    public function test_mariadb_deletes_a_workspace_in_foreign_key_order_while_another_workflow_remains_queued(): void
    {
        Storage::fake('sales_imports');
        Queue::fake();
        $member = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);
        $other = BusinessMember::factory()->for($member->user)->create(['role' => BusinessRole::Owner])->business;
        $business = $member->business;
        $this->actingAs($member->user);
        $engine = app(Workflows::class);
        $imports = app(SalesImports::class);
        $options = new ImportOptions('synthetic', array_flip(array_keys(ImportOptions::FIELDS)), true, null, null);
        $csv = base_path('tests/Fixtures/Sales/synthetic-retail.csv');
        foreach ([$business, $other] as $workspace) {
            $import = $imports->stage($workspace, $member->user, new UploadedFile($csv, 'synthetic-retail.csv', 'text/csv', null, true));
            $imports->preview($workspace, $import, $options);
            $imports->commit($workspace, $import, $member->user, $import->refresh()->preview_token);
        }
        $run = $engine->start($business, $member->user, 'mock');
        for ($step = 0; $step < 7; $step++) {
            $task = $run->tasks()->where('status', 'queued')->orderBy('id')->firstOrFail();
            $engine->run($business->id, $run->id, $task->id);
        }
        $plan = $business->reports()->sole();
        $activeElsewhere = $engine->start($other, $member->user, 'mock');

        $this->post(route('businesses.archive', $business))->assertSessionHasNoErrors();
        $this->assertSoftDeleted($business);
        $this->post(route('businesses.restore', $business))->assertSessionHasNoErrors();
        $this->get(route('businesses.reports.show', [$business, $plan]))->assertOk();
        $this->withSession(['active_business_id' => $other->id, 'auth.password_confirmed_at' => now()->unix()])
            ->delete(route('businesses.destroy', $business), ['confirmation' => $business->name])
            ->assertSessionHasNoErrors()->assertSessionHas('active_business_id', $other->id);

        $this->assertModelMissing($business);
        $this->assertModelMissing($plan);
        $this->assertDatabaseMissing('ai_workflow_events', ['business_id' => $business->id]);
        $this->assertSame(2, $other->sales()->count());
        $this->assertSame('queued', $activeElsewhere->fresh()->status);
        Storage::disk('sales_imports')->assertExists($other->imports()->sole()->private_storage_key);
    }

    public function test_mariadb_cancelled_run_uses_generation_fencing_and_retains_archived_audit_records(): void
    {
        Queue::fake();
        Storage::fake('sales_imports');
        $member = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);
        $business = $member->business;
        $this->actingAs($member->user);
        $imports = app(SalesImports::class);
        $file = new UploadedFile(base_path('tests/Fixtures/Sales/synthetic-retail.csv'), 'synthetic-retail.csv', 'text/csv', null, true);
        $import = $imports->stage($business, $member->user, $file);
        $imports->preview($business, $import, new ImportOptions('synthetic', array_flip(array_keys(ImportOptions::FIELDS)), true, null, null));
        $imports->commit($business, $import, $member->user, $import->refresh()->preview_token);
        $engine = app(Workflows::class);
        $run = $engine->start($business, $member->user, 'mock');
        $task = $run->tasks()->sole();
        $old = new RunWorkflowTask($business->id, $run->id, $task->id, 1, 1);
        $engine->cancel($business, $run, $member->user);
        $engine->archive($business, $run, $member->user);
        $this->assertNotNull($run->fresh()->archived_at);
        $engine->archive($business, $run, $member->user, restore: true);
        $engine->resume($business, $run, $member->user);
        $old->handle($engine);
        $this->assertSame(0, $task->fresh()->attempts);
        for ($step = 0; $step < 20; $step++) {
            $next = $run->tasks()->where('status', 'queued')->orderBy('id')->first();
            if ($next === null) {
                break;
            }
            $job = new RunWorkflowTask($business->id, $run->id, $next->id, 2, $next->attempts + 1);
            $job->handle($engine);
            $job->handle($engine);
        }
        $this->assertSame('completed', $run->fresh()->status);
        $this->assertSame(1, $business->reports()->count());
        $this->assertSame(1, $task->fresh()->attempts);
        $this->assertSame(2, $business->sales()->count());
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'action' => 'workflow.archived']);
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'action' => 'workflow.resumed']);
    }

    public function test_mariadb_accepts_an_invitation_once_in_the_correct_tenant(): void
    {
        $owner = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);
        $business = $owner->business;
        $recipient = User::factory()->create();
        $response = $this->actingAs($owner->user)->postJson(route('businesses.invitations.store', $business), [
            'email' => strtoupper($recipient->email), 'role' => 'staff',
        ])->assertCreated();
        $invitation = $business->invitations()->sole();
        $token = substr($response->json('url'), -64);
        $this->assertSame(hash('sha256', $token), $invitation->token_hash);
        $accept = route('invitations.accept', $invitation->public_id);
        $this->actingAs($recipient)->post($accept, ['invitation_token' => $token])->assertRedirect(route('businesses.show', $business));
        $this->assertSame(BusinessRole::Staff, $business->roleFor($recipient));
        $this->assertSame($recipient->id, $invitation->refresh()->accepted_by);
        $this->postJson($accept, ['invitation_token' => $token])->assertUnprocessable();
        $this->assertSame(2, $business->members()->count());
    }

    public function test_mariadb_deletes_settled_cancelled_run_preserving_usage_rollup_and_subsequent_business_purge(): void
    {
        Storage::fake('sales_imports');
        Queue::fake();
        $member = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);
        $business = $member->business;
        $this->actingAs($member->user);
        $imports = app(SalesImports::class);
        $file = new UploadedFile(base_path('tests/Fixtures/Sales/synthetic-retail.csv'), 'synthetic-retail.csv', 'text/csv', null, true);
        $import = $imports->stage($business, $member->user, $file);
        $imports->preview($business, $import, new ImportOptions('synthetic', array_flip(array_keys(ImportOptions::FIELDS)), true, null, null));
        $imports->commit($business, $import, $member->user, $import->refresh()->preview_token);

        $engine = app(Workflows::class);
        $run = $engine->start($business, $member->user, 'mock');
        $first = $run->tasks()->sole();
        (new RunWorkflowTask($business->id, $run->id, $first->id, 1, 1))->handle($engine);
        $salesTask = $run->tasks()->where('role_code', 'A02')->sole();
        (new RunWorkflowTask($business->id, $run->id, $salesTask->id, 1, 1))->handle($engine);
        $engine->cancel($business, $run, $member->user);

        $expectedUsage = (int) DB::table('api_usage_logs')->where('ai_workflow_id', $run->id)->sum('accounted_microusd');
        $this->assertGreaterThan(0, $expectedUsage);

        $engine->delete($business, $run->fresh(), $member->user);

        $this->assertDatabaseMissing('ai_workflows', ['id' => $run->id]);
        $this->assertDatabaseMissing('ai_tasks', ['ai_workflow_id' => $run->id]);
        $this->assertDatabaseMissing('ai_workflow_events', ['ai_workflow_id' => $run->id]);
        $this->assertDatabaseMissing('api_usage_logs', ['ai_workflow_id' => $run->id]);
        $this->assertDatabaseHas('platform_usage_rollups', [
            'business_id' => $business->id,
            'ai_workflow_id' => $run->id,
            'accounted_microusd' => $expectedUsage,
        ]);
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'action' => 'workflow.deleted']);
        $this->assertSame(2, $business->sales()->count());
        $this->assertDatabaseHas('data_imports', ['id' => $import->id]);

        // Ensure subsequent full business deletion anonymizes preserved workflow rollups without FK error or double counting
        app(BusinessLifecycle::class)->deletePermanently($business, $member->user, $business->name);
        $this->assertDatabaseMissing('businesses', ['id' => $business->id]);
        $this->assertDatabaseHas('platform_usage_rollups', [
            'business_id' => null,
            'ai_workflow_id' => null,
            'accounted_microusd' => $expectedUsage,
        ]);
    }
}

<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Enums\WorkflowRole;
use App\Jobs\RunWorkflowTask;
use App\Models\AiProvider;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Models\User;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\Providers\ProviderSettings;
use App\Services\Workflows\MockWorkflowProvider;
use App\Services\Workflows\WorkflowRequest;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as ProviderRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class AiProviderConfigurationTest extends TestCase
{
    use RefreshDatabase;

    private const KEY = 'sk-synthetic-browser-test-k019';

    private const API = 'https://api.openai.com/v1/responses';

    protected function beforeRefreshingDatabase(): void
    {
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
    }

    protected function setUp(): void
    {
        parent::setUp();
        $this->travelTo(CarbonImmutable::parse('2026-12-12 12:00:00', 'Asia/Singapore'));
        Http::preventStrayRequests();
        Queue::fake();
        Storage::fake('sales_imports');
        config([
            'ai-providers.live_enabled' => false,
            'ai-providers.synthetic_business_id' => 0,
            'ai-providers.gemini_live_enabled' => false,
            'ai-providers.gemini_api_key' => null,
        ]);
    }

    public function test_platform_access_requires_recent_password_and_credential_changes_require_two_factor(): void
    {
        $member = User::factory()->create();
        $index = route('admin.ai.providers.index');
        $this->actingAs($member)->get($index)->assertForbidden();
        $this->actingAs(User::factory()->create(['is_platform_admin' => true]))->get($index)
            ->assertRedirect(route('password.confirm'));
        $this->withSession(['auth.password_confirmed_at' => now()->timestamp])->get($index)
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('admin/ai-providers')->where('settings.enabled', false)
                ->where('canChangeCredential', false)->where('liveAllowed', false));
        $this->put(route('admin.ai.providers.credential'), ['api_key' => self::KEY])->assertForbidden();
        $this->assertDatabaseCount('ai_credentials', 0);
        $this->post(route('admin.ai.providers.diagnostic'))->assertForbidden();
        Http::assertNothingSent();
    }

    public function test_storage_rotation_and_revocation_encrypt_real_values_and_only_return_masked_metadata(): void
    {
        $this->admin();
        $credentialUrl = route('admin.ai.providers.credential');
        $index = route('admin.ai.providers.index');
        $invalid = self::KEY.'#invalid';
        $provider = AiProvider::query()->sole();
        $this->from($index)->put($credentialUrl, ['api_key' => $invalid])
            ->assertSessionHasErrors('api_key')->assertSessionMissing('_old_input.api_key');
        $this->from($index)->put($credentialUrl, ['api_key' => self::KEY])->assertRedirect($index);
        $first = $provider->credentials()->sole();
        $this->assertSame(self::KEY, $first->secret);
        $this->assertNotSame(self::KEY, $first->getRawOriginal('secret'));
        $this->assertArrayNotHasKey('secret', $first->toArray());
        $this->get($index)->assertDontSee(self::KEY)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('credential.last_four', 'k019')->missing('credential.secret')
            ->where('canChangeCredential', true)->where('canDiagnose', false));

        $this->put($credentialUrl, ['api_key' => self::KEY.'new2'])->assertRedirect($index);
        $this->assertNull($first->refresh()->secret);
        $this->assertNotNull($first->revoked_at);
        $this->assertSame(1, $provider->credentials()->whereNull('revoked_at')->count());
        $this->delete($credentialUrl)->assertRedirect($index);
        $this->assertSame(0, $provider->credentials()->whereNull('revoked_at')->count());
        $this->assertSame(0, $provider->credentials()->whereNotNull('secret')->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai_provider.credential_revoked', 'business_id' => null]);
        $this->assertStringNotContainsString(self::KEY, json_encode(DB::table('audit_logs')->get(), JSON_THROW_ON_ERROR));
        Http::assertNothingSent();
    }

    public function test_provider_settings_are_versioned_and_reject_arbitrary_models_and_bounds(): void
    {
        $this->admin();
        $url = route('admin.ai.providers.update');
        $model = AiProvider::query()->sole();
        $settings = $this->settings();
        $this->patch($url, [
            ...$settings, 'model' => 'external.invalid', 'timeout_seconds' => 42,
            'budget' => [...$settings['budget'], 'platform_month' => -1],
        ])->assertSessionHasErrors(['model', 'timeout_seconds', 'budget.platform_month']);
        $this->assertSame(1, $model->refresh()->version);
        $this->patch($url, [...$settings, 'model' => 'gpt-4.1-mini-2025-04-14'])->assertSessionHasNoErrors();
        $this->assertSame(2, $model->refresh()->version);
        $this->assertNull($model->reasoning_effort);
        $this->assertDatabaseHas('audit_logs', ['action' => 'ai_provider.settings_updated']);
        Http::assertNothingSent();
    }

    public function test_live_default_needs_approved_synthetic_scope_and_keeps_mock_available(): void
    {
        $admin = $this->admin();
        $approved = $this->business($admin);
        $this->enable($approved);
        $this->import($approved, $admin, 'synthetic-retail.csv');
        $index = route('businesses.workflows.index', $approved);
        $this->get($index)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('modes', ['default' => 'openai', 'live' => true]));

        $outside = $this->business($admin);
        $this->import($outside, $admin, 'synthetic-retail.csv');
        $this->post(route('businesses.workflows.store', $outside), ['mode' => 'openai'])->assertSessionHasErrors('workflow');
        $this->import($approved, $admin, 'synthetic-retail.csv', append: true);
        $this->post(route('businesses.workflows.store', $approved), ['mode' => 'openai'])->assertSessionHasErrors('workflow');
        $this->get($index)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('modes', ['default' => 'mock', 'live' => false]));
        $mock = $this->start($approved, 'mock');
        $this->assertSame('mock', $mock->provider);
        Http::assertNothingSent();
    }

    public function test_openai_mode_pins_versions_and_records_only_minimized_payload_usage(): void
    {
        $admin = $this->admin();
        $business = $this->business($admin);
        $this->enable($business);
        $this->import($business, $admin, 'synthetic-retail.csv');
        Http::fake([
            self::API.'/input_tokens' => Http::response(['input_tokens' => 600]),
            self::API => fn (ProviderRequest $request) => $this->generatedReply($request),
        ]);
        $run = $this->start($business);
        $settings = $this->settings();
        $this->patch(route('admin.ai.providers.update'), [...$settings, 'model' => 'gpt-4.1-mini-2025-04-14', 'max_output_tokens' => 900])
            ->assertSessionHasNoErrors();
        $this->drain($run);
        $run->refresh();

        $this->assertSame('completed', $run->status);
        $this->assertSame('gpt-6-luna', $run->model);
        $this->assertSame(600, $run->provider_settings['max_output_tokens']);
        $this->assertSame(1, $business->reports()->count());
        Http::assertSentCount(12);
        Http::assertNotSent(fn (ProviderRequest $request) => str_contains($request->body(), 'Long-grain rice')
            || str_contains($request->body(), 'synthetic-retail.csv') || str_contains($request->body(), self::KEY));
        Http::assertSent(fn (ProviderRequest $request) => $request->url() === self::API && $request->method() === 'POST'
            && $request->hasHeader('Authorization', 'Bearer '.self::KEY) && $request['model'] === 'gpt-6-luna'
            && $request['store'] === false && $request['reasoning']['effort'] === 'none'
            && $request['max_output_tokens'] === 600 && $request['text']['format']['strict'] === true);
        $this->assertDatabaseHas('api_usage_logs', [
            'ai_workflow_id' => $run->id, 'provider' => 'openai', 'price_version' => 'luna-standard-2026-12-12',
            'model' => 'gpt-6-luna', 'provider_request_id' => 'req_fixture123', 'reserved_microusd' => 800,
            'accounted_microusd' => 123, 'status' => 'settled', 'input_tokens' => 600, 'output_tokens' => 96,
        ]);
        $this->get(route('businesses.workflows.show', [$business, $run]))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('usage.estimated_microusd', 738)->where('usage.billed_microusd', null));
        $next = $this->start($business);
        $this->assertNotSame($run->id, $next->id);
        $this->assertSame('gpt-4.1-mini-2025-04-14', $next->model);
    }

    public function test_diagnostic_is_a_single_budgeted_task_with_no_business_payload_or_report(): void
    {
        $admin = $this->admin();
        $business = $this->business($admin);
        $this->enable($business);
        Http::fake([
            self::API.'/input_tokens' => Http::response(['input_tokens' => 600]),
            self::API => fn (ProviderRequest $request) => $this->generatedReply($request),
        ]);
        $url = route('admin.ai.providers.diagnostic');
        $otherAdmin = $this->admin();
        $this->post($url)->assertSessionHasErrors('workflow');
        $this->actingAs($admin)->post($url)->assertRedirect()->assertSessionHasNoErrors();
        $workflow = $business->workflows()->sole();
        $this->assertSame('diagnostic', $workflow->purpose);
        $this->drain($workflow);
        $this->assertSame('completed', $workflow->refresh()->status);
        $this->assertSame(1, $workflow->tasks()->count());
        $this->assertDatabaseCount('strategic_plans', 0);
        $this->assertDatabaseCount('api_usage_logs', 1);
        Http::assertSentCount(2);
        foreach (Http::recorded() as [$request]) {
            $input = json_decode($request['input'], true, 16, JSON_THROW_ON_ERROR);
            $this->assertSame([], $input['evidence']);
            $this->assertSame([], $input['options']);
            $this->assertStringNotContainsString($otherAdmin->email, $request->body());
        }
    }

    public function test_run_quota_and_input_limit_both_prevent_generation(): void
    {
        $admin = $this->admin();
        $business = $this->business($admin);
        $this->enable($business);
        $url = route('admin.ai.providers.diagnostic');
        config(['ai-providers.live_ceiling.run' => 799]);
        $this->post($url)->assertRedirect()->assertSessionHasNoErrors();
        $first = $business->workflows()->sole();
        $this->drain($first);
        $this->assertSame('budget_limit', $first->refresh()->failure_code);
        Http::assertNothingSent();
        $this->assertDatabaseCount('api_usage_logs', 0);

        config(['ai-providers.live_ceiling.run' => 800]);
        Http::fake([self::API.'/input_tokens' => Http::response(['input_tokens' => 4001])]);
        $this->post($url)->assertRedirect();
        $next = $business->workflows()->latest('id')->firstOrFail();
        $this->drain($next);
        $this->assertSame('input_limit', $next->refresh()->failure_code);
        Http::assertSentCount(1);
    }

    public function test_revocation_after_token_count_prevents_the_generation_request(): void
    {
        $admin = $this->admin();
        $business = $this->business($admin);
        $this->enable($business);
        Http::fake([self::API.'/input_tokens' => function () use ($admin) {
            app(ProviderSettings::class)->revoke($admin);

            return Http::response(['input_tokens' => 600]);
        }]);
        $this->post(route('admin.ai.providers.diagnostic'))->assertRedirect();
        $workflow = $business->workflows()->sole();
        $this->drain($workflow);
        $this->assertSame('provider_disabled', $workflow->refresh()->failure_code);
        $this->assertDatabaseHas('api_usage_logs', ['status' => 'settled', 'accounted_microusd' => 0, 'error_code' => 'provider_disabled']);
        Http::assertSentCount(1);
    }

    public function test_ambiguous_provider_response_retains_reservation_without_retry(): void
    {
        $admin = $this->admin();
        $business = $this->business($admin);
        $this->enable($business);
        Http::fake([
            self::API.'/input_tokens' => Http::response(['input_tokens' => 600]),
            self::API => Http::response(['status' => 'incomplete'], 503, ['x-request-id' => 'req_fixture123']),
        ]);
        $this->post(route('admin.ai.providers.diagnostic'))->assertRedirect();
        $workflow = $business->workflows()->sole();
        $this->drain($workflow);
        $this->assertSame('provider_unavailable', $workflow->refresh()->failure_code);
        $this->assertDatabaseHas('api_usage_logs', [
            'status' => 'unknown', 'provider_request_id' => 'req_fixture123', 'accounted_microusd' => 800, 'http_status' => 503,
        ]);
        $this->assertDatabaseCount('api_usage_logs', 1);
        Http::assertSentCount(2);
    }

    public function test_live_rate_limit_has_one_bounded_retry_and_a_refusal_never_publishes(): void
    {
        $admin = $this->admin();
        $business = $this->business($admin);
        $this->enable($business);
        Http::fake([
            self::API.'/input_tokens' => Http::response(['input_tokens' => 600]),
            self::API => Http::sequence()
                ->push(['error' => ['code' => 'rate_limit_exceeded']], 429)
                ->push([
                    'status' => 'completed',
                    'output' => [['type' => 'message', 'role' => 'assistant', 'content' => [['type' => 'refusal', 'refusal' => 'Synthetic refusal']]]],
                    'usage' => ['input_tokens' => 600, 'output_tokens' => 30],
                ]),
        ]);
        $this->post(route('admin.ai.providers.diagnostic'))->assertRedirect();
        $workflow = $business->workflows()->sole();
        $this->drain($workflow);
        $this->assertSame('waiting', $workflow->refresh()->status);
        $this->assertDatabaseHas('api_usage_logs', ['attempt_no' => 1, 'error_code' => 'rate_limited', 'accounted_microusd' => 0]);
        $task = $workflow->tasks()->sole();
        $engine = app(Workflows::class);
        $job = new RunWorkflowTask($business->id, $workflow->id, $task->id, $workflow->fresh()->execution_generation, $task->fresh()->attempts + 1);
        $job->handle($engine);
        Http::assertSentCount(2);
        $this->travel(11)->seconds();
        $job->handle($engine);
        $this->assertSame('provider_refused', $workflow->refresh()->failure_code);
        $this->assertDatabaseHas('api_usage_logs', ['attempt_no' => 2, 'error_code' => 'provider_refused', 'accounted_microusd' => 90]);
        $this->assertDatabaseCount('strategic_plans', 0);
        $job->handle($engine);
        Http::assertSentCount(4);
    }

    public function test_unrestricted_live_mode_allows_custom_uploaded_csvs_and_never_falls_back_to_mock_on_error(): void
    {
        $admin = $this->admin();
        $business = $this->business($admin);
        $settings = $this->settings();
        config([
            'ai-providers.live_enabled' => true,
            'ai-providers.synthetic_business_id' => 0,
            'ai-providers.live_ceiling' => $settings['budget'],
        ]);
        $this->put(route('admin.ai.providers.credential'), ['api_key' => self::KEY])->assertSessionHasNoErrors();
        $this->patch(route('admin.ai.providers.update'), $settings)->assertSessionHasNoErrors();

        // Upload a genuinely custom CSV (not matching packaged synthetic fixture SHA-256 hashes)
        $customCsv = implode("\n", [
            'sale_id,line_id,sale_date,sku,quantity,unit_price,line_discount,unit_cost,currency,product_name,category',
            'ORD-9001,1,2026-11-01,SKU-COFFEE,14,6.50,0.00,2.10,SGD,House Cold Brew,Beverages',
            'ORD-9002,1,2026-11-02,SKU-PASTRY,22,4.80,0.00,1.40,SGD,Almond Croissant,Bakery',
            'ORD-9003,1,2026-11-03,SKU-COFFEE,19,6.50,0.00,2.10,SGD,House Cold Brew,Beverages',
        ]);
        $file = UploadedFile::fake()->createWithContent('custom-cafe-sales.csv', $customCsv);
        $imports = app(SalesImports::class);
        $import = $imports->stage($business, $admin, $file);
        $imports->preview($business, $import, new ImportOptions('cafe-pos', array_flip(array_keys(ImportOptions::FIELDS)), true, null, null));
        $imports->commit($business, $import, $admin, $import->fresh()->preview_token);

        $this->get(route('businesses.workflows.index', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('modes', ['default' => 'openai', 'live' => true])
            ->where('providerStatus.restricted_to_synthetic', false)
            ->where('providerStatus.reason', null));

        // Simulate real OpenAI responses for all AI stages using actual uploaded CSV evidence
        Http::fake([
            self::API.'/input_tokens' => Http::response(['input_tokens' => 540]),
            self::API => fn (ProviderRequest $request) => $this->generatedReply($request),
        ]);
        $run = $this->start($business, 'openai');
        $this->assertSame('openai', $run->provider);
        $this->drain($run);
        $run->refresh();
        $this->assertSame('completed', $run->status);
        $this->assertSame(1, $business->reports()->count());
        Http::assertSent(fn (ProviderRequest $request) => $request->url() === self::API);

        // Revoking credential must fail explicitly with validation error and NEVER silently fall back to mock
        $this->delete(route('admin.ai.providers.credential'))->assertRedirect();
        $this->post(route('businesses.workflows.store', $business), ['mode' => 'openai'])
            ->assertSessionHasErrors('workflow');
        $this->assertSame(1, $business->workflows()->count());
    }

    private function admin(): User
    {
        $admin = User::factory()->create([
            'is_platform_admin' => true, 'two_factor_secret' => encrypt('TESTONLY'), 'two_factor_confirmed_at' => now(),
        ]);
        $this->actingAs($admin)->withSession(['auth.password_confirmed_at' => now()->timestamp]);

        return $admin;
    }

    private function business(User $owner): Business
    {
        $business = Business::factory()->create(['currency_code' => 'SGD', 'timezone' => 'Asia/Singapore']);
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);

        return $business;
    }

    private function settings(): array
    {
        return [
            'enabled' => true, 'mode_a_default' => true, 'model' => 'gpt-6-luna', 'reasoning_effort' => 'none',
            'max_output_tokens' => 600, 'timeout_seconds' => 15, 'retry_limit' => 1,
            'budget' => ['run' => 15000, 'business_day' => 15000, 'business_month' => 15000, 'platform_day' => 15000, 'platform_month' => 15000],
        ];
    }

    private function enable(Business $business): void
    {
        $settings = $this->settings();
        config([
            'ai-providers.live_enabled' => true, 'ai-providers.synthetic_business_id' => $business->id,
            'ai-providers.live_ceiling' => $settings['budget'],
        ]);
        $this->put(route('admin.ai.providers.credential'), ['api_key' => self::KEY])->assertSessionHasNoErrors();
        $this->patch(route('admin.ai.providers.update'), $settings)->assertSessionHasNoErrors();
    }

    private function import(Business $business, User $owner, string $name, bool $append = false): void
    {
        $source = $append ? 'additional' : 'retail';
        $contents = file_get_contents(base_path('tests/Fixtures/Sales/'.$name));
        $file = UploadedFile::fake()->createWithContent($name, $append ? $contents."\n" : $contents);
        $imports = app(SalesImports::class);
        $import = $imports->stage($business, $owner, $file);
        $imports->preview($business, $import, new ImportOptions($source, array_flip(array_keys(ImportOptions::FIELDS)), true, null, null));
        $imports->commit($business, $import, $owner, $import->fresh()->preview_token);
    }

    private function start(Business $business, ?string $mode = null): AiWorkflow
    {
        $this->post(route('businesses.workflows.store', $business), ['mode' => $mode])->assertRedirect()->assertSessionHasNoErrors();

        return $business->workflows()->latest('id')->firstOrFail();
    }

    private function drain(AiWorkflow $workflow): void
    {
        $engine = app(Workflows::class);
        for ($step = 0; $step < 12; $step++) {
            $task = $workflow->tasks()->where('status', 'queued')->orderBy('id')->first();
            if ($task === null) {
                return;
            }
            (new RunWorkflowTask($workflow->business_id, $workflow->id, $task->id))->handle($engine);
        }
        $this->fail('Live workflow exceeded the expected task count.');
    }

    private function generatedReply(ProviderRequest $request): mixed
    {
        $data = json_decode($request['input'], true, 16, JSON_THROW_ON_ERROR);
        $properties = $request['text']['format']['schema']['properties'];
        $role = match (true) {
            isset($properties['accepted']) => WorkflowRole::Review,
            isset($properties['recommendations']) => WorkflowRole::Strategy,
            isset($data['options']['track_sales']) => WorkflowRole::Sales,
            default => WorkflowRole::Marketing,
        };
        $output = (new MockWorkflowProvider)->run(new WorkflowRequest(
            'test', $request['model'], $role, $data['task_revision'], $data['evidence'], $data['options'],
        ));

        return Http::response([
            'status' => 'completed',
            'output' => [['type' => 'message', 'role' => 'assistant', 'content' => [
                ['type' => 'output_text', 'text' => json_encode($output->output, JSON_THROW_ON_ERROR)],
            ]]],
            'usage' => ['input_tokens' => 600, 'output_tokens' => 96, 'output_tokens_details' => ['reasoning_tokens' => 12]],
        ], 200, ['x-request-id' => 'req_fixture123']);
    }
}

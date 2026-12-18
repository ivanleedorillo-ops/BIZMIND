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
use App\Services\Workflows\MockWorkflowProvider;
use App\Services\Workflows\WorkflowRequest;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Request as ProviderRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class GeminiProviderTest extends TestCase
{
    use RefreshDatabase;

    private const KEY = 'AIzaSyTestFreeTierKeyForBizmind0019';

    private const API_PATTERN = 'https://generativelanguage.googleapis.com/v1beta/models/*:generateContent';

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
            'ai-providers.gemini_model' => 'gemini-2.5-flash',
        ]);
    }

    public function test_gemini_free_tier_runs_custom_csv_via_env_key_with_zero_cost_and_structured_json(): void
    {
        $owner = User::factory()->create();
        $business = Business::factory()->create(['currency_code' => 'SGD', 'timezone' => 'Asia/Singapore']);
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);
        $this->importCustomCsv($business, $owner);

        config([
            'ai-providers.gemini_live_enabled' => true,
            'ai-providers.gemini_api_key' => self::KEY,
            'ai-providers.gemini_model' => 'gemini-2.5-flash',
        ]);

        $this->get(route('businesses.workflows.index', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('modes', ['default' => 'gemini', 'live' => true])
            ->where('providerStatus.gemini.live', true)
            ->where('providerStatus.gemini.free_tier', true)
            ->where('providerStatus.gemini.credential_source', 'env'));

        Http::fake([
            self::API_PATTERN => fn (ProviderRequest $request) => $this->geminiReply($request),
        ]);

        $this->post(route('businesses.workflows.store', $business), ['mode' => 'gemini'])
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $run = $business->workflows()->sole();
        $this->assertSame('gemini', $run->provider);
        $this->assertSame('gemini-2.5-flash', $run->model);
        $this->assertSame(0, $run->budget_microusd);
        $this->assertNull($run->ai_credential_id);

        $this->drain($run);
        $run->refresh();

        $this->assertSame('completed', $run->status);
        $this->assertSame(1, $business->reports()->count());

        // Verify Gemini REST contract: API key in header (never query string), thinkingConfig, no additionalProperties
        Http::assertSent(function (ProviderRequest $request) {
            return str_contains($request->url(), 'generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent')
                && ! str_contains($request->url(), self::KEY)
                && $request->hasHeader('x-goog-api-key', self::KEY)
                && $request['generationConfig']['responseMimeType'] === 'application/json'
                && ($request['generationConfig']['thinkingConfig']['thinkingBudget'] ?? null) === 0
                && ! str_contains($request->body(), 'additionalProperties')
                && ! str_contains($request->body(), 'House Cold Brew');
        });

        $this->assertDatabaseHas('api_usage_logs', [
            'ai_workflow_id' => $run->id,
            'provider' => 'gemini',
            'model' => 'gemini-2.5-flash',
            'provider_request_id' => 'resp_gemini_fixture_01',
            'reserved_microusd' => 0,
            'accounted_microusd' => 0,
            'status' => 'settled',
            'input_tokens' => 420,
            'output_tokens' => 84,
        ]);
    }

    public function test_admin_can_store_encrypted_gemini_key_and_rate_limit_retries_without_mock_fallback(): void
    {
        $admin = User::factory()->create([
            'is_platform_admin' => true,
            'two_factor_secret' => encrypt('TESTONLY'),
            'two_factor_confirmed_at' => now(),
        ]);
        $this->actingAs($admin)->withSession(['auth.password_confirmed_at' => now()->timestamp]);

        $business = Business::factory()->create(['currency_code' => 'SGD', 'timezone' => 'Asia/Singapore']);
        $business->members()->create(['user_id' => $admin->id, 'role' => BusinessRole::Owner]);
        $this->importCustomCsv($business, $admin);
        config(['ai-providers.gemini_live_enabled' => true]);

        $this->get(route('admin.ai.providers.index', ['provider' => 'gemini']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('admin/ai-providers')
                ->where('adapter', 'gemini')
                ->where('liveAllowed', true));

        // Reject invalid key prefix
        $this->put(route('admin.ai.providers.credential', ['provider' => 'gemini']), ['api_key' => 'sk-wrong-prefix-1234567890'])
            ->assertSessionHasErrors('api_key');

        // Store valid encrypted Gemini key
        $this->put(route('admin.ai.providers.credential', ['provider' => 'gemini']), ['api_key' => self::KEY])
            ->assertRedirect(route('admin.ai.providers.index', ['provider' => 'gemini']));

        $gemini = AiProvider::query()->where('adapter_key', 'gemini')->sole();
        $credential = $gemini->credentials()->sole();
        $this->assertSame(self::KEY, $credential->secret);
        $this->assertNotSame(self::KEY, $credential->getRawOriginal('secret'));

        $this->patch(route('admin.ai.providers.update', ['provider' => 'gemini']), [
            'enabled' => true,
            'mode_a_default' => true,
            'model' => 'gemini-2.5-flash-lite',
            'reasoning_effort' => 'none',
            'max_output_tokens' => 1000,
            'timeout_seconds' => 30,
            'retry_limit' => 1,
            'budget' => ['run' => 0, 'business_day' => 0, 'business_month' => 0, 'platform_day' => 0, 'platform_month' => 0],
        ])->assertSessionHasNoErrors();

        // Simulate 429 rate limit followed by 400 API_KEY_INVALID -> must retry once, then fail (never mock!)
        Log::spy();
        Http::fake([
            self::API_PATTERN => Http::sequence()
                ->push(['error' => ['code' => 429, 'message' => 'Resource has been exhausted (RPM).', 'status' => 'RESOURCE_EXHAUSTED']], 429)
                ->push([
                    'responseId' => self::KEY,
                    'error' => ['code' => 400, 'message' => 'Invalid API key '.self::KEY, 'status' => self::KEY, 'details' => [['reason' => 'API_KEY_INVALID']]],
                ], 400),
        ]);

        $this->post(route('admin.ai.providers.diagnostic', ['provider' => 'gemini']))->assertRedirect();
        $workflow = $business->workflows()->sole();
        $this->assertSame('gemini', $workflow->provider);
        $this->assertSame($credential->id, $workflow->ai_credential_id);

        $this->drain($workflow);
        $this->assertSame('waiting', $workflow->refresh()->status);

        $task = $workflow->tasks()->sole();
        $this->travel(11)->seconds();
        (new RunWorkflowTask($business->id, $workflow->id, $task->id, $workflow->fresh()->execution_generation, $task->fresh()->attempts + 1))->handle(app(Workflows::class));

        $this->assertSame('failed', $workflow->refresh()->status);
        $this->assertSame('provider_auth', $workflow->failure_code);
        $this->assertDatabaseCount('strategic_plans', 0);
        Log::shouldHaveReceived('warning')->with('Gemini provider HTTP failure.', ['status' => 400, 'failure_code' => 'provider_auth'])->once();
        $this->assertDatabaseMissing('api_usage_logs', ['provider_request_id' => self::KEY]);
    }

    public function test_gemini_503_high_demand_retries_cleanly_instead_of_failing_with_usage_unknown(): void
    {
        $owner = User::factory()->create();
        $business = Business::factory()->create(['currency_code' => 'SGD', 'timezone' => 'Asia/Singapore']);
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);
        $this->importCustomCsv($business, $owner);

        config([
            'ai-providers.gemini_live_enabled' => true,
            'ai-providers.gemini_api_key' => self::KEY,
            'ai-providers.gemini_model' => 'gemini-2.5-flash',
        ]);

        // Each 503 gets its own recorded queue attempt and releases the worker.
        $calls = 0;
        Http::fake([
            self::API_PATTERN => function (ProviderRequest $request) use (&$calls) {
                $data = json_decode($request['contents'][0]['parts'][0]['text'], true, 16, JSON_THROW_ON_ERROR);
                if (isset($data['options']['track_sales']) && ++$calls <= 2) {
                    return Http::response([
                        'error' => ['code' => 503, 'message' => 'This model is currently experiencing high demand.', 'status' => 'UNAVAILABLE'],
                    ], 503);
                }

                return $this->geminiReply($request);
            },
        ]);

        $this->post(route('businesses.workflows.store', $business), ['mode' => 'gemini'])->assertRedirect();
        $run = $business->workflows()->sole();

        $this->drain($run);
        $this->assertTrue($run->refresh()->isActive());
        $this->assertDatabaseHas('ai_tasks', [
            'ai_workflow_id' => $run->id,
            'status' => 'waiting',
            'failure_code' => 'provider_unavailable',
        ]);
        $this->assertDatabaseHas('api_usage_logs', ['ai_workflow_id' => $run->id, 'status' => 'unknown', 'http_status' => 503, 'attempt_no' => 1]);

        $this->travel(11)->seconds();
        $engine = app(Workflows::class);
        $task = $run->tasks()->where('status', 'waiting')->sole();
        (new RunWorkflowTask($business->id, $run->id, $task->id, $run->fresh()->execution_generation, $task->fresh()->attempts + 1))->handle($engine);
        $this->assertSame('waiting', $task->refresh()->status);
        $this->assertSame(2, $task->attempts);
        $this->travel(15)->seconds();
        for ($step = 0; $step < 15; $step++) {
            $task = $run->tasks()->whereIn('status', ['queued', 'waiting'])
                ->where('available_at', '<=', now())->orderBy('id')->first();
            if ($task === null) {
                break;
            }
            (new RunWorkflowTask($business->id, $run->id, $task->id, $run->fresh()->execution_generation, $task->fresh()->attempts + 1))->handle($engine);
        }

        $this->assertSame('completed', $run->refresh()->status);
        $this->assertSame(1, $business->reports()->count());
    }

    private function importCustomCsv(Business $business, User $owner): void
    {
        $csv = implode("\n", [
            'sale_id,line_id,sale_date,sku,quantity,unit_price,line_discount,unit_cost,currency,product_name,category',
            'GEM-001,1,2026-11-01,SKU-COFFEE,14,6.50,0.00,2.10,SGD,House Cold Brew,Beverages',
            'GEM-002,1,2026-11-02,SKU-PASTRY,22,4.80,0.00,1.40,SGD,Almond Croissant,Bakery',
            'GEM-003,1,2026-11-03,SKU-COFFEE,19,6.50,0.00,2.10,SGD,House Cold Brew,Beverages',
        ]);
        $file = UploadedFile::fake()->createWithContent('cafe-sales.csv', $csv);
        $imports = app(SalesImports::class);
        $import = $imports->stage($business, $owner, $file);
        $imports->preview($business, $import, new ImportOptions('cafe-pos', array_flip(array_keys(ImportOptions::FIELDS)), true, null, null));
        $imports->commit($business, $import, $owner, $import->fresh()->preview_token);
    }

    #[DataProvider('failedResponses')]
    public function test_provider_failure_metadata_and_permanent_errors(string $kind, string $code, ?int $httpStatus): void
    {
        [$business, $run] = $this->startGeminiFixture();
        Http::fake([
            self::API_PATTERN => static fn () => match ($kind) {
                'missing-model' => Http::response(['error' => ['message' => 'Model not found']], 404),
                'daily-quota' => Http::response(['error' => ['message' => 'See usage',
                    'details' => [['violations' => [['quotaId' => 'GenerateRequestsPerDayPerProjectPerModel-FreeTier']]]]]], 429),
                'timeout' => throw new ConnectionException('Fake connection timeout'),
                default => Http::response([
                    'usageMetadata' => ['promptTokenCount' => 100, 'candidatesTokenCount' => 4],
                    'candidates' => [['finishReason' => $kind === 'truncated' ? 'MAX_TOKENS' : 'STOP',
                        'content' => ['parts' => [['text' => '{PRIVATE FAKE CONTENT']]]]],
                ]),
            },
        ]);
        $this->drain($run);
        $task = $run->tasks()->where('role_code', WorkflowRole::Sales->value)->sole();
        $this->assertSame($kind === 'timeout' ? 'waiting' : 'failed', $task->status);
        $this->assertSame($code, $task->failure_code);
        $this->assertDatabaseHas('api_usage_logs', ['ai_task_id' => $task->id, 'error_code' => $code,
            'http_status' => $httpStatus, 'finish_reason' => match ($kind) {
                'truncated' => 'MAX_TOKENS', 'bad-json' => 'STOP', default => null,
            }]);
        if ($kind !== 'timeout') {
            $this->get(route('businesses.workflows.show', [$business, $run]))
                ->assertDontSee('PRIVATE FAKE CONTENT')
                ->assertDontSee(self::KEY)
                ->assertInertia(fn (AssertableInertia $page) => $page->where('failureDetails.http_status', $httpStatus)
                    ->where('failureDetails.agent', 'Jon')->where('failureDetails.attempts', 1)
                    ->where('failureDetails.resume_url', in_array($kind, ['bad-json', 'truncated'], true)
                        ? route('businesses.workflows.resume', [$business, $run]) : null));
        }
        $this->assertDatabaseCount('api_usage_logs', $kind === 'timeout' ? 2 : 1);
    }

    public static function failedResponses(): array
    {
        return [
            ['missing-model', 'provider_model', 404],
            ['daily-quota', 'provider_quota', 429],
            ['timeout', 'timeout', null],
            ['bad-json', 'invalid_json', 200],
            ['truncated', 'truncated_output', 200],
        ];
    }

    public function test_retry_hint_delays_retries_and_caps_attempts(): void
    {
        [$business, $run] = $this->startGeminiFixture();
        Http::fake([self::API_PATTERN => Http::response(['error' => ['details' => [[
            '@type' => 'type.googleapis.com/google.rpc.RetryInfo', 'retryDelay' => '18.5s',
        ]]]], 429, ['Retry-After' => '12'])]);
        $this->drain($run);
        $task = $run->tasks()->where('role_code', WorkflowRole::Sales->value)->sole();
        $this->assertSame(now()->addSeconds(19)->timestamp, $task->available_at->timestamp);
        $job = new RunWorkflowTask($business->id, $run->id, $task->id, $run->fresh()->execution_generation, $task->fresh()->attempts + 1);
        $job->handle(app(Workflows::class));
        $this->assertSame(1, $task->refresh()->attempts);
        $this->travel(19)->seconds();
        $job->handle(app(Workflows::class));
        $this->travel(19)->seconds();
        $job->handle(app(Workflows::class));
        $this->assertSame(2, $task->refresh()->attempts);
        (new RunWorkflowTask($business->id, $run->id, $task->id, $run->fresh()->execution_generation, 3))->handle(app(Workflows::class));
        $this->assertSame('failed', $run->refresh()->status);
        $this->assertSame(3, $task->refresh()->attempts);
        $job->handle(app(Workflows::class));
        $this->assertSame(3, $task->refresh()->attempts);
        $this->assertFalse($business->reports()->exists());
        $this->post(route('businesses.workflows.resume', [$business, $run]))->assertSessionHasErrors('resume');
    }

    public function test_failed_review_resumes_without_rerunning_validated_analysts_or_publishing_twice(): void
    {
        [$business, $run] = $this->startGeminiFixture();
        $first = true;
        Http::fake([self::API_PATTERN => function (ProviderRequest $request) use (&$first) {
            if ($first && str_contains($request['systemInstruction']['parts'][0]['text'], 'As Amara')) {
                $first = false;

                return Http::response(['usageMetadata' => ['promptTokenCount' => 100, 'candidatesTokenCount' => 2],
                    'candidates' => [['finishReason' => 'STOP', 'content' => ['parts' => [['text' => '{}']]]]]]);
            }

            return $this->geminiReply($request);
        }]);
        $this->drain($run);
        $this->assertSame('invalid_output', $run->refresh()->failure_code);
        $review = $run->tasks()->where('role_code', WorkflowRole::Review->value)->sole();
        $completed = $run->tasks()->where('status', 'completed')->pluck('output', 'id')->all();
        $resume = route('businesses.workflows.resume', [$business, $run]);
        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $this->actingAs($viewer)->post($resume)->assertForbidden();
        $this->actingAs(User::findOrFail($run->requested_by));

        config(['ai-providers.gemini_api_key' => self::KEY.'Different']);
        $this->post($resume)->assertSessionHasErrors('resume');
        config(['ai-providers.gemini_api_key' => self::KEY]);
        $business->increment('data_revision');
        $this->post($resume)->assertSessionHasErrors('resume');
        $business->decrement('data_revision');
        $run->update(['calculation_version' => $run->calculation_version - 1]);
        $this->post($resume)->assertSessionHasErrors('resume');
        $run->update(['calculation_version' => $run->calculation_version + 1]);
        $this->assertSame('failed', $run->refresh()->status);

        $this->post($resume)->assertRedirect(route('businesses.workflows.show', [$business, $run]));
        $this->post($resume)->assertSessionHasErrors('resume');
        $this->assertSame($completed, $run->tasks()->where('status', 'completed')->pluck('output', 'id')->all());
        $this->drain($run);
        $this->assertSame('completed', $run->refresh()->status);
        $this->assertSame(2, $review->refresh()->attempts);
        (new RunWorkflowTask($business->id, $run->id, $review->id))->handle(app(Workflows::class));
        $this->assertSame(1, $business->reports()->count());
        $this->assertSame(1, $run->events()->where('type', 'workflow_resumed')->count());
    }

    private function startGeminiFixture(): array
    {
        $owner = User::factory()->create();
        $business = Business::factory()->create(['currency_code' => 'SGD', 'timezone' => 'Asia/Singapore']);
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);
        $this->importCustomCsv($business, $owner);
        config(['ai-providers.gemini_live_enabled' => true, 'ai-providers.gemini_api_key' => self::KEY]);

        return [$business, app(Workflows::class)->start($business, $owner, 'gemini')];
    }

    private function drain(AiWorkflow $workflow): void
    {
        $engine = app(Workflows::class);
        for ($step = 0; $step < 12; $step++) {
            $task = $workflow->tasks()->where('status', 'queued')->orderBy('id')->first();
            if ($task === null) {
                return;
            }
            (new RunWorkflowTask($workflow->business_id, $workflow->id, $task->id, $workflow->fresh()->execution_generation, $task->fresh()->attempts + 1))->handle($engine);
        }
        $this->fail('Gemini workflow exceeded the expected task count.');
    }

    private function geminiReply(ProviderRequest $request): mixed
    {
        $text = $request['contents'][0]['parts'][0]['text'];
        $data = json_decode($text, true, 16, JSON_THROW_ON_ERROR);
        $properties = $request['generationConfig']['responseSchema']['properties'];
        $role = match (true) {
            str_contains($request['systemInstruction']['parts'][0]['text'], 'As Amara') => WorkflowRole::Review,
            isset($properties['recommendations']) => WorkflowRole::Strategy,
            isset($data['options']['track_sales']) => WorkflowRole::Sales,
            default => WorkflowRole::Marketing,
        };
        $output = (new MockWorkflowProvider)->run(new WorkflowRequest(
            'test', 'gemini-2.5-flash', $role, $data['task_revision'], $data['evidence'], $data['options'],
        ));
        $payload = $output->output;
        if ($role === WorkflowRole::Review) {
            $payload = [];
            foreach ($data['options'] as $id => $analyst) {
                $payload[$id] = in_array($id, $output->output['accepted'], true) ? 'accept'
                    : (in_array($analyst, $output->output['revise'], true) ? 'revise' : 'reject');
            }
            $payload = (object) $payload;
        }

        return Http::response([
            'candidates' => [[
                'content' => [
                    'role' => 'model',
                    'parts' => [['text' => json_encode($payload, JSON_THROW_ON_ERROR)]],
                ],
                'finishReason' => 'STOP',
            ]],
            'usageMetadata' => [
                'promptTokenCount' => 420,
                'candidatesTokenCount' => 84,
                'totalTokenCount' => 504,
            ],
            'responseId' => 'resp_gemini_fixture_01',
        ], 200);
    }
}

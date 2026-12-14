<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Events\HqActivityAvailable;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Models\User;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\HqActivity;
use App\Services\Workflows\Workflows;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class HeadquartersTest extends TestCase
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
        config([
            'hq.enabled' => true, 'hq.realtime' => true,
            'broadcasting.connections.reverb.key' => 'test-hq-key',
            'broadcasting.connections.reverb.secret' => 'fake-hq-signing-secret',
            'broadcasting.connections.reverb.app_id' => 'test-hq-app',
        ]);
        Queue::fake();
        Storage::fake('sales_imports');
        Event::fake([HqActivityAvailable::class]);
    }

    public function test_headquarters_and_ordered_replay_are_scoped_to_members_and_expose_safe_data(): void
    {
        [$business, $owner, $workflow] = $this->start();
        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $hq = route('businesses.workflows.hq', [$business, $workflow]);
        $events = route('businesses.workflows.events', [$business, $workflow, 'hq' => 1, 'after' => 1]);
        $this->actingAs($viewer)->get($hq)->assertInertia(fn (AssertableInertia $page) => $page
            ->component('businesses/workflows/headquarters')->where('snapshot.tasks.0.role_code', 'A01')
            ->where('events.1.task_id', $workflow->tasks()->sole()->id)
            ->where('socket.key', 'test-hq-key')->missing('socket.secret'));
        $this->getJson($events)->assertOk()->assertJsonPath('events.0.sequence', 2)
            ->assertJsonPath('events.0.role_code', 'A01')->assertJsonPath('hq.usage.input_tokens', 0)
            ->assertJsonPath('hq.documents.report', null)->assertJsonMissingPath('hq.evidence')
            ->assertJsonMissingPath('hq.tasks.0.lease_token')
            ->assertHeader('Cache-Control', 'no-store, private');

        $platform = User::factory()->create(['is_platform_admin' => true]);
        $this->actingAs($platform)->get($hq)->assertNotFound();
        $this->getJson($events)->assertNotFound();
        $another = Business::factory()->create();
        $another->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner)->get(route('businesses.workflows.hq', [$another, $workflow]))->assertNotFound();
    }

    public function test_channel_authentication_requires_current_membership_and_rotates_after_removal(): void
    {
        [$business, $owner, $workflow] = $this->start();
        $viewer = User::factory()->create();
        $member = $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $activity = app(HqActivity::class);
        $channel = $activity->channel($business->id, $workflow->id);
        $auth = route('hq.broadcast.auth');
        $body = ['socket_id' => '12.45', 'channel_name' => 'private-'.$channel];
        $signature = hash_hmac('sha256', $body['socket_id'].':'.$body['channel_name'], 'fake-hq-signing-secret');
        $this->actingAs($viewer)->postJson($auth, $body)->assertOk()->assertExactJson(['auth' => 'test-hq-key:'.$signature]);
        $this->postJson($auth, [...$body, 'channel_name' => $channel])->assertUnprocessable();
        $this->actingAs(User::factory()->create())->postJson($auth, $body)->assertForbidden();
        $this->actingAs($owner)->delete(route('businesses.members.destroy', [$business, $member]))->assertRedirect();

        $rotated = $activity->channel($business->id, $workflow->id);
        $this->assertNotSame($channel, $rotated);
        $this->postJson($auth, $body)->assertForbidden();
        $body['channel_name'] = 'private-'.$rotated;
        $this->postJson($auth, $body)->assertOk();
        $this->actingAs($viewer)->postJson($auth, $body)->assertForbidden();
        $this->getJson(route('businesses.workflows.events', [$business, $workflow, 'hq' => 1]))->assertNotFound();
    }

    public function test_disabling_headquarters_preserves_workflow_and_original_replay(): void
    {
        [$business, $owner, $workflow] = $this->start();
        config(['hq.enabled' => false]);
        $url = route('businesses.workflows.show', [$business, $workflow]);
        $this->actingAs($owner)->get($url)->assertInertia(fn (AssertableInertia $page) => $page->where('hqUrl', null));
        $this->get(route('businesses.workflows.hq', [$business, $workflow]))->assertNotFound();
        $this->get(route('businesses.headquarters', $business))->assertNotFound();
        $this->getJson(route('businesses.headquarters.current', $business))->assertNotFound();
        $this->getJson(route('businesses.workflows.events', [$business, $workflow]))->assertOk()->assertJsonCount(2, 'events');
        $this->getJson(route('businesses.workflows.events', [$business, $workflow, 'hq' => 1]))->assertNotFound();
        $this->postJson(route('hq.broadcast.auth'))->assertNotFound();
    }

    public function test_business_office_opens_before_a_run_and_follows_the_latest_authorized_analysis(): void
    {
        [$business, $owner] = $this->business();
        $office = route('businesses.headquarters', $business);
        $current = route('businesses.headquarters.current', $business);
        $this->actingAs($owner)->get($office)->assertInertia(fn (AssertableInertia $page) => $page
            ->component('businesses/workflows/headquarters')->where('workflow', null)->where('snapshot', null)
            ->where('socket', null)->where('followUrl', route('businesses.headquarters.current', $business, absolute: false)));
        $this->getJson($current)->assertOk()->assertExactJson(['workflow_id' => null]);
        Queue::assertNothingPushed();

        $workflow = app(Workflows::class)->start($business, $owner, 'mock');
        $this->getJson($current)->assertOk()->assertExactJson(['workflow_id' => $workflow->id])
            ->assertHeader('Cache-Control', 'no-store, private');
        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $this->actingAs($viewer)->get($office)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workflow.id', $workflow->id)->where('snapshot.tasks.0.role_code', 'A01'));

        $this->actingAs(User::factory()->create())->get($office)->assertNotFound();
        $this->getJson($current)->assertNotFound();
    }

    public function test_notifications_are_sent_only_after_commit_and_have_no_workflow_payload(): void
    {
        [$business, $owner] = $this->business();
        $engine = app(Workflows::class);
        DB::beginTransaction();
        $engine->start($business, $owner);
        Event::assertNotDispatched(HqActivityAvailable::class);
        DB::rollBack();
        Event::assertNotDispatched(HqActivityAvailable::class);
        $this->assertSame(0, $business->workflows()->count());

        $workflow = $engine->start($business, $owner);
        $expected = 'private-'.app(HqActivity::class)->channel($business->id, $workflow->id);
        Event::assertDispatched(HqActivityAvailable::class, fn (HqActivityAvailable $event) => $event->broadcastOn()->name === $expected
            && $event->broadcastAs() === 'workflow.activity' && $event->broadcastWith() === []);
    }

    public function test_millisecond_timing_stage_metadata_and_office_provider_modes_are_exposed_safely(): void
    {
        [$business, $owner, $workflow] = $this->start();
        $engine = app(Workflows::class);
        while ($task = $workflow->tasks()->where('status', 'queued')->orderBy('id')->first()) {
            $engine->run($business->id, $workflow->id, $task->id);
        }
        $workflow->refresh();

        $this->assertSame('completed', $workflow->status);
        $this->assertNotNull($workflow->started_at_ms);
        $this->assertNotNull($workflow->finished_at_ms);
        $this->assertGreaterThanOrEqual($workflow->started_at_ms, $workflow->finished_at_ms);

        $response = $this->actingAs($owner)
            ->getJson(route('businesses.workflows.events', [$business, $workflow, 'hq' => 1]))
            ->assertOk();

        $payload = $response->json();
        $this->assertSame($workflow->id, $payload['hq']['workflow_id']);
        $this->assertSame('mock', $payload['hq']['provider']);
        $this->assertIsInt($payload['server_time_ms']);
        $this->assertIsInt($payload['hq']['started_at_ms']);
        $this->assertIsInt($payload['hq']['finished_at_ms']);
        $this->assertGreaterThan(0, count($payload['events']));
        $this->assertIsInt($payload['events'][0]['at_ms']);
        $this->assertSame('queued', $payload['events'][0]['stage']);
        $this->assertIsString($payload['events'][0]['description']);
        $this->assertSame('publishing', end($payload['events'])['stage']);
        $this->assertIsString($payload['hq']['queue_driver']);
        foreach ($payload['hq']['tasks'] as $task) {
            $this->assertIsInt($task['started_at_ms']);
            $this->assertIsInt($task['completed_at_ms']);
            $this->assertGreaterThanOrEqual($task['started_at_ms'], $task['completed_at_ms']);
            $this->assertArrayHasKey('request_id', $task);
            $this->assertArrayNotHasKey('lease_token', $task);
        }
    }

    /** @return array{Business, User, AiWorkflow} */
    private function start(): array
    {
        [$business, $owner] = $this->business();

        return [$business, $owner, app(Workflows::class)->start($business, $owner)];
    }

    /** @return array{Business, User} */
    private function business(): array
    {
        $business = Business::factory()->create(['currency_code' => 'SGD', 'timezone' => 'Asia/Singapore']);
        $owner = User::factory()->create();
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);
        $file = new UploadedFile(base_path('tests/Fixtures/Sales/synthetic-retail.csv'), 'synthetic-retail.csv', 'text/csv', null, true);
        $service = app(SalesImports::class);
        $import = $service->stage($business, $owner, $file);
        $service->preview($business, $import, new ImportOptions('retail', array_flip(array_keys(ImportOptions::FIELDS)), true, null, null));
        $service->commit($business, $import, $owner, $import->fresh()->preview_token);

        return [$business, $owner];
    }
}

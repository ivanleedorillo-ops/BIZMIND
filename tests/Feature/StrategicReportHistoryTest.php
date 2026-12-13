<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Jobs\RunWorkflowTask;
use App\Models\Business;
use App\Models\User;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class StrategicReportHistoryTest extends TestCase
{
    use RefreshDatabase;

    protected function beforeRefreshingDatabase(): void
    {
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
    }

    public function test_archived_reports_keep_their_forecast_and_analytics_pinned_after_later_imports(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-12 12:00:00', 'Asia/Singapore'));
        config(['hq.realtime' => false]);
        Storage::fake('sales_imports');
        Queue::fake();
        $business = Business::factory()->create(['currency_code' => 'SGD', 'timezone' => 'Asia/Singapore']);
        $owner = User::factory()->create();
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);
        $this->import($business, $owner, 'synthetic-weekly-forecast.csv', 'weekly', ['2025-12-08', '2026-12-06']);
        $engine = app(Workflows::class);
        $workflow = $engine->start($business, $owner, 'mock');
        for ($step = 0; $step < 7; $step++) {
            $task = $workflow->tasks()->where('status', 'queued')->oldest('id')->firstOrFail();
            (new RunWorkflowTask($business->id, $workflow->id, $task->id))->handle($engine);
        }
        $workflow->refresh();
        $report = $business->reports()->sole();
        $reference = $report->content['evidence']['items']['sales.revenue']['value'];
        $this->import($business, $owner, 'synthetic-retail.csv', 'retail');
        $this->assertSame(2, $business->refresh()->data_revision);

        $url = route('businesses.reports.show', [$business, $report]);
        $archive = route('businesses.reports.index', $business);
        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $this->actingAs($viewer)->get($archive)->assertInertia(fn (AssertableInertia $page) => $page
            ->component('businesses/workflows/reports')->has('reports.data', 1)
            ->where('reports.data.0.revision', 1)->where('reports.data.0.url', $url));
        $this->get($archive.'?mode=openai')->assertInertia(fn (AssertableInertia $page) => $page
            ->has('reports.data', 0)->where('mode', 'openai'));
        $this->get($archive.'?mode=mock')->assertInertia(fn (AssertableInertia $page) => $page
            ->has('reports.data', 1)->where('mode', 'mock'));
        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page
            ->component('businesses/workflows/report')->where('workflow.revision', 1)
            ->where('context.sales.revenue', $reference)->where('context.forecast.eligibleWeeks', 52)
            ->has('context.forecast.projection', 4)->where('context.forecast.projection.0.from', '2026-12-07')
            ->where('context.sources.0.name', 'synthetic-weekly-forecast.csv')
            ->missing('context.sources.0.private_storage_key')
            ->where('forecastUrl', route('businesses.forecasts.show', [$business, $workflow->forecast_id])));

        $outsider = User::factory()->create(['is_platform_admin' => true]);
        $this->actingAs($outsider)->get($archive)->assertNotFound();
        $this->get($url)->assertNotFound();
    }

    /** @param array{string, string}|null $coverage */
    private function import(Business $business, User $owner, string $name, string $source, ?array $coverage = null): void
    {
        $file = new UploadedFile(base_path('tests/Fixtures/Sales/'.$name), $name, 'text/csv', null, true);
        $service = app(SalesImports::class);
        $import = $service->stage($business, $owner, $file);
        $service->preview($business, $import, new ImportOptions($source, array_flip(array_keys(ImportOptions::FIELDS)), true, $coverage[0] ?? null, $coverage[1] ?? null));
        $service->commit($business, $import, $owner, $import->fresh()->preview_token);
    }
}

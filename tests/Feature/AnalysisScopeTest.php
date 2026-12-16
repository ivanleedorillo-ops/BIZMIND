<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Jobs\RunWorkflowTask;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Models\BusinessType;
use App\Models\StrategicPlan;
use App\Models\User;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class AnalysisScopeTest extends TestCase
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
        $this->travelTo(CarbonImmutable::parse('2026-12-15 10:00:00', 'Asia/Manila'));
        Queue::fake();
        Storage::fake('sales_imports');
    }

    /** @return array{Business, User} */
    private function makeBusiness(string $name = 'DailyMart'): array
    {
        $type = BusinessType::query()->firstOrCreate(['code' => 'retail'], ['name' => 'Retail']);
        $business = Business::factory()->for($type)->create([
            'name' => $name,
            'currency_code' => 'PHP',
            'timezone' => 'Asia/Manila',
        ]);
        $user = User::factory()->create();
        $business->members()->create(['user_id' => $user->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($user);

        return [$business, $user];
    }

    private function dailyCsv(string $start, int $days): string
    {
        $rows = ['sale_id,line_id,sale_date,sku,product_name,category,quantity,unit_price,line_discount,unit_cost,currency'];
        $date = CarbonImmutable::parse($start, 'UTC');
        for ($i = 0; $i < $days; $i++) {
            $day = $date->addDays($i)->toDateString();
            $rows[] = "S{$i},1,{$day},SKU-1,Test Product,General,1,100.00,0.00,60.00,PHP";
        }

        return implode("\n", $rows)."\n";
    }

    private function importCsv(Business $business, User $owner, string $name, string $csv): void
    {
        $result = app(SalesImports::class)->smartImport(
            $business,
            $owner,
            UploadedFile::fake()->createWithContent($name, $csv),
            allowAi: false,
        );
        $this->assertTrue($result['auto_committed'], 'Fixture should be committed before analysis.');
        $business->refresh();
    }

    /** @return array{0: AiWorkflow, 1: StrategicPlan} */
    private function completeWorkflow(Business $business, array $payload = []): array
    {
        $this->post(route('businesses.workflows.store', $business), $payload)
            ->assertRedirect()
            ->assertSessionHasNoErrors();

        $workflow = $business->workflows()->latest('id')->firstOrFail();
        for ($step = 0; $step < 25; $step++) {
            $task = $workflow->tasks()
                ->whereIn('status', ['queued', 'waiting'])
                ->where('available_at', '<=', now())
                ->orderBy('id')
                ->first();
            if ($task === null) {
                break;
            }
            (new RunWorkflowTask($workflow->business_id, $workflow->id, $task->id))->handle(app(Workflows::class));
        }

        $workflow->refresh();
        $this->assertSame('completed', $workflow->status);

        return [$workflow, $business->reports()->where('ai_workflow_id', $workflow->id)->sole()];
    }

    public function test_ninety_day_scope_is_persisted_and_drives_snapshot_cover_and_runs_page(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->importCsv($business, $owner, 'year.csv', $this->dailyCsv('2025-12-01', 365));

        [$workflow, $plan] = $this->completeWorkflow($business, ['period' => '90d']);

        $this->assertSame('90d', $workflow->analysis_preset);
        $this->assertSame('2026-09-02', $workflow->analysis_from);
        $this->assertSame('2026-11-30', $workflow->analysis_to);
        $this->assertSame(90, (int) $workflow->analysis_days);

        $snapshot = $business->analyticsResults()->findOrFail($workflow->analytics_result_id);
        $this->assertSame('2026-09-02', $snapshot->date_from);
        $this->assertSame('2026-11-30', $snapshot->date_to);
        $this->assertSame(90, $snapshot->metrics_and_provenance['days']);

        $cover = $plan->content['consultancy']['cover'];
        $this->assertSame('90d', $cover['analysis_scope']['preset']);
        $this->assertSame('Last 90 days', $cover['analysis_scope']['label']);
        $this->assertSame('2026-09-02', $cover['period_from']);
        $this->assertSame('2026-11-30', $cover['period_to']);
        $this->assertSame(90, $cover['period_days']);

        $this->get(route('businesses.workflows.index', $business))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('businesses/workflows/index')
                ->has('periods', 9)
                ->where('periods.0.value', 'auto')
                ->where('runs.data.0.period.preset', '90d')
                ->where('runs.data.0.period.label', 'Last 90 days')
                ->where('periodRange.min', '2025-12-01')
                ->where('periodRange.max', '2026-11-30'));
    }

    public function test_custom_period_is_validated_and_persisted(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->importCsv($business, $owner, 'year.csv', $this->dailyCsv('2025-12-01', 365));

        $this->post(route('businesses.workflows.store', $business), [
            'period' => 'custom', 'from' => '2026-11-30', 'to' => '2026-11-01',
        ])->assertSessionHasErrors('to');
        $this->post(route('businesses.workflows.store', $business), ['period' => 'custom'])
            ->assertSessionHasErrors(['from', 'to']);
        $this->post(route('businesses.workflows.store', $business), ['period' => 'bogus'])
            ->assertSessionHasErrors('period');
        $this->post(route('businesses.workflows.store', $business), [
            'period' => 'custom', 'from' => '2024-01-01', 'to' => '2024-01-31',
        ])->assertSessionHasErrors('period');

        $this->assertSame(0, $business->workflows()->count());

        [$workflow, $plan] = $this->completeWorkflow($business, [
            'period' => 'custom', 'from' => '2026-01-01', 'to' => '2026-01-31',
        ]);

        $this->assertSame('custom', $workflow->analysis_preset);
        $this->assertSame('2026-01-01', $workflow->analysis_from);
        $this->assertSame('2026-01-31', $workflow->analysis_to);
        $this->assertSame(31, (int) $workflow->analysis_days);
        $this->assertSame('day', $workflow->analysis_group);
        $this->assertSame('2026-01-01', $plan->content['consultancy']['cover']['period_from']);
        $this->assertSame('2026-01-31', $plan->content['consultancy']['cover']['period_to']);
    }

    public function test_each_period_has_its_own_fingerprint_and_only_matching_completed_runs_are_reused(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->importCsv($business, $owner, 'year.csv', $this->dailyCsv('2025-12-01', 365));

        [$thirty] = $this->completeWorkflow($business, ['period' => '30d']);

        // Repeating the same scope reuses the completed run.
        $this->post(route('businesses.workflows.store', $business), ['period' => '30d'])
            ->assertRedirect()
            ->assertSessionHasNoErrors();
        $this->assertSame(1, $business->workflows()->count());

        // A different scope must create a distinct run with a distinct fingerprint.
        $this->post(route('businesses.workflows.store', $business), ['period' => '12m'])
            ->assertRedirect()
            ->assertSessionHasNoErrors();
        $workflows = $business->workflows()->orderBy('id')->get();
        $this->assertCount(2, $workflows);
        $this->assertNotSame($workflows[0]->fingerprint, $workflows[1]->fingerprint);
        $this->assertNotSame($thirty->id, $workflows[1]->id);
        $this->assertSame('12m', $workflows[1]->analysis_preset);
        $this->assertSame('2025-12-01', $workflows[1]->analysis_from);
    }

    public function test_harvestmart_year_to_date_growth_is_withheld_when_prior_coverage_is_unequal(): void
    {
        [$business, $owner] = $this->makeBusiness('HarvestMart');
        $path = base_path('tests/Fixtures/HarvestMart_12_Month_Strategic_Business_Test.csv');
        $result = app(SalesImports::class)->smartImport(
            $business,
            $owner,
            new UploadedFile($path, basename($path), 'text/csv', null, true),
            allowAi: false,
        );
        $this->assertTrue($result['auto_committed']);
        $business->refresh();

        [$workflow, $plan] = $this->completeWorkflow($business, ['period' => 'ytd']);

        $snapshot = $business->analyticsResults()->findOrFail($workflow->analytics_result_id);
        $this->assertSame('2026-01-01', $snapshot->date_from);
        $this->assertSame('2026-11-30', $snapshot->date_to);
        $this->assertSame('incomparable', $snapshot->metrics_and_provenance['growth_status']);
        $this->assertNull($snapshot->metrics_and_provenance['growth']);
        $this->assertNull($snapshot->metrics_and_provenance['provisional_growth']);
        $this->assertSame(334, $snapshot->metrics_and_provenance['growth_coverage']['current_recorded_days']);
        $this->assertSame(0, $snapshot->metrics_and_provenance['growth_coverage']['previous_recorded_days']);
        $this->assertSame('2025-01-01', $snapshot->metrics_and_provenance['previous']['from']);
        $this->assertSame('2025-11-30', $snapshot->metrics_and_provenance['previous']['to']);
        $this->assertFalse($snapshot->metrics_and_provenance['growth_coverage']['comparable']);
        $this->get(route('businesses.analytics.index', ['business' => $business, 'preset' => 'ytd']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.growth_status', 'incomparable')
                ->where('snapshot.data.provisional_growth', null)
                ->where('snapshot.data.previous.from', '2025-01-01'));
        $this->get(route('businesses.headquarters', ['business' => $business, 'panel' => 'analytics', 'preset' => '6m']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('workspace.content.snapshot.from', '2026-06-01')
                ->where('workspace.content.snapshot.data.previous.from', '2025-12-01')
                ->where('workspace.content.snapshot.data.previous.to', '2026-05-31'));

        $comparison = $plan->content['consultancy']['sales_intelligence']['comparisons'][0];
        $this->assertSame('full_window', $comparison['key']);
        $this->assertSame('incomparable', $comparison['status']);
        $this->assertNull($comparison['growth_pct']);
        $this->assertStringContainsString('334/334 days versus 0/334 days', $comparison['note']);
        $findingTitles = array_column($plan->content['consultancy']['executive_summary']['key_findings'], 'title');
        $this->assertContains('Growth comparability safeguard', $findingTitles);

        // The complete annual and latest-30-day windows remain usable.
        $sales = app(SalesAnalytics::class);
        $annual = app(AnalyticsSnapshots::class)->load(
            $business,
            new SalesWindow('2025-12-01', '2026-11-30', 'week', null),
            $sales->sources($business),
        );
        $this->assertNull($annual->metrics_and_provenance['growth']);
        $this->assertSame('unavailable', $annual->metrics_and_provenance['growth_status']);

        $latest = app(AnalyticsSnapshots::class)->load(
            $business,
            new SalesWindow('2026-11-01', '2026-11-30', 'day', null),
            $sales->sources($business),
        );
        $this->assertSame('provisional', $latest->metrics_and_provenance['growth_status']);
        $this->assertNull($latest->metrics_and_provenance['growth']);
        $this->assertSame('-0.51', $latest->metrics_and_provenance['provisional_growth']);
    }

    public function test_calendar_comparisons_preserve_month_ends_and_clamp_leap_day(): void
    {
        $ytd = new SalesWindow('2024-01-01', '2024-02-29', 'day', null, 'ytd');
        $this->assertSame('2023-01-01', SalesWindow::date($ytd->previousFirstDay)->toDateString());
        $this->assertSame('2023-02-28', SalesWindow::date($ytd->previousLastDay)->toDateString());
        $this->assertSame(60, $ytd->days);
        $this->assertSame(59, $ytd->previousDays);

        $half = new SalesWindow('2026-06-01', '2026-11-30', 'month', null, '6m');
        $this->assertSame('2025-12-01', SalesWindow::date($half->previousFirstDay)->toDateString());
        $this->assertSame('2026-05-31', SalesWindow::date($half->previousLastDay)->toDateString());
        $this->assertSame(183, $half->days);
        $this->assertSame(182, $half->previousDays);
    }
}

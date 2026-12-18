<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\DataImport;
use App\Models\User;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\Forecasting\RevenueForecasts;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class RevenueForecastTest extends TestCase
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
        Storage::fake('sales_imports');
    }

    public function test_empty_history_and_cutoff_validation_use_the_business_timezone(): void
    {
        [$business] = $this->makeBusiness();
        $url = route('businesses.forecasts.index', $business);
        $this->travelTo(CarbonImmutable::parse('2026-12-06 16:01:00', 'UTC'));

        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page
            ->component('businesses/forecasts')
            ->where('forecast.cutoff', '2026-12-06')
            ->where('forecast.status', 'insufficient_history')
            ->where('forecast.data.reason', 'no_sources')
            ->where('forecast.data.eligible_weeks', 0)
            ->has('forecast.data.projection', 0));

        $this->get($url.'?through=2026-12-05')->assertSessionHasErrors('through');
        $this->get($url.'?through=2026-12-13')->assertSessionHasErrors('through');
        $this->get($url.'?source=unknown')->assertSessionHasErrors('source');

        $this->travelTo(CarbonImmutable::parse('2026-12-06 15:59:00', 'UTC'));
        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page->where('forecast.cutoff', '2026-11-29'));
    }

    public function test_a_partial_week_breaks_coverage_and_a_prior_cutoff_includes_confirmed_zeros(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->import($business, $owner, 'counter', ['A,1,2026-08-10,X,1,20,,,SGD,Sample,Demo'], '2026-08-10', '2026-11-29');
        $this->import($business, $owner, 'counter', ['B,1,2026-12-01,X,1,40,,,SGD,Sample,Demo'], '2026-12-01', '2026-12-06');

        $this->get(route('businesses.forecasts.index', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('forecast.cutoff', '2026-11-29')->where('forecast.status', 'ready')->where('forecast.basis', 'confirmed'));

        $this->get(route('businesses.forecasts.index', ['business' => $business, 'basis' => 'confirmed']))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('forecast.data.reason', 'cutoff_unconfirmed')
            ->where('forecast.data.eligible_weeks', 0)
            ->where('forecast.data.history.155.confirmed_days', 6)
            ->where('forecast.data.history.155.revenue', null)
            ->has('forecast.data.models', 0));

        $this->get(route('businesses.forecasts.index', [$business, 'through' => '2026-11-29']))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('forecast.status', 'ready')->where('forecast.data.eligible_weeks', 16)
            ->where('forecast.data.model', 'naive')->where('forecast.data.models.0.mape', null)
            ->where('forecast.data.projection.0.from', '2026-11-30')
            ->where('forecast.data.holdout.3.actual', '0.00')
            ->where('forecast.data.projection.0.value', '0.00'));

        $this->get(route('businesses.forecasts.index', [$business, 'through' => '2026-11-22', 'basis' => 'confirmed']))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('forecast.data.reason', 'short_history')->where('forecast.data.eligible_weeks', 15));
    }

    public function test_recently_generated_forecast_on_old_actuals_has_stale_source_and_expired_projections(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->import($business, $owner, 'counter', ['A,1,2025-11-30,X,1,20,,,SGD,Sample,Demo'], '2025-08-11', '2025-11-30');

        $this->get(route('businesses.forecasts.index', [$business, 'through' => '2025-11-30', 'source' => 'counter']))->assertInertia(
            fn (AssertableInertia $page) => $page->where('forecast.status', 'ready')
                ->where('forecast.review.generated_date', '2026-12-12')
                ->where('forecast.review.latest_confirmed_date', '2025-11-30')
                ->where('forecast.review.cutoff_status', 'aligned')
                ->where('forecast.review.generation_status', 'fresh')
                ->where('forecast.review.dataset_status', 'stale')
                ->where('forecast.review.status', 'stale')
                ->where('forecast.review.calendar_status', 'expired')
                ->where('forecast.review.elapsed_periods', 4)
                ->where('forecast.review.upcoming_total', null),
        );
    }

    public function test_synthetic_forecast_is_reused_and_remains_pinned_when_source_coverage_changes(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $csv = file(base_path('tests/Fixtures/Sales/synthetic-weekly-forecast.csv'), FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
        $this->assertIsArray($csv);
        $import = $this->import($business, $owner, 'counter', array_slice($csv, 1), '2025-12-08', '2026-12-06');
        $index = route('businesses.forecasts.index', $business);

        $this->get($index)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('forecast.status', 'ready')->where('forecast.revision', 1)
            ->where('forecast.data.eligible_weeks', 52)->where('forecast.data.training_weeks', 48)
            ->has('forecast.data.models', 3)->has('forecast.data.holdout', 4)->has('forecast.data.projection', 4)
            ->where('forecast.data.holdout.0.from', '2026-11-09')
            ->where('forecast.data.holdout.3.actual', '186.00')
            ->where('forecast.data.projection.0.from', '2026-12-07')
            ->where('forecast.data.projection.3.to', '2027-01-03')
            ->where('forecast.data.range_blocks', 9)
            ->where('forecast.data.projection.0.lower', fn ($lower) => is_string($lower)));
        $original = $business->forecasts()->sole();
        $this->get($index)->assertInertia(fn (AssertableInertia $page) => $page->where('forecast.id', $original->id));
        $snapshotUrl = route('businesses.analytics.show', [$business, $original->analyticsResult]);
        $this->get($snapshotUrl)->assertInertia(fn (AssertableInertia $page) => $page->where('snapshot.data.sources.0.id', $import->id));

        $this->import($business, $owner, 'online', ['ONLINE,1,2026-12-06,X,1,30,,,SGD,Sample,Demo']);
        $this->get($index)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('forecast.revision', 2)->where('forecast.status', 'insufficient_history'));
        $this->get(route('businesses.forecasts.index', [$business, 'source' => 'counter']))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('forecast.revision', 2)->where('forecast.status', 'ready')->where('forecast.source', 'counter'));
        $this->get(route('businesses.forecasts.show', [$business, $original]))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('forecast.revision', 1)->where('forecast.latest_revision', 2)->where('forecast.status', 'ready')
            ->where('forecast.data', $original->forecast_and_evaluation)->where('analyticsUrl', $snapshotUrl));
    }

    public function test_a_selected_historical_source_defaults_to_its_last_completed_sunday(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->import($business, $owner, 'history', ['A,1,2026-06-30,X,1,20,,,SGD,Sample,Demo'], '2026-02-23', '2026-06-30');
        $this->import($business, $owner, 'recent', ['B,1,2026-12-06,X,1,40,,,SGD,Sample,Demo'], '2026-12-01', '2026-12-06');

        $this->get(route('businesses.headquarters', ['business' => $business, 'panel' => 'forecast', 'source' => 'history']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('workspace.content.forecast.cutoff', '2026-06-28')
                ->where('workspace.content.forecast.status', 'ready')
                ->where('workspace.content.forecast.source', 'history')
                ->where('workspace.content.forecast.review.generated_date', '2026-12-12')
                ->where('workspace.content.forecast.review.latest_sales_date', '2026-06-30')
                ->where('workspace.content.forecast.review.cutoff_lag_days', 2)
                ->where('workspace.content.forecast.review.cutoff_status', 'aligned')
                ->where('workspace.content.forecast.review.dataset_age_days', 165)
                ->where('workspace.content.forecast.review.periods.0.status', 'elapsed_actuals_unavailable')
                ->where('workspace.content.forecast.review.periods.0.actual', null)
                ->where('workspace.content.forecast.review.upcoming_total', null));

        $this->get(route('businesses.forecasts.index', ['business' => $business, 'source' => 'history', 'through' => '2026-12-06', 'basis' => 'confirmed']))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('forecast.data.reason', 'cutoff_unconfirmed'));
    }

    public function test_a_committed_export_without_coverage_shows_its_actual_sales_dates(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->import($business, $owner, 'sales', [
            'A,1,2025-01-01,X,1,20,,,SGD,Sample,Demo',
            'B,1,2026-06-30,X,1,40,,,SGD,Sample,Demo',
        ]);

        $url = route('businesses.headquarters', ['business' => $business, 'panel' => 'forecast', 'source' => 'sales']);
        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workspace.content.forecast.status', 'insufficient_history')
            ->where('workspace.content.forecast.data.eligible_weeks', 0)
            ->where('workspace.content.coverage.firstSale', '2025-01-01')
            ->where('workspace.content.coverage.lastSale', '2026-06-30')
            ->where('workspace.content.coverage.confirmedThrough', null));
    }

    public function test_unconfirmed_recorded_sales_forecast_defaults_to_the_latest_usable_week(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $monday = CarbonImmutable::parse('2026-03-09', 'UTC');
        $rows = [];
        for ($week = 0; $week < 16; $week++) {
            $date = $monday->addWeeks($week)->toDateString();
            $rows[] = "W{$week},1,{$date},X,1,20,,,SGD,Sample,Demo";
        }
        $rows[] = 'AFTER-GAP,1,2026-07-12,X,1,99,,,SGD,Sample,Demo';
        $import = $this->import($business, $owner, 'sales', $rows);
        $url = route('businesses.headquarters', ['business' => $business, 'panel' => 'forecast', 'source' => 'sales', 'through' => '2026-12-06']);

        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workspace.content.forecast.basis', 'recorded')
            ->where('workspace.content.forecast.cutoff', '2026-06-28')
            ->where('workspace.content.forecast.status', 'ready')
            ->where('workspace.content.forecast.data.eligible_weeks', 16)
            ->where('workspace.content.forecast.data.history.0.confirmed_days', 0)
            ->where('workspace.content.forecast.data.projection.0.from', '2026-06-29')
            ->where('workspace.content.forecast.data.projection.0.value', '20.00'));
        $estimate = $business->forecasts()->where('forecast_spec_key', RevenueForecasts::RECORDED_SPEC)->sole();
        $this->get(route('businesses.forecasts.show', [$business, $estimate]))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('forecast.basis', 'recorded'));
        $this->get($url.'&basis=confirmed')->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workspace.content.forecast.basis', 'confirmed')
            ->where('workspace.content.forecast.status', 'insufficient_history'));
        $this->assertNull($import->fresh()->coverage_start);
        $this->assertNull($import->fresh()->coverage_end);
    }

    public function test_saved_forecasts_require_membership_and_belong_to_the_route_business(): void
    {
        [$business] = $this->makeBusiness();
        $this->get(route('businesses.forecasts.index', $business))->assertOk();
        $forecast = $business->forecasts()->sole();
        $url = route('businesses.forecasts.show', [$business, $forecast]);
        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        [$other] = $this->makeBusiness();
        $this->get(route('businesses.forecasts.show', [$other, $forecast]))->assertNotFound();
        $this->get($url)->assertNotFound();

        $this->actingAs($viewer)->get($url)->assertOk();
        $admin = User::factory()->create(['is_platform_admin' => true]);
        $this->actingAs($admin)->get($url)->assertNotFound();
    }

    /** @return array{Business, User} */
    private function makeBusiness(): array
    {
        $business = Business::factory()->create(['currency_code' => 'SGD', 'timezone' => 'Asia/Singapore']);
        $owner = User::factory()->create();
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);

        return [$business, $owner];
    }

    /** @param list<string> $lines */
    private function import(Business $business, User $owner, string $source, array $lines, ?string $start = null, ?string $end = null): DataImport
    {
        $service = app(SalesImports::class);
        $csv = implode(',', array_keys(ImportOptions::FIELDS))."\n".implode("\n", $lines)."\n";
        $import = $service->stage($business, $owner, UploadedFile::fake()->createWithContent('synthetic-'.$source.'.csv', $csv));
        $service->preview($business, $import, new ImportOptions($source, array_flip(array_keys(ImportOptions::FIELDS)), true, $start, $end));
        $service->commit($business, $import, $owner, $import->fresh()->preview_token);

        return $import->fresh();
    }
}

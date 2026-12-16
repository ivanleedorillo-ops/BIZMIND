<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\DataImport;
use App\Models\User;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SalesAnalyticsTest extends TestCase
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
    }

    public function test_retail_summary_rounds_sale_lines_and_preserves_unknown_costs_and_days(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $contents = file_get_contents(base_path('tests/Fixtures/Sales/synthetic-retail.csv'));
        $import = $this->import($business, $owner, 'retail', $contents);
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-01', 'to' => '2026-11-04']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('businesses/analytics')
                ->where('snapshot.data.summary.revenue', '39.69')
                ->where('snapshot.data.summary.transactions', 2)
                ->where('snapshot.data.summary.average_transaction_value', '19.85')
                ->where('snapshot.data.summary.quantity', '3.750')
                ->where('snapshot.data.summary.costed_lines', 2)
                ->where('snapshot.data.summary.line_count', 3)
                ->where('snapshot.data.summary.gross_profit', null)
                ->where('snapshot.data.summary.gross_margin', null)
                ->where('snapshot.data.trend.0.revenue', '27.19')
                ->where('snapshot.data.trend.1.revenue', null)
                ->where('snapshot.data.trend.1.transactions', null)
                ->where('snapshot.data.trend.2.revenue', '12.50')
                ->where('snapshot.data.products.entries.0.name', 'Long-grain rice')
                ->where('snapshot.data.products.entries.0.revenue', '36.50')
                ->where('snapshot.data.categories.entries.0.gross_profit', '12.20')
                ->where('snapshot.data.sources.0.id', $import->id)
                ->where('snapshot.data.sources.0.file_hash', hash('sha256', $contents))
                ->missing('snapshot.data.sources.0.private_storage_key'));

        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-01', 'to' => '2026-11-04', 'group' => 'week']))
            ->assertInertia(fn (AssertableInertia $page) => $page->has('snapshot.data.trend', 2)
                ->where('snapshot.data.trend.0.from', '2026-11-01')
                ->where('snapshot.data.trend.0.to', '2026-11-01')
                ->where('snapshot.data.trend.1.from', '2026-11-02')
                ->where('snapshot.data.trend.1.to', '2026-11-04')
                ->where('snapshot.data.trend.1.revenue', '12.50'));
    }

    public function test_growth_uses_complete_coverage_in_both_periods_and_only_selected_sources(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->import($business, $owner, 'counter', $this->csv(['A,1,2026-10-29,X,1,10,,4,SGD,Sample,Pantry']), ['2026-10-29', '2026-10-31']);
        $this->import($business, $owner, 'counter', $this->csv(['B,1,2026-11-01,X,1,20,,8,SGD,Sample,Pantry']), ['2026-11-01', '2026-11-02']);
        $this->import($business, $owner, 'counter', $this->csv(['C,1,2026-11-03,X,1,5,,2,SGD,Sample,Pantry']), ['2026-11-02', '2026-11-03']);
        $this->import($business, $owner, 'online', $this->csv(['C,1,2026-11-03,X,1,4,,1,SGD,Sample,Pantry']));

        $range = [$business, 'from' => '2026-11-01', 'to' => '2026-11-03'];
        $this->get(route('businesses.analytics.index', $range))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('snapshot.data.summary.revenue', '29.00')->where('snapshot.data.summary.transactions', 3)
            ->where('snapshot.data.growth', null)->where('snapshot.data.growth_reason', 'comparability')
            ->where('snapshot.data.growth_status', 'incomparable'));

        $this->get(route('businesses.analytics.index', [...$range, 'source' => 'counter']))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('snapshot.data.summary.revenue', '25.00')->where('snapshot.data.previous.revenue', '10.00')
            ->where('snapshot.data.current_coverage', 3)->where('snapshot.data.previous.confirmed_days', 3)
            ->where('snapshot.data.growth', '150.00')->where('snapshot.data.growth_reason', null)
            ->where('snapshot.data.summary.gross_profit', '15.00')->where('snapshot.data.summary.gross_margin', '60.00')
            ->where('snapshot.data.trend.1.revenue', '0.00')->where('snapshot.data.trend.1.transactions', 0)
            ->has('snapshot.data.sources', 3));

        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-02', 'to' => '2026-11-02', 'source' => 'counter']))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('snapshot.data.growth', '-100.00')
                ->where('snapshot.data.summary.gross_profit', '0.00')->where('snapshot.data.summary.gross_margin', null)
                ->where('snapshot.data.summary.average_transaction_value', null));

        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-03', 'to' => '2026-11-03', 'source' => 'counter']))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('snapshot.data.growth', null)->where('snapshot.data.growth_reason', 'baseline'));
    }

    /** @return array<string, array{string, string, string|null, string|null}> */
    public static function otherIndustries(): array
    {
        return [
            'restaurant' => ['synthetic-restaurant.csv', '17.70', '10.35', '58.47'],
            'e-commerce' => ['synthetic-ecommerce.csv', '125.00', null, null],
        ];
    }

    #[DataProvider('otherIndustries')]
    public function test_industry_fixtures_match_hand_calculated_totals(string $file, string $revenue, ?string $profit, ?string $margin): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->import($business, $owner, 'synthetic', file_get_contents(base_path('tests/Fixtures/Sales/'.$file)));
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-01', 'to' => '2026-11-04']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.summary.revenue', $revenue)->where('snapshot.data.summary.transactions', 2)
                ->where('snapshot.data.summary.gross_profit', $profit)->where('snapshot.data.summary.gross_margin', $margin));
    }

    public function test_multiple_source_coverage_uses_only_the_shared_days(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->import($business, $owner, 'a', $this->csv(['A,1,2026-11-01,X,1,10,,4,SGD,Sample,Pantry']), ['2026-11-01', '2026-11-03']);
        $this->import($business, $owner, 'b', $this->csv(['B,1,2026-11-03,X,1,8,,3,SGD,Sample,Pantry']), ['2026-11-02', '2026-11-04']);

        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-01', 'to' => '2026-11-04']))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('snapshot.data.current_coverage', 2)
                ->where('snapshot.data.trend.0.revenue', '10.00')->where('snapshot.data.trend.0.confirmed_days', 0)
                ->where('snapshot.data.trend.1.revenue', '0.00')->where('snapshot.data.trend.1.confirmed_days', 1)
                ->where('snapshot.data.trend.3.revenue', null)->where('snapshot.data.trend.3.confirmed_days', 0));
    }

    public function test_month_and_year_grouping_use_jpy_minor_units_and_round_before_aggregation(): void
    {
        [$business, $owner] = $this->makeBusiness('JPY');
        $this->import($business, $owner, 'register', $this->csv([
            'A,1,2025-12-31,X,1,0.50,,0.4999,JPY,Sample,Pantry',
            'A,2,2025-12-31,X,1,0.50,,0.50,JPY,Sample,Pantry',
            'B,1,2026-01-01,X,2,1.25,0.10,0.75,JPY,Sample,Pantry',
        ]));

        foreach (['month', 'year'] as $group) {
            $this->get(route('businesses.analytics.index', [$business, 'from' => '2025-12-31', 'to' => '2026-01-02', 'group' => $group]))
                ->assertInertia(fn (AssertableInertia $page) => $page->has('snapshot.data.trend', 2)
                    ->where('snapshot.data.trend.0.revenue', '2')->where('snapshot.data.trend.1.revenue', '2')
                    ->where('snapshot.data.summary.revenue', '4')->where('snapshot.data.summary.gross_profit', '1')
                    ->where('snapshot.data.summary.gross_margin', '25.00')->where('snapshot.data.summary.average_transaction_value', '2'));
        }
    }

    public function test_a_pinned_snapshot_and_source_sales_exclude_an_import_that_committed_after_the_read_started(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $first = $this->import($business, $owner, 'register', $this->csv(['A,1,2026-11-01,X,1,10,,4,SGD,Sample,Pantry']));
        $pinned = $business->fresh();
        $this->import($business, $owner, 'register', $this->csv(['B,1,2026-11-02,X,1,25,,10,SGD,Sample,Pantry']));

        $window = new SalesWindow('2026-11-01', '2026-11-02', 'day', null);
        $saved = app(AnalyticsSnapshots::class)->load($pinned, $window, ['register']);
        $savedUrl = route('businesses.analytics.show', [$business, $saved]);
        $this->get($savedUrl)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('snapshot.revision', 1)->where('snapshot.latest_revision', 2)
            ->where('snapshot.data.summary.revenue', '10.00')->has('snapshot.data.sources', 1)
            ->where('snapshot.data.sources.0.id', $first->id));
        $range = [$business, 'from' => '2026-11-01', 'to' => '2026-11-02'];
        $this->get(route('businesses.analytics.index', $range))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('snapshot.revision', 2)->where('snapshot.data.summary.revenue', '35.00'));
        $this->get(route('businesses.analytics.index', $range))->assertOk();
        $this->assertSame(2, $business->analyticsResults()->count());

        $this->get(route('businesses.sales.index', [...$range, 'revision' => 1]))->assertInertia(fn (AssertableInertia $page) => $page
            ->has('sales.data', 1)->where('sales.data.0.external_id', 'A'));

        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $this->actingAs($viewer)->get($savedUrl)->assertOk();
        $foreign = Business::factory()->create();
        $foreign->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Owner]);
        $this->get(route('businesses.analytics.show', [$foreign, $saved]))->assertNotFound();
        $this->actingAs(User::factory()->create(['is_platform_admin' => true]))->get($savedUrl)->assertNotFound();
    }

    public function test_weekday_profile_uses_confirmed_zero_days_and_requires_four_observations(): void
    {
        [$business, $owner] = $this->makeBusiness();
        $this->import($business, $owner, 'register', $this->csv(['A,1,2026-11-02,X,1,20,,9,SGD,Sample,Pantry']), ['2026-11-02', '2026-11-29']);

        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-02', 'to' => '2026-11-29']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.weekday_profile.0.weekday', 'Monday')
                ->where('snapshot.data.weekday_profile.0.average_revenue', '5.00')
                ->where('snapshot.data.weekday_profile.1.average_revenue', '0.00'));

        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-02', 'to' => '2026-11-21']))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('snapshot.data.weekday_profile.0.days', 3)
                ->where('snapshot.data.weekday_profile.0.average_revenue', null));
    }

    public function test_empty_business_displays_unavailable_metrics_and_rejects_invalid_filters(): void
    {
        [$business] = $this->makeBusiness();
        $this->get(route('businesses.analytics.index', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('snapshot.data.summary.revenue', null)->where('snapshot.data.summary.transactions', null)
            ->where('snapshot.data.current_coverage', 0)->has('snapshot.data.sources', 0));

        $this->get(route('businesses.analytics.index', [$business, 'source' => 'foreign']))->assertSessionHasErrors('source');
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2024-01-01', 'to' => '2025-05-01']))->assertSessionHasErrors('group');
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-02-10', 'to' => '2026-02-01']))->assertSessionHasErrors('to');
    }

    /** @return array{Business, User} */
    private function makeBusiness(string $currency = 'SGD'): array
    {
        $business = Business::factory()->create(['currency_code' => $currency]);
        $owner = User::factory()->create();
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);

        return [$business, $owner];
    }

    /** @param array{string, string}|null $coverage */
    private function import(Business $business, User $owner, string $source, string $contents, ?array $coverage = null): DataImport
    {
        $service = app(SalesImports::class);
        $import = $service->stage($business, $owner, UploadedFile::fake()->createWithContent('synthetic-'.$source.'.csv', $contents));
        $service->preview($business, $import, new ImportOptions(
            $source, array_flip(array_keys(ImportOptions::FIELDS)), true, $coverage[0] ?? null, $coverage[1] ?? null,
        ));
        $service->commit($business, $import, $owner, $import->fresh()->preview_token);

        return $import->fresh();
    }

    /** @param list<string> $lines */
    private function csv(array $lines): string
    {
        return implode(',', array_keys(ImportOptions::FIELDS))."\n".implode("\n", $lines)."\n";
    }
}

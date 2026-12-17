<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\User;
use App\Services\Analytics\DataCoverageIntelligence;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\Workflows;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class MonthlyFinancialIntegrityTest extends TestCase
{
    use RefreshDatabase;

    public function test_upload_labels_only_the_selected_simulated_source(): void
    {
        Storage::fake('sales_imports');
        $owner = User::factory()->create();
        $business = Business::factory()->create(['currency_code' => 'USD']);
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);

        foreach (['sample' => true, 'sales' => false] as $source => $simulated) {
            $revenueHeader = $simulated ? 'Net Revenue USD' : 'Net Sales USD';
            $this->post(route('businesses.imports.store', $business), [
                'file' => UploadedFile::fake()->createWithContent($source.'.csv', "Month,{$revenueHeader}\n2026-10,100\n"),
                'smart_mode' => true,
                'simulated' => $simulated,
            ])->assertSessionHasNoErrors();
            $import = $business->imports()->latest('id')->firstOrFail();
            $this->assertTrue($import->status === ImportStatus::Committed);
            $this->assertSame($simulated, $import->isSimulated());
            $this->get(route('businesses.analytics.index', [
                'business' => $business, 'source' => $import->source_system, 'preset' => 'all',
            ]))->assertInertia(fn ($page) => $page
                ->where('snapshot.data.coverage.simulated_data', $simulated)
                ->where('snapshot.data.sources.0.simulated', $simulated));
        }
        $this->get(route('businesses.analytics.index', ['business' => $business, 'preset' => 'all']))
            ->assertInertia(fn ($page) => $page->has('availableSources', 2)->where('snapshot.data.coverage.simulated_data', true));
    }

    public function test_period_grain_percent_discounts_and_overlap_validation(): void
    {
        Storage::fake('sales_imports');
        $this->travelTo(now()->setDate(2026, 12, 16));
        $owner = User::factory()->create();
        $business = Business::factory()->create(['currency_code' => 'USD']);
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);
        $service = app(SalesImports::class);
        $upload = fn (string $name, string $csv) => $service->smartImport($business, $owner, UploadedFile::fake()->createWithContent($name, $csv), allowAi: false);
        $quarter = $upload('periods.csv', "Quarter,Region,Gross Revenue USD,Discount %,Returns Refunds USD,Net Revenue USD,COGS USD\n2026-Q3,North,1000,10%,50,850,400\n");
        $this->assertTrue($quarter['auto_committed'], $quarter['reason'] ?? '');
        $this->assertSame('quarterly', $quarter['import']->reporting_frequency);
        $row = $quarter['import']->salesSummaries()->sole();
        $this->assertSame('2026-07-01', $row->period_start);
        $this->assertSame('2026-09-30', $row->period_end);
        $this->assertSame('100.0000', $row->discount_amount);
        $this->assertSame('North', $row->reported_financials['region']);
        $this->assertNull($row->reported_financials['shipping'] ?? null);
        $this->get(route('businesses.forecasts.index', $business))->assertInertia(fn ($page) => $page
            ->where('forecast.data.reason', 'unsupported_forecast_grain'));
        $invalid = $upload('overlap.csv', "Month,Sales Channel,Product Category,Net Revenue USD\n2026-09,Online,All Categories,100\n2026-09,Online,Roasts,100\n");
        $this->assertFalse($invalid['auto_committed']);
        $this->assertStringContainsString('overlaps a subtotal', $invalid['import']->qualityReport->validation_summary['errors'][0]['message']);
        $this->assertSame(1, $business->salesSummaries()->count());
    }

    public function test_unmodified_copperline_fixture_reconciles_and_produces_a_supported_strategy(): void
    {
        Storage::fake('sales_imports');
        $this->travelTo(now()->setDate(2026, 12, 16));
        $owner = User::factory()->create();
        $business = Business::factory()->create(['currency_code' => 'USD', 'timezone' => 'America/Denver']);
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);
        $name = 'copperline_coffee_sales_2022_2026.csv';
        $path = base_path('tests/Fixtures/Sales/'.$name);
        $this->assertSame('93491385961b1deae681d105009b14bab5dab17c4b2a96f00aa9a908be5be944', hash_file('sha256', $path));
        $result = app(SalesImports::class)->smartImport($business, $owner, new UploadedFile($path, $name, 'text/csv', null, true), ['simulated' => true], allowAi: false);
        $this->assertTrue($result['auto_committed'], $result['reason'] ?? '');
        $import = app(DataCoverageIntelligence::class)->confirmCoverage($business, $result['import'], $owner, 'complete');
        $this->assertSame('2026-11-30', $import->coverage_end);

        $engine = app(Workflows::class);
        $workflow = $engine->start($business, $owner, mode: 'mock', inputImportId: $import->id);
        for ($step = 0; $step < 25; $step++) {
            $task = $workflow->tasks()->whereIn('status', ['queued', 'waiting'])->where('available_at', '<=', now())->orderBy('id')->first();
            if ($task === null) {
                break;
            }
            $engine->run($business->id, $workflow->id, $task->id);
        }
        $this->assertSame('completed', $workflow->refresh()->status);
        $report = $business->reports()->sole()->content;
        $intel = $report['evidence']['intelligence'];
        $data = $intel['summary_performance'];
        $total = $data['total'][0];
        $this->assertSame([734, 60, 3, 5], [$total['rows'], $total['months'], count($data['channel']), count($data['category'])]);
        $this->assertSame([
            'gross_revenue' => '7553248.66', 'discounts' => '429708.96', 'returns_refunds' => '87919.47',
            'net_revenue' => '7035620.23', 'cogs' => '3198893.99', 'gross_profit' => '3836726.24', 'gross_margin_pct' => '54.53',
            'discount_rate' => '5.69', 'shipping' => '463597.77', 'marketing' => '535466.03', 'contribution_profit' => '2837662.44',
            'order_counts' => '277889', 'units' => '538164.000',
        ], array_replace(array_fill_keys([
            'gross_revenue', 'discounts', 'returns_refunds', 'net_revenue', 'cogs', 'gross_profit', 'gross_margin_pct',
            'discount_rate', 'shipping', 'marketing', 'contribution_profit', 'order_counts', 'units',
        ], null), array_intersect_key($total, array_flip([
            'gross_revenue', 'discounts', 'returns_refunds', 'net_revenue', 'cogs', 'gross_profit', 'gross_margin_pct',
            'discount_rate', 'shipping', 'marketing', 'contribution_profit', 'order_counts', 'units',
        ]))));
        $months = array_column($data['month'], null, 'label');
        $this->assertSame('158873.02', $months['2026-11']['net_revenue']);
        $this->assertSame('164725.56', $months['2026-12']['net_revenue']);
        $this->assertTrue($months['2026-12']['partial']);
        $this->assertFalse($intel['weekday_analysis']['supported']);
        $this->assertNull($report['evidence']['items']['sales.transactions']['value']);
        $this->assertSame('2026-11', $intel['scenarios']['baseline_options'][3]['to']);
        $this->assertSame('-18133.81', $intel['contribution_alert']['observed']['contribution_profit']);
        $this->assertSame('56654.32', $intel['contribution_alert']['prior']['contribution_profit']);
        $this->assertSame('94982.01', $intel['contribution_alert']['subsequent']['contribution_profit']);
        $this->assertSame(['57.55', '56.01', '53.40', '50.62', '55.83'], array_column($data['year'], 'gross_margin_pct'));
        $byYearAndChannel = array_column($data['channel_year'], null, 'label');
        $this->assertSame('707454.14', $byYearAndChannel['2026 · Retail_Cafe']['net_revenue']);
        $this->assertSame('548833.68', $byYearAndChannel['2026 · Ecommerce_DTC']['net_revenue']);
        $this->assertSame('517190.47', $byYearAndChannel['2026 · Wholesale_B2B']['net_revenue']);
        $this->assertContains('investigate_contribution_loss', array_column($report['consultancy']['recommendations'], 'id'));
        $forecast = $business->forecasts()->findOrFail($workflow->forecast_id);
        $this->assertSame('2026-11-30', (string) $forecast->cutoff_date);
        $this->assertSame(['method' => 'rolling_origin', 'origins' => 33, 'horizon' => 3], $forecast->forecast_and_evaluation['evaluation']);
        $this->assertContains('seasonal_naive', array_column($forecast->forecast_and_evaluation['models'], 'model'));
        $saved = $business->reports()->sole();
        $this->get(route('businesses.reports.export', [$business, $saved]))->assertOk()
            ->assertJsonPath('evidence.quality.simulated_data', true)
            ->assertJsonPath('consultancy.summary_performance.total.0.contribution_profit', '2837662.44');
        $this->get(route('businesses.forecasts.show', [$business, $forecast]))->assertInertia(fn ($page) => $page
            ->where('forecast.simulatedData', true));
        $export = $this->get(route('businesses.sales.summaries.export', $business))->assertOk()->streamedContent();
        $this->assertStringContainsString('Simulated', $export);
        $other = Business::factory()->create();
        $this->get(route('businesses.reports.export', [$other, $saved]))->assertNotFound();
    }
}

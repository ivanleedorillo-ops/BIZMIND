<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\DataImport;
use App\Models\User;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\DatasetClassifier;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\DataImport\SummaryFinancialFields;
use App\Services\Workflows\WorkflowEvidence;
use App\Services\Workflows\Workflows;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class SummaryRecordsCompatibilityTest extends TestCase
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
        $this->travelTo(now()->setDate(2026, 12, 16)->setTime(12, 0));
    }

    public function test_summary_only_records_and_catalog_keep_reported_grain_and_currency(): void
    {
        [$business, $owner] = $this->workspace();
        $import = $this->upload($business, $owner, 'monthly.csv', $this->summaryCsv());
        $this->assertSame('monthly_summary', $import->dataset_type);
        $this->assertSame(3, $business->salesSummaries()->count());
        $this->assertSame(0, $business->sales()->count());
        $this->assertSame(0, $business->products()->count());
        $this->assertSame(0, $business->categories()->count());
        $this->assertSame(['340.00', '207.00'], [$import->qualityReport->validation_summary['total_net_revenue'], $import->qualityReport->validation_summary['total_gross_profit']]);

        $url = route('businesses.headquarters', ['business' => $business, 'panel' => 'sales']);
        $this->get($url)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('workspace.content.recordKinds.detailed', false)
            ->where('workspace.content.summaries.total', 3)
            ->where('workspace.content.summaries.data.0.period_status', 'partial')
            ->where('workspace.content.summaries.data.0.reported_orders', 3)
            ->where('workspace.content.summaries.data.0.currency', 'USD'));
        $filters = ['business' => $business, 'channel' => 'Retail', 'from' => '2026-11-07', 'to' => '2026-11-08'];
        $this->get(route('businesses.sales.index', $filters))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('summaries.total', 1)->where('summaries.data.0.net', '130.0000')->where('summaries.data.0.refunds', '10.0000'));
        $export = $this->get(route('businesses.sales.summaries.export', $filters))->assertOk()->streamedContent();
        $this->assertStringContainsString('USD,150.0000,10.0000,10.0000,130.0000,50.0000,80.0000', $export);
        $this->assertCount(2, explode("\n", trim($export)));
        $this->get(route('businesses.catalog', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->has('products.data', 0)->has('summaryCategories', 2)->where('summaryCategories.1.name', 'Roasts')
            ->where('summaryCategories.1.sources.0.net', '260.00'));

        [$other] = $this->workspace();
        $this->get(route('businesses.sales.summaries.export', $filters))->assertNotFound();
        $this->get(route('businesses.catalog', $other))->assertInertia(fn (AssertableInertia $page) => $page->has('summaryCategories', 0));
    }

    public function test_detailed_and_mixed_sources_keep_real_products_receipts_and_separate_summaries(): void
    {
        [$business, $owner] = $this->workspace();
        $this->upload($business, $owner, 'counter.csv', "sale_id,line_id,sale_date,sku,product_name,category,quantity,unit_price,unit_cost\nA,1,2026-11-04,COF,Coffee,Roasts,2,15,8\n");
        $this->get(route('businesses.sales.index', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('recordKinds.detailed', true)->where('summaries', null)->where('sales.data.0.external_id', 'A'));
        $this->upload($business, $owner, 'monthly.csv', $this->summaryCsv());
        $this->get(route('businesses.sales.index', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->has('sales.data', 1)->where('summaries.total', 3));
        $this->get(route('businesses.catalog', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('products.data.0.name', 'Coffee')->has('categories', 1)->has('summaryCategories', 2));
        $this->assertSame(1, $business->products()->count());
        $this->assertSame(1, $business->categories()->count());
    }

    public function test_coverage_and_forecast_keep_an_imported_open_month_partial_after_it_ends(): void
    {
        [$business, $owner] = $this->workspace();
        $import = $this->upload($business, $owner, 'monthly.csv', $this->summaryCsv());
        $url = route('businesses.imports.coverage', [$business, $import]);
        $this->post($url, ['decision' => 'complete', 'coverage_end' => '2026-12-31'])
            ->assertSessionHasErrors('coverage_end');
        $this->post($url, ['decision' => 'complete'])->assertSessionHasNoErrors();
        $import->refresh();
        $this->assertSame('2026-11-30', $import->coverage_end);
        $this->assertSame('2026-12-31', $import->recorded_end);

        $this->travelTo(now()->setDate(2027, 1, 2));
        $this->get(route('businesses.forecasts.index', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('forecast.status', 'insufficient_history')
            ->where('forecast.data.granularity', 'month')
            ->where('forecast.data.eligible_weeks', 1));

        $workflow = app(Workflows::class)->start($business, $owner, mode: 'mock', inputImportId: $import->id);
        $evidence = app(WorkflowEvidence::class)->prepare($workflow)['evidence'];
        $this->assertSame('2026-12-31', $evidence['analysis_scope']['to']);
        $this->assertSame('340.00', $evidence['items']['sales.revenue']['value']);
        $this->assertSame('25.00', $evidence['items']['sales.returns_refunds']['value']);
        $this->assertNull($evidence['items']['sales.transactions']['value']);
    }

    public function test_currency_suffix_stops_auto_import_and_manual_commit_in_a_different_currency(): void
    {
        [$business, $owner] = $this->workspace('PHP');
        $result = app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent('monthly.csv', $this->summaryCsv()), allowAi: false);
        $this->assertFalse($result['auto_committed']);
        $this->assertStringContainsString('Mapped amounts use USD, but this business uses PHP', $result['reason']);
        $import = $result['import'];
        $this->post(route('businesses.imports.preview', [$business, $import]), [
            'source_system' => 'monthly', 'mapping' => $import->ingestion_metadata['semantic']['mapping'],
            'dataset_type' => 'monthly_summary', 'create_products' => false,
        ])->assertSessionHasErrors('mapping');
        $this->assertSame(0, $business->salesSummaries()->count());
    }

    public function test_gross_only_amount_does_not_become_net_revenue_when_deductions_are_unavailable(): void
    {
        [$business, $owner] = $this->workspace();
        $csv = "Month,Gross_Revenue_USD,Discount_Amount_USD\n2026-11,150,10\n";
        $result = app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent('monthly.csv', $csv), allowAi: false);
        $this->assertFalse($result['auto_committed']);
        $this->assertStringContainsString('Supply net revenue or both discounts and returns/refunds', $result['import']->qualityReport->validation_summary['errors'][0]['message']);
        $this->assertSame(0, $business->salesSummaries()->count());
    }

    public function test_correction_versions_the_existing_import_and_preserves_earlier_analytics(): void
    {
        [$business, $owner] = $this->workspace();
        $service = app(SalesImports::class);
        $csv = str_replace('Wholesale,Roasts,5,10,15,150,10,10,130,50,80,2,1,77', 'Wholesale,Roasts,5,10,15,151,10,10,131,50,81,2,1,78', $this->summaryCsv());
        $original = $service->stage($business, $owner, UploadedFile::fake()->createWithContent('monthly.csv', $csv));
        $legacy = $original->ingestion_metadata['semantic']['mapping'];
        $legacy['revenue'] = $legacy['gross_revenue'];
        foreach (['gross_revenue', 'total_cost', 'returns_refunds', 'reported_orders', ...array_keys(SummaryFinancialFields::LABELS)] as $field) {
            $legacy[$field] = null;
        }
        $service->preview($business, $original, new ImportOptions('monthly', $legacy, false, null, null, datasetType: DatasetClassifier::TYPE_MONTHLY_SUMMARY));
        $service->commit($business, $original, $owner, $original->refresh()->preview_token);
        $analytics = app(SalesAnalytics::class);
        $business->refresh();
        $window = new SalesWindow('2026-11-01', '2026-12-31', 'month', 'monthly');
        $before = app(AnalyticsSnapshots::class)->load($business, $window, ['monthly']);
        $this->assertSame('391.00', $before->metrics_and_provenance['summary']['revenue']);
        $profile = $business->importProfiles()->sole();
        unset($legacy['gross_revenue']);
        $profile->update(['column_mapping' => $legacy]);
        $freshMapping = $service->stage($business, $owner, UploadedFile::fake()->createWithContent('monthly-check.csv', $csv), allowAi: false)
            ->ingestion_metadata['semantic']['mapping'];
        $this->assertNotSame($freshMapping['revenue'], $legacy['revenue']);
        $this->assertSame($legacy['revenue'], $freshMapping['gross_revenue']);
        $dry = $service->repairSummary($business, $original->id, $owner, false);
        $this->assertSame('341.00', $dry['review']['total_net_revenue']);
        $this->assertNull($original->refresh()->superseded_revision);

        $replacement = $service->repairSummary($business, $original->id, $owner, true);
        $this->assertNotSame($original->id, $replacement['replacement_id']);
        $this->assertSame(3, $original->salesSummaries()->count());
        $this->assertSame(2, (int) $original->refresh()->superseded_revision);
        $this->assertSame([$original->id], $analytics->committedImports($business, null, 1)->pluck('id')->all());
        $this->assertSame([$replacement['replacement_id']], $analytics->committedImports($business->refresh())->pluck('id')->all());
        $after = app(AnalyticsSnapshots::class)->load($business, $window, ['monthly']);
        $this->assertSame('341.00', $after->metrics_and_provenance['summary']['revenue']);
        $this->assertSame('208.00', $after->metrics_and_provenance['summary']['gross_profit']);
        $this->assertSame('391.00', $before->refresh()->metrics_and_provenance['summary']['revenue']);
        $this->assertSame(['2026-12'], $after->metrics_and_provenance['partial_summary_months']);
    }

    private function workspace(string $currency = 'USD'): array
    {
        $owner = User::factory()->create();
        $business = Business::factory()->create(['currency_code' => $currency, 'timezone' => 'America/Denver']);
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);

        return [$business, $owner];
    }

    private function upload(Business $business, User $owner, string $filename, string $csv): DataImport
    {
        $result = app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent($filename, $csv), allowAi: false);
        $this->assertTrue($result['auto_committed'], $result['reason'] ?? 'The test fixture must commit.');

        return $result['import'];
    }

    private function summaryCsv(): string
    {
        return "Year_Month,Year,Quarter,Sales_Channel,Product_Category,Order_Count,Units_Sold,Avg_Unit_Price_USD,Gross_Revenue_USD,Discount_Amount_USD,Returns_Refunds_USD,Net_Revenue_USD,COGS_USD,Gross_Profit_USD,Fulfillment_Shipping_USD,Marketing_Spend_USD,Contribution_Margin_USD,Avg_Order_Value_USD\n"
            ."2026-11,2026,Q4,Retail,Roasts,5,10,15,150,10,10,130,50,80,2,1,77,26\n"
            ."2026-11,2026,Q4,Wholesale,Roasts,5,10,15,150,10,10,130,50,80,2,1,77,26\n"
            ."2026-12,2026,Q4,Retail,Merch,3,4,22.5,90,5,5,80,33,47,2,1,44,26.67\n";
    }
}

<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Enums\ImportStatus;
use App\Jobs\RunWorkflowTask;
use App\Models\Business;
use App\Models\BusinessType;
use App\Models\ImportProfile;
use App\Models\SalesSummary;
use App\Models\StrategicPlan;
use App\Models\User;
use App\Services\Analytics\DataCoverageIntelligence;
use App\Services\DataImport\DatasetClassifier;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class ProductSummaryIntelligenceTest extends TestCase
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

    /**
     * Replacement fixture matching the confirmed structure & exact numbers of
     * `10_UrbanWear_Product_Summary.csv` (original file was not present in the repository).
     */
    private function urbanWearCsv(): string
    {
        return "Product,Units Sold,Net Revenue,Cost of Goods Sold\n"
            ."Basic Tee,250,74750.00,40000.00\n"
            ."Denim Jeans,120,83880.00,54000.00\n"
            ."Linen Overshirt,65,58500.00,26000.00\n"
            ."Canvas Tote,90,22500.00,15750.00\n";
    }

    /** @return array{Business, User} */
    private function makeBusiness(string $name = 'UrbanWear', string $currency = 'PHP'): array
    {
        $type = BusinessType::query()->firstOrCreate(['code' => 'retail'], ['name' => 'Retail']);
        $business = Business::factory()->for($type)->create([
            'name' => $name,
            'currency_code' => $currency,
            'timezone' => 'Asia/Manila',
        ]);
        $user = User::factory()->create();
        $business->members()->create(['user_id' => $user->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($user);

        return [$business, $user];
    }

    private function runWorkflow(Business $business, ?int $inputImportId = null): StrategicPlan
    {
        $payload = $inputImportId !== null ? ['input_import' => $inputImportId] : [];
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

        return $business->reports()->where('ai_workflow_id', $workflow->id)->sole();
    }

    public function test_urbanwear_product_summary_end_to_end_smart_import_analytics_forecast_and_strategic_report(): void
    {
        [$business, $owner] = $this->makeBusiness('UrbanWear', 'PHP');
        $file = UploadedFile::fake()->createWithContent('10_UrbanWear_Product_Summary.csv', $this->urbanWearCsv());

        // 1. Smart Auto Import (deterministic, 0 AI calls)
        $result = app(SalesImports::class)->smartImport($business, $owner, $file, allowAi: false);
        $import = $result['import']->fresh();

        $this->assertTrue($result['auto_committed'], 'UrbanWear undated product summary must auto-commit cleanly: '.($result['reason'] ?? ''));
        $this->assertSame(ImportStatus::Committed, $import->status);
        $this->assertSame(DatasetClassifier::TYPE_PRODUCT_SUMMARY, $import->dataset_type);
        $this->assertSame('undated', $import->reporting_frequency);
        $this->assertSame(DataCoverageIntelligence::COMPLETENESS_UNDATED, $import->completeness_status);
        $this->assertNull($import->recorded_start);
        $this->assertNull($import->recorded_end);
        $this->assertNull($import->coverage_start);
        $this->assertNull($import->coverage_end);

        // Verify COGS mapped to total_cost (NOT unit_cost!), zero blocking clarifications, high structural quality score
        $semantic = $import->ingestion_metadata['semantic'];
        $this->assertSame(3, $semantic['mapping']['total_cost']);
        $this->assertNull($semantic['mapping']['unit_cost']);
        $this->assertSame([], $semantic['clarifications']);
        $this->assertGreaterThanOrEqual(85, $import->ingestion_metadata['quality']['score']);

        // 2. Database integrity: 4 undated summary rows, ZERO fabricated transactions, ZERO fabricated dates!
        $this->assertSame(0, $business->sales()->count(), 'Must NEVER create fictitious transactions for product summaries');
        $summaries = $business->salesSummaries()->orderBy('source_row_number')->get();
        $this->assertCount(4, $summaries);

        /** @var SalesSummary $basicTee */
        $basicTee = $summaries->firstWhere('product_label', 'Basic Tee');
        $this->assertNotNull($basicTee);
        $this->assertNull($basicTee->period_start);
        $this->assertNull($basicTee->period_end);
        $this->assertSame('product', $basicTee->granularity);
        $this->assertSame('undated', $basicTee->reporting_period_status);
        $this->assertSame('PHP', $basicTee->currency_code);
        $this->assertSame('250.000', $basicTee->units_sold);
        $this->assertSame('74750.0000', $basicTee->net_revenue);
        $this->assertSame('40000.0000', $basicTee->total_cost); // NEVER 40000 * 250!
        $this->assertSame('34750.0000', $basicTee->gross_profit);
        $this->assertSame('46.49', $basicTee->gross_margin_pct);
        $this->assertSame('299.0000', $basicTee->avg_unit_revenue);
        $this->assertSame('160.0000', $basicTee->avg_unit_cost);

        // Total reconciliation across all 4 UrbanWear rows:
        // Net revenue = 74750 + 83880 + 58500 + 22500 = 239,630.00
        // COGS        = 40000 + 54000 + 26000 + 15750 = 135,750.00
        // Gross profit = 103,880.00 (43.35% gross margin)
        $reportSummary = $import->qualityReport->validation_summary;
        $this->assertSame(4, $reportSummary['rows']);
        $this->assertSame(4, $reportSummary['new_sales']);
        $this->assertSame(0, $reportSummary['error_count']);
        $this->assertSame('239630.00', $reportSummary['total_net_revenue']);
        $this->assertSame('135750.00', $reportSummary['total_cost']);
        $this->assertSame('103880.00', $reportSummary['total_gross_profit']);
        $this->assertSame('43.35', $reportSummary['total_gross_margin_pct']);

        // 3. Unified Sales Analytics page
        $this->get(route('businesses.analytics.index', $business))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('businesses/analytics')
                ->where('snapshot.data.undated_summary', true)
                ->where('snapshot.data.summary.revenue', '239630.00')
                ->where('snapshot.data.summary.gross_profit', '103880.00')
                ->where('snapshot.data.summary.gross_margin', '43.35')
                ->where('snapshot.data.summary.transactions', null)
                ->where('snapshot.data.growth', null)
                ->where('snapshot.data.provisional_growth', null)
                ->where('snapshot.data.coverage.status', 'undated')
                ->where('snapshot.data.coverage.status_label', 'Product summary — reporting period not provided')
                ->where('snapshot.data.trend', [])
                ->where('snapshot.data.products.total', 4));

        // 4. Forecasting page returns clear undated unavailable explanation (never fabricates history)
        $this->get(route('businesses.forecasts.index', $business))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('businesses/forecasts')
                ->where('forecast.status', 'insufficient_history')
                ->where('forecast.data.reason', 'undated_product_summary'));

        // 5. Complete 5-Agent Workflow & 20-Section Strategic Consultancy Report
        $plan = $this->runWorkflow($business, $import->id);
        $c = $plan->content['consultancy'];

        $this->assertSame('3.0', $c['report_version']);
        $this->assertTrue($c['validation']['passed']);
        $this->assertTrue($c['cover']['is_undated']);
        $this->assertSame('undated', $c['cover']['completeness_status']);
        $this->assertNull($c['cover']['period_from']);
        $this->assertNull($c['cover']['period_to']);

        // Executive summary & financial integrity
        $this->assertStringContainsString('UrbanWear', $c['executive_summary']['headline']);
        $this->assertStringContainsString('239,630.00', $c['executive_summary']['headline']);
        $this->assertStringContainsString('Historical reporting dates were not included', $c['executive_summary']['headline']);
        $this->assertSame('239630.00', $c['financial_analysis']['metrics']['net_revenue']);
        $this->assertSame('135750.00', $c['financial_analysis']['metrics']['cogs']);
        $this->assertSame('103880.00', $c['financial_analysis']['metrics']['gross_profit']);
        $this->assertSame('43.35', $c['financial_analysis']['metrics']['gross_margin_pct']);
        $this->assertNull($c['financial_analysis']['metrics']['monthly_avg_revenue']);
        $this->assertSame([], $c['sales_intelligence']['monthly_series']);
        $this->assertFalse($c['sales_intelligence']['weekday_analysis']['supported']);

        // Product matrix & scenarios (no fake monthly/quarterly extrapolation!)
        $this->assertTrue($c['product_intelligence']['supported']);
        $this->assertSame(4, $c['product_intelligence']['total_products']);
        $this->assertFalse($c['forecast_outlook']['ready']);
        $this->assertStringContainsString('aggregated product sales without historical reporting dates', $c['forecast_outlook']['plain_english']);
        $this->assertTrue($c['scenarios']['supported']);
        $this->assertTrue($c['scenarios']['is_undated']);
        $this->assertNull($c['scenarios']['items'][0]['quarterly_revenue']);

        // Capabilities accurately reflect supported product/margin vs unsupported chronology
        $caps = collect($c['data_quality']['capabilities'])->keyBy('key');
        $this->assertSame('supported', $caps['product_performance']['status']);
        $this->assertSame('supported', $caps['gross_profit_analysis']['status']);
        $this->assertSame('unsupported', $caps['revenue_growth']['status']);
        $this->assertSame('unsupported', $caps['time_series_forecasting']['status']);
        $this->assertSame('unsupported', $caps['weekday_patterns']['status']);

        // Actionable product recommendations published without "review_cost_coverage" blocking
        $this->assertNotEmpty($c['recommendations']);
        $this->assertCount(5, $c['team_summary']);

        // Report UI page renders HTTP 200
        $this->get(route('businesses.reports.show', [$business, $plan]))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('businesses/workflows/report')
                ->where('report.consultancy.cover.is_undated', true));
    }

    public function test_manual_switch_to_product_summary_refreshes_stale_clarifications_and_succeeds_without_period_error(): void
    {
        [$business, $owner] = $this->makeBusiness('UrbanWear Manual', 'PHP');
        $file = UploadedFile::fake()->createWithContent('urbanwear-manual.csv', $this->urbanWearCsv());

        // Stage manually (simulating a previously failed import stuck with stale lines_no_id + missing sale_date clarification)
        $import = app(SalesImports::class)->stage($business, $owner, $file, allowAi: false);
        $meta = $import->ingestion_metadata;
        $meta['semantic']['dataset']['type'] = DatasetClassifier::TYPE_LINES_NO_ID;
        $meta['semantic']['clarifications'] = [[
            'field' => 'sale_date',
            'question' => 'We identified your products, quantities, revenue totals. However, we could not determine which column contains the sale date.',
            'severity' => 'blocking',
        ]];
        $import->update([
            'dataset_type' => DatasetClassifier::TYPE_LINES_NO_ID,
            'processing_stage' => 'clarification_needed',
            'ingestion_metadata' => $meta,
        ]);

        // User switches dataset_type to product_summary with NO sale_date / NO period & maps total_cost
        $this->post(route('businesses.imports.preview', [$business, $import]), [
            'source_system' => 'urbanwear-pos',
            'dataset_type' => DatasetClassifier::TYPE_PRODUCT_SUMMARY,
            'create_products' => true,
            'smart_normalize' => true,
            'optional_period_start' => '2026-01-01',
            'optional_period_end' => '2026-12-31',
            'mapping' => [
                'sale_id' => null,
                'line_id' => null,
                'sale_date' => null,
                'period' => null,
                'sku' => null,
                'product_name' => 0,
                'category' => null,
                'quantity' => 1,
                'unit_price' => null,
                'revenue' => 2,
                'line_discount' => null,
                'discount_percent' => null,
                'unit_cost' => null,
                'total_cost' => 3,
                'gross_profit' => null,
                'currency' => null,
            ],
        ])->assertRedirect()->assertSessionHasNoErrors();

        $fresh = $import->fresh();
        $this->assertSame(ImportStatus::Ready, $fresh->status);
        $this->assertSame(DatasetClassifier::TYPE_PRODUCT_SUMMARY, $fresh->dataset_type);
        $this->assertSame(0, $fresh->qualityReport->validation_summary['error_count']);
        $this->assertSame(4, $fresh->qualityReport->validation_summary['new_sales']);
        $this->assertSame('239630.00', $fresh->qualityReport->validation_summary['total_net_revenue']);

        // Stale missing-date clarification MUST be cleared!
        $this->assertSame([], $fresh->ingestion_metadata['semantic']['clarifications']);
        $this->assertSame(DatasetClassifier::TYPE_PRODUCT_SUMMARY, $fresh->ingestion_metadata['semantic']['dataset']['type']);
        $this->assertSame(
            ['start' => '2026-01-01', 'end' => '2026-12-31'],
            $fresh->ingestion_metadata['optional_reporting_period'],
        );

        // Commit succeeds cleanly and never turns optional range into fake chronological coverage!
        $this->post(route('businesses.imports.commit', [$business, $fresh]), [
            'preview_token' => $fresh->preview_token,
        ])->assertRedirect()->assertSessionHasNoErrors();

        $committed = $fresh->fresh();
        $this->assertSame(ImportStatus::Committed, $committed->status);
        $this->assertNull($committed->coverage_start);
        $this->assertNull($committed->recorded_start);
        $this->assertSame(4, $business->salesSummaries()->whereNull('period_start')->count());
    }

    public function test_financial_cost_mapping_distinguishes_total_cost_unit_cost_missing_cost_and_conflicts(): void
    {
        // A. Product summary with per-unit `Unit Cost`: MUST multiply Units Sold × Unit Cost
        [$bizUnit, $owner1] = $this->makeBusiness('UnitCost Shop', 'PHP');
        $unitCsv = "Product,Units Sold,Net Revenue,Unit Cost\n"
            ."Basic Tee,250,74750.00,160.00\n";
        $res1 = app(SalesImports::class)->smartImport($bizUnit, $owner1, UploadedFile::fake()->createWithContent('unit-cost.csv', $unitCsv), allowAi: false);
        $this->assertTrue($res1['auto_committed']);
        $row1 = $bizUnit->salesSummaries()->sole();
        $this->assertSame('40000.0000', $row1->total_cost); // 250 * 160 = 40,000
        $this->assertSame('34750.0000', $row1->gross_profit);
        $this->assertSame('46.49', $row1->gross_margin_pct);

        // B. Product summary with missing costs: gross_profit and total_cost remain null (never 0)
        [$bizNoCost, $owner2] = $this->makeBusiness('NoCost Shop', 'PHP');
        $noCostCsv = "Product,Units Sold,Net Revenue\nBasic Tee,250,74750.00\n";
        $res2 = app(SalesImports::class)->smartImport($bizNoCost, $owner2, UploadedFile::fake()->createWithContent('no-cost.csv', $noCostCsv), allowAi: false);
        $this->assertTrue($res2['auto_committed']);
        $row2 = $bizNoCost->salesSummaries()->sole();
        $this->assertNull($row2->total_cost);
        $this->assertNull($row2->gross_profit);
        $this->assertNull($row2->gross_margin_pct);

        // C. Conflicting Unit Cost & Cost of Goods Sold on same row: MUST reject with reconciliation error
        [$bizConflict, $owner3] = $this->makeBusiness('Conflict Shop', 'PHP');
        $conflictCsv = "Product,Units Sold,Net Revenue,Unit Cost,Cost of Goods Sold\n"
            ."Basic Tee,250,74750.00,160.00,60000.00\n"; // 250*160=40000 != 60000!
        $res3 = app(SalesImports::class)->smartImport($bizConflict, $owner3, UploadedFile::fake()->createWithContent('conflict.csv', $conflictCsv), allowAi: false);
        $this->assertFalse($res3['auto_committed']);
        $this->assertSame(1, $res3['import']->qualityReport->validation_summary['error_count']);
        $this->assertStringContainsString('conflicts with Units Sold', $res3['import']->qualityReport->validation_summary['errors'][0]['message']);
    }

    public function test_large_catalog_product_summary_classifies_as_type_e_regardless_of_row_count(): void
    {
        [$business, $owner] = $this->makeBusiness('MegaCatalog Retail', 'PHP');
        $lines = ['Product,Category,Units Sold,Net Revenue,Cost of Goods Sold'];
        for ($i = 1; $i <= 250; $i++) {
            $lines[] = sprintf('Apparel SKU %03d,Apparel,%d,%.2f,%.2f', $i, 10 + ($i % 50), 2500.00 + $i * 10, 1200.00 + $i * 5);
        }
        $file = UploadedFile::fake()->createWithContent('large-catalog-summary.csv', implode("\n", $lines)."\n");
        $result = app(SalesImports::class)->smartImport($business, $owner, $file, allowAi: false);

        $this->assertTrue($result['auto_committed']);
        $this->assertSame(DatasetClassifier::TYPE_PRODUCT_SUMMARY, $result['import']->dataset_type);
        $this->assertSame(250, $business->salesSummaries()->whereNull('period_start')->count());
    }

    public function test_duplicate_reordered_overlap_and_tenant_isolation_protection_for_undated_summaries(): void
    {
        [$business, $owner] = $this->makeBusiness('UrbanWear Dedupe', 'PHP');
        $svc = app(SalesImports::class);

        // 1. First upload
        $first = $svc->smartImport($business, $owner, UploadedFile::fake()->createWithContent('uw-v1.csv', $this->urbanWearCsv()), allowAi: false);
        $this->assertTrue($first['auto_committed']);
        $this->assertSame(4, $business->salesSummaries()->count());

        // 2. Identical re-upload (same source) -> 0 new records, 4 duplicates
        $dupSame = $svc->smartImport($business, $owner, UploadedFile::fake()->createWithContent('uw-v1.csv', $this->urbanWearCsv()), allowAi: false);
        $this->assertTrue($dupSame['auto_committed']);
        $this->assertSame(0, $dupSame['import']->qualityReport->validation_summary['new_sales']);
        $this->assertSame(4, $dupSame['import']->qualityReport->validation_summary['duplicate_sales']);
        $this->assertSame(4, $business->salesSummaries()->count());

        // 3. Reordered COLUMNS & reordered ROWS (same source name) -> 0 new records, 4 duplicates
        $reordered = "Cost of Goods Sold,Net Revenue,Product,Units Sold\n"
            ."15750.00,22500.00,Canvas Tote,90\n"
            ."26000.00,58500.00,Linen Overshirt,65\n"
            ."54000.00,83880.00,Denim Jeans,120\n"
            ."40000.00,74750.00,Basic Tee,250\n";
        $dupReordered = $svc->smartImport($business, $owner, UploadedFile::fake()->createWithContent('uw-v1.csv', $reordered), allowAi: false);
        $this->assertTrue($dupReordered['auto_committed']);
        $this->assertSame(0, $dupReordered['import']->qualityReport->validation_summary['new_sales']);
        $this->assertSame(4, $dupReordered['import']->qualityReport->validation_summary['duplicate_sales']);

        // 4. Different figures uploaded under SAME source -> explicit overlap warning surfaced!
        $updatedCsv = "Product,Units Sold,Net Revenue,Cost of Goods Sold\n"
            ."Basic Tee,300,89700.00,48000.00\n";
        $overlap = $svc->smartImport($business, $owner, UploadedFile::fake()->createWithContent('uw-v1.csv', $updatedCsv), allowAi: false);
        $this->assertNotNull($overlap['import']->qualityReport->validation_summary['overlap_warning']);
        $this->assertStringContainsString('Another undated product summary already exists', $overlap['import']->qualityReport->validation_summary['overlap_warning']);

        // 5. Mixing dated transactions & undated product summary in same business:
        // Dated analytics window MUST NOT silently add undated summary totals (zero double-counting!)
        $datedCsv = "sale_id,line_id,sale_date,sku,product_name,quantity,unit_price,unit_cost\n"
            ."POS-1,1,2026-12-10,TEE-01,Basic Tee,2,300.00,160.00\n";
        $datedRes = $svc->smartImport($business, $owner, UploadedFile::fake()->createWithContent('pos-dated.csv', $datedCsv), allowAi: false);
        $this->assertTrue($datedRes['auto_committed']);

        $this->get(route('businesses.analytics.index', $business))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.undated_summary', false)
                ->where('snapshot.data.has_undated_summaries', true)
                ->where('snapshot.data.summary.revenue', '600.00')); // ONLY dated POS revenue — NOT mixed with undated summary!

        // Selecting the undated source explicitly views the undated product summary cleanly
        $this->get(route('businesses.analytics.index', ['business' => $business, 'source' => 'uw-v1']))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.undated_summary', true)
                ->where('snapshot.data.coverage.status', 'undated'));

        // 6. Tenant isolation: identical product names in a separate business import independently
        [$otherBiz, $otherOwner] = $this->makeBusiness('UrbanWear Branch B', 'PHP');
        $otherRes = $svc->smartImport($otherBiz, $otherOwner, UploadedFile::fake()->createWithContent('uw-v1.csv', $this->urbanWearCsv()), allowAi: false);
        $this->assertTrue($otherRes['auto_committed']);
        $this->assertSame(4, $otherBiz->salesSummaries()->count());
    }

    public function test_stale_broken_import_profile_does_not_permanently_block_product_summary_classification(): void
    {
        [$business, $owner] = $this->makeBusiness('UrbanWear Profile Recovery', 'PHP');
        $headers = ['Product', 'Units Sold', 'Net Revenue', 'Cost of Goods Sold'];

        // Seed an old bad profile saved as lines_no_id with sale_date=null
        $business->importProfiles()->create([
            'name' => 'Old Broken Profile',
            'source_system' => 'urbanwear-old',
            'header_fingerprint' => ImportProfile::fingerprint($headers),
            'dataset_type' => DatasetClassifier::TYPE_LINES_NO_ID,
            'headers' => $headers,
            'column_mapping' => [
                'product_name' => 0, 'quantity' => 1, 'revenue' => 2, 'unit_cost' => 3, 'sale_date' => null,
            ],
            'discount_mode' => 'amount',
            'revision' => 1,
        ]);

        $file = UploadedFile::fake()->createWithContent('10_UrbanWear_Product_Summary.csv', $this->urbanWearCsv());
        $result = app(SalesImports::class)->smartImport($business, $owner, $file, allowAi: false);

        $this->assertTrue($result['auto_committed']);
        $this->assertSame(DatasetClassifier::TYPE_PRODUCT_SUMMARY, $result['import']->dataset_type);
        $updatedProfile = $business->importProfiles()->sole();
        $this->assertSame(DatasetClassifier::TYPE_PRODUCT_SUMMARY, $updatedProfile->dataset_type);
        $this->assertSame(3, $updatedProfile->column_mapping['total_cost']);
    }

    public function test_daily_and_monthly_summaries_still_require_dates_and_periods(): void
    {
        [$business, $owner] = $this->makeBusiness('Chronology Rules Biz', 'PHP');

        // Monthly summary with blank period MUST still fail validation
        $badMonthly = "Month,Net Sales\n,50000.00\n";
        $importM = app(SalesImports::class)->stage($business, $owner, UploadedFile::fake()->createWithContent('bad-monthly.csv', $badMonthly), allowAi: false);
        $this->post(route('businesses.imports.preview', [$business, $importM]), [
            'source_system' => 'monthly-src',
            'dataset_type' => DatasetClassifier::TYPE_MONTHLY_SUMMARY,
            'create_products' => false,
            'mapping' => [
                'sale_id' => null, 'line_id' => null, 'sale_date' => null, 'period' => 0,
                'sku' => null, 'product_name' => null, 'category' => null, 'quantity' => null,
                'unit_price' => null, 'revenue' => 1, 'line_discount' => null, 'discount_percent' => null,
                'unit_cost' => null, 'total_cost' => null, 'gross_profit' => null, 'currency' => null,
            ],
        ])->assertRedirect();
        $this->assertSame(ImportStatus::Invalid, $importM->fresh()->status);
        $this->assertSame(1, $importM->fresh()->qualityReport->validation_summary['error_count']);

        // Daily summary without sale_date mapping MUST fail validation
        $badDaily = "Date,Total Sales\n2026-12-01,12000.00\n";
        $importD = app(SalesImports::class)->stage($business, $owner, UploadedFile::fake()->createWithContent('bad-daily.csv', $badDaily), allowAi: false);
        $this->post(route('businesses.imports.preview', [$business, $importD]), [
            'source_system' => 'daily-src',
            'dataset_type' => DatasetClassifier::TYPE_DAILY_SUMMARY,
            'create_products' => false,
            'mapping' => [
                'sale_id' => null, 'line_id' => null, 'sale_date' => null, 'period' => null,
                'sku' => null, 'product_name' => null, 'category' => null, 'quantity' => null,
                'unit_price' => null, 'revenue' => 1, 'line_discount' => null, 'discount_percent' => null,
                'unit_cost' => null, 'total_cost' => null, 'gross_profit' => null, 'currency' => null,
            ],
        ])->assertSessionHasErrors('mapping.sale_date');
    }

    public function test_headquarters_csv_drop_auto_commits_urbanwear_and_starts_workflow(): void
    {
        [$business] = $this->makeBusiness('UrbanWear HQ Drop', 'PHP');
        $file = UploadedFile::fake()->createWithContent('10_UrbanWear_Product_Summary.csv', $this->urbanWearCsv());

        $response = $this->post(route('businesses.imports.store', $business), [
            'file' => $file,
            'smart_mode' => true,
            'auto_analyze' => true,
            'office' => true,
        ]);

        $import = $business->imports()->latest('id')->firstOrFail();
        $workflow = $business->workflows()->latest('id')->firstOrFail();

        $this->assertSame(ImportStatus::Committed, $import->status);
        $this->assertSame(DatasetClassifier::TYPE_PRODUCT_SUMMARY, $import->dataset_type);
        $this->assertSame($import->id, $workflow->input_import_id);
        $response->assertRedirect(route('businesses.headquarters', ['business' => $business, 'run' => $workflow->id]));
    }

    public function test_product_summary_handles_bom_semicolon_currency_gross_profit_and_total_footer_rows(): void
    {
        [$business, $owner] = $this->makeBusiness('UrbanWear Messy Export', 'PHP');
        $messyCsv = "\xEF\xBB\xBFProduct Name;Category;Units Sold;Total Sales;Gross Profit\r\n"
            ."Basic Tee;Tops;250;\"PHP 74,750.00\";\"PHP 34,750.00\"\r\n"
            ."Denim Jeans;Bottoms;120;\"PHP 83,880.00\";\"PHP 29,880.00\"\r\n"
            ."TOTAL;;370;\"PHP 158,630.00\";\"PHP 64,630.00\"\r\n";

        $file = UploadedFile::fake()->createWithContent('urbanwear-messy.csv', $messyCsv);
        $result = app(SalesImports::class)->smartImport($business, $owner, $file, allowAi: false);

        $this->assertTrue($result['auto_committed'], $result['reason'] ?? '');
        $this->assertSame(DatasetClassifier::TYPE_PRODUCT_SUMMARY, $result['import']->dataset_type);
        // TOTAL footer row MUST be skipped -> only 2 product rows imported
        $summaries = $business->salesSummaries()->orderBy('source_row_number')->get();
        $this->assertCount(2, $summaries);

        $tee = $summaries->firstWhere('product_label', 'Basic Tee');
        $this->assertNotNull($tee);
        $this->assertSame('Tops', $tee->category_label);
        $this->assertSame('74750.0000', $tee->net_revenue);
        $this->assertSame('40000.0000', $tee->total_cost); // Derived cleanly: 74750 - 34750 = 40000
        $this->assertSame('34750.0000', $tee->gross_profit);
        $this->assertSame('46.49', $tee->gross_margin_pct);
    }
}

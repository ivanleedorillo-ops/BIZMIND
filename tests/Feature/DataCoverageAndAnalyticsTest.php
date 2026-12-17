<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Jobs\RunWorkflowTask;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Models\User;
use App\Services\Analytics\DataCoverageIntelligence;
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

class DataCoverageAndAnalyticsTest extends TestCase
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

    public function test_dailymart_one_year_smart_import_shows_provisional_growth_and_upgrades_to_confirmed_retroactively(): void
    {
        [$business, $owner] = $this->makeBusiness('PHP', 'Asia/Manila');

        // Build a 1-year DailyMart retail CSV whose Nov 15–Dec 14, 2026 window reproduces exact real-world totals:
        // 75 transactions across 30 days: Net revenue = PHP 27,170.05, Gross profit = PHP 6,142.05 (22.61%)
        // Prior 30 days (Oct 16–Nov 14, 2026): Net revenue = PHP 22,645.75 -> Growth = +19.98%
        $lines = ['sale_id,line_id,sale_date,sku,quantity,unit_price,line_discount,unit_cost,currency,product_name,category'];
        $id = 1;

        // Earlier year history (2025-12-15 to 2026-10-15): 1 sale/day so a full year exists
        $cursor = CarbonImmutable::parse('2025-12-15', 'UTC');
        $oct15 = CarbonImmutable::parse('2026-10-15', 'UTC');
        while ($cursor->lessThanOrEqualTo($oct15)) {
            $lines[] = "DM-{$id},1,{$cursor->toDateString()},DM-01,1,700.00,0,520.00,PHP,Daily Essentials,Groceries";
            $id++;
            $cursor = $cursor->addDay();
        }

        // Previous 30-day window (2026-10-16 to 2026-11-14): 30 days summing to 22,645.75
        // 29 days * 754.85 = 21,890.65; last day = 755.10 -> total = 22,645.75
        $prevStart = CarbonImmutable::parse('2026-10-16', 'UTC');
        for ($i = 0; $i < 30; $i++) {
            $date = $prevStart->addDays($i)->toDateString();
            $price = $i === 29 ? '755.10' : '754.85';
            $lines[] = "DM-{$id},1,{$date},DM-01,1,{$price},0,580.00,PHP,Daily Essentials,Groceries";
            $id++;
        }

        // Current 30-day window (2026-11-15 to 2026-12-14): 75 transactions across all 30 days
        // 74 sales at 362.25 (cost 280.35 -> profit 81.90) + 1 sale at 363.55 (cost 282.10 -> profit 81.45)
        // Revenue = 74*362.25 + 363.55 = 26,806.50 + 363.55 = 27,170.05
        // Profit  = 74*81.90  + 81.45  =  6,060.60 +  81.45 =  6,142.05 (margin = 6142.05 / 27170.05 = 22.61%)
        $curStart = CarbonImmutable::parse('2026-11-15', 'UTC');
        $curTxCount = 0;
        for ($i = 0; $i < 30; $i++) {
            $date = $curStart->addDays($i)->toDateString();
            $salesToday = $i < 15 ? 3 : 2; // 15*3 + 15*2 = 75 transactions across all 30 days
            for ($s = 0; $s < $salesToday; $s++) {
                $curTxCount++;
                $isLast = $curTxCount === 75;
                $price = $isLast ? '363.55' : '362.25';
                $cost = $isLast ? '282.10' : '280.35';
                $lines[] = "DM-{$id},1,{$date},DM-01,1,{$price},0,{$cost},PHP,Daily Essentials,Groceries";
                $id++;
            }
        }

        $file = UploadedFile::fake()->createWithContent('dailymart-2026.csv', implode("\n", $lines)."\n");
        $result = app(SalesImports::class)->smartImport($business, $owner, $file, allowAi: false);
        $this->assertTrue($result['auto_committed']);
        $import = $result['import']->fresh();

        $this->assertSame(DataCoverageIntelligence::COMPLETENESS_UNCONFIRMED, $import->completeness_status);
        $this->assertSame('transaction', $import->reporting_frequency);
        $this->assertSame('2025-12-15', $import->recorded_start);
        $this->assertSame('2026-12-14', $import->recorded_end);
        $this->assertNull($import->coverage_start);
        $this->assertNull($import->coverage_end);
        $txCountBefore = $business->sales()->count();

        // 1. Before retroactive confirmation: recorded coverage is 30/30 (100%), confirmed is 0/30 (0%),
        //    official growth remains null (coverage), provisional growth is +19.98%.
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-15', 'to' => '2026-12-14']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.summary.revenue', '27170.05')
                ->where('snapshot.data.summary.transactions', 75)
                ->where('snapshot.data.summary.gross_profit', '6142.05')
                ->where('snapshot.data.summary.gross_margin', '22.61')
                ->where('snapshot.data.current_coverage', 0)
                ->where('snapshot.data.coverage.status', 'awaiting_confirmation')
                ->where('snapshot.data.coverage.recorded_days', 30)
                ->where('snapshot.data.coverage.recorded_pct', 100)
                ->where('snapshot.data.coverage.confirmed_days', 0)
                ->where('snapshot.data.coverage.confirmed_pct', 0)
                ->where('snapshot.data.previous.revenue', '22645.75')
                ->where('snapshot.data.growth', null)
                ->where('snapshot.data.growth_reason', 'coverage')
                ->where('snapshot.data.provisional_growth', '19.98')
                ->where('snapshot.data.growth_status', 'provisional')
                ->where('canConfirmCoverage', true)
                ->has('snapshot.data.coverage.unconfirmed_imports', 1));

        // HQ reflects Mira waiting for coverage confirmation
        $this->get(route('businesses.headquarters', $business))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('workspace.miraImport.needsCoverageConfirmation', true));

        // 2. Retroactively confirm completeness without re-uploading or duplicating rows
        $revisionBefore = $business->fresh()->data_revision;
        $this->post(route('businesses.imports.coverage', [$business, $import]), [
            'decision' => 'complete',
            'coverage_start' => '2025-12-15',
            'coverage_end' => '2026-12-14',
            'return_to' => 'analytics',
        ])->assertRedirect(route('businesses.analytics.index', $business));

        $this->assertSame($revisionBefore + 1, $business->fresh()->data_revision);
        $this->assertSame($txCountBefore, $business->sales()->count());
        $this->assertDatabaseHas('audit_logs', [
            'business_id' => $business->id,
            'action' => 'sales_import.coverage_updated',
        ]);

        // 3. After confirmation: 100% confirmed coverage + official +19.98% confirmed growth!
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-15', 'to' => '2026-12-14']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.revision', $revisionBefore + 1)
                ->where('snapshot.data.current_coverage', 30)
                ->where('snapshot.data.coverage.status', 'confirmed')
                ->where('snapshot.data.coverage.confirmed_days', 30)
                ->where('snapshot.data.coverage.confirmed_pct', 100)
                ->where('snapshot.data.growth', '19.98')
                ->where('snapshot.data.growth_reason', null)
                ->where('snapshot.data.provisional_growth', null)
                ->where('snapshot.data.growth_status', 'confirmed')
                ->has('snapshot.data.coverage.unconfirmed_imports', 0));

        $this->get(route('businesses.headquarters', $business))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('workspace.miraImport.needsCoverageConfirmation', false));
    }

    public function test_retroactive_coverage_handles_partial_unsure_zero_sales_days_and_authorization(): void
    {
        [$business, $owner] = $this->makeBusiness('SGD', 'Asia/Singapore');
        $csv = "sale_id,line_id,sale_date,sku,quantity,unit_price,line_discount,unit_cost,currency,product_name,category\n"
            ."S1,1,2026-11-01,SKU1,1,100.00,0,40.00,SGD,Coffee,Drinks\n"
            ."S2,1,2026-11-03,SKU1,1,120.00,0,48.00,SGD,Coffee,Drinks\n";
        $result = app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent('partial.csv', $csv), allowAi: false);
        $import = $result['import']->fresh();

        // Rejects narrower confirmed range that excludes recorded dates
        $this->post(route('businesses.imports.coverage', [$business, $import]), [
            'decision' => 'complete',
            'coverage_start' => '2026-11-02',
            'coverage_end' => '2026-11-03',
        ])->assertSessionHasErrors('coverage_start');

        // Mark partial -> stays unconfirmed for official coverage, status becomes 'partial'
        $this->post(route('businesses.imports.coverage', [$business, $import]), [
            'decision' => 'partial',
        ])->assertRedirect(route('businesses.imports.show', [$business, $import]));
        $this->assertSame(DataCoverageIntelligence::COMPLETENESS_PARTIAL, $import->fresh()->completeness_status);
        $this->assertNull($import->fresh()->coverage_start);

        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-01', 'to' => '2026-11-04']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.coverage.status', 'partial')
                ->where('snapshot.data.coverage.recorded_days', 2)
                ->where('snapshot.data.coverage.confirmed_days', 0));

        // Explicit confirmed_zero_dates confirms zero-sales days without fabricating transactions
        $this->post(route('businesses.imports.coverage', [$business, $import]), [
            'decision' => 'complete',
            'coverage_start' => '2026-11-01',
            'coverage_end' => '2026-11-03',
            'confirmed_zero_dates' => ['2026-11-04'],
        ])->assertRedirect();

        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-01', 'to' => '2026-11-04']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.coverage.status', 'confirmed')
                ->where('snapshot.data.coverage.confirmed_days', 4)
                ->where('snapshot.data.coverage.confirmed_zero_days', 2)
                ->where('snapshot.data.summary.transactions', 2));

        // Tenant & RBAC isolation: viewer gets 403, foreign tenant & platform admin get 404
        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $this->actingAs($viewer)->post(route('businesses.imports.coverage', [$business, $import]), ['decision' => 'unsure'])->assertForbidden();

        $foreign = Business::factory()->create();
        $foreignOwner = User::factory()->create();
        $foreign->members()->create(['user_id' => $foreignOwner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($foreignOwner)->post(route('businesses.imports.coverage', [$business, $import]), ['decision' => 'unsure'])->assertNotFound();

        $admin = User::factory()->create(['is_platform_admin' => true]);
        $this->actingAs($admin)->post(route('businesses.imports.coverage', [$business, $import]), ['decision' => 'unsure'])->assertNotFound();
    }

    public function test_revenue_growth_edge_cases_and_quarter_and_leap_year_boundaries(): void
    {
        [$business, $owner] = $this->makeBusiness('USD', 'UTC');
        $csv = "sale_id,line_id,sale_date,sku,quantity,unit_price,line_discount,unit_cost,currency,product_name,category\n"
            ."L1,1,2024-02-28,P1,1,100.00,0,50.00,USD,Item,Cat\n"
            ."L2,1,2024-02-29,P1,1,100.00,0,50.00,USD,Item,Cat\n" // Exact 0.00% vs Feb 28
            ."L3,1,2024-03-01,P1,1,75.00,0,35.00,USD,Item,Cat\n"  // -25.00% vs Feb 29
            ."L4,1,2024-03-03,P1,1,50.00,0,20.00,USD,Item,Cat\n"; // New revenue vs 0 on Mar 2
        $res = app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent('edges.csv', $csv), allowAi: false);
        $import = $res['import']->fresh();
        app(DataCoverageIntelligence::class)->confirmCoverage($business, $import, $owner, 'complete', '2024-02-28', '2024-03-04');

        // Exact 0.00% no-change
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2024-02-29', 'to' => '2024-02-29']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.growth', '0.00')
                ->where('snapshot.data.growth_status', 'no_change'));

        // Declining -25.00% across leap day boundary
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2024-03-01', 'to' => '2024-03-01']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.growth', '-25.00')
                ->where('snapshot.data.growth_status', 'confirmed'));

        // New revenue (previous confirmed = 0, current = 50 -> no division by zero!)
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2024-03-03', 'to' => '2024-03-03']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.growth', null)
                ->where('snapshot.data.growth_reason', 'baseline')
                ->where('snapshot.data.growth_status', 'new_revenue'));

        // Quarter grouping works across Q1
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2024-02-28', 'to' => '2024-03-04', 'group' => 'quarter']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->has('snapshot.data.trend', 1)
                ->where('snapshot.data.trend.0.revenue', '325.00')
                ->where('snapshot.data.trend.0.recorded_days', 4)
                ->where('snapshot.data.trend.0.confirmed_days', 6));
    }

    public function test_unified_analytics_handles_daily_summary_and_prevents_overlap_double_counting(): void
    {
        [$business, $owner] = $this->makeBusiness('USD', 'UTC');

        // 1. Daily summary (Type C) covering Nov 1-4
        $summaryCsv = "Date,Revenue,Units Sold,Cost\n"
            ."2026-11-01,200.00,10,80.00\n"
            ."2026-11-02,250.00,12,100.00\n"
            ."2026-11-03,300.00,15,120.00\n"
            ."2026-11-04,350.00,16,140.00\n";
        $summaryRes = app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent('daily-summary.csv', $summaryCsv), allowAi: false);
        $this->assertTrue($summaryRes['auto_committed']);

        // Summary analytics displays exact revenue/profit and NEVER fabricates transaction counts
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-03', 'to' => '2026-11-04']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.summary.revenue', '650.00')
                ->where('snapshot.data.summary.gross_profit', '390.00')
                ->where('snapshot.data.summary.transactions', null)
                ->where('snapshot.data.coverage.recorded_days', 2)
                ->where('snapshot.data.provisional_growth', '44.44')
                ->where('snapshot.data.growth_status', 'provisional'));

        // 2. Upload detailed transaction on 2026-11-03 (same date as summary) -> detailed wins, NO double-counting!
        $detailedCsv = "sale_id,line_id,sale_date,sku,quantity,unit_price,line_discount,unit_cost,currency,product_name,category\n"
            ."D1,1,2026-11-03,SKU-A,2,140.00,0,60.00,USD,Widget,Hardware\n";
        app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent('pos.csv', $detailedCsv), allowAi: false);

        // Nov 3 uses detailed 280.00 (ignoring overlapping summary 300.00) + Nov 4 summary 350.00 = 630.00 (NOT 930.00!)
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-03', 'to' => '2026-11-04']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.summary.revenue', '630.00')
                ->where('snapshot.data.coverage.status', 'conflicting')
                ->where('snapshot.data.coverage.conflicting_days', 1)
                ->has('snapshot.data.coverage.warnings', 1));
    }

    public function test_explicit_independent_sources_keep_same_day_sales_and_localized_cost_columns(): void
    {
        [$business, $owner] = $this->makeBusiness('USD', 'UTC');
        $service = app(SalesImports::class);
        $detailed = "sale_id;line_id;sale_date;sku;product_name;Qty Sold;unit_price;Cost Each;Diskwento\nA-1;1;2026-11-03;SKU-A;Crème;2;50.00;30.00;5.00\n";
        $encoded = iconv('UTF-8', 'Windows-1252', $detailed);
        $this->assertIsString($encoded);
        $files = [
            ['counter-ledger', 'pos.csv', $encoded, 'detailed', ['encoding' => 'windows-1252']],
            ['online-ledger', 'summary.csv', "Date,Revenue,Units Sold,Cost\n2026-11-03,350.00,16,140.00\n", 'daily_summary', []],
        ];
        foreach ($files as [$source, $file, $content, $type, $format]) {
            $import = $service->stage($business->fresh(), $owner, UploadedFile::fake()->createWithContent($file, $content), $format, false);
            $mapping = $import->ingestion_metadata['semantic']['mapping'];
            $service->preview($business->fresh(), $import, new ImportOptions($source, $mapping, true, null, null, datasetType: $type));
            $import->refresh();
            $this->assertNotNull($import->preview_token);
            $service->commit($business->fresh(), $import, $owner, $import->preview_token);
        }
        $this->get(route('businesses.analytics.index', [$business, 'from' => '2026-11-03', 'to' => '2026-11-03']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.summary.revenue', '445.00')
                ->where('snapshot.data.summary.gross_profit', '245.00')
                ->where('snapshot.data.coverage.conflicting_days', 0)
                ->has('availableSources', 2));
    }

    public function test_monthly_summary_dataset_enables_adaptive_monthly_forecast_and_multi_agent_workflow(): void
    {
        $this->travelTo(CarbonImmutable::parse('2027-01-02 10:00:00', 'UTC'));
        [$business, $owner] = $this->makeBusiness('USD', 'UTC');

        // 12 consecutive months of growing monthly summaries (1000, 1100, ..., 2100)
        $rows = ['Month,Net Revenue,Total Cost'];
        for ($m = 1; $m <= 12; $m++) {
            $ym = sprintf('2026-%02d', $m);
            $rev = 900 + ($m * 100);
            $cost = (int) round($rev * 0.5);
            $rows[] = "{$ym},{$rev}.00,{$cost}.00";
        }
        $res = app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent('monthly-2026.csv', implode("\n", $rows)."\n"), allowAi: false);
        $this->assertTrue($res['auto_committed']);
        $import = $res['import']->fresh();
        $this->assertSame('monthly', $import->reporting_frequency);

        // Adaptive monthly forecast selects linear_trend and projects 2200, 2300, 2400!
        $this->get(route('businesses.forecasts.index', $business))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('forecast.status', 'ready')
                ->where('forecast.data.granularity', 'month')
                ->where('forecast.data.model', 'linear_trend')
                ->where('forecast.data.eligible_weeks', 12)
                ->where('forecast.data.required_weeks', 6)
                ->has('forecast.data.models', 4)
                ->has('forecast.data.projection', 3)
                ->where('forecast.data.projection.0.from', '2027-01-01')
                ->where('forecast.data.projection.0.value', '2200.00')
                ->where('forecast.data.projection.1.value', '2300.00')
                ->where('forecast.data.projection.2.value', '2400.00'));

        // Full 5-subagent workflow succeeds on monthly-summary-only business and links consistent evidence!
        $workflow = app(Workflows::class)->start($business, $owner, mode: 'mock', source: $import->source_system, inputImportId: $import->id);
        $this->drainWorkflow($workflow);
        $workflow->refresh();
        $this->assertSame('completed', $workflow->status);
        $plan = $business->reports()->sole();
        $this->assertSame('ready', $plan->content['evidence']['forecast']['status']);
        $this->assertSame('month', $plan->content['evidence']['forecast']['granularity']);
        $this->assertSame('monthly_summary', $plan->content['evidence']['quality']['dataset_type']);
        $this->assertSame('monthly', $plan->content['evidence']['quality']['reporting_frequency']);

        // Confirming coverage retroactively flags the earlier published strategic plan as outdated
        app(DataCoverageIntelligence::class)->confirmCoverage($business, $import, $owner, 'complete', '2026-01-01', '2026-12-31');
        $this->get(route('businesses.reports.show', [$business, $plan]))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('workflow.revision', 1)
                ->where('latestRevision', 2));
    }

    public function test_short_monthly_summary_honestly_reports_insufficient_history(): void
    {
        $this->travelTo(CarbonImmutable::parse('2027-01-02 10:00:00', 'UTC'));
        [$business, $owner] = $this->makeBusiness('USD', 'UTC');
        $csv = "Month,Revenue\n2026-09,1000\n2026-10,1200\n2026-11,1300\n2026-12,1400\n";
        app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent('short-months.csv', $csv), allowAi: false);

        $this->get(route('businesses.forecasts.index', $business))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('forecast.status', 'insufficient_history')
                ->where('forecast.data.granularity', 'month')
                ->where('forecast.data.reason', 'monthly_history_short')
                ->where('forecast.data.eligible_weeks', 4)
                ->where('forecast.data.required_weeks', 6)
                ->has('forecast.data.projection', 0));
    }

    public function test_type_b_synthetic_warning_and_type_f_wide_format_product_rankings_and_legacy_retroactive_confirm(): void
    {
        // Type B (lines_no_id) warning & legacy null recorded_start retroactive confirmation
        [$b1, $owner1] = $this->makeBusiness('PHP', 'Asia/Manila');
        $typeBCsv = "Date,Product,Qty,Price\n2026-11-01,Iced Latte,2,120\n2026-11-02,Mocha,1,140\n";
        $resB = app(SalesImports::class)->smartImport($b1, $owner1, UploadedFile::fake()->createWithContent('lines.csv', $typeBCsv), allowAi: false);
        $this->assertTrue($resB['auto_committed']);
        $importB = $resB['import']->fresh();

        // Simulate legacy import created prior to V1.2 migration (recorded_start/end null, default completeness_status)
        $importB->update(['recorded_start' => null, 'recorded_end' => null, 'completeness_status' => DataCoverageIntelligence::COMPLETENESS_UNCONFIRMED]);

        $this->get(route('businesses.analytics.index', [$b1, 'from' => '2026-11-01', 'to' => '2026-11-02']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.coverage.synthetic_transactions', true)
                ->where('snapshot.data.coverage.warnings.0', fn ($w) => str_contains((string) $w, 'line-level estimates')));

        // Retroactive confirm still detects exact observed bounds (2026-11-01..2026-11-02) from transactions!
        $this->post(route('businesses.imports.coverage', [$b1, $importB]), ['decision' => 'complete'])->assertRedirect();
        $importB->refresh();
        $this->assertSame('2026-11-01', $importB->coverage_start);
        $this->assertSame('2026-11-02', $importB->coverage_end);
        $this->assertSame('2026-11-01', $importB->recorded_start);
        $this->assertSame('2026-11-02', $importB->recorded_end);

        // Type F (wide_format) populates unified analytics & product rankings without fabricating transactions
        [$b2, $owner2] = $this->makeBusiness('USD', 'UTC');
        $wideCsv = "Product,Category,Jan 2026,Feb 2026,Mar 2026\n"
            ."Espresso,Coffee,1200,1400,1600\n"
            ."Croissant,Bakery,800,900,1100\n";
        $resF = app(SalesImports::class)->smartImport($b2, $owner2, UploadedFile::fake()->createWithContent('wide.csv', $wideCsv), allowAi: false);
        $this->assertTrue($resF['auto_committed']);

        $this->get(route('businesses.analytics.index', [$b2, 'from' => '2026-01-01', 'to' => '2026-03-31', 'group' => 'month']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.summary.revenue', '7000.00')
                ->where('snapshot.data.summary.transactions', null)
                ->where('snapshot.data.products.entries.0.name', 'Espresso')
                ->where('snapshot.data.products.entries.0.revenue', '4200.00')
                ->where('snapshot.data.categories.entries.0.name', 'Coffee')
                ->has('snapshot.data.trend', 3));
    }

    /** @return array{Business, User} */
    private function makeBusiness(string $currency = 'PHP', string $timezone = 'Asia/Manila'): array
    {
        $business = Business::factory()->create(['currency_code' => $currency, 'timezone' => $timezone]);
        $owner = User::factory()->create();
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);

        return [$business, $owner];
    }

    private function drainWorkflow(AiWorkflow $workflow): void
    {
        for ($step = 0; $step < 25; $step++) {
            $task = $workflow->tasks()->whereIn('status', ['queued', 'waiting'])
                ->where('available_at', '<=', now())->orderBy('id')->first();
            if ($task === null) {
                return;
            }
            (new RunWorkflowTask($workflow->business_id, $workflow->id, $task->id))->handle(app(Workflows::class));
        }
        $this->fail('Workflow did not finish within step limit.');
    }
}

<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Enums\ImportStatus;
use App\Jobs\RunWorkflowTask;
use App\Models\Business;
use App\Models\BusinessType;
use App\Models\StrategicPlan;
use App\Models\User;
use App\Services\Analytics\DataCoverageIntelligence;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\StrategicReportValidator;
use App\Services\Workflows\Workflows;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class StrategicBusinessIntelligenceTest extends TestCase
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
    private function makeBusiness(string $typeCode = 'retail', string $typeName = 'Retail', string $name = 'DailyMart', string $currency = 'PHP'): array
    {
        $type = BusinessType::query()->firstOrCreate(['code' => $typeCode], ['name' => $typeName]);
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

    private function runFullWorkflow(Business $business, ?int $inputImportId = null): StrategicPlan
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

    public function test_financial_integrity_and_terminology_safeguards_in_consultancy_report(): void
    {
        [$business, $owner] = $this->makeBusiness('retail', 'Retail', 'ExactLedger Mart', 'PHP');

        $csv = "sale_id,line_id,sale_date,sku,product_name,category,quantity,unit_price,line_discount,unit_cost,currency\n"
            ."TX-01,1,2026-11-20,SKU-RICE,Jasmine Rice 5kg,Staples,2,300.00,20.00,220.00,PHP\n"
            ."TX-02,1,2026-11-25,SKU-OIL,Cooking Oil 1L,Staples,3,120.00,10.00,85.00,PHP\n"
            ."TX-03,1,2026-12-01,SKU-COFFEE,Artisan Coffee 250g,Beverages,4,250.00,0.00,110.00,PHP\n"
            ."TX-04,1,2026-12-10,SKU-SOAP,Herbal Soap Bar,Personal Care,5,80.00,10.00,35.00,PHP\n";

        $file = UploadedFile::fake()->createWithContent('exact.csv', $csv);
        $importResult = app(SalesImports::class)->smartImport($business, $owner, $file, allowAi: false);
        $this->assertTrue($importResult['auto_committed']);

        $plan = $this->runFullWorkflow($business);
        $c = $plan->content['consultancy'];
        $fin = $c['financial_analysis']['metrics'];

        // Exact BigDecimal checks:
        // Gross sales = 2*300 + 3*120 + 4*250 + 5*80 = 600 + 360 + 1000 + 400 = 2360.00
        // Discounts   = 20 + 10 + 0 + 10 = 40.00
        // Net revenue = 2320.00
        // COGS        = 2*220 + 3*85 + 4*110 + 5*35 = 440 + 255 + 440 + 175 = 1310.00
        // Gross profit = 2320.00 - 1310.00 = 1010.00
        // Gross margin = 1010 / 2320 = 43.53%
        $this->assertSame('2360.00', $fin['gross_sales']);
        $this->assertSame('40.00', $fin['discounts']);
        $this->assertSame('2320.00', $fin['net_revenue']);
        $this->assertSame('1310.00', $fin['cogs']);
        $this->assertSame('1010.00', $fin['gross_profit']);
        $this->assertSame('43.53', $fin['gross_margin_pct']);
        $this->assertTrue(
            BigDecimal::of($fin['net_revenue'])->minus(BigDecimal::of($fin['cogs']))->isEqualTo(BigDecimal::of($fin['gross_profit']))
        );

        // Terminology safeguards explicitly prevent net profit confusion
        $safeguards = implode(' ', $c['financial_analysis']['terminology_safeguards']);
        $this->assertStringContainsString('NOT net profit', $safeguards);
        $this->assertNotEmpty($fin['unavailable_fields']);
        $this->assertTrue($c['validation']['passed']);
        $this->assertSame(14, $c['validation']['checks_run']);
    }

    public function test_strategic_report_validator_strips_hallucinated_evidence_and_enforces_capabilities(): void
    {
        $validator = app(StrategicReportValidator::class);

        $evidence = [
            'items' => [
                'sales.revenue' => ['label' => 'Net revenue', 'value' => '10000.00', 'unit' => 'PHP', 'period' => '2026-11-01 to 2026-11-30'],
            ],
            'capabilities' => [
                ['key' => 'gross_profit_analysis', 'label' => 'Gross profit', 'status' => 'unsupported', 'reason' => 'Unit costs missing.'],
                ['key' => 'product_performance', 'label' => 'Products', 'status' => 'unsupported', 'reason' => 'Summary only.'],
            ],
        ];

        $plan = [
            'actions' => [
                ['id' => 'track_sales', 'evidence_ids' => ['sales.revenue', 'fabricated.metric']],
            ],
            'consultancy' => [
                'recommendations' => [
                    [
                        'id' => 'optimize_product_margins',
                        'category' => 'Gross profitability',
                        'readiness' => 'Ready to implement',
                        'evidence_ids' => ['sales.revenue', 'fake.profit_id'],
                    ],
                ],
                'health_assessment' => [
                    ['category' => 'Sales', 'evidence_ids' => ['sales.revenue', 'ghost.id']],
                ],
                'marketing_strategies' => [
                    ['id' => 'promo', 'evidence_ids' => ['bad.ref']],
                ],
                'swot' => [
                    'strengths' => [['point' => 'Strong baseline', 'evidence_ids' => ['sales.revenue', 'invented.ref']]],
                    'weaknesses' => [],
                    'opportunities' => [],
                    'threats' => [],
                ],
                'product_intelligence' => ['supported' => true],
                'roadmap_30_60_90' => [
                    ['phase' => 'First 30 Days', 'actions' => [['title' => 'Orphan task', 'recommendation_id' => 'nonexistent_rec']]],
                ],
                'kpi_framework' => [
                    ['name' => 'Revenue', 'recommendation_id' => 'nonexistent_rec'],
                ],
                'executive_summary' => ['headline' => 'Advisory summary'],
                'executive_conclusion' => ['overall_direction' => 'Proceed carefully'],
            ],
        ];

        $validated = $validator->validate($plan, $evidence);

        $this->assertSame(['sales.revenue'], $validated['actions'][0]['evidence_ids']);
        $this->assertSame(['sales.revenue'], $validated['consultancy']['recommendations'][0]['evidence_ids']);
        $this->assertSame('Requires additional information', $validated['consultancy']['recommendations'][0]['readiness']);
        $this->assertFalse($validated['consultancy']['product_intelligence']['supported']);
        $this->assertSame('foundation', $validated['consultancy']['roadmap_30_60_90'][0]['actions'][0]['recommendation_id']);
        $this->assertSame('foundation', $validated['consultancy']['kpi_framework'][0]['recommendation_id']);
        $this->assertNotEmpty($validated['consultancy']['validation']['adjustments']);
        $this->assertTrue($validated['consultancy']['validation']['passed']);
    }

    public function test_dailymart_one_year_consultancy_report_provisional_and_confirmed_modes(): void
    {
        [$business, $owner] = $this->makeBusiness('retail', 'Retail', 'DailyMart', 'PHP');

        // Build a rich 1-year DailyMart dataset WITHOUT receipt IDs (triggering synthetic IDs),
        // with 8 products spanning Star / Revenue Driver / Profit Opportunity / Requires Review + weekend lift
        $catalog = [
            ['Premium Rice 5kg', 'Staples', 320.00, 265.00],       // High rev, lower margin -> Revenue Driver
            ['Organic Honey 500g', 'Pantry', 420.00, 190.00],      // High rev, high margin -> Star
            ['Cooking Oil 1L', 'Staples', 135.00, 112.00],         // High rev, lower margin -> Revenue Driver
            ['Herbal Tea Box', 'Beverages', 180.00, 75.00],        // Lower rev, high margin -> Profit Opportunity
            ['Artisan Jam 250g', 'Pantry', 195.00, 82.00],         // Lower rev, high margin -> Profit Opportunity
            ['Laundry Powder 1kg', 'Household', 150.00, 105.00],   // Mid
            ['Instant Noodles Pack', 'Staples', 95.00, 82.00],     // Low rev, low margin -> Requires Review
            ['Canned Tuna 180g', 'Pantry', 65.00, 56.00],          // Low rev, low margin -> Requires Review
        ];

        $rows = ['Date,Product,Category,Qty,Unit Price,Unit Cost'];
        $cursor = CarbonImmutable::parse('2025-12-15', 'UTC');
        $end = CarbonImmutable::parse('2026-12-14', 'UTC');
        $dayIdx = 0;

        while ($cursor->lessThanOrEqualTo($end)) {
            $isWeekend = in_array($cursor->dayOfWeekIso, [6, 7], true);
            $growthBoost = $dayIdx > 180 ? 1 : 0; // H2 stronger than H1
            // Record 2-3 products each day so full year has rich weekday & multi-horizon variation
            $p1 = $catalog[$dayIdx % 3];
            $qty1 = ($isWeekend ? 3 : 2) + $growthBoost;
            $rows[] = sprintf('%s,%s,%s,%d,%.2f,%.2f', $cursor->toDateString(), $p1[0], $p1[1], $qty1, $p1[2], $p1[3]);

            $p2 = $catalog[3 + ($dayIdx % 5)];
            $qty2 = $isWeekend ? 2 : 1;
            $rows[] = sprintf('%s,%s,%s,%d,%.2f,%.2f', $cursor->toDateString(), $p2[0], $p2[1], $qty2, $p2[2], $p2[3]);

            $cursor = $cursor->addDay();
            $dayIdx++;
        }

        $file = UploadedFile::fake()->createWithContent('DailyMart_Retail_1_Year_Sales_PHP.csv', implode("\n", $rows)."\n");
        $result = app(SalesImports::class)->smartImport($business, $owner, $file, allowAi: false);
        $this->assertTrue($result['auto_committed']);
        $import = $result['import']->fresh();

        // 1. Run analysis BEFORE completeness confirmation (provisional mode, pinned to full 1-year import)
        $provisionalPlan = $this->runFullWorkflow($business, $import->id);
        $c = $provisionalPlan->content['consultancy'];

        $this->assertSame('3.0', $c['report_version']);
        $this->assertSame('DailyMart', $c['cover']['business_name']);
        $this->assertSame('awaiting_confirmation', $c['cover']['completeness_status']);
        $this->assertTrue($c['data_quality']['synthetic_transactions']);

        // All 20 major consultancy blocks populated
        $this->assertNotEmpty($c['executive_summary']['headline']);
        $this->assertCount(6, $c['health_assessment']);
        $this->assertCount(11, $c['data_quality']['capabilities']);
        $this->assertSame('unsupported', collect($c['data_quality']['capabilities'])->firstWhere('key', 'customer_intelligence')['status']);
        $this->assertNotEmpty($c['financial_analysis']['interpretations']);
        $this->assertNotEmpty($c['sales_intelligence']['comparisons']);
        $this->assertTrue($c['sales_intelligence']['weekday_analysis']['supported']);
        $this->assertTrue($c['product_intelligence']['supported']);
        $this->assertSame(8, $c['product_intelligence']['total_products']);
        $this->assertNotEmpty($c['product_intelligence']['quadrants']['profit_opportunity']);
        $this->assertNotEmpty($c['marketing_strategies']);
        $this->assertNotEmpty($c['swot']['strengths']);
        $this->assertTrue($c['forecast_outlook']['ready']);
        $this->assertTrue($c['scenarios']['supported']);
        $this->assertCount(3, $c['scenarios']['items']);
        $this->assertNotEmpty($c['risk_register']);
        $this->assertGreaterThanOrEqual(5, count($c['recommendations']));
        $this->assertNotEmpty($c['roadmap_30_60_90']);
        $this->assertNotEmpty($c['kpi_framework']);
        $this->assertNotEmpty($c['budget_planning']['initiatives']);
        $this->assertNotEmpty($c['decision_framework']);
        $this->assertCount(5, $c['team_summary']);
        $this->assertNotEmpty($c['executive_conclusion']['what_to_do_next']);
        $this->assertTrue($c['validation']['passed']);

        // Never fabricate YoY when only 1 year exists, while providing recent 30d + MoM + H2 vs H1!
        $compsByKey = collect($c['sales_intelligence']['comparisons'])->keyBy('key');
        $this->assertNull($compsByKey['full_window']['growth_pct']);
        $this->assertNotNull($compsByKey['recent_30d']['growth_pct']);
        $this->assertSame('provisional', $compsByKey['recent_30d']['status']);
        $this->assertNotNull($compsByKey['month_over_month']['growth_pct']);
        $this->assertNotNull($compsByKey['half_comparison']['growth_pct']);

        // Inertia endpoint serves full consultancy report + forecast history for charts
        $this->get(route('businesses.reports.show', [$business, $provisionalPlan]))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('businesses/workflows/report')
                ->where('report.consultancy.report_version', '3.0')
                ->where('report.consultancy.cover.business_name', 'DailyMart')
                ->has('context.forecast.history')
                ->where('context.forecast.basis', 'recorded'));

        // 2. Confirm reporting completeness retroactively & re-run analysis
        app(DataCoverageIntelligence::class)->confirmCoverage($business, $import, $owner, 'complete');
        $confirmedPlan = $this->runFullWorkflow($business, $import->id);
        $cc = $confirmedPlan->content['consultancy'];

        $this->assertSame('confirmed', $cc['cover']['completeness_status']);
        $this->assertSame(100.0, (float) $cc['data_quality']['confirmed_pct']);
        $confirmedComps = collect($cc['sales_intelligence']['comparisons'])->keyBy('key');
        $this->assertSame('confirmed', $confirmedComps['recent_30d']['status']);
        $this->assertSame('confirmed', $cc['forecast_outlook']['basis']);
    }

    public function test_strategies_use_an_observed_or_configured_operating_model(): void
    {
        $csv = "sale_id,line_id,sale_date,sku,product_name,category,quantity,unit_price,unit_cost\n"
            ."S1,1,2026-11-18,A1,Core Item,Main,10,200.00,150.00\n"
            ."S2,1,2026-11-25,A2,Premium Special,Specials,3,300.00,110.00\n"
            ."S3,1,2026-12-05,A1,Core Item,Main,12,200.00,150.00\n"
            ."S4,1,2026-12-10,A3,Value Item,Sides,4,80.00,65.00\n";

        $cases = [
            ['retail', 'Retail', null, 'Existing sales channel'],
            ['retail', 'Retail', 'physical_retail', 'Eye-level shelf / end-cap display'],
            ['restaurant', 'Restaurant', 'food_service', 'Food service'],
            ['e-commerce', 'E-commerce', 'ecommerce', 'E-commerce'],
            ['retail', 'Retail', 'services', 'Professional or maintenance services'],
        ];

        foreach ($cases as [$code, $label, $model, $expectedChannel]) {
            [$business, $owner] = $this->makeBusiness($code, $label, "Test {$label}");
            $business->update(['operating_model' => $model]);
            $file = UploadedFile::fake()->createWithContent("{$code}.csv", $csv);
            app(SalesImports::class)->smartImport($business, $owner, $file, allowAi: false);
            $plan = $this->runFullWorkflow($business);

            $channels = collect($plan->content['consultancy']['marketing_strategies'])
                ->flatMap(fn (array $camp) => $camp['channels'])
                ->all();
            $this->assertContains($expectedChannel, $channels, "Expected verified channel for {$code}");
            if ($model !== 'physical_retail') {
                $this->assertNotContains('Eye-level shelf / end-cap display', $channels);
            }
        }
    }

    public function test_legacy_strategic_plan_v2_without_consultancy_renders_backward_compatibly(): void
    {
        [$business, $owner] = $this->makeBusiness('retail', 'Retail', 'Legacy Store');
        $csv = "sale_id,line_id,sale_date,sku,product_name,quantity,unit_price,unit_cost\n"
            ."L1,1,2026-12-01,SKU-1,Coffee,5,100.00,50.00\n";
        app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent('legacy.csv', $csv), allowAi: false);
        $plan = $this->runFullWorkflow($business);

        // Strip `consultancy` to simulate a historical v2 strategic plan saved prior to V1.2 upgrade
        $legacyContent = $plan->content;
        unset($legacyContent['consultancy']);
        $plan->update(['content' => $legacyContent]);

        $this->get(route('businesses.reports.show', [$business, $plan]))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->component('businesses/workflows/report')
                ->missing('report.consultancy')
                ->has('report.actions')
                ->has('report.evidence'));
    }

    /**
     * Phase 20 — 20 Real-World Business CSV Compatibility Matrix.
     *
     * @return array<string, array{string, string, string, array<string, mixed>}>
     */
    public static function twentyCsvFormats(): array
    {
        return [
            '01_standard_pos_english' => [
                'pos-english.csv',
                "sale_id,line_id,sale_date,sku,product_name,category,quantity,unit_price,unit_cost\n"
                    ."POS-1,1,2026-11-15,SKU1,Milk 1L,Dairy,4,120.00,80.00\n"
                    ."POS-2,1,2026-12-01,SKU2,Cheese 200g,Dairy,3,200.00,110.00\n",
                'committed',
                ['expected_revenue' => '1080.00', 'products' => true, 'has_cost' => true, 'synthetic' => false],
            ],
            '02_filipino_tagalog_headers' => [
                'tindahan-benta.csv',
                "Petsa,Resibo,Produkto,Kategorya,Dami,Presyo,Puhunan\n"
                    ."2026-11-18,R-100,Bigas 5kg,Grocery,2,280.00,220.00\n"
                    ."2026-12-04,R-101,Mantika 1L,Grocery,3,110.00,85.00\n",
                'committed',
                ['expected_revenue' => '890.00', 'products' => true, 'has_cost' => true],
            ],
            '03_semicolon_delimited' => [
                'excel-euro.csv',
                "Date;Invoice;Item;Qty;Price;Cost\n"
                    ."2026-11-20;INV-1;Espresso Beans;2;450.00;250.00\n"
                    ."2026-12-03;INV-2;Matcha Tin;3;380.00;190.00\n",
                'committed',
                ['expected_revenue' => '2040.00', 'products' => true, 'has_cost' => true],
            ],
            '04_tab_separated_tsv' => [
                'sheet-export.tsv',
                "sale_date\tproduct_name\tquantity\tunit_price\tunit_cost\n"
                    ."2026-11-22\tNotebook A5\t5\t95.00\t45.00\n"
                    ."2026-12-05\tGel Pen Set\t4\t120.00\t60.00\n",
                'committed',
                ['expected_revenue' => '955.00', 'products' => true, 'has_cost' => true, 'synthetic' => true],
            ],
            '05_pipe_separated_legacy' => [
                'legacy-pipe.txt',
                "Order Date|Receipt No|Product|Qty|Unit Price|Unit Cost\n"
                    ."2026-11-24|ORD-1|T-Shirt Medium|3|350.00|175.00\n"
                    ."2026-12-06|ORD-2|Denim Cap|2|250.00|120.00\n",
                'committed',
                ['expected_revenue' => '1550.00', 'products' => true, 'has_cost' => true],
            ],
            '06_utf8_bom_crlf_quoted_commas' => [
                'bom-quoted.csv',
                "\xEF\xBB\xBFDate,Product Name,Qty,Unit Price,Unit Cost\r\n"
                    ."2026-11-26,\"Rice, Premium 5kg\",2,310.00,240.00\r\n"
                    ."2026-12-07,\"Coffee, Dark Roast\",3,240.00,120.00\r\n",
                'committed',
                ['expected_revenue' => '1340.00', 'products' => true, 'has_cost' => true],
            ],
            '07_currency_symbols_and_percent_discounts' => [
                'currency-discounts.csv',
                "Sale Date,Item,Quantity,Unit Price,Discount,Unit Cost\n"
                    ."2026-11-28,Shampoo 400ml,2,\"₱1,250.00\",10%,PHP 600.00\n"
                    ."2026-12-08,Conditioner 400ml,2,\"PHP 450.00\",5%,220.00\n",
                'committed',
                ['expected_revenue' => '3105.00', 'products' => true, 'has_cost' => true],
            ],
            '08_missing_sale_and_line_ids' => [
                'no-receipt-ids.csv',
                "Date,Item,Qty,Price,Cost\n"
                    ."2026-11-29,Bread Loaf,4,75.00,45.00\n"
                    ."2026-12-09,Butter 200g,3,145.00,95.00\n",
                'committed',
                ['expected_revenue' => '735.00', 'products' => true, 'synthetic' => true],
            ],
            '09_missing_product_skus' => [
                'no-sku.csv',
                "Receipt,Date,Product Name,Category,Qty,Unit Price,Unit Cost\n"
                    ."INV-90,2026-11-30,Iced Latte,Drinks,6,140.00,55.00\n"
                    ."INV-91,2026-12-10,Croissant,Pastry,5,110.00,48.00\n",
                'committed',
                ['expected_revenue' => '1390.00', 'products' => true, 'has_cost' => true],
            ],
            '10_missing_unit_costs' => [
                'no-costs.csv',
                "Date,Receipt,Product,Qty,Price\n"
                    ."2026-12-01,R1,Phone Case,3,299.00\n"
                    ."2026-12-11,R2,USB-C Cable,4,199.00\n",
                'committed',
                ['expected_revenue' => '1693.00', 'products' => true, 'has_cost' => false],
            ],
            '11_intro_metadata_and_grand_total_row' => [
                'excel-report.csv',
                "ACME Retail Monthly Sales Export\n"
                    ."Generated by Store Manager\n"
                    ."\n"
                    ."Date,Product,Qty,Unit Price,Unit Cost\n"
                    ."2026-12-02,Sneakers,2,1800.00,950.00\n"
                    ."2026-12-12,Socks Pack,5,180.00,70.00\n"
                    ."Grand Total,,7,4500.00,2250.00\n",
                'committed',
                ['expected_revenue' => '4500.00', 'products' => true, 'has_cost' => true],
            ],
            '12_type_c_daily_sales_summary' => [
                'daily-summary.csv',
                "Date,Total Sales,Transactions\n"
                    ."2026-12-01,12500.00,32\n"
                    ."2026-12-02,14100.00,38\n"
                    ."2026-12-03,11800.00,29\n",
                'committed',
                ['expected_revenue' => '38400.00', 'products' => false, 'has_cost' => false],
            ],
            '13_type_d_monthly_sales_summary' => [
                'monthly-summary.csv',
                "Month,Net Sales,Cost of Goods\n"
                    ."2026-09,85000.00,52000.00\n"
                    ."2026-10,92000.00,56000.00\n"
                    ."2026-11,98500.00,59000.00\n",
                'committed',
                ['expected_revenue' => '275500.00', 'products' => false, 'has_cost' => true],
            ],
            '14_type_e_product_summary' => [
                'product-summary.csv',
                "Period Start,Period End,Product,Category,Units Sold,Sales Revenue,Total Cost\n"
                    ."2026-11-01,2026-11-30,Arabica 1kg,Coffee,45,38250.00,21000.00\n"
                    ."2026-11-01,2026-11-30,Oat Milk 1L,Dairy,80,14400.00,9600.00\n",
                'committed',
                ['expected_revenue' => '52650.00', 'products' => true, 'has_cost' => true],
            ],
            '15_type_f_wide_monthly_crosstab' => [
                'wide-crosstab.csv',
                "Product,Sep 2026,Oct 2026,Nov 2026\n"
                    ."Cold Brew Bottle,18000,21500,24200\n"
                    ."Matcha Latte Mix,12400,13900,15800\n",
                'committed',
                ['expected_revenue' => '105800.00', 'products' => true, 'has_cost' => false],
            ],
            '16_partial_period_unconfirmed' => [
                'partial-week.csv',
                "sale_date,product_name,quantity,unit_price,unit_cost\n"
                    ."2026-12-05,Water Bottle,10,40.00,20.00\n"
                    ."2026-12-12,Energy Bar,8,75.00,35.00\n",
                'committed',
                ['expected_revenue' => '1000.00', 'products' => true, 'has_cost' => true, 'unconfirmed' => true],
            ],
            '17_confirmed_zero_sales_closure' => [
                'with-zero-day.csv',
                "sale_id,line_id,sale_date,sku,product_name,quantity,unit_price,unit_cost\n"
                    ."Z1,1,2026-12-10,SKU-Z,Soup Bowl,5,150.00,70.00\n"
                    ."Z2,1,2026-12-12,SKU-Z,Soup Bowl,6,150.00,70.00\n",
                'committed',
                ['expected_revenue' => '1650.00', 'products' => true, 'zero_day' => '2026-12-11'],
            ],
            '18_duplicate_upload_idempotency' => [
                'duplicate-check.csv',
                "sale_id,line_id,sale_date,sku,product_name,quantity,unit_price,unit_cost\n"
                    ."DUP-1,1,2026-12-08,SKU-D,Tea Tin,4,250.00,120.00\n"
                    ."DUP-2,1,2026-12-09,SKU-D,Tea Tin,2,250.00,120.00\n",
                'committed',
                ['products' => true, 'reupload_duplicate' => true, 'expected_revenue' => '1500.00'],
            ],
            '19_ambiguous_dates_flagged_safely' => [
                'ambiguous-dates.csv',
                "Date,Product,Qty,Price\n"
                    ."01/02/2026,Notebook,2,100.00\n"
                    ."03/04/2026,Folder,3,50.00\n",
                'clarification',
                [],
            ],
            '20_type_g_unsupported_hr_file' => [
                'employee-roster.csv',
                "Employee ID,Full Name,Department,Hire Date,Monthly Salary\n"
                    ."EMP-01,Maria Santos,Operations,2024-03-10,28000\n"
                    ."EMP-02,Jose Cruz,Warehouse,2025-01-15,24000\n",
                'unsupported',
                [],
            ],
        ];
    }

    /** @param array<string, mixed> $expect */
    #[DataProvider('twentyCsvFormats')]
    public function test_twenty_real_world_csv_formats_matrix(string $filename, string $csv, string $outcome, array $expect): void
    {
        [$business, $owner] = $this->makeBusiness('retail', 'Retail', 'Matrix Biz', 'PHP');
        $file = UploadedFile::fake()->createWithContent($filename, $csv);
        $result = app(SalesImports::class)->smartImport($business, $owner, $file, allowAi: false);
        $import = $result['import']->fresh();

        if ($outcome === 'unsupported') {
            $this->assertFalse($result['auto_committed']);
            $this->assertSame('unsupported', $import->processing_stage);
            $this->assertNotSame(ImportStatus::Committed, $import->status);

            return;
        }

        if ($outcome === 'clarification') {
            $this->assertFalse($result['auto_committed']);
            $this->assertNotSame(ImportStatus::Committed, $import->status);

            return;
        }

        $this->assertTrue($result['auto_committed'], "Expected auto_committed for {$filename}, stage={$import->processing_stage}");
        $this->assertSame(ImportStatus::Committed, $import->status);

        if (! empty($expect['zero_day'])) {
            app(DataCoverageIntelligence::class)->confirmCoverage(
                $business,
                $import,
                $owner,
                'complete',
                confirmedZeroDates: [$expect['zero_day']],
            );
        }

        if (! empty($expect['reupload_duplicate'])) {
            $dup = UploadedFile::fake()->createWithContent($filename, $csv);
            app(SalesImports::class)->smartImport($business, $owner, $dup, allowAi: false);
        }

        // Run complete 5-agent workflow and verify full 20-section consultancy report succeeds cleanly!
        $plan = $this->runFullWorkflow($business);
        $c = $plan->content['consultancy'];
        $this->assertSame('3.0', $c['report_version']);
        $this->assertTrue($c['validation']['passed']);
        $this->assertNotEmpty($c['executive_summary']['headline']);
        $this->assertCount(5, $c['team_summary']);

        if (isset($expect['products'])) {
            $this->assertSame($expect['products'], (bool) $c['product_intelligence']['supported']);
        }
        if (isset($expect['has_cost'])) {
            if ($expect['has_cost']) {
                $this->assertNotNull($c['financial_analysis']['metrics']['gross_profit']);
            } else {
                $this->assertNull($c['financial_analysis']['metrics']['gross_profit']);
            }
        }
        if (isset($expect['synthetic'])) {
            $this->assertSame($expect['synthetic'], (bool) $c['data_quality']['synthetic_transactions']);
        }
        if (! empty($expect['unconfirmed'])) {
            $this->assertNotSame('confirmed', $c['cover']['completeness_status']);
        }
        if (! empty($expect['expected_revenue'])) {
            $this->assertSame($expect['expected_revenue'], $c['financial_analysis']['metrics']['net_revenue']);
        }
    }
}

<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Enums\ForecastStatus;
use App\Jobs\RunWorkflowTask;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Models\BusinessType;
use App\Models\DataImport;
use App\Models\StrategicPlan;
use App\Models\User;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\BusinessIntelligenceEngine;
use App\Services\Analytics\DataCoverageIntelligence;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\SalesImports;
use App\Services\Forecasting\RevenueForecasts;
use App\Services\Workflows\StrategicReportValidator;
use App\Services\Workflows\Workflows;
use Brick\Math\BigDecimal;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class StrategicDiagnosticsTest extends TestCase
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

    private function importCsv(Business $business, User $owner, string $name, string $csv): DataImport
    {
        $result = app(SalesImports::class)->smartImport(
            $business,
            $owner,
            UploadedFile::fake()->createWithContent($name, $csv),
            allowAi: false,
        );
        $this->assertTrue($result['auto_committed'], 'Fixture should be committed before analysis.');
        $business->refresh();

        return $result['import']->fresh();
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

    /**
     * Two price/volume phases with deliberate discounts, so volume and price/mix effects have exact expectations.
     */
    private function phaseCsv(string $start, int $days, string $phaseChange): string
    {
        $rows = ['sale_id,line_id,sale_date,sku,product_name,category,quantity,unit_price,line_discount,unit_cost,currency'];
        $date = CarbonImmutable::parse($start, 'UTC');
        for ($i = 0; $i < $days; $i++) {
            $day = $date->addDays($i)->toDateString();
            if ($day <= $phaseChange) {
                $rows[] = "S{$i},1,{$day},SKU-1,Core Product,General,1,100.00,0.00,60.00,PHP";
            } else {
                $rows[] = "S{$i},1,{$day},SKU-1,Core Product,General,2,120.00,10.00,70.00,PHP";
            }
        }

        return implode("\n", $rows)."\n";
    }

    public function test_report_embeds_horizons_driver_decomposition_leakage_and_full_recommendation_coverage(): void
    {
        [$business, $owner] = $this->makeBusiness('HarvestMart');
        $import = $this->importCsv($business, $owner, 'phase.csv', $this->phaseCsv('2025-12-01', 365, '2026-09-01'));
        app(DataCoverageIntelligence::class)->confirmCoverage($business, $import, $owner, 'complete');

        [$workflow, $plan] = $this->completeWorkflow($business, ['period' => '6m']);
        $c = $plan->content['consultancy'];
        $sales = $c['sales_intelligence'];

        $this->assertSame('daily', $sales['horizons']['basis']);
        $horizons = array_column($sales['horizons']['items'], null, 'key');
        $this->assertArrayHasKey('full_window', $horizons);
        $this->assertArrayHasKey('7d', $horizons);
        $this->assertArrayHasKey('30d', $horizons);
        $this->assertArrayHasKey('90d', $horizons);
        $this->assertArrayHasKey('6m', $horizons);
        $this->assertArrayHasKey('month_over_month', $horizons);
        $this->assertArrayHasKey('half_window', $horizons);

        // 2026-09-02..2026-11-30: 180 units @ 120 gross with 10 discount per day = 20,700 net.
        // 2026-06-04..2026-09-01: 90 units @ 100 = 9,000 net. Growth = 130.00%.
        $this->assertSame('130.00', $horizons['90d']['growth_pct']);
        $this->assertSame('confirmed', $horizons['90d']['status']);
        $this->assertSame(90, $horizons['90d']['coverage']['current_recorded_days']);
        $this->assertSame(90, $horizons['90d']['coverage']['previous_recorded_days']);
        $this->assertTrue($horizons['90d']['coverage']['comparable']);

        // Latest 30 days sits entirely in the second phase, so both windows are identical.
        $this->assertSame('0.00', $horizons['30d']['growth_pct']);
        $this->assertSame('confirmed', $horizons['30d']['status']);

        $drivers = $c['financial_analysis']['revenue_drivers'];
        $this->assertTrue($drivers['supported']);
        $window = $drivers['window'];
        $this->assertSame('9100.00', $window['volume_effect']);
        $this->assertSame('2700.00', $window['price_mix_effect']);
        $this->assertSame('11800.00', $window['total_change']);
        $this->assertSame('0.00', $window['rounding_residual']);
        $this->assertTrue(
            BigDecimal::of($window['volume_effect'])
                ->plus(BigDecimal::of($window['price_mix_effect']))
                ->plus(BigDecimal::of($window['rounding_residual']))
                ->isEqualTo(BigDecimal::of($window['total_change']))
        );
        $this->assertTrue($drivers['product_momentum']['supported']);
        $this->assertSame('Core Product', $drivers['product_momentum']['gainers'][0]['name']);

        $leakage = $c['financial_analysis']['profit_leakage'];
        $this->assertTrue($leakage['supported']);
        $this->assertSame('900.00', $leakage['discount_cost']);
        $this->assertSame('2.91', $leakage['discount_rate_pct']);
        $this->assertSame('90.00', $leakage['recovery']['ten_percent_of_discounts']);
        $this->assertStringContainsString('hypothetical', strtolower($leakage['note']));

        $kpiNames = array_column($c['kpi_framework'], 'name');
        $this->assertContains('30-day comparable revenue growth', $kpiNames);
        $this->assertContains('Discount rate & profit leakage', $kpiNames);

        $this->assertArrayHasKey('freshness', $c['forecast_outlook']);
        $this->assertContains('Forecast freshness', $kpiNames);

        $validation = $c['validation'];
        $this->assertTrue($validation['passed']);
        $this->assertSame(14, $validation['checks_run']);
        $this->assertContains('multi_horizon_comparability', $validation['checks']);
        $this->assertContains('forecast_freshness_disclosure', $validation['checks']);
        $this->assertSame(
            $validation['recommendation_coverage']['recommendations'],
            $validation['recommendation_coverage']['roadmap_covered']
        );
        $this->assertSame(
            $validation['recommendation_coverage']['recommendations'],
            $validation['recommendation_coverage']['kpi_covered']
        );

        // The 6-month scope is persisted and independent of the analytics page default.
        $this->assertSame('6m', $workflow->analysis_preset);
        $this->assertSame('2026-06-01', $c['cover']['period_from']);
        $this->assertSame('2026-11-30', $c['cover']['period_to']);
    }

    public function test_diagnostics_reports_partial_month_unequal_coverage_and_stale_forecast(): void
    {
        [$business, $owner] = $this->makeBusiness('HarvestMart');

        $rows = ['sale_id,line_id,sale_date,sku,product_name,category,quantity,unit_price,line_discount,unit_cost,currency'];
        $date = CarbonImmutable::parse('2025-11-16', 'UTC');
        for ($i = 0; $i < 365; $i++) {
            $day = $date->addDays($i)->toDateString();
            // Remove ten days from the prior 30-day window to force unequal recorded coverage.
            if ($day >= '2026-10-01' && $day <= '2026-10-10') {
                continue;
            }
            $rows[] = "S{$i},1,{$day},SKU-1,Core Product,General,1,100.00,0.00,60.00,PHP";
        }
        $this->importCsv($business, $owner, 'partial.csv', implode("\n", $rows)."\n");

        $sales = app(SalesAnalytics::class);
        $snapshot = app(AnalyticsSnapshots::class)->load(
            $business,
            new SalesWindow('2025-11-16', '2026-11-15', 'day', null),
            $sales->sources($business),
        );

        $forecast = $business->forecasts()->create([
            'analytics_result_id' => $snapshot->id,
            'forecast_spec_key' => RevenueForecasts::RECORDED_SPEC,
            'status' => ForecastStatus::Ready,
            'horizon_weeks' => 4,
            'cutoff_date' => '2026-09-15',
            'forecast_and_evaluation' => [
                'granularity' => 'week',
                'projection' => [],
                'eligible_weeks' => 0,
                'required_weeks' => 16,
            ],
        ]);
        $forecast->created_at = now()->subDays(120);
        $forecast->save();

        $dossier = app(BusinessIntelligenceEngine::class)->analyze($business, $snapshot, $forecast);
        $diagnostics = $dossier['diagnostics'];

        $this->assertTrue($diagnostics['partial_period']['ends_mid_month']);
        $this->assertTrue($diagnostics['partial_period']['starts_mid_month']);
        $this->assertStringContainsString('custom period', (string) $diagnostics['partial_period']['label']);

        $horizons = array_column($diagnostics['horizons']['items'], null, 'key');
        $this->assertSame('incomparable', $horizons['30d']['status']);
        $this->assertNull($horizons['30d']['growth_pct']);
        $this->assertSame(30, $horizons['30d']['coverage']['current_recorded_days']);
        $this->assertSame(20, $horizons['30d']['coverage']['previous_recorded_days']);
        $this->assertFalse($horizons['30d']['coverage']['comparable']);
        $this->assertStringContainsString('recorded coverage is materially unequal', $horizons['30d']['note']);

        $freshness = $diagnostics['forecast_freshness'];
        $this->assertTrue($freshness['ready']);
        $this->assertSame('stale', $freshness['status']);
        $this->assertSame('stale', $freshness['cutoff_status']);
        $this->assertSame('stale', $freshness['generation_status']);
        $this->assertSame(61, $freshness['cutoff_lag_days']);
        $this->assertStringContainsString('cutoff is behind the latest recorded sales', $freshness['note']);
        $this->assertStringContainsString('Regenerate the forecast', $freshness['refresh_recommendation']);
    }

    public function test_harvestmart_year_to_date_report_withholds_incomparable_drivers_and_keeps_full_validation(): void
    {
        [$business, $owner] = $this->makeBusiness('HarvestMart');
        $path = base_path('tests/Fixtures/HarvestMart_12_Month_Strategic_Business_Test.csv');
        $this->importCsv($business, $owner, basename($path), (string) file_get_contents($path));

        [$workflow, $plan] = $this->completeWorkflow($business, ['period' => 'ytd']);
        $c = $plan->content['consultancy'];

        $this->assertSame('ytd', $workflow->analysis_preset);
        $this->assertSame('2026-01-01', $c['cover']['period_from']);
        $this->assertSame('2026-11-30', $c['cover']['period_to']);

        $horizons = array_column($c['sales_intelligence']['horizons']['items'], null, 'key');
        $this->assertSame('incomparable', $horizons['full_window']['status']);
        $this->assertNull($horizons['full_window']['growth_pct']);
        $this->assertSame(334, $horizons['full_window']['coverage']['current_recorded_days']);
        $this->assertSame(0, $horizons['full_window']['coverage']['previous_recorded_days']);
        $this->assertFalse($horizons['full_window']['coverage']['comparable']);
        $this->assertArrayHasKey('90d', $horizons);
        $this->assertNotNull($horizons['90d']['growth_pct']);
        $this->assertSame('provisional', $horizons['90d']['status']);

        $drivers = $c['financial_analysis']['revenue_drivers'];
        $this->assertFalse($drivers['supported']);
        $this->assertNull($drivers['window']);
        $this->assertStringContainsString('not comparable', strtolower($drivers['note']));

        $leakage = $c['financial_analysis']['profit_leakage'];
        $this->assertTrue($leakage['supported']);
        $this->assertNotNull($leakage['discount_cost']);
        $this->assertStringContainsString('hypothetical', strtolower($leakage['note']));

        $this->assertArrayHasKey('freshness', $c['forecast_outlook']);
        $this->assertNotEmpty($c['forecast_outlook']['freshness']['status'] ?? null);

        $validation = $c['validation'];
        $this->assertTrue($validation['passed']);
        $this->assertSame(14, $validation['checks_run']);
        $this->assertSame(
            $validation['recommendation_coverage']['recommendations'],
            $validation['recommendation_coverage']['roadmap_covered']
        );
        $this->assertSame(
            $validation['recommendation_coverage']['recommendations'],
            $validation['recommendation_coverage']['kpi_covered']
        );

        // Regression: textual evidence values must stay scalar so the report
        // ledger can display them without numeric coercion.
        $evidence = $plan->content['evidence']['items'];
        $this->assertArrayHasKey('forecast.freshness', $evidence);
        $this->assertIsString($evidence['forecast.freshness']['value']);
        $this->assertContains($evidence['forecast.freshness']['value'], ['fresh', 'aging', 'stale']);
        $this->assertSame('status', $evidence['forecast.freshness']['unit']);

        foreach ($evidence as $id => $item) {
            $this->assertTrue(
                $item['value'] === null || is_string($item['value']) || is_int($item['value']) || is_float($item['value']),
                "Evidence item [{$id}] must serialize as a scalar value for the report ledger."
            );
        }

        // Acceptance evidence only; no external quality score is awarded here.
        $this->assertSame('3.0', $c['report_version']);
        $this->assertSame('strategic-diagnostics-v2', $plan->content['evidence']['intelligence']['diagnostics']['version'] ?? null);
    }

    public function test_harvestmart_cost_loss_and_receipt_drivers_match_the_original_fixture(): void
    {
        [$business, $owner] = $this->makeBusiness('HarvestMart');
        $path = base_path('tests/Fixtures/HarvestMart_12_Month_Strategic_Business_Test.csv');
        $import = $this->importCsv($business, $owner, basename($path), (string) file_get_contents($path));
        $analytics = app(SalesAnalytics::class);
        $sources = $analytics->sources($business);
        $snapshots = app(AnalyticsSnapshots::class);
        $window = new SalesWindow('2026-11-01', '2026-11-30', 'day', null, '30d');
        $before = $snapshots->load($business, $window, $sources);
        $this->assertSame('provisional', $before->metrics_and_provenance['growth_status']);
        app(DataCoverageIntelligence::class)->confirmCoverage($business, $import, $owner, 'complete');
        $business->refresh();
        $after = $snapshots->load($business, $window, $sources);
        $this->assertNotSame($before->id, $after->id);
        $this->assertSame($before->metrics_and_provenance['summary'], $after->metrics_and_provenance['summary']);
        $this->assertSame('confirmed', $after->metrics_and_provenance['growth_status']);

        $annualSummary = [
            'revenue' => '713601.55', 'transactions' => 876, 'gross_profit' => '150884.55',
            'gross_margin' => '21.14', 'average_transaction_value' => '814.61',
        ];
        foreach (['day', 'week', 'month', 'quarter', 'year'] as $group) {
            $this->get(route('businesses.analytics.index', ['business' => $business, 'preset' => '12m', 'group' => $group]))
                ->assertInertia(function (AssertableInertia $page) use ($group, $annualSummary): void {
                    $page->where('snapshot.group', $group)->where('snapshot.data.growth', null);
                    foreach ($annualSummary as $field => $value) {
                        $page->where('snapshot.data.summary.'.$field, $value);
                    }
                });
        }
        $growth = ['7d' => '-5.16', '30d' => '-0.51', '90d' => '-35.92', '6m' => '-16.87'];
        foreach ($growth as $preset => $expected) {
            $this->get(route('businesses.analytics.index', ['business' => $business, 'preset' => $preset]))
                ->assertInertia(fn (AssertableInertia $page) => $page->where('snapshot.data.growth', $expected)->where('snapshot.data.growth_status', 'confirmed'));
        }

        [, $plan] = $this->completeWorkflow($business, ['period' => '12m']);
        $intel = $plan->content['evidence']['intelligence'];
        $evidence = $plan->content['evidence']['items'];
        $reportHorizons = array_column($plan->content['consultancy']['sales_intelligence']['horizons']['items'], null, 'key');
        foreach ($growth as $period => $expected) {
            $this->assertSame($expected, $reportHorizons[$period]['growth_pct']);
            if ($period !== '6m') {
                $this->assertSame($expected, $evidence['sales.growth_'.$period]['value']);
            }
        }
        $this->assertNull($reportHorizons['full_window']['growth_pct']);
        $this->assertSame('unavailable', $reportHorizons['12m']['status']);
        $this->assertNull($reportHorizons['12m']['previous_revenue']);
        $this->assertSame('814.61', $evidence['sales.average_order']['value']);
        $this->assertSame('150884.55', $evidence['sales.gross_profit']['value']);
        $fin = $intel['financials'];
        $this->assertSame('728037.00', $fin['gross_sales']);
        $this->assertSame('14435.45', $fin['discounts']);
        $this->assertSame('713601.55', $fin['net_revenue']);
        $this->assertSame('562717.00', $fin['cogs']);
        $this->assertSame('150884.55', $fin['gross_profit']);
        $this->assertSame('21.14', $fin['gross_margin_pct']);
        $this->assertSame(876, $fin['transactions']);
        $this->assertSame(960, $fin['line_count']);
        $gaps = array_column($intel['diagnostics']['profit_leakage']['margin_gap_products'], null, 'name');
        $this->assertSame('-4.64', $gaps['Fresh Milk 1L']['margin_gap_pp']);
        $this->assertSame('2013.35', $gaps['Fresh Milk 1L']['benchmark_profit_difference']);
        $this->assertSame('-3.38', $gaps['White Sugar 1kg']['margin_gap_pp']);

        $trading = $intel['trading'];
        $rice = array_column($trading['cost_changes'], null, 'sku')['HM001'];
        $this->assertSame('8.63', $rice['unit_cost_change_pct']);
        $this->assertSame('22.0000', $rice['unit_cost_change']);
        $this->assertSame('2026-07-01', $rice['after']['from']);
        $this->assertSame('295.00', $rice['before']['list_price_weighted']);
        $this->assertSame('295.00', $rice['after']['list_price_weighted']);
        $this->assertSame('12.71', $rice['before']['gross_margin_pct']);
        $this->assertSame('4.73', $rice['after']['gross_margin_pct']);

        $detergent = array_column($trading['loss_making_sales'], null, 'sku')['HM009'];
        $this->assertSame(13, $detergent['loss']['lines']);
        $this->assertSame('-221.00', $detergent['loss']['gross_profit']);
        $this->assertSame('21.00', $detergent['historical_margin_pct']);
        $this->assertSame('6.07', $detergent['recent_margin_pct']);

        $receipts = $trading['receipts'];
        $this->assertSame('194022.95', $receipts['prior']['net_revenue']);
        $this->assertSame('124320.50', $receipts['recent']['net_revenue']);
        $this->assertSame(214, $receipts['prior']['receipts']);
        $this->assertSame(213, $receipts['recent']['receipts']);
        $this->assertSame('906.65', $receipts['prior']['average_receipt']);
        $this->assertSame('583.66', $receipts['recent']['average_receipt']);
        $this->assertSame('-41.45', $receipts['gross_profit_change_pct']);
        $this->assertTrue(BigDecimal::of($receipts['receipt_count_effect'])
            ->plus($receipts['average_receipt_effect'])->plus($receipts['rounding_residual'])
            ->isEqualTo($receipts['revenue_change']));
        $this->assertSame('Recently stabilized at a lower baseline', $intel['health'][0]['status']);
        $freshness = $intel['diagnostics']['forecast_freshness'];
        $this->assertSame('aging', $freshness['status']);
        $this->assertSame('aligned', $freshness['cutoff_status']);
        $this->assertSame('2026-11-30', $freshness['latest_sales_date']);
        $this->assertSame(15, $freshness['dataset_age_days']);
        $this->assertSame(1, $freshness['cutoff_lag_days']);
        $this->assertSame('partly_elapsed', $freshness['calendar_status']);
        $this->assertSame([
            'elapsed_actuals_unavailable', 'elapsed_actuals_unavailable', 'ongoing', 'upcoming',
        ], array_column($freshness['periods'], 'status'));
        $this->assertSame('2026-12-21', $freshness['next_review_on']);
        $this->assertNotNull($freshness['upcoming_total']);
        $this->assertSame('41440.17', $intel['scenarios']['baseline']['monthly_revenue']);
        $this->assertSame('59466.80', $intel['scenarios']['historical_baseline']['monthly_revenue']);
        $this->assertSame('Forecast Review', $plan->content['consultancy']['roadmap_30_60_90'][0]['phase']);
        $this->assertSame([], $plan->content['consultancy']['validation']['review_warnings']);

        $invalidPlan = $plan->content;
        $invalidPlan['consultancy']['roadmap_30_60_90'][0]['actions'][0]['start'] = 'Day 61';
        $this->expectException(\DomainException::class);
        $this->expectExceptionMessage('The forecast review action must follow');
        app(StrategicReportValidator::class)->validate($invalidPlan, $invalidPlan['evidence']);
    }

    public function test_validator_rejects_a_currency_amount_stored_as_a_margin_gap(): void
    {
        $this->expectException(\DomainException::class);
        $this->expectExceptionMessage('A product margin gap must equal');

        app(StrategicReportValidator::class)->validate([
            'consultancy' => [
                'financial_analysis' => [
                    'profit_leakage' => ['margin_gap_products' => [[
                        'gross_margin_pct' => '16.50',
                        'company_margin_pct' => '21.14',
                        'margin_gap_pp' => '-2013.35',
                    ]]],
                ],
            ],
        ], []);
    }

    public function test_validator_flags_unaddressed_trading_losses_and_rejects_contradictory_profit(): void
    {
        $validator = app(StrategicReportValidator::class);
        $evidence = ['items' => ['trading.loss_making_sales' => ['value' => '-10.00', 'label' => 'Gross profit on below-cost sales']]];
        $plan = ['consultancy' => [
            'recommendations' => [
                ['id' => 'first', 'title' => 'Check reporting'],
                ['id' => 'second', 'title' => 'Check reporting'],
            ],
            'financial_analysis' => ['trading' => ['loss_making_sales' => [[
                'loss' => ['lines' => 2, 'net_revenue' => '50.00', 'product_cost' => '60.00', 'gross_profit' => '-10.00'],
            ]]]],
        ]];

        $warnings = $validator->validate($plan, $evidence)['consultancy']['validation']['review_warnings'];
        $this->assertSame([
            'Review repeated recommendation title “Check reporting” for overlap.',
            'Review whether “Gross profit on below-cost sales” needs a management action.',
        ], $warnings);

        $plan['consultancy']['financial_analysis']['trading']['loss_making_sales'][0]['loss']['gross_profit'] = '10.00';
        $this->expectException(\DomainException::class);
        $this->expectExceptionMessage('A loss-making sales total must be negative');
        $validator->validate($plan, $evidence);
    }

    public function test_validator_rewrites_guarantees_withholds_growth_and_closes_roadmap_and_kpi_gaps(): void
    {
        $validator = app(StrategicReportValidator::class);

        $evidence = [
            'items' => [
                'sales.revenue' => ['label' => 'Net revenue', 'value' => '10000.00', 'unit' => 'PHP', 'period' => '2026-11-01 to 2026-11-30'],
            ],
            'capabilities' => [],
        ];

        $plan = [
            'consultancy' => [
                'executive_summary' => [
                    'headline' => 'A guaranteed growth plan for a verified competitor.',
                ],
                'recommendations' => [
                    [
                        'id' => 'protect_margin',
                        'title' => 'Protect gross margin',
                        'objective' => 'Review discounts monthly.',
                        'evidence_ids' => ['sales.revenue'],
                        'steps' => ['Export the discount report.', 'Review the top items.'],
                        'measurable_objectives' => ['Reduce discount rate by two points'],
                    ],
                ],
                'marketing_strategies' => [],
                'swot' => ['strengths' => [], 'weaknesses' => [], 'opportunities' => [], 'threats' => []],
                'product_intelligence' => ['supported' => false],
                'health_assessment' => [],
                'roadmap_30_60_90' => [],
                'kpi_framework' => [],
                'sales_intelligence' => [
                    'horizons' => [
                        'items' => [
                            [
                                'key' => '30d',
                                'status' => 'incomparable',
                                'growth_pct' => '12.50',
                                'coverage' => ['comparable' => false],
                            ],
                            [
                                'key' => '90d',
                                'status' => 'confirmed',
                                'growth_pct' => '8.25',
                                'coverage' => ['comparable' => true],
                            ],
                        ],
                    ],
                ],
                'financial_analysis' => [
                    'revenue_drivers' => ['supported' => false, 'window' => ['total_change' => '100.00']],
                    'profit_leakage' => [
                        'recovery' => ['ten_percent_of_discounts' => '25.00'],
                        'note' => 'Measured from recorded discounts.',
                    ],
                ],
                'forecast_outlook' => [
                    'ready' => true,
                    'freshness' => ['ready' => true, 'status' => 'stale'],
                ],
                'executive_conclusion' => ['overall_direction' => 'Proceed carefully'],
            ],
        ];

        $validated = $validator->validate($plan, $evidence)['consultancy'];
        $validation = $validated['validation'];

        $this->assertSame(14, $validation['checks_run']);
        $this->assertTrue($validation['passed']);

        $narrative = strtolower((string) json_encode($validated['executive_summary']));
        $this->assertStringNotContainsString('guaranteed growth', $narrative);
        $this->assertStringNotContainsString('verified competitor', $narrative);
        $this->assertStringContainsString('targeted growth (not assured)', $narrative);
        $this->assertStringContainsString('publicly referenced competitor', $narrative);

        $horizons = array_column($validated['sales_intelligence']['horizons']['items'], null, 'key');
        $this->assertNull($horizons['30d']['growth_pct']);
        $this->assertSame('8.25', $horizons['90d']['growth_pct']);

        $this->assertNull($validated['financial_analysis']['revenue_drivers']['window']);
        $this->assertStringContainsString('hypothetical', strtolower($validated['financial_analysis']['profit_leakage']['note']));

        $this->assertSame(
            [
                'recommendations' => 1,
                'roadmap_covered' => 1,
                'kpi_covered' => 1,
                'roadmap_gaps_closed' => 1,
                'kpi_gaps_closed' => 1,
            ],
            $validation['recommendation_coverage']
        );
        $this->assertSame('protect_margin', $validated['kpi_framework'][0]['recommendation_id']);
        $this->assertSame('protect_margin', $validated['roadmap_30_60_90'][0]['actions'][0]['recommendation_id']);

        $adjustments = implode(' ', $validation['adjustments']);
        $this->assertStringContainsString('Replaced restricted phrasing', $adjustments);
        $this->assertStringContainsString('Removed growth value', $adjustments);
        $this->assertStringContainsString('Added hypothetical-recovery disclosure', $adjustments);
        $this->assertStringContainsString('Forecast is stale', $adjustments);
        $this->assertStringContainsString("Added missing roadmap coverage for recommendation 'protect_margin'", $adjustments);
        $this->assertStringContainsString("Added missing KPI coverage for recommendation 'protect_margin'", $adjustments);
    }
}

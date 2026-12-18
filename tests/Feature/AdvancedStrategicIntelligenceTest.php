<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\BusinessType;
use App\Models\User;
use App\Services\Analytics\DataCoverageIntelligence;
use App\Services\DataImport\SalesImports;
use App\Services\Forecasting\RevenueForecastEngine;
use App\Services\Workflows\Workflows;
use Brick\Math\BigDecimal;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class AdvancedStrategicIntelligenceTest extends TestCase
{
    use RefreshDatabase;

    private function makeBusiness(string $currency = 'GBP', string $timezone = 'Europe/London', string $type = 'retail'): array
    {
        Storage::fake('sales_imports');
        $owner = User::factory()->create();
        $businessType = BusinessType::query()->firstOrCreate(
            ['code' => $type],
            ['name' => ucfirst($type)],
        );
        $business = Business::query()->create([
            'name' => 'V162 Benchmark Co',
            'business_type_id' => $businessType->id,
            'currency_code' => $currency,
            'timezone' => $timezone,
            'created_by' => $owner->id,
        ]);
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);

        return [$owner, $business];
    }

    private function executeWorkflow(Business $business, User $owner, ?string $source, ?string $preset, ?string $from = null, ?string $to = null): array
    {
        $engine = app(Workflows::class);
        $run = $engine->start(
            $business,
            $owner,
            mode: 'mock',
            source: $source,
            period: $preset,
            from: $from,
            to: $to,
        );
        for ($step = 0; $step < 25; $step++) {
            $task = $run->tasks()->whereIn('status', ['queued', 'waiting'])->where('available_at', '<=', now())->orderBy('id')->first();
            if ($task === null) {
                break;
            }
            $engine->run($business->id, $run->id, $task->id);
        }
        $plan = $business->reports()->where('ai_workflow_id', $run->id)->latest('id')->firstOrFail();

        return [$run->fresh(), $plan];
    }

    public function test_clifton_automatic_2025_benchmark_delivers_v162_intelligence_and_confirmed_leap_year_coverage(): void
    {
        [$owner, $business] = $this->makeBusiness('GBP', 'Europe/London', 'retail');
        $fixturePath = base_path('tests/Fixtures/Sales/clifton_severn_sales_2021_2025.csv');
        $this->assertFileExists($fixturePath);
        $this->assertSame('a4eda8a67cc99ee45abbe567a97e6dbbab076c540fcbdb40d0cbddcfcee611b8', hash_file('sha256', $fixturePath));

        $result = app(SalesImports::class)->smartImport(
            $business,
            $owner,
            new UploadedFile($fixturePath, basename($fixturePath), 'text/csv', null, true),
            allowAi: false,
        );
        $import = $result['import'];
        $this->assertTrue($result['auto_committed']);

        // Confirm complete coverage across 2021-01-01..2025-12-31
        app(DataCoverageIntelligence::class)->confirmCoverage(
            $business,
            $import,
            $owner,
            'complete',
            '2021-01-01',
            '2025-12-31',
        );
        $business->refresh();

        // Trigger Automatic mode mock analysis (selects 2025-01-01..2025-12-31)
        [, $plan] = $this->executeWorkflow($business, $owner, $import->source_system, 'auto');
        $c = $plan->content['consultancy'];

        // 1. Primary 2025 totals exact & leap-year 2024 comparison CONFIRMED on BOTH full_window and 12m!
        $this->assertSame('347356.70', $c['financial_analysis']['metrics']['net_revenue']);
        $horizons = array_column($c['sales_intelligence']['horizons']['items'], null, 'key');
        $this->assertSame('confirmed', $horizons['full_window']['status']);
        $this->assertSame('confirmed', $horizons['12m']['status']);
        $this->assertSame(366, $horizons['12m']['coverage']['previous_confirmed_days']);
        $this->assertFalse($horizons['full_window']['coverage']['equal_calendar_length']);

        // 2. Canonical 7-scope reporting separation
        $scopes = $c['comparison_scopes'];
        foreach (['primary', 'previous', 'history', 'forecast_training', 'forecast_validation', 'forecast_projection', 'latest_actuals'] as $scopeKey) {
            $this->assertArrayHasKey($scopeKey, $scopes);
        }
        $this->assertSame('2025-01-01', $scopes['primary']['from']);
        $this->assertSame('2025-12-31', $scopes['primary']['to']);
        $this->assertSame('2024-01-01', $scopes['previous']['from']);
        $this->assertSame('2024-12-31', $scopes['previous']['to']);
        $this->assertSame('2021-01-01', $scopes['history']['from']);
        $this->assertSame('2025-12-31', $scopes['history']['to']);

        // 3. Accurate seasonality wording (never says < 2 full years on 5-year history)
        $this->assertStringNotContainsString('less than two full years', strtolower($c['sales_intelligence']['seasonality_note']));
        $this->assertStringContainsString('5 calendar year', $c['sales_intelligence']['seasonality_note']);

        // 4. Multi-year unit-cost pressure catches Decaf House, Clifton Espresso, Severn Filter
        $histCosts = array_column($c['financial_analysis']['trading']['historical_cost_changes'] ?? [], null, 'name');
        $this->assertArrayHasKey('Decaf House 1kg', $histCosts);
        $this->assertSame('8.2600', $histCosts['Decaf House 1kg']['earliest_unit_cost']);
        $this->assertSame('11.0400', $histCosts['Decaf House 1kg']['latest_unit_cost']);
        $this->assertSame('33.66', $histCosts['Decaf House 1kg']['unit_cost_change_pct']);
        $this->assertArrayHasKey('Clifton Espresso 1kg', $histCosts);
        $this->assertArrayHasKey('Severn Filter 1kg', $histCosts);
        foreach ($histCosts as $row) {
            $this->assertTrue(
                BigDecimal::of($row['latest_unit_cost'])->minus($row['earliest_unit_cost'])->isEqualTo($row['unit_cost_change']),
            );
            $this->assertLessThan($row['after']['from'], $row['before']['to']);
        }

        // 5. Shipping hotspots & non-carrier-data caveat
        $shippingRisks = $c['shipping_risks'];
        $this->assertTrue($shippingRisks['supported']);
        $regions = array_column($shippingRisks['by_region'], null, 'label');
        $channels = array_column($shippingRisks['by_channel'], null, 'label');
        $this->assertSame('10.12', $regions['London & South East']['shipping_rate_pct']);
        $this->assertSame('11988.83', $regions['London & South East']['shipping']);
        $this->assertSame('11.44', $channels['Online DTC']['shipping_rate_pct']);
        $this->assertSame('2501.72', $channels['Online DTC']['shipping']);
        $this->assertStringContainsString('not included in sales exports', $shippingRisks['note']);

        // 6. Credit-note intelligence & non-causal disclaimer
        $credits = $c['credit_intelligence'];
        $this->assertTrue($credits['supported']);
        $this->assertSame(46, $credits['totals']['credit_notes']);
        $this->assertSame(4478, $credits['totals']['completed_purchases']);
        $byCat = array_column($credits['by_category'], null, 'label');
        $this->assertArrayHasKey('Cold Brew & RTD', $byCat);
        $this->assertSame(16, $byCat['Cold Brew & RTD']['credit_notes']);
        $this->assertSame(339, $byCat['Cold Brew & RTD']['completed_purchases']);
        $this->assertSame('4.72', $byCat['Cold Brew & RTD']['credit_doc_ratio_pct']);
        $this->assertSame('2023', $byCat['Cold Brew & RTD']['peak_year']['year']);
        $this->assertSame('9.41', $byCat['Cold Brew & RTD']['peak_year']['credit_doc_ratio_pct']);
        $this->assertStringContainsString('do not establish spoilage', $credits['note']);

        // 7. Channel & category annual trajectories
        $traj = $c['channel_category_trajectories'];
        $chTraj = array_column($traj['channel'], null, 'label');
        $catTraj = array_column($traj['category'], null, 'label');
        $this->assertSame('18420.70', $chTraj['Hospitality & Hotels']['change']);
        $this->assertSame('6803.08', $chTraj['Online DTC']['change']);
        $this->assertSame('-144922.77', $chTraj['Wholesale Cafes']['change']);
        $this->assertSame('11432.34', $catTraj['Equipment Service & Parts']['change']);
        $this->assertSame('-159702.77', $catTraj['House Blend Wholesale']['change']);

        // 8. Forecast reliability beats legacy SES (MAE 2528.81) with causal structural-change notice
        $fc = $c['forecast_outlook'];
        $this->assertTrue($fc['ready']);
        $this->assertLessThan(2528.81, (float) $fc['mae']);
        $this->assertNotNull($fc['structural_change']);
        $this->assertTrue($fc['structural_change']['detected']);

        // 9. Currency hygiene & KPI alignment — zero "dollars" anywhere in GBP report!
        $serialized = strtolower((string) json_encode($c));
        $this->assertStringNotContainsString('gross profit dollars', $serialized);
        $this->assertStringNotContainsString('margin dollars', $serialized);
        $kpisByRec = array_column($c['kpi_framework'], null, 'recommendation_id');
        if (isset($kpisByRec['review_fulfillment_cost'])) {
            $this->assertSame('%', $kpisByRec['review_fulfillment_cost']['unit']);
            $this->assertStringNotContainsString('per shipment on the pilot route', strtolower($kpisByRec['review_fulfillment_cost']['proposed_target']));
        }
        $this->assertTrue($c['validation']['passed']);
        $this->assertSame([], $c['validation']['review_warnings']);

        // 10. Selected-period Sales Overview surfaces historicalCustomerContext while keeping primary 2025 revenue intact
        $this->actingAs($owner)
            ->get(route('businesses.analytics.index', [
                'business' => $business,
                'from' => '2025-01-01',
                'to' => '2025-12-31',
                'source' => $import->source_system,
            ]))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.summary.revenue', '347356.70')
                ->where('historicalCustomerContext.comparison.from_year', 2024)
                ->where('historicalCustomerContext.comparison.to_year', 2025)
                ->where('historicalCustomerContext.scope.from', '2021-01-01')
                ->where('historicalCustomerContext.scope.to', '2025-12-31'));

        // 11. Partial-period metadata check for custom 30-day window (2025-12-02..2025-12-31)
        $this->actingAs($owner)
            ->get(route('businesses.analytics.index', [
                'business' => $business,
                'from' => '2025-12-02',
                'to' => '2025-12-31',
                'source' => $import->source_system,
            ]))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('snapshot.data.customer_intelligence.months.0.period', '2025-12')
                ->where('snapshot.data.customer_intelligence.months.0.actual_start', '2025-12-02')
                ->where('snapshot.data.customer_intelligence.months.0.actual_end', '2025-12-31')
                ->where('snapshot.data.customer_intelligence.months.0.aggregation_level', 'month')
                ->where('snapshot.data.customer_intelligence.months.0.period_completeness', 'partial_period'));
    }

    public function test_custom_historical_cutoff_enforces_zero_future_leakage_and_newly_observed_categories(): void
    {
        [$owner, $business] = $this->makeBusiness('JPY', 'Asia/Tokyo', 'retail');

        $rows = [
            'Invoice_ID,Invoice_Date,Product_SKU,Product_Name,Product_Category,Sales_Channel,Quantity,Unit_Price,Unit_Cost,Currency',
        ];
        for ($m = 1; $m <= 12; $m++) {
            $ym = sprintf('%02d', $m);
            $day = $m === 1 ? '01' : ($m === 12 ? '31' : '10');
            $rows[] = "INV-2023-{$m},2023-{$ym}-{$day},SKU-A,Matcha Tin,Tea,Retail,10,1000,500,JPY";
            $rows[] = "INV-2024-{$m},2024-{$ym}-{$day},SKU-A,Matcha Tin,Tea,Retail,10,1000,600,JPY";
        }
        $rows[] = 'INV-2024-ACC,2024-05-20,SKU-B,Ceramic Whisk,Accessories,Online,5,2000,800,JPY';
        // Future 2025 records that MUST NOT leak into a 2024 cutoff!
        $rows[] = 'INV-2025-1,2025-02-10,SKU-A,Matcha Tin,Tea,Retail,10,1000,900,JPY';
        $rows[] = 'INV-2025-2,2025-03-10,SKU-A,Matcha Tin,Tea,Retail,10,1000,900,JPY';
        $file = UploadedFile::fake()->createWithContent('jpy_multi_year.csv', implode("\n", $rows));
        $result = app(SalesImports::class)->smartImport($business, $owner, $file, allowAi: false);
        $import = $result['import'];
        $this->assertTrue($result['auto_committed']);
        $business->refresh();

        // Analyze strictly through 2024-12-31 (no 2025 leakage!)
        [, $plan] = $this->executeWorkflow($business, $owner, $import->source_system, 'custom', '2024-01-01', '2024-12-31');
        $c = $plan->content['consultancy'];

        // Historical unit cost must cap at 2024 (600 JPY), NEVER seeing 2025 (900 JPY)!
        $histCosts = array_column($c['financial_analysis']['trading']['historical_cost_changes'] ?? [], null, 'name');
        $this->assertArrayHasKey('Matcha Tin', $histCosts);
        $this->assertSame('500.0000', $histCosts['Matcha Tin']['earliest_unit_cost']);
        $this->assertSame('600.0000', $histCosts['Matcha Tin']['latest_unit_cost']);
        $this->assertLessThanOrEqual('2024-12-31', $histCosts['Matcha Tin']['after']['to']);

        // Newly observed category in 2024 (prior = 0) handles zero-baseline honestly without divide-by-zero
        $catTraj = array_column($c['channel_category_trajectories']['category'] ?? [], null, 'label');
        $this->assertArrayHasKey('Accessories', $catTraj);
        $this->assertSame('newly_observed', $catTraj['Accessories']['growth_status']);
        $this->assertNull($catTraj['Accessories']['growth_pct']);

        // Zero "dollars" in JPY report and no customer/shipping/credit crashes when absent
        $this->assertStringNotContainsString('dollars', strtolower((string) json_encode($c)));
        $this->assertFalse($c['shipping_risks']['supported']);
        $this->assertFalse($c['credit_intelligence']['supported']);
        $this->assertTrue($c['validation']['passed']);
    }

    public function test_rolling_origin_forecast_candidates_are_strictly_causal_and_handle_regime_shift(): void
    {
        $engine = new RevenueForecastEngine;
        // 100 weeks at ~1000, followed by 30 weeks shifted down to ~600 (regime shift!)
        $series = [...array_fill(0, 100, '1000.00'), ...array_fill(0, 30, '600.00')];

        $result = $engine->fit($series, 2);
        $models = array_column($result['models'], null, 'model');

        $this->assertArrayHasKey('recent_moving_average', $models);
        $this->assertArrayHasKey('damped_trend', $models);
        $this->assertArrayHasKey('regime_aware_ses', $models);
        $this->assertTrue($result['structural_change']['detected']);
        $this->assertSame('downward', $result['structural_change']['direction']);
        $this->assertSame('600.00', $result['structural_change']['trailing_12w_mean']);
        // Regime-aware / recent models should closely track 600 after the shift
        $this->assertLessThan(650.0, (float) $result['projection'][0]['value']);

        // Perturbing the final 4 observations must NOT change predictions made at earlier origins
        $perturbed = $series;
        $perturbed[129] = '99999.00';
        $fitBase = $engine->fit(array_slice($series, 0, 126), 2);
        $fitPerturbed = $engine->fit(array_slice($perturbed, 0, 126), 2);
        $this->assertSame($fitBase['projection'], $fitPerturbed['projection']);
    }
}

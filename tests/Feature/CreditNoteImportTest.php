<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\Sale;
use App\Models\User;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\DataCoverageIntelligence;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\CustomerFields;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\WorkflowEvidence;
use App\Services\Workflows\WorkflowOutput;
use App\Services\Workflows\Workflows;
use Brick\Math\BigDecimal;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CreditNoteImportTest extends TestCase
{
    use RefreshDatabase;

    public function test_original_clifton_ledger_reconciles_and_reaches_the_mock_report(): void
    {
        [$business, $owner] = $this->workspace();
        $path = base_path('tests/Fixtures/Sales/clifton_severn_sales_2021_2025.csv');
        $this->assertSame('a4eda8a67cc99ee45abbe567a97e6dbbab076c540fcbdb40d0cbddcfcee611b8', hash_file('sha256', $path));
        $result = app(SalesImports::class)->smartImport($business, $owner, new UploadedFile($path, basename($path), 'text/csv', null, true), allowAi: false);
        $import = $result['import'];
        $review = $import->qualityReport->validation_summary;
        $this->assertTrue($result['auto_committed'], json_encode($review['errors']));
        $this->assertSame('detailed', $import->dataset_type);
        $this->assertSame('transaction', $import->reporting_frequency);
        foreach ([
            'rows' => 4524, 'new_sales' => 4524, 'completed_sales' => 4478, 'credit_notes' => 46,
            'duplicate_sales' => 0, 'repeated_rows' => 0, 'error_count' => 0, 'products_created' => 14,
            'completed_net_revenue' => '1980587.28', 'signed_credit_net' => '-25812.51', 'total_net_revenue' => '1954774.77',
            'total_gross_revenue' => '2181791.06', 'total_discounts' => '227016.29', 'total_cost' => '1157516.04',
            'total_gross_profit' => '797258.73', 'total_units' => '108818.000', 'total_shipping' => '167932.98',
        ] as $key => $value) {
            $this->assertSame($value, $review[$key], $key);
        }
        $this->assertSame(5, $business->categories()->count());
        $this->assertSame(4, $business->sales()->distinct()->count('sales_channel'));
        $this->assertSame(46, $business->sales()->where('document_kind', Sale::CREDIT_NOTE)->whereNull('original_document')->count());

        $business->refresh();
        $analytics = app(SalesAnalytics::class);
        $snapshot = app(AnalyticsSnapshots::class)->load($business, new SalesWindow($review['date_min'], $review['date_max'], 'month', $import->source_system), $analytics->sources($business));
        $summary = $snapshot->metrics_and_provenance['summary'];
        $this->assertSame([4478, 46, '1954774.77', '797258.73', '40.79', '167932.98', '-25812.51'], [
            $summary['transactions'], $summary['credit_notes'], $summary['revenue'], $summary['gross_profit'], $summary['gross_margin'], $summary['shipping'], $summary['signed_credit_net'],
        ]);
        $customers = $snapshot->metrics_and_provenance['customer_intelligence'];
        $accountLabel = CustomerFields::label(CustomerFields::key($business->id, $import->source_system, 'CUST-014'));
        $this->assertSame(393, $customers['observed_customers']);
        $this->assertSame('available', $customers['availability']);
        $this->assertSame(['225099.29', '391647.32', '529323.47', '461347.99', '347356.70'], array_column($customers['years'], 'net_revenue'));
        $this->assertCount(60, $customers['months']);
        $this->assertCount(20, $customers['quarters']);
        $this->assertSame('101138.82', collect($customers['dimensions']['region'])->firstWhere('label', 'London & South East')['shipping']);
        $this->assertSame('29.15', collect($customers['dimensions']['channel'])->firstWhere('label', 'Wholesale Cafes')['after_shipping_margin']);
        $this->assertSame('31.54', $customers['concentration'][1]);
        $this->assertSame('629325.75', (string) array_reduce($customers['years'], static fn ($total, $row) => $total->plus($row['after_shipping']), BigDecimal::zero()));
        $account = $customers['comparison']['largest_account_decline'];
        $this->assertSame([$accountLabel, '616580.12', '211444.97', '39823.40', '45.83', '-171621.57', '2025-03-29', '57630.28'], [
            $account['label'], $account['net_revenue'], $account['prior'], $account['current'], $account['prior_share'], $account['change'], $account['last_activity'], $account['other_accounts_change'],
        ]);
        $this->assertSame('-113991.29', $customers['comparison']['change']);
        $this->assertSame(['22.00', '31649.05', '14.97', 96], array_values(array_intersect_key($account['prior_profitability'],
            array_flip(['discount_rate', 'after_shipping', 'after_shipping_margin', 'purchases']))));
        $this->assertSame(['23.00', '5835.16', '14.65', 18], array_values(array_intersect_key($account['current_profitability'],
            array_flip(['discount_rate', 'after_shipping', 'after_shipping_margin', 'purchases']))));
        $this->assertStringNotContainsString('CUST-014', json_encode($customers, JSON_THROW_ON_ERROR));
        $this->assertStringNotContainsString('DTC-', json_encode($customers, JSON_THROW_ON_ERROR));

        $engine = app(Workflows::class);
        $run = $engine->start($business, $owner, mode: 'mock', inputImportId: $import->id);
        for ($step = 0; $step < 25; $step++) {
            $task = $run->tasks()->whereIn('status', ['queued', 'waiting'])->where('available_at', '<=', now())->orderBy('id')->first();
            if ($task === null) {
                break;
            }
            $engine->run($business->id, $run->id, $task->id);
        }
        $this->assertSame('completed', $run->refresh()->status);
        $report = $business->reports()->sole()->content;
        $consultancy = $report['consultancy'];
        $items = $report['evidence']['items'];
        $this->assertSame('hybrid', $consultancy['operating_model']['key']);
        $this->assertFalse($consultancy['operating_model']['storefront']);
        $this->assertSame('review_major_account', $consultancy['recommendations'][0]['id']);
        $this->assertSame('review_fulfillment_cost', $consultancy['recommendations'][1]['id']);
        $roadmap30 = collect($consultancy['roadmap_30_60_90'])->firstWhere('phase', 'First 30 Days');
        $roadmap60 = collect($consultancy['roadmap_30_60_90'])->firstWhere('phase', 'Days 31–60');
        $this->assertSame('Day 7 review', collect($roadmap30['actions'])->firstWhere('recommendation_id', 'review_major_account')['target']);
        $this->assertSame('Day 60 review', collect($roadmap60['actions'])->firstWhere('recommendation_id', 'review_fulfillment_cost')['target']);
        $this->assertStringContainsString('113,991.29', $consultancy['executive_summary']['headline']);
        $this->assertNotContains('test_product_visibility', array_column($consultancy['recommendations'], 'id'));
        $this->assertStringNotContainsString('shelf', json_encode($consultancy['marketing_strategies'], JSON_THROW_ON_ERROR));
        $this->assertStringNotContainsString('CUST-014', json_encode($report, JSON_THROW_ON_ERROR));
        $this->assertNotEmpty($consultancy['customer_scenarios']);
        foreach ($run->tasks as $task) {
            $outbound = json_encode(app(WorkflowOutput::class)->request($run, $task), JSON_THROW_ON_ERROR);
            $this->assertStringNotContainsString('CUST-014', $outbound);
            $this->assertStringNotContainsString($accountLabel, $outbound);
        }
        $this->assertSame(4478, $items['sales.transactions']['value']);
        $this->assertSame('-25812.51', $items['sales.signed_credit_net']['value']);
        $this->assertSame('167932.98', $items['sales.shipping']['value']);
        $this->assertSame('1954774.77', $items['sales.revenue']['value']);
        $this->assertNull($items['trading.observed_pair']['value']);
        $this->assertSame('unsupported', collect($business->reports()->sole()->content['evidence']['capabilities'])->firstWhere('key', 'transaction_basket_analysis')['status']);
        $export = $this->get(route('businesses.sales.documents.export', ['business' => $business, 'kind' => 'credit_note']))->assertOk()->streamedContent();
        $this->assertCount(47, preg_split('/\R/', trim($export)));
        $this->assertStringNotContainsString(',sale,', $export);
        $this->assertStringContainsString('credit_note,Returned', $export);

        $saved = $business->reports()->where('ai_workflow_id', $run->id)->sole();
        $resolve = route('businesses.reports.resolve-account', [$business, $saved]);
        $this->postJson($resolve, ['account' => $accountLabel])->assertOk()->assertJson([
            'identifier' => 'CUST-014', 'source' => $import->source_system,
        ])->assertHeader('Cache-Control', 'no-store, private');
        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $this->actingAs($viewer)->postJson($resolve, ['account' => $accountLabel])->assertForbidden();
        $other = Business::factory()->create();
        $other->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Owner]);
        $this->postJson(route('businesses.reports.resolve-account', [$other, $saved]), ['account' => $accountLabel])->assertNotFound();
        $this->actingAs($owner)->get(route('businesses.reports.export', [$business, $saved]))
            ->assertOk()->assertDontSee('CUST-014');

        app(DataCoverageIntelligence::class)->confirmCoverage($business, $import, $owner, 'complete');
        $restricted = $engine->start($business->fresh(), $owner, mode: 'mock', source: $import->source_system, period: 'auto');
        for ($step = 0; $step < 20; $step++) {
            $task = $restricted->tasks()->whereIn('status', ['queued', 'waiting'])->where('available_at', '<=', now())->orderBy('id')->first();
            if ($task === null) {
                break;
            }
            $engine->run($business->id, $restricted->id, $task->id);
        }
        $this->assertSame('completed', $restricted->refresh()->status);
        $content = $business->reports()->where('ai_workflow_id', $restricted->id)->sole()->content;
        $plan = $content['consultancy'];
        $this->assertSame('347356.70', $content['evidence']['items']['sales.revenue']['value']);
        $this->assertSame('2025-01-01', $plan['comparison_scopes']['primary']['from']);
        $this->assertSame('2021-01-01', $plan['historical_context']['from']);
        $this->assertSame('confirmed', $plan['historical_context']['customers']['comparison']['status']);
        $this->assertSame('-171621.57', $content['evidence']['items']['customer.account_decline']['value']);
        $this->assertSame('review_major_account', $plan['recommendations'][0]['id']);
        $this->assertSame('28946.39', $plan['scenarios']['baseline']['monthly_revenue']);
        $this->assertSame('32579.58', $plan['scenarios']['historical_baseline']['monthly_revenue']);
        $this->assertContains('Days 31–60', array_column($plan['roadmap_30_60_90'], 'phase'));
        $this->assertSame(count($plan['recommendations']), $plan['validation']['recommendation_coverage']['kpi_covered']);
        $this->assertSame('unverified', $plan['customer_capabilities']['cancellation_and_permanent_churn']);
        $this->assertSame(49, $plan['forecast_outlook']['training_window_comparison']['origins']);
        $this->assertGreaterThan(250, $plan['forecast_outlook']['training_window_comparison']['available_weeks']);
        $pressure = $content['evidence']['intelligence']['trading']['material_cost_pressure'];
        $this->assertTrue($pressure === null || BigDecimal::of($pressure['higher_cost_at_observed_units'])->isGreaterThan('0.57'));
        $this->assertSame($report, $saved->refresh()->content);

        $earlier = $engine->start($business->fresh(), $owner, mode: 'mock', source: $import->source_system,
            period: 'custom', from: '2024-01-01', to: '2024-09-30');
        $earlierEvidence = app(WorkflowEvidence::class)->prepare($earlier);
        $earlierHistory = $earlierEvidence['evidence']['intelligence']['historical_context'];
        $earlierForecast = $business->forecasts()->findOrFail($earlierEvidence['forecast_id']);
        $this->assertSame('2024-09-30', $earlierHistory['to']);
        $this->assertSame(2023, $earlierHistory['customers']['comparison']['to_year']);
        $this->assertSame('2024-09-29', $earlierForecast->cutoff_date);
        $forecastHistory = $earlierForecast->forecast_and_evaluation['history'];
        $this->assertSame('2024-09-29', $forecastHistory[array_key_last($forecastHistory)]['to']);
    }

    public function test_customer_backfill_is_optional_scoped_and_preserves_prior_revisions(): void
    {
        [$business, $owner] = $this->workspace();
        $service = app(SalesImports::class);
        $csv = "sale_id,line_id,sale_date,sku,quantity,unit_price,unit_cost,product_name,account_id,client_segment,email\n"
            ."S1,L1,2025-10-01,ONE,1,10,4,Coffee,private-394,Wholesale,private@example.test\n"
            ."S2,L2,2025-10-02,ONE,1,10,4,Coffee,,Wholesale,second@example.test\n";
        $result = $service->smartImport($business, $owner, UploadedFile::fake()->createWithContent('accounts.csv', $csv), allowAi: false);
        $this->assertTrue($result['auto_committed'], $result['reason'] ?? '');
        $import = $result['import'];
        $business->refresh();
        $existing = $business->sales()->where('external_id', 'S1')->sole();
        $key = CustomerFields::key($business->id, $import->source_system, 'private-394');
        $this->assertSame($key, $existing->customer_key);
        $this->assertSame('Wholesale', $existing->customer_segment);
        $this->assertNotSame($key, CustomerFields::key($business->id + 1, $import->source_system, 'private-394'));
        $this->assertNotSame($key, CustomerFields::key($business->id, 'other-pos', 'private-394'));
        $this->assertStringNotContainsString('private-394', json_encode($import->ingestion_metadata, JSON_THROW_ON_ERROR));
        $this->assertStringNotContainsString('private@example.test', json_encode($import->ingestion_metadata, JSON_THROW_ON_ERROR));

        $mapping = $import->column_mapping;
        unset($mapping['customer_id'], $mapping['customer_segment']);
        $import->update(['column_mapping' => $mapping]);
        $business->sales()->update(['customer_key' => null, 'customer_segment' => null]);
        $analytics = app(SalesAnalytics::class);
        $window = new SalesWindow('2025-10-01', '2025-10-02', 'day', $import->source_system);
        $before = $analytics->build($business, $window, [$import->source_system]);
        $this->assertSame('present_unprocessed', $before['customer_intelligence']['availability']);
        $this->assertSame(2, $service->backfillCustomerIdentity($business, $import->id, $owner));
        $this->assertSame(0, $service->backfillCustomerIdentity($business, $import->id, $owner));
        $past = $analytics->build($business, $window, [$import->source_system]);
        $this->assertNull($past['customer_intelligence']['observed_customers']);
        $after = $analytics->build($business->refresh(), $window, [$import->source_system]);
        $this->assertSame($before['summary'], $after['summary']);
        $this->assertSame('partial', $after['customer_intelligence']['availability']);
        $this->assertSame(1, $after['customer_intelligence']['identified_documents']);
        $this->assertSame(1, $after['customer_intelligence']['observed_customers']);
    }

    public function test_ambiguous_customer_columns_do_not_block_financial_import_or_guess_an_identity(): void
    {
        [$business, $owner] = $this->workspace();
        $csv = "sale_id,line_id,sale_date,sku,quantity,unit_price,unit_cost,product_name,customer_id,account_id\n"
            ."S1,L1,2025-10-01,ONE,1,10,4,Coffee,one-account,another-account\n";
        $result = app(SalesImports::class)->smartImport($business, $owner, UploadedFile::fake()->createWithContent('ambiguous-accounts.csv', $csv), allowAi: false);
        $this->assertTrue($result['auto_committed'], $result['reason'] ?? '');
        $this->assertNull($business->sales()->sole()->customer_key);
        $source = $result['import']->source_system;
        $metrics = app(SalesAnalytics::class)->build($business->refresh(), new SalesWindow('2025-10-01', '2025-10-01', 'day', $source), [$source]);
        $this->assertSame('10.00', $metrics['summary']['revenue']);
        $this->assertSame('present_unmapped', $metrics['customer_intelligence']['availability']);
        $this->assertNull($metrics['customer_intelligence']['observed_customers']);
    }

    public function test_invoices_with_identical_values_remain_distinct_and_repeated_credit_lines_are_skipped(): void
    {
        [$business, $owner] = $this->workspace();
        $headers = "Invoice_ID,Invoice_Date,Fiscal_Quarter,SKU,Product_Name,Units_Sold,Unit_Price_GBP,Gross_Sales_GBP,Discount_GBP,Net_Sales_GBP,COGS_GBP,Gross_Profit_GBP,Shipping_Fulfillment_GBP,Order_Status\n";
        $sale = ',2025-07-17,2025-Q3,SKU01,Coffee,3,10,30,1,29,7,22,2,Completed';
        $credit = 'C1,2025-07-21,2025-Q3,SKU01,Coffee,-3,10,-30,-1,-29,-7,-22,3,Returned';
        $service = app(SalesImports::class);
        $file = static fn (string $records) => UploadedFile::fake()->createWithContent('invoices.csv', $headers.$records);
        $original = $service->stage($business, $owner, $file("A1{$sale}\nA2{$sale}\n{$credit}\n{$credit}\n"));
        $original->update(['status' => ImportStatus::Invalid, 'dataset_type' => 'product_summary', 'create_products' => true]);
        $original = $service->refreshDocumentPreview($business, $original->id, $owner);
        $this->assertSame(ImportStatus::Ready, $original->status, json_encode($original->qualityReport?->validation_summary['errors']));
        $this->assertSame(0, $business->sales()->count());
        $this->assertSame(1, $original->qualityReport->validation_summary['repeated_rows']);
        $service->commit($business, $original, $owner, $original->preview_token);
        $this->assertSame(3, $business->sales()->count());
        $this->assertSame('2025-07-21', $business->sales()->where('external_id', 'C1')->sole()->business_date);
        $this->assertSame('2025-Q3', $business->sales()->where('external_id', 'C1')->sole()->fiscal_period);
        $this->assertSame('-7.0000', $business->sales()->where('external_id', 'C1')->sole()->lines()->sole()->reported_cogs);
        $this->assertSame('3.0000', $business->sales()->where('external_id', 'C1')->sole()->lines()->sole()->shipping);
        $repeat = $service->smartImport($business->fresh(), $owner, $file("{$credit}\nA2{$sale}\nA1{$sale}\n"), allowAi: false);
        $this->assertTrue($repeat['auto_committed']);
        $this->assertSame(3, $repeat['import']->qualityReport->validation_summary['duplicate_sales']);
        $bad = str_replace(',-7,-22,', ',7,-22,', $credit);
        $invalid = $service->smartImport($business->fresh(), $owner, $file("{$bad}\n"), allowAi: false);
        $this->assertFalse($invalid['auto_committed']);
        $this->assertStringContainsString('sign', $invalid['import']->qualityReport->validation_summary['errors'][0]['message']);
        $unmarked = UploadedFile::fake()->createWithContent('unmarked.csv', str_replace(',Order_Status', '', $headers).substr($credit, 0, strrpos($credit, ','))."\n");
        $ambiguous = $service->smartImport($business->fresh(), $owner, $unmarked, allowAi: false);
        $this->assertFalse($ambiguous['auto_committed']);
        $this->assertStringContainsString('map the document status', $ambiguous['import']->qualityReport->validation_summary['errors'][0]['message']);
        $this->assertSame(3, $business->sales()->count());
    }

    private function workspace(): array
    {
        Storage::fake('sales_imports');
        $this->travelTo(now()->setDate(2026, 12, 17));
        $owner = User::factory()->create();
        $business = Business::factory()->create(['currency_code' => 'GBP', 'timezone' => 'Europe/London']);
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);

        return [$business, $owner];
    }
}

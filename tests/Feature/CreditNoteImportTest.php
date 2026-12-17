<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\Sale;
use App\Models\User;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\Workflows;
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
        $items = $business->reports()->sole()->content['evidence']['items'];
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

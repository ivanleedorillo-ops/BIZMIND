<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\BusinessType;
use App\Models\DataImport;
use App\Models\Sale;
use App\Models\User;
use App\Services\DataImport\CsvFile;
use App\Services\DataImport\ImportOptions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia;
use PHPUnit\Framework\Attributes\DataProvider;
use RuntimeException;
use Tests\TestCase;

class SalesImportTest extends TestCase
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

    /** @return array<string, array{string, string, int, string}> */
    public static function industries(): array
    {
        return [
            'retail' => ['retail', 'synthetic-retail.csv', 2, 'Long-grain rice'],
            'restaurant' => ['restaurant', 'synthetic-restaurant.csv', 2, 'Rice bowl, tofu'],
            'e-commerce' => ['e-commerce', 'synthetic-ecommerce.csv', 2, 'Canvas tote'],
        ];
    }

    #[DataProvider('industries')]
    public function test_imports_each_synthetic_industry_with_provenance(string $industry, string $fixture, int $products, string $product): void
    {
        $business = $this->business(BusinessRole::Owner, $industry);
        $contents = file_get_contents(base_path('tests/Fixtures/Sales/'.$fixture));
        $import = $this->upload($business, $contents, $fixture);
        Storage::disk('sales_imports')->assertExists($import->private_storage_key);
        Storage::disk('public')->assertMissing($import->private_storage_key);
        $this->assertSame(hash('sha256', $contents), $import->file_hash);
        $this->get(route('businesses.imports.show', [$business, $import]))->assertInertia(
            fn (AssertableInertia $page) => $page->component('businesses/imports/show')->missing('importRecord.private_storage_key'),
        );

        $this->assertSame(ImportStatus::Ready, $this->preview($business, $import)->status);
        $this->assertDatabaseCount('transactions', 0);
        $token = $import->fresh()->preview_token;
        $this->commit($business, $import, $token)->assertSessionHasNoErrors()->assertRedirect();
        $this->commit($business, $import, $token)->assertSessionHasNoErrors()->assertRedirect();

        $this->assertDatabaseCount('transactions', 2);
        $this->assertDatabaseCount('transaction_items', 3);
        $this->assertDatabaseCount('products', $products);
        $this->assertDatabaseHas('products', ['business_id' => $business->id, 'name' => $product]);
        $this->assertDatabaseHas('transaction_items', ['business_id' => $business->id, 'source_row_number' => 2]);
        $this->assertSame($import->id, $business->sales()->firstOrFail()->data_import_id);
        $this->assertSame(1, $import->fresh()->committed_revision);
        $this->assertSame(1, $business->auditLogs()->where('action', 'sales_import.committed')->count());
        $this->get(route('businesses.catalog', $business))->assertOk();
        $this->get(route('businesses.sales.index', $business))->assertOk();
        $this->get(route('businesses.sales.show', [$business, $business->sales()->firstOrFail()]))->assertInertia(
            fn (AssertableInertia $page) => $page->component('businesses/sales/show')->where('sale.importName', $fixture),
        );
        if ($industry === 'retail') {
            $line = $business->sales()->where('external_id', 'RET-001')->firstOrFail()->lines()->where('external_line_id', '2')->firstOrFail();
            $this->assertSame('0.750', $line->quantity);
            $this->assertSame('0.0000', $line->line_discount);
            $this->assertNull($line->unit_cost);
        }
    }

    public function test_deduplicates_reordered_sales_and_rejects_changed_or_partial_sales(): void
    {
        $business = $this->business();
        $contents = file_get_contents(base_path('tests/Fixtures/Sales/synthetic-retail.csv'));
        $import = $this->preview($business, $this->upload($business, $contents));
        $this->commit($business, $import)->assertSessionHasNoErrors();

        $rows = explode("\n", trim($contents));
        $duplicate = $this->preview($business, $this->upload($business, implode("\n", [$rows[0], $rows[3], $rows[2], $rows[1], $rows[1]])));
        $summary = $duplicate->qualityReport->validation_summary;
        $this->assertSame(2, $summary['duplicate_sales']);
        $this->assertSame(1, $summary['repeated_rows']);
        $this->commit($business, $duplicate)->assertSessionHasNoErrors();
        $this->assertNull($duplicate->fresh()->committed_revision);
        $this->assertSame(1, $business->fresh()->data_revision);

        foreach ([str_replace('12.50', '13.50', $contents), implode("\n", [$rows[0], $rows[1]])] as $changed) {
            $conflict = $this->preview($business, $this->upload($business, $changed));
            $this->assertSame(ImportStatus::Invalid, $conflict->status);
            $this->assertStringContainsString('already exists', $conflict->qualityReport->validation_summary['errors'][0]['message']);
            $this->commit($business, $conflict, '6f85852b-a036-4237-97dc-d234778c6dda')->assertSessionHasErrors('preview');
        }
        $this->assertDatabaseCount('transactions', 2);
    }

    public function test_invalid_rows_keep_file_row_numbers_and_block_the_entire_import(): void
    {
        $business = $this->business();
        $csv = $this->csv([
            'A,1,2026-11-30,X,1,2,,,SGD,Sample X,Snacks',
            '',
            'B,1,2026-02-29,X,1,2,,,SGD,Sample X,Snacks',
            'C,1,2026-11-30,X,0.001,1,0.0011,,SGD,Sample X,Snacks',
            'D,1,2026-11-30,X,1,2,,0.10,USD,Sample X,Snacks',
            'E,1,2026-11-30,X,1,2,,,SGD,"wrong"suffix,Snacks',
        ]);
        $import = $this->preview($business, $this->upload($business, $csv));
        $summary = $import->qualityReport->validation_summary;
        $this->assertSame(ImportStatus::Invalid, $import->status);
        $this->assertSame([4, 5, 6, 7], array_column($summary['errors'], 'row'));
        $this->assertSame(1, $summary['new_lines']);
        $this->assertNull($import->preview_token);
        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('products', 0);
    }

    public function test_php_upload_failures_explain_the_problem_without_staging_an_import(): void
    {
        $business = $this->business();
        $url = route('businesses.imports.store', $business);

        foreach ([
            UPLOAD_ERR_NO_TMP_DIR => 'The server could not save the CSV to temporary storage. Ask the server administrator to check the upload folder.',
            UPLOAD_ERR_INI_SIZE => CsvFile::sizeError(),
        ] as $error => $message) {
            $this->post($url, ['file' => new UploadedFile('', 'sales.csv', 'text/csv', $error, true)])
                ->assertSessionHasErrors(['file' => $message]);
        }

        $this->assertDatabaseCount('data_imports', 0);
    }

    public function test_explicit_mapping_and_stale_preview_require_revalidation(): void
    {
        $business = $this->business();
        $csv = "\xEF\xBB\xBFSKU,Order,Line,Date,Amount,Units,Name\r\nITEM,X1,1,2026-11-20,12.50,1.25,Item name\r\n";
        $import = $this->upload($business, $csv);
        $mapping = ['sku' => 0, 'sale_id' => 1, 'line_id' => 2, 'sale_date' => 3, 'unit_price' => 4, 'quantity' => 5, 'product_name' => 6];
        $url = route('businesses.imports.preview', [$business, $import]);
        $this->post($url, ['source_system' => 'web', 'mapping' => [...$mapping, 'quantity' => 4], 'create_products' => true])->assertSessionHasErrors('mapping');
        $current = $this->preview($business, $import, ['mapping' => $mapping]);
        $oldToken = $current->preview_token;

        $this->post(route('businesses.categories.store', $business), ['name' => 'Supplies'])->assertSessionHasNoErrors();
        $this->commit($business, $current)->assertSessionHasErrors('preview');
        $current = $this->preview($business, $import, ['mapping' => $mapping]);
        $this->commit($business, $current, $oldToken)->assertSessionHasErrors('preview');
        $this->commit($business, $current)->assertSessionHasNoErrors();
        $this->assertDatabaseHas('transactions', ['external_id' => 'X1', 'business_date' => '2026-11-20']);
        $this->patch(route('businesses.update', $business), ['name' => 'Existing', 'business_type_id' => $business->business_type_id, 'currency_code' => 'USD', 'timezone' => 'UTC'])
            ->assertSessionHasErrors(['currency_code', 'timezone']);
    }

    public function test_tenant_roles_and_coverage_are_enforced_at_each_write(): void
    {
        $business = $this->business(BusinessRole::Staff);
        $staff = auth()->user();
        $foreign = Business::factory()->create();
        $category = $foreign->categories()->create(['name' => 'Foreign', 'name_key' => hash('sha256', 'foreign')]);
        $this->post(route('businesses.products.store', $business), ['sku' => 'X', 'name' => 'New', 'category_id' => $category->id])->assertSessionHasErrors('category_id');
        $this->patch(route('businesses.categories.update', [$business, $category]), ['name' => 'Changed'])->assertNotFound();

        $import = $this->upload($business, $this->csv(['A,1,2026-11-30,X,1,2,,,SGD,Sample X,Snacks']));
        $coverage = ['coverage_start' => '2026-11-01', 'coverage_end' => '2026-11-30', 'confirm_coverage' => true];
        $this->post(route('businesses.imports.preview', [$business, $import]), $this->previewOptions($coverage))->assertForbidden();
        $this->preview($business, $import);

        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $this->actingAs($viewer)->get(route('businesses.imports.show', [$business, $import]))->assertNotFound();
        $this->commit($business, $import)->assertForbidden();
        $this->actingAs($staff);
        $this->commit($business, $import)->assertSessionHasNoErrors();
        $this->actingAs($viewer)->get(route('businesses.imports.show', [$business, $import]))->assertOk();
        $this->get(route('businesses.sales.index', $foreign))->assertNotFound();

        $admin = User::factory()->create(['is_platform_admin' => true]);
        $this->actingAs($admin)->get(route('businesses.sales.show', [$business, $business->sales()->firstOrFail()]))->assertNotFound();
    }

    public function test_coverage_requires_owner_confirmation_and_record_exists_only_on_commit(): void
    {
        $business = $this->business();
        $import = $this->upload($business, $this->csv(['A,1,2026-11-30,X,1,2,,,SGD,Item,Snacks']));
        $coverage = ['coverage_start' => '2026-11-01', 'coverage_end' => '2026-11-30'];
        $url = route('businesses.imports.preview', [$business, $import]);
        $this->post($url, $this->previewOptions($coverage))->assertSessionHasErrors('confirm_coverage');
        $import = $this->preview($business, $import, [...$coverage, 'confirm_coverage' => true]);
        $this->assertNull($import->committed_revision);
        $this->commit($business, $import)->assertSessionHasNoErrors();
        $this->assertDatabaseHas('data_imports', ['id' => $import->id, 'coverage_start' => '2026-11-01', 'status' => 'committed', 'committed_revision' => 1]);
    }

    public function test_commit_rejects_tampered_file_and_rolls_back_a_late_write_failure(): void
    {
        $business = $this->business();
        $contents = $this->csv(['A,1,2026-11-30,X,1,2,,,SGD,Item X,Snacks', 'B,1,2026-11-30,Y,2,3,,,SGD,Item Y,Snacks']);
        $import = $this->preview($business, $this->upload($business, $contents));
        Storage::disk('sales_imports')->put($import->private_storage_key, $contents."\n");
        $this->commit($business, $import)->assertSessionHasErrors('file');
        Storage::disk('sales_imports')->put($import->private_storage_key, $contents);

        $event = 'eloquent.creating: '.Sale::class;
        Event::listen($event, static function (Sale $sale): void {
            if ($sale->external_id === 'B') {
                throw new RuntimeException('Synthetic late insert failure');
            }
        });
        try {
            $this->commit($business, $import)->assertServerError();
        } finally {
            Event::forget($event);
        }
        $this->assertSame(ImportStatus::Ready, $import->fresh()->status);
        $this->assertSame(0, $business->fresh()->data_revision);
        $this->assertDatabaseCount('transactions', 0);
        $this->assertDatabaseCount('transaction_items', 0);
        $this->assertDatabaseCount('products', 0);
        $this->assertDatabaseCount('audit_logs', 0);
        $this->assertDatabaseCount('sales_import_review_rows', 0);
        $this->commit($business, $import)->assertSessionHasNoErrors();
        $this->assertDatabaseCount('sales_import_review_rows', 0);
        $this->assertDatabaseCount('transactions', 2);
    }

    public function test_upload_rejects_bad_headers_and_encoding_before_staging(): void
    {
        $business = $this->business();
        foreach (["sku,SKU\nA,B", "sku,price\nX,\x81", "sku,price\nX,\x00"] as $contents) {
            $this->post(route('businesses.imports.store', $business), ['file' => UploadedFile::fake()->createWithContent('bad.csv', $contents)])
                ->assertSessionHasErrors('file');
        }
        $this->assertDatabaseCount('data_imports', 0);
    }

    public function test_excel_utf16_pipe_export_with_multiline_names_and_localized_values(): void
    {
        $business = $this->business();
        $text = "sep=|\r\nOrder ID|Line|Order Date|Item Code|Units|Unit Price|Item Name\r\n"
            ."W1|1|31/05/2026|A|2|1.234,50|\"Ground\r\ncoffee\"\r\n";
        $import = $this->upload($business, "\xFF\xFE".mb_convert_encoding($text, 'UTF-16LE', 'UTF-8'), 'excel-export.csv');
        $this->assertSame('|', $import->format_options['delimiter']);
        $this->assertSame('UTF-16LE', $import->format_options['encoding']);

        $import = $this->preview($business, $import, [
            'date_format' => 'd/m/Y', 'decimal_mark' => ',',
            'mapping' => ImportOptions::suggestMapping($import->headers),
        ]);
        $this->assertSame(ImportStatus::Ready, $import->status);
        $this->assertSame('1234.5000', $import->qualityReport->validation_summary['sample'][0]['unit_price']);
        $this->commit($business, $import)->assertSessionHasNoErrors();
        $this->assertDatabaseHas('products', ['business_id' => $business->id, 'name' => 'Ground coffee']);
        $this->assertDatabaseHas('transactions', ['business_id' => $business->id, 'business_date' => '2026-05-31']);
        $this->assertDatabaseHas('transaction_items', ['business_id' => $business->id, 'source_row_number' => 3]);
    }

    public function test_headerless_windows_text_export_supports_skipped_records_and_one_row_per_sale(): void
    {
        $business = $this->business();
        $upload = $this->post(route('businesses.imports.store', $business), [
            'file' => UploadedFile::fake()->createWithContent('register.tsv', "REGISTER EXPORT\rX1\t5/7/2026\tP1\t1\t24.50\tCaf\xE9\rX2\t5/8/2026\tP1\t2\t24.50\tCaf\xE9\r"),
            'delimiter' => 'tab', 'encoding' => 'Windows-1252', 'has_header' => false, 'skip_rows' => 1,
        ])->assertSessionHasNoErrors();
        $import = $business->imports()->sole();
        $upload->assertRedirect(route('businesses.imports.show', [$business, $import]));
        $this->assertSame('Column 1', $import->headers[0]);
        $import = $this->preview($business, $import, [
            'mapping' => ['sale_id' => 0, 'sale_date' => 1, 'sku' => 2, 'quantity' => 3, 'unit_price' => 4, 'product_name' => 5],
            'one_line_per_sale' => true, 'date_format' => 'm/d/Y',
        ]);
        $this->assertSame(ImportStatus::Ready, $import->status);
        $this->commit($business, $import)->assertSessionHasNoErrors();
        $this->assertSame(2, $business->sales()->count());
        $this->assertDatabaseHas('products', ['business_id' => $business->id, 'name' => "Caf\u{00E9}"]);
        $this->assertDatabaseHas('transaction_items', ['business_id' => $business->id, 'external_line_id' => '1', 'source_row_number' => 2]);
    }

    public function test_weekly_sample_uses_the_business_currency_and_passes_preview(): void
    {
        $business = $this->business();
        $business->update(['currency_code' => 'PHP']);
        $sampleUrl = route('businesses.imports.sample', $business);
        $this->get(route('businesses.imports.index', $business))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('sampleUrl', $sampleUrl));
        $response = $this->get($sampleUrl)->assertOk()->assertDownload('synthetic-weekly-forecast.csv');
        $sample = $response->streamedContent();
        $this->assertStringContainsString(',PHP,Synthetic forecast item,', $sample);
        $this->assertStringNotContainsString(',SGD,Synthetic forecast item,', $sample);
        $this->assertDatabaseCount('data_imports', 0);

        $import = $this->upload($business, $sample, 'synthetic-weekly-forecast.csv');
        $this->preview($business, $import, [
            'confirm_coverage' => true, 'coverage_start' => '2025-12-08', 'coverage_end' => '2026-12-06',
        ]);
        $this->assertSame(ImportStatus::Ready, $import->fresh()->status);
        $this->assertSame(52, $import->qualityReport()->sole()->validation_summary['new_sales']);

        $viewer = User::factory()->create();
        $business->members()->create(['user_id' => $viewer->id, 'role' => BusinessRole::Viewer]);
        $this->actingAs($viewer)->get($sampleUrl)->assertForbidden();
    }

    public function test_catalog_can_be_edited_until_a_sale_references_it(): void
    {
        $business = $this->business();
        $this->post(route('businesses.categories.store', $business), ['name' => 'Dry goods'])->assertSessionHasNoErrors();
        $category = $business->categories()->sole();
        $categoryRoute = route('businesses.categories.update', [$business, $category]);
        $this->patch($categoryRoute, ['name' => 'Groceries'])->assertSessionHasNoErrors();
        $this->post(route('businesses.products.store', $business), ['name' => 'Experimental name', 'sku' => 'sample', 'category_id' => $category->id])
            ->assertSessionHasNoErrors();
        $product = $business->products()->sole();
        $productRoute = route('businesses.products.update', [$business, $product]);
        $this->patch($productRoute, ['name' => 'Synthetic sample item', 'sku' => 'sample', 'category_id' => $category->id])->assertSessionHasNoErrors();

        $import = $this->preview($business, $this->upload($business, $this->csv(['A,1,2026-11-30,SAMPLE,1,2,,,SGD,Untrusted label,Alternate'])), ['create_products' => false]);
        $this->commit($business, $import)->assertSessionHasNoErrors();

        $this->patch($productRoute, ['name' => 'Renamed', 'sku' => 'SAMPLE', 'category_id' => $category->id])->assertSessionHasErrors('name');
        $this->patch($categoryRoute, ['name' => 'Renamed'])->assertSessionHasErrors('name');
        $this->assertSame('Synthetic sample item', $product->fresh()->name);
        $this->assertSame('Groceries', $category->fresh()->name);
        $this->get(route('businesses.catalog', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('products.data.0.edit_url', null)->where('categories.0.edit_url', null));
    }

    private function business(BusinessRole $role = BusinessRole::Owner, string $type = 'retail'): Business
    {
        $reference = BusinessType::query()->firstOrCreate(['code' => $type], ['name' => BusinessType::INITIAL_TYPES[$type]]);
        $business = Business::factory()->for($reference)->create();
        $user = User::factory()->create();
        $business->members()->create(['user_id' => $user->id, 'role' => $role]);
        $this->actingAs($user);

        return $business;
    }

    private function upload(Business $business, string $contents, string $name = 'synthetic-test.csv'): DataImport
    {
        $this->post(route('businesses.imports.store', $business), ['file' => UploadedFile::fake()->createWithContent($name, $contents)])
            ->assertSessionHasNoErrors()->assertRedirect();

        return $business->imports()->latest('id')->firstOrFail();
    }

    /** @param array<string, mixed> $overrides */
    private function preview(Business $business, DataImport $import, array $overrides = []): DataImport
    {
        $this->post(route('businesses.imports.preview', [$business, $import]), $this->previewOptions($overrides))
            ->assertSessionHasNoErrors()->assertRedirect();

        return $import->fresh();
    }

    private function commit(Business $business, DataImport $import, ?string $token = null): TestResponse
    {
        return $this->post(route('businesses.imports.commit', [$business, $import]), ['preview_token' => $token ?? $import->fresh()->preview_token]);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function previewOptions(array $overrides = []): array
    {
        return [...['source_system' => 'SYNTHETIC', 'mapping' => array_flip(array_keys(ImportOptions::FIELDS)), 'create_products' => true], ...$overrides];
    }

    /** @param list<string> $rows */
    private function csv(array $rows): string
    {
        return implode(',', array_keys(ImportOptions::FIELDS))."\n".implode("\n", $rows)."\n";
    }
}

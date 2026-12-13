<?php

namespace App\Services\DataImport;

use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\Category;
use App\Models\DataImport;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class SalesImports
{
    public function __construct(private ImportReview $review) {}

    /** @param array{delimiter?: string, encoding?: string, skip_rows?: int, has_header?: bool} $format */
    public function stage(Business $business, User $user, UploadedFile $file, array $format = []): DataImport
    {
        $path = $file->getPathname();
        if ($file->getSize() > CsvFile::maxUploadKilobytes() * 1024) {
            throw ValidationException::withMessages(['file' => CsvFile::sizeError()]);
        }
        $csv = CsvFile::open($path, $format);
        $hasRecords = false;
        foreach ($csv->rows() as $_) {
            $hasRecords = true;
        }
        if (! $hasRecords) {
            throw ValidationException::withMessages(['file' => 'The export needs at least one data record.']);
        }
        $hash = hash_file('sha256', $path);
        $key = $business->id.'/'.Str::uuid().'.csv';
        $disk = Storage::disk('sales_imports');
        try {
            return DB::transaction(function () use ($business, $user, $file, $csv, $key, $hash, $disk) {
                $lockedBusiness = Business::query()->lockForUpdate()->findOrFail($business->id);
                Gate::authorize('writeSalesData', $lockedBusiness);
                if ($disk->putFileAs(dirname($key), $file, basename($key)) === false) {
                    throw ValidationException::withMessages(['file' => 'The file could not be saved. Try the upload again.']);
                }
                $name = str_replace('\\', '/', $file->getClientOriginalName());
                $name = mb_check_encoding($name, 'UTF-8') ? basename($name) : 'sales.csv';
                $name = preg_replace('/[\x00-\x1F\x7F]/', '', $name) ?? 'sales.csv';

                return $lockedBusiness->imports()->create([
                    'uploaded_by' => $user->id, 'original_name' => mb_substr($name, 0, 255),
                    'headers' => $csv->headers, 'file_hash' => $hash, 'format_options' => $csv->layout,
                    'private_storage_key' => $key, 'status' => ImportStatus::Staged,
                ]);
            }, 3);
        } catch (Throwable $exception) {
            rescue(fn () => $disk->delete($key));

            throw $exception;
        }
    }

    public function preview(Business $business, DataImport $import, ImportOptions $options): void
    {
        DB::transaction(function () use ($business, $import, $options) {
            $lockedBusiness = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::authorize('writeSalesData', $lockedBusiness);
            if ($options->coverageStart !== null) {
                Gate::authorize('update', $lockedBusiness);
            }

            $current = $lockedBusiness->imports()->findOrFail($import->id);
            if ($current->status === ImportStatus::Committed) {
                throw ValidationException::withMessages(['preview' => 'This import has already been committed.']);
            }

            $review = $this->review->inspect($lockedBusiness, $this->read($current), $options);
            $valid = $review['error_count'] === 0;
            $current->update([
                'source_system' => $options->source, 'currency_code' => $lockedBusiness->currency_code,
                'column_mapping' => $options->columns, 'create_products' => $options->createProducts,
                'format_options' => [...($current->format_options ?? []), 'date_format' => $options->dateFormat, 'decimal_mark' => $options->decimalMark, 'one_line_per_sale' => $options->oneLinePerSale],
                'coverage_start' => $options->coverageStart, 'coverage_end' => $options->coverageEnd,
                'preview_revision' => $lockedBusiness->data_revision, 'preview_token' => $valid ? (string) Str::uuid() : null,
                'status' => $valid ? ImportStatus::Ready : ImportStatus::Invalid,
            ]);
            $current->qualityReport()->updateOrCreate([], [
                'business_id' => $lockedBusiness->id, 'validation_summary' => $review,
            ]);
        }, 3);
    }

    public function commit(Business $business, DataImport $import, User $user, string $token): void
    {
        DB::transaction(function () use ($business, $import, $user, $token) {
            $lockedBusiness = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::authorize('writeSalesData', $lockedBusiness);
            $current = $lockedBusiness->imports()->findOrFail($import->id);

            if ($current->status === ImportStatus::Committed) {
                return;
            }

            if ($current->status !== ImportStatus::Ready || $current->preview_token === null
                || ! hash_equals($current->preview_token, $token)
                || $current->preview_revision !== $lockedBusiness->data_revision
                || $current->currency_code !== $lockedBusiness->currency_code
                || $current->column_mapping === null || $current->source_system === null) {
                throw ValidationException::withMessages(['preview' => 'This preview is outdated or invalid. Preview the file again before committing.']);
            }

            if ($current->coverage_start !== null) {
                Gate::authorize('update', $lockedBusiness);
            }
            $options = new ImportOptions(
                $current->source_system, $current->column_mapping, $current->create_products,
                $current->coverage_start, $current->coverage_end,
                $current->format_options['date_format'] ?? 'Y-m-d',
                $current->format_options['decimal_mark'] ?? '.',
                $current->format_options['one_line_per_sale'] ?? false,
            );
            $review = $this->review->inspect(
                $lockedBusiness,
                $this->read($current),
                $options,
                fn (array $products) => $this->createProducts($lockedBusiness, $products),
                fn (array $sales) => $this->saveSales($lockedBusiness, $current, $options, $sales),
            );
            if ($review['error_count'] !== 0) {
                throw ValidationException::withMessages(['preview' => 'The file no longer passes validation. Preview it again.']);
            }

            $newCoverage = $options->coverageStart !== null && ! $lockedBusiness->imports()
                ->where('status', ImportStatus::Committed->value)->whereNotNull('committed_revision')
                ->where('source_system', $options->source)->where('coverage_start', $options->coverageStart)
                ->where('coverage_end', $options->coverageEnd)->exists();
            if ($review['new_sales'] > 0 || $newCoverage) {
                $lockedBusiness->increment('data_revision');
            }

            $current->update([
                'status' => ImportStatus::Committed, 'committed_at' => now(),
                'committed_revision' => $review['new_sales'] > 0 || $newCoverage ? $lockedBusiness->data_revision : null,
                'preview_token' => null,
            ]);
            $lockedBusiness->auditLogs()->create([
                'actor_user_id' => $user->id, 'action' => 'sales_import.committed', 'occurred_at' => now(),
                'safe_metadata' => ['import_id' => $current->id, 'sale_count' => $review['new_sales'], 'revision' => $current->committed_revision],
            ]);
        }, 3);
    }

    /** @param list<array<string, mixed>> $sales */
    private function saveSales(Business $lockedBusiness, DataImport $current, ImportOptions $options, array $sales): void
    {
        $productIds = [];
        foreach ($sales as $sale) {
            foreach ($sale['lines'] as $line) {
                $productIds[$line['sku']] ??= 0;
            }
        }
        $needed = array_keys(array_filter($productIds, fn (int $id) => $id === 0));
        foreach (array_chunk($needed, 250) as $skus) {
            foreach ($lockedBusiness->products()->whereIn('sku', $skus)->get(['id', 'sku']) as $product) {
                $productIds[$product->sku] = $product->id;
            }
        }

        $rows = [];
        foreach ($sales as $saleData) {
            $sale = $lockedBusiness->sales()->create([
                'data_import_id' => $current->id, 'source_system' => $options->source,
                'external_id' => $saleData['external_id'], 'business_date' => $saleData['date'],
                'source_fingerprint' => $saleData['fingerprint'],
            ]);

            foreach ($saleData['lines'] as $row => $line) {
                $rows[] = [
                    'business_id' => $lockedBusiness->id, 'transaction_id' => $sale->id,
                    'product_id' => $productIds[$line['sku']], 'external_line_id' => $line['line_id'],
                    'source_row_number' => $row, 'quantity' => $line['quantity'], 'unit_price' => $line['unit_price'],
                    'line_discount' => $line['line_discount'], 'unit_cost' => $line['unit_cost'],
                ];
                if (count($rows) === 75) {
                    DB::table('transaction_items')->insert($rows);
                    $rows = [];
                }
            }
        }
        if ($rows !== []) {
            DB::table('transaction_items')->insert($rows);
        }

    }

    private function read(DataImport $import): CsvFile
    {
        $disk = Storage::disk('sales_imports');
        $key = $import->private_storage_key;
        if (! $disk->exists($key)) {
            throw ValidationException::withMessages(['file' => 'The private CSV is unavailable. Upload it again to start a new import.']);
        }

        $path = $disk->path($key);
        $hash = hash_file('sha256', $path);
        if ($hash === false || ! hash_equals($import->file_hash, $hash)) {
            throw ValidationException::withMessages(['file' => 'The private CSV no longer matches the original upload. Upload it again.']);
        }

        return CsvFile::open($path, $import->format_options ?? []);
    }

    /**
     * @param  array<int|string, array{sku: string, name: string, category: string}>  $products
     */
    private function createProducts(Business $business, array $products): void
    {
        $categories = [];
        foreach ($products as $product) {
            $categoryId = null;
            if ($product['category'] !== '') {
                $key = Category::keyFor($product['category']);
                $categories[$key] ??= $business->categories()->firstOrCreate(['name_key' => $key], ['name' => $product['category']])->id;
                $categoryId = $categories[$key];
            }
            $business->products()->create(['sku' => $product['sku'], 'name' => $product['name'], 'category_id' => $categoryId]);
        }

    }
}

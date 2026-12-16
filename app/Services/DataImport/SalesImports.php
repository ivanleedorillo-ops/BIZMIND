<?php

namespace App\Services\DataImport;

use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\Category;
use App\Models\DataImport;
use App\Models\ImportProfile;
use App\Models\User;
use App\Services\Analytics\DataCoverageIntelligence;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

class SalesImports
{
    private const REINTERPRETED_FILE = 'This exact file was already committed for this sales source. The new mapping would add duplicate sales. Review the earlier import before correcting this dataset.';

    public function __construct(
        private ImportReview $review,
        private CsvFileInspector $inspector,
        private MiraSemanticMapper $mapper,
        private DataQualityAssessor $quality,
        private SummaryDatasetImporter $summaries,
    ) {}

    /** @param array{delimiter?: string, encoding?: string, skip_rows?: int, has_header?: bool} $format */
    public function stage(
        Business $business,
        User $user,
        UploadedFile $file,
        array $format = [],
        bool $allowAi = false,
    ): DataImport {
        $path = $file->getPathname();
        if ($file->getSize() > CsvFile::maxUploadKilobytes() * 1024) {
            throw ValidationException::withMessages(['file' => CsvFile::sizeError()]);
        }
        $csv = CsvFile::open($path, $format);
        $hasRecords = false;
        foreach ($csv->rows() as $_) {
            $hasRecords = true;
            break;
        }
        if (! $hasRecords) {
            throw ValidationException::withMessages(['file' => 'The export needs at least one data record.']);
        }
        $hash = hash_file('sha256', $path);
        $key = $business->id.'/'.Str::uuid().'.csv';
        $disk = Storage::disk('sales_imports');

        $name = str_replace('\\', '/', $file->getClientOriginalName());
        $name = mb_check_encoding($name, 'UTF-8') ? basename($name) : 'sales.csv';
        $name = preg_replace('/[\x00-\x1F\x7F]/', '', $name) ?? 'sales.csv';

        // Run Layer A (deterministic profiler) + Layer B (Mira hybrid semantic mapper) + Layer D initial quality check
        $profile = $this->inspector->inspect($csv);
        $semantic = $this->mapper->analyze($business, $csv, $profile, $name, $allowAi);
        $quality = $this->quality->assess($profile, $semantic);

        $stageLabel = match (true) {
            ! $semantic['dataset']['supported'] => 'unsupported',
            $semantic['can_auto_import'] => 'ready_for_auto_import',
            default => 'clarification_needed',
        };

        $layout = [
            ...$csv->layout,
            'date_format' => $profile['date_detection']['format'] ?? 'Y-m-d',
            'decimal_mark' => $profile['decimal_mark'] ?? '.',
            'discount_mode' => $semantic['discount_mode'] ?? 'amount',
            'wide_year' => $semantic['wide_year'],
        ];

        $metadata = [
            'profile' => $profile,
            'semantic' => $semantic,
            'quality' => $quality,
            'stages' => [
                'uploaded' => true,
                'inspected' => true,
                'mapped' => true,
                'validated' => false,
                'committed' => false,
            ],
        ];

        try {
            return DB::transaction(function () use ($business, $user, $file, $csv, $key, $hash, $disk, $name, $layout, $semantic, $stageLabel, $metadata) {
                $lockedBusiness = Business::query()->lockForUpdate()->findOrFail($business->id);
                Gate::authorize('writeSalesData', $lockedBusiness);
                if ($disk->putFileAs(dirname($key), $file, basename($key)) === false) {
                    throw ValidationException::withMessages(['file' => 'The file could not be saved. Try the upload again.']);
                }

                return $lockedBusiness->imports()->create([
                    'uploaded_by' => $user->id,
                    'original_name' => mb_substr($name, 0, 255),
                    'headers' => $csv->headers,
                    'file_hash' => $hash,
                    'format_options' => $layout,
                    'ingestion_metadata' => $metadata,
                    'private_storage_key' => $key,
                    'status' => ImportStatus::Staged,
                    'dataset_type' => $semantic['dataset']['type'],
                    'import_profile_id' => $semantic['profile_id'],
                    'processing_stage' => $stageLabel,
                    'source_system' => $semantic['suggested_source'],
                ]);
            }, 3);
        } catch (Throwable $exception) {
            rescue(fn () => $disk->delete($key));

            throw $exception;
        }
    }

    /**
     * Smart Auto Import: stage -> Mira inspect & map -> preview -> commit automatically
     * ONLY when structure, mappings, and dates are unambiguous and validation passes with zero errors.
     *
     * @param  array{delimiter?: string, encoding?: string, skip_rows?: int, has_header?: bool}  $format
     * @return array{import: DataImport, auto_committed: bool, reason: string|null}
     */
    public function smartImport(
        Business $business,
        User $user,
        UploadedFile $file,
        array $format = [],
        bool $allowAi = true,
    ): array {
        $import = $this->stage($business, $user, $file, $format, $allowAi);
        $meta = $import->ingestion_metadata ?? [];
        $semantic = $meta['semantic'] ?? null;
        $profile = $meta['profile'] ?? null;

        if (! is_array($semantic) || ! is_array($profile)) {
            return ['import' => $import, 'auto_committed' => false, 'reason' => 'Could not inspect CSV structure automatically.'];
        }

        if (! ($semantic['dataset']['supported'] ?? false)) {
            $import->update([
                'status' => ImportStatus::Invalid,
                'processing_stage' => 'unsupported',
            ]);

            return ['import' => $import->fresh(), 'auto_committed' => false, 'reason' => $semantic['dataset']['reason'] ?? 'Unsupported dataset structure.'];
        }

        if (! ($semantic['can_auto_import'] ?? false)) {
            $firstQuestion = $semantic['clarifications'][0]['question'] ?? 'Please review the proposed column mapping before importing.';
            $import->update(['processing_stage' => 'clarification_needed']);

            return ['import' => $import->fresh(), 'auto_committed' => false, 'reason' => $firstQuestion];
        }

        $datasetType = (string) $semantic['dataset']['type'];
        $mapping = $semantic['mapping'];
        $dateFormat = (string) ($profile['date_detection']['format'] ?? 'Y-m-d');
        $decimalMark = (string) ($profile['decimal_mark'] ?? '.');
        $source = (string) ($semantic['suggested_source'] ?? 'csv-import');
        $discountMode = (string) ($semantic['discount_mode'] ?? 'amount');

        $options = new ImportOptions(
            source: $source,
            columns: $mapping,
            createProducts: true,
            coverageStart: null,
            coverageEnd: null,
            dateFormat: $dateFormat,
            decimalMark: $decimalMark,
            oneLinePerSale: false,
            smartNormalize: true,
            autoGenerateIds: ($mapping['sale_id'] ?? null) === null || ($mapping['line_id'] ?? null) === null,
            autoGenerateSkus: ($mapping['sku'] ?? null) === null,
            skipSummaryRows: true,
            discountMode: $discountMode,
            datasetType: $datasetType,
        );

        $this->preview($business, $import, $options);
        $fresh = $import->fresh();
        if ($fresh === null || $fresh->status !== ImportStatus::Ready || $fresh->preview_token === null) {
            return [
                'import' => $fresh ?? $import,
                'auto_committed' => false,
                'reason' => 'Validation detected invalid records. Review the error details before committing.',
            ];
        }

        $this->commit($business, $fresh, $user, $fresh->preview_token);

        return ['import' => $fresh->fresh() ?? $fresh, 'auto_committed' => true, 'reason' => null];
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

            $csv = $this->read($current);
            $meta = $current->ingestion_metadata ?? [];
            $profile = $meta['profile'] ?? $this->inspector->inspect($csv);
            $datasetType = $options->datasetType !== '' ? $options->datasetType : ($current->dataset_type ?: DatasetClassifier::TYPE_DETAILED);

            if (SummaryDatasetImporter::isSummaryType($datasetType)) {
                $wideYear = isset($current->format_options['wide_year']) ? (int) $current->format_options['wide_year'] : null;
                $review = $this->summaries->process(
                    $lockedBusiness, $csv, $datasetType, $options->source, $options->columns,
                    $profile, $options->dateFormat, $options->decimalMark, $wideYear, null,
                );
            } else {
                $review = $this->review->inspect($lockedBusiness, $csv, $options);
            }

            if ($review['error_count'] === 0 && $this->reinterpretsCommittedFile($lockedBusiness, $current, $options, $review['new_sales'])) {
                $review['error_count'] = 1;
                $review['errors'][] = ['row' => 1, 'message' => self::REINTERPRETED_FILE];
            }
            $valid = $review['error_count'] === 0;
            // Always refresh semantic classification, capabilities, limitations & clarifications
            // whenever the user updates dataset_type or column mappings (eliminates stale warnings!)
            $semantic = $this->mapper->refreshForManualSelection(
                $profile,
                $options->columns,
                $datasetType,
                $csv->headers,
                is_array($meta['semantic'] ?? null) ? $meta['semantic'] : [],
            );
            $quality = $this->quality->assess($profile, $semantic, $review);
            $meta['semantic'] = $semantic;
            $meta['quality'] = $quality;
            if ($options->optionalPeriodStart !== null && $options->optionalPeriodEnd !== null) {
                $meta['optional_reporting_period'] = [
                    'start' => $options->optionalPeriodStart,
                    'end' => $options->optionalPeriodEnd,
                ];
            } elseif ($datasetType === DatasetClassifier::TYPE_PRODUCT_SUMMARY) {
                unset($meta['optional_reporting_period']);
            }
            $meta['stages'] = [
                ...($meta['stages'] ?? []),
                'uploaded' => true, 'inspected' => true, 'mapped' => true, 'validated' => true, 'committed' => false,
            ];

            $current->update([
                'source_system' => $options->source,
                'currency_code' => $lockedBusiness->currency_code,
                'column_mapping' => $options->columns,
                'create_products' => $options->createProducts,
                'dataset_type' => $datasetType,
                'processing_stage' => $valid ? 'ready' : 'invalid',
                'format_options' => [
                    ...($current->format_options ?? []),
                    'date_format' => $options->dateFormat,
                    'decimal_mark' => $options->decimalMark,
                    'one_line_per_sale' => $options->oneLinePerSale,
                    'smart_normalize' => $options->smartNormalize,
                    'auto_generate_ids' => $options->autoGenerateIds,
                    'auto_generate_skus' => $options->autoGenerateSkus,
                    'skip_summary_rows' => $options->skipSummaryRows,
                    'discount_mode' => $options->discountMode,
                ],
                'ingestion_metadata' => $meta,
                'coverage_start' => $options->coverageStart,
                'coverage_end' => $options->coverageEnd,
                'preview_revision' => $lockedBusiness->data_revision,
                'preview_token' => $valid ? (string) Str::uuid() : null,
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

            $fmt = $current->format_options ?? [];
            $datasetType = $current->dataset_type ?: DatasetClassifier::TYPE_DETAILED;
            $options = new ImportOptions(
                $current->source_system,
                $current->column_mapping,
                $current->create_products,
                $current->coverage_start,
                $current->coverage_end,
                $fmt['date_format'] ?? 'Y-m-d',
                $fmt['decimal_mark'] ?? '.',
                (bool) ($fmt['one_line_per_sale'] ?? false),
                (bool) ($fmt['smart_normalize'] ?? false),
                (bool) ($fmt['auto_generate_ids'] ?? false),
                (bool) ($fmt['auto_generate_skus'] ?? false),
                (bool) ($fmt['skip_summary_rows'] ?? false),
                (string) ($fmt['discount_mode'] ?? 'amount'),
                $datasetType,
            );

            $csv = $this->read($current);
            $meta = $current->ingestion_metadata ?? [];
            $profile = $meta['profile'] ?? $this->inspector->inspect($csv);

            if (SummaryDatasetImporter::isSummaryType($datasetType)) {
                $wideYear = isset($fmt['wide_year']) ? (int) $fmt['wide_year'] : null;
                $review = $this->summaries->process(
                    $lockedBusiness, $csv, $datasetType, $options->source, $options->columns,
                    $profile, $options->dateFormat, $options->decimalMark, $wideYear, $current,
                );
            } else {
                $review = $this->review->inspect(
                    $lockedBusiness,
                    $csv,
                    $options,
                    fn (array $products) => $this->createProducts($lockedBusiness, $products),
                    fn (array $sales) => $this->saveSales($lockedBusiness, $current, $options, $sales),
                );
            }

            if ($review['error_count'] !== 0) {
                throw ValidationException::withMessages(['preview' => 'The file no longer passes validation. Preview it again.']);
            }
            if ($this->reinterpretsCommittedFile($lockedBusiness, $current, $options, $review['new_sales'])) {
                throw ValidationException::withMessages(['preview' => self::REINTERPRETED_FILE]);
            }

            $newCoverage = $options->coverageStart !== null && ! $lockedBusiness->imports()
                ->where('status', ImportStatus::Committed->value)->whereNotNull('committed_revision')
                ->where('source_system', $options->source)->where('coverage_start', $options->coverageStart)
                ->where('coverage_end', $options->coverageEnd)->exists();
            if ($review['new_sales'] > 0 || $newCoverage) {
                $lockedBusiness->increment('data_revision');
            }

            // Save / refresh reusable tenant-scoped ImportProfile for future uploads of this CSV format
            $savedProfile = $this->saveImportProfile($lockedBusiness, $current, $options, $datasetType);

            $meta['stages'] = [
                ...($meta['stages'] ?? []),
                'uploaded' => true, 'inspected' => true, 'mapped' => true, 'validated' => true, 'committed' => true,
            ];

            // Compute actual recorded bounds & reporting frequency deterministically from committed records
            if (SummaryDatasetImporter::isSummaryType($datasetType)) {
                $distinctDates = $lockedBusiness->salesSummaries()
                    ->where('data_import_id', $current->id)
                    ->whereNotNull('period_start')
                    ->select('period_start')->distinct()->orderBy('period_start')
                    ->pluck('period_start')->map(static fn ($d) => (string) $d)->all();
                $recordedEnd = $lockedBusiness->salesSummaries()
                    ->where('data_import_id', $current->id)
                    ->whereNotNull('period_end')
                    ->max('period_end');
                $recordedStart = $distinctDates[0] ?? ($review['date_min'] ?? null);
                $recordedEnd = $recordedEnd !== null ? (string) $recordedEnd : ($review['date_max'] ?? null);
            } else {
                $distinctDates = $lockedBusiness->sales()
                    ->where('data_import_id', $current->id)
                    ->select('business_date')->distinct()->orderBy('business_date')
                    ->pluck('business_date')->map(static fn ($d) => (string) $d)->all();
                $recordedStart = $distinctDates[0] ?? ($review['date_min'] ?? null);
                $recordedEnd = $distinctDates !== [] ? $distinctDates[array_key_last($distinctDates)] : ($review['date_max'] ?? null);
            }
            $recordedPeriods = count($distinctDates);
            $isUndatedProductSummary = $datasetType === DatasetClassifier::TYPE_PRODUCT_SUMMARY && $recordedPeriods === 0;
            $frequency = $isUndatedProductSummary
                ? 'undated'
                : DataCoverageIntelligence::detectFrequency($distinctDates, $datasetType, (int) ($review['rows'] ?? 0));
            $hasExplicitCoverage = ! $isUndatedProductSummary && $options->coverageStart !== null && $options->coverageEnd !== null;

            $current->update([
                'status' => ImportStatus::Committed,
                'processing_stage' => ($hasExplicitCoverage || $isUndatedProductSummary) ? 'committed' : 'awaiting_coverage_confirmation',
                'completeness_status' => match (true) {
                    $isUndatedProductSummary => DataCoverageIntelligence::COMPLETENESS_UNDATED,
                    $hasExplicitCoverage => DataCoverageIntelligence::COMPLETENESS_COMPLETE,
                    default => DataCoverageIntelligence::COMPLETENESS_UNCONFIRMED,
                },
                'reporting_frequency' => $frequency,
                'recorded_start' => $isUndatedProductSummary ? null : $recordedStart,
                'recorded_end' => $isUndatedProductSummary ? null : $recordedEnd,
                'recorded_periods' => $recordedPeriods,
                'coverage_start' => $isUndatedProductSummary ? null : $options->coverageStart,
                'coverage_end' => $isUndatedProductSummary ? null : $options->coverageEnd,
                'coverage_confirmed_at' => $hasExplicitCoverage ? now() : null,
                'coverage_confirmed_by' => $hasExplicitCoverage ? $user->id : null,
                'coverage_confirmation_method' => $hasExplicitCoverage ? 'manual_preview' : null,
                'import_profile_id' => $savedProfile->id,
                'ingestion_metadata' => $meta,
                'committed_at' => now(),
                'committed_revision' => $review['new_sales'] > 0 || $newCoverage ? $lockedBusiness->data_revision : null,
                'preview_token' => null,
            ]);
            // Remember detected reporting frequency on the profile without ever auto-confirming completeness
            $profileFmt = $savedProfile->format_options ?? [];
            $profileFmt['reporting_frequency'] = $frequency;
            $savedProfile->update(['format_options' => $profileFmt]);
            $current->qualityReport()->updateOrCreate([], [
                'business_id' => $lockedBusiness->id, 'validation_summary' => $review,
            ]);
            $lockedBusiness->auditLogs()->create([
                'actor_user_id' => $user->id, 'action' => 'sales_import.committed', 'occurred_at' => now(),
                'safe_metadata' => [
                    'import_id' => $current->id,
                    'dataset_type' => $datasetType,
                    'profile_id' => $savedProfile->id,
                    'sale_count' => $review['new_sales'],
                    'revision' => $current->committed_revision,
                    'generated_identifiers' => $review['generated_identifiers'] ?? null,
                ],
            ]);
        }, 3);
    }

    /**
     * Generate a formula-injection-safe downloadable CSV report of rejected rows.
     */
    public function rejectedRowsCsv(Business $business, DataImport $import): string
    {
        Gate::authorize('view', $business);
        $errors = $import->qualityReport?->validation_summary['errors'] ?? [];
        $errorByRow = [];
        foreach ($errors as $err) {
            $rowNum = (int) ($err['row'] ?? 0);
            $errorByRow[$rowNum][] = (string) ($err['message'] ?? 'Validation failed');
        }

        $out = fopen('php://temp', 'r+');
        if ($out === false) {
            return "row,reason\r\n";
        }
        $headers = array_merge(['source_row', 'rejection_reason'], array_map(ValueNormalizer::safeCsvCell(...), $import->headers));
        fputcsv($out, $headers);

        if ($errorByRow !== []) {
            $csv = $this->read($import);
            foreach ($csv->rows() as $row => $cells) {
                if (! isset($errorByRow[$row])) {
                    continue;
                }
                $reason = implode('; ', $errorByRow[$row]);
                $safeCells = $cells === null
                    ? ['[malformed CSV record]']
                    : array_map(ValueNormalizer::safeCsvCell(...), $cells);
                fputcsv($out, array_merge([(string) $row, ValueNormalizer::safeCsvCell($reason)], $safeCells));
            }
        }

        rewind($out);
        $contents = stream_get_contents($out) ?: '';
        fclose($out);

        return $contents;
    }

    private function saveImportProfile(Business $business, DataImport $import, ImportOptions $options, string $datasetType): ImportProfile
    {
        $fingerprint = ImportProfile::fingerprint($import->headers);
        $existing = $business->importProfiles()->where('header_fingerprint', $fingerprint)->first();
        if ($existing instanceof ImportProfile) {
            $changed = $existing->column_mapping !== $options->columns
                || $existing->source_system !== $options->source
                || $existing->dataset_type !== $datasetType;
            $existing->update([
                'source_system' => $options->source,
                'dataset_type' => $datasetType,
                'column_mapping' => $options->columns,
                'format_options' => $import->format_options,
                'discount_mode' => $options->discountMode,
                'revision' => $changed ? $existing->revision + 1 : $existing->revision,
                'last_used_at' => now(),
            ]);

            return $existing;
        }

        return $business->importProfiles()->create([
            'name' => mb_substr($options->source.' · '.($import->original_name ?: 'CSV'), 0, 120),
            'source_system' => $options->source,
            'header_fingerprint' => $fingerprint,
            'dataset_type' => $datasetType,
            'headers' => $import->headers,
            'column_mapping' => $options->columns,
            'format_options' => $import->format_options,
            'discount_mode' => $options->discountMode,
            'revision' => 1,
            'last_used_at' => now(),
        ]);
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

    private function reinterpretsCommittedFile(Business $business, DataImport $import, ImportOptions $options, int $newSales): bool
    {
        return $newSales > 0
            && $business->imports()->where('status', ImportStatus::Committed->value)
                ->where('source_system', $options->source)->where('file_hash', $import->file_hash)->exists();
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

<?php

namespace App\Services\DataImport;

use App\Enums\ImportStatus;
use App\Models\AiWorkflow;
use App\Models\AuditLog;
use App\Models\Business;
use App\Models\Category;
use App\Models\DataImport;
use App\Models\ImportProfile;
use App\Models\User;
use App\Services\Analytics\DataCoverageIntelligence;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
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
        private DatasetClassifier $classifier,
    ) {}

    /** @param array{delimiter?: string, encoding?: string, skip_rows?: int, has_header?: bool, simulated?: bool} $format */
    public function stage(
        Business $business,
        User $user,
        UploadedFile $file,
        array $format = [],
        bool $allowAi = false,
        bool $useSavedProfile = true,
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
        $semantic = $this->mapper->analyze($business, $csv, $profile, $name, $allowAi, $useSavedProfile);
        if ($currencyError = $this->currencyError($business, $csv, $semantic['mapping'])) {
            $semantic['can_auto_import'] = false;
            array_unshift($semantic['clarifications'], ['field' => 'currency', 'question' => $currencyError, 'severity' => 'blocking']);
        }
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
            'simulated' => ($format['simulated'] ?? false) === true,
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

    /** @return array{review: array, replacement_id: int|null} */
    public function repairSummary(Business $business, int $importId, User $owner, bool $apply): array
    {
        $replacement = null;
        try {
            return DB::transaction(function () use ($business, $importId, $owner, $apply, &$replacement) {
                $locked = Business::query()->lockForUpdate()->findOrFail($business->id);
                Gate::forUser($owner)->authorize('update', $locked);
                $original = $locked->imports()->findOrFail($importId);
                if ($original->status !== ImportStatus::Committed || $original->superseded_revision !== null
                    || $original->dataset_type !== DatasetClassifier::TYPE_MONTHLY_SUMMARY
                    || $original->currency_code !== $locked->currency_code) {
                    throw ValidationException::withMessages(['import' => 'Choose a current committed monthly summary in the business currency.']);
                }
                if ($apply && $locked->workflows()->whereIn('status', AiWorkflow::ACTIVE)->exists()) {
                    throw ValidationException::withMessages(['import' => 'Finish the active analysis before correcting its dataset.']);
                }
                $csv = $this->read($original);
                $profile = $this->inspector->inspect($csv);
                $semantic = $this->mapper->analyze($locked, $csv, $profile, $original->original_name, allowAi: false, useSavedProfile: false);
                $mapping = $semantic['mapping'];
                $type = $semantic['dataset']['type'];
                $legacyGrossAsNet = ($original->column_mapping['revenue'] ?? null) === ($mapping['gross_revenue'] ?? null);
                $missingReportedFields = array_filter(SummaryFinancialFields::MONEY, fn (string $field) => isset($mapping[$field]) && ! isset($original->column_mapping[$field]));
                if ($type !== $original->dataset_type || ! $semantic['can_auto_import']
                    || ! isset($mapping['gross_revenue'], $mapping['revenue'], $mapping['total_cost'], $mapping['returns_refunds'])
                    || (! $legacyGrossAsNet && $missingReportedFields === [])
                    || $this->currencyError($locked, $csv, $mapping) !== null) {
                    throw ValidationException::withMessages(['import' => 'This import does not match a supported summary mapping correction.']);
                }
                $dateFormat = $profile['date_detection']['format'];
                $decimalMark = $profile['decimal_mark'];
                $review = $this->summaries->process($locked, $csv, $type, $original->source_system, $mapping, $profile, $dateFormat, $decimalMark, replacingImport: $original->id);
                if ($review['error_count'] !== 0 || $review['new_sales'] !== $original->salesSummaries()->count() || $review['new_sales'] === 0) {
                    throw ValidationException::withMessages(['import' => 'The corrected file did not reconcile to the original summary row count. No records were changed.']);
                }
                if (! $legacyGrossAsNet && ! BigDecimal::of($original->salesSummaries()->sum('net_revenue'))->toScale(2, RoundingMode::HalfUp)->isEqualTo($review['total_net_revenue'])) {
                    throw ValidationException::withMessages(['import' => 'Adding the missing fields would change previously reconciled net revenue. Review the source mapping before correction.']);
                }
                if (! $apply) {
                    return ['review' => $review, 'replacement_id' => null];
                }

                $disk = Storage::disk('sales_imports');
                $file = new UploadedFile($disk->path($original->private_storage_key), $original->original_name, 'text/csv', null, true);
                $replacement = $this->stage($locked, $owner, $file, [
                    ...($original->format_options ?? []),
                    'simulated' => $original->isSimulated(),
                ], useSavedProfile: false);
                if (! hash_equals($original->file_hash, $replacement->file_hash)) {
                    throw ValidationException::withMessages(['import' => 'The copied file no longer matches the committed export.']);
                }
                $replacement->update(['ingestion_metadata' => [...$replacement->ingestion_metadata, 'supersedes_import_id' => $original->id]]);
                $original->update(['superseded_revision' => $locked->data_revision + 1]);
                $coverageEnd = $original->coverage_end;
                $existingPartialPeriods = $original->salesSummaries()->where('reporting_period_status', 'partial')->distinct()->pluck('period_start');
                $firstPartialPeriod = collect([$review['first_partial_period'], ...$existingPartialPeriods])->filter()->min();
                if ($coverageEnd !== null && $firstPartialPeriod !== null) {
                    $coverageEnd = min($coverageEnd, DataCoverageIntelligence::dayBefore($firstPartialPeriod));
                }
                $coverageStart = $original->coverage_start;
                if ($coverageEnd === null || $coverageStart === null || $coverageEnd < $coverageStart) {
                    $coverageStart = $coverageEnd = null;
                }
                $this->preview($locked, $replacement, new ImportOptions(
                    $original->source_system, $mapping, false, $coverageStart, $coverageEnd,
                    $dateFormat, $decimalMark, smartNormalize: true, datasetType: $type,
                ));
                $replacement->refresh();
                if ($replacement->preview_token === null) {
                    throw ValidationException::withMessages(['import' => 'The corrected preview failed. No records were changed.']);
                }
                $this->commit($locked, $replacement, $owner, $replacement->preview_token);
                if ($existingPartialPeriods->isNotEmpty()) {
                    $replacement->salesSummaries()->whereIn('period_start', $existingPartialPeriods)->update(['reporting_period_status' => 'partial']);
                    $replacement->refresh();
                    $replacement->update(['ingestion_metadata' => [...$replacement->ingestion_metadata, 'first_partial_period' => $firstPartialPeriod]]);
                }
                AuditLog::query()->create([
                    'actor_user_id' => $owner->id, 'action' => 'sales_summary.mapping_corrected', 'occurred_at' => now(),
                    'safe_metadata' => ['business_id' => $locked->id, 'original_import_id' => $original->id, 'replacement_import_id' => $replacement->id],
                ]);

                return ['review' => $review, 'replacement_id' => $replacement->id];
            });
        } catch (Throwable $error) {
            if ($replacement !== null) {
                rescue(fn () => Storage::disk('sales_imports')->delete($replacement->private_storage_key));
            }
            throw $error;
        }
    }

    /**
     * Smart Auto Import: stage -> Mira inspect & map -> preview -> commit automatically
     * ONLY when structure, mappings, and dates are unambiguous and validation passes with zero errors.
     *
     * @param  array{delimiter?: string, encoding?: string, skip_rows?: int, has_header?: bool, simulated?: bool}  $format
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

        $this->preview($business, $import, $this->automaticOptions($semantic, $profile));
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

    public function refreshDocumentPreview(Business $business, int $importId, User $owner): DataImport
    {
        return DB::transaction(function () use ($business, $importId, $owner) {
            $locked = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::forUser($owner)->authorize('update', $locked);
            $import = $locked->imports()->lockForUpdate()->findOrFail($importId);
            if ($import->status === ImportStatus::Committed) {
                throw ValidationException::withMessages(['preview' => 'Only an uncommitted upload can have its preview refreshed.']);
            }
            $csv = $this->read($import);
            $profile = $this->inspector->inspect($csv);
            $semantic = $this->mapper->analyze($locked, $csv, $profile, $import->original_name, allowAi: false, useSavedProfile: false);
            if ($semantic['dataset']['type'] !== DatasetClassifier::TYPE_DETAILED || ! $semantic['can_auto_import']) {
                throw ValidationException::withMessages(['preview' => 'This upload needs manual review before a detailed document preview can be refreshed.']);
            }
            $import->update(['ingestion_metadata' => [
                ...($import->ingestion_metadata ?? []), 'profile' => $profile, 'semantic' => $semantic,
            ]]);
            $this->preview($locked, $import, $this->automaticOptions($semantic, $profile, $import));

            return $import->refresh();
        }, 3);
    }

    /**
     * Add scoped customer references to existing invoice documents using their recorded source rows.
     * The private source, financial columns, and published evidence are retained.
     */
    public function backfillCustomerIdentity(Business $business, int $importId, User $owner): int
    {
        return DB::transaction(function () use ($business, $importId, $owner) {
            $locked = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::forUser($owner)->authorize('update', $locked);
            $import = $locked->imports()->lockForUpdate()->findOrFail($importId);
            $mapping = $import->column_mapping ?? [];
            if ($import->status !== ImportStatus::Committed || $import->dataset_type !== DatasetClassifier::TYPE_DETAILED
                || $import->superseded_revision !== null || ! isset($mapping['sale_id'], $mapping['sale_date'])) {
                throw ValidationException::withMessages(['customer' => 'Choose a current committed detailed import with original invoice IDs and dates.']);
            }
            if ($locked->workflows()->whereIn('status', AiWorkflow::ACTIVE)->exists()) {
                throw ValidationException::withMessages(['customer' => 'Wait for the active analysis before enriching the source.']);
            }
            if (array_key_exists('customer_id', $mapping)) {
                if ($mapping['customer_id'] === null) {
                    throw ValidationException::withMessages(['customer' => 'This import explicitly omitted customer identifiers.']);
                }

                return 0;
            }
            $csv = $this->read($import);
            $columns = [];
            foreach ($csv->headers as $index => $header) {
                if (($field = CustomerFields::column($header)) !== null) {
                    $columns[$field][] = $index;
                }
            }
            if (count($columns['customer_id'] ?? []) !== 1 || count($columns['customer_segment'] ?? []) > 1) {
                throw ValidationException::withMessages(['customer' => 'A single unambiguous customer identifier column is required.']);
            }
            $sourceRows = DB::table('transaction_items as item')
                ->join('transactions as document', 'document.id', '=', 'item.transaction_id')
                ->where('document.business_id', $locked->id)->where('document.data_import_id', $import->id)
                ->select(['item.source_row_number', 'document.id', 'document.external_id', 'document.business_date'])->get()
                ->keyBy('source_row_number');
            $updates = [];
            $format = $import->format_options['date_format'] ?? 'Y-m-d';
            foreach ($csv->rows() as $row => $cells) {
                $document = $sourceRows[$row] ?? null;
                if ($document === null) {
                    continue;
                }
                if ($cells === null || strtoupper(trim($cells[$mapping['sale_id']] ?? '')) !== $document->external_id
                    || ValueNormalizer::parseDate($cells[$mapping['sale_date']] ?? '', $format, true) !== $document->business_date) {
                    throw ValidationException::withMessages(['customer' => 'The mapped source row no longer matches its stored document. No updates were made.']);
                }
                $sourceRows->forget($row);
                $key = CustomerFields::key($locked->id, $import->source_system, $cells[$columns['customer_id'][0]] ?? '');
                $segment = CustomerFields::segment($cells[$columns['customer_segment'][0] ?? -1] ?? '');
                $current = $updates[$document->id] ?? ['customer_key' => null, 'customer_segment' => null];
                foreach (['customer_key' => $key, 'customer_segment' => $segment] as $field => $value) {
                    if ($current[$field] !== null && $value !== null && $current[$field] !== $value) {
                        throw ValidationException::withMessages(['customer' => 'A stored document contains conflicting customer fields.']);
                    }
                    $current[$field] ??= $value;
                }
                $updates[$document->id] = $current;
            }
            if ($sourceRows->isNotEmpty() || $updates === []) {
                throw ValidationException::withMessages(['customer' => 'Stored documents could not all be matched to the original file.']);
            }
            $revision = $locked->data_revision + 1;
            foreach ($updates as $id => $fields) {
                $locked->sales()->whereKey($id)->update([...$fields, 'customer_revision' => $revision]);
            }
            $import->update(['column_mapping' => [...$mapping, 'customer_id' => $columns['customer_id'][0], 'customer_segment' => $columns['customer_segment'][0] ?? null]]);
            $locked->increment('data_revision');
            $locked->auditLogs()->create(['actor_user_id' => $owner->id, 'action' => 'sales_import.customers_enriched',
                'occurred_at' => now(), 'safe_metadata' => ['import_id' => $import->id, 'documents' => count($updates), 'revision' => $revision]]);

            return count($updates);
        }, 3);
    }

    private function automaticOptions(array $semantic, array $profile, ?DataImport $import = null): ImportOptions
    {
        $mapping = $semantic['mapping'];

        return new ImportOptions(
            source: $import?->source_system ?? $semantic['suggested_source'] ?? 'csv-import',
            columns: $mapping,
            createProducts: $import?->create_products ?? true,
            coverageStart: $import?->coverage_start,
            coverageEnd: $import?->coverage_end,
            dateFormat: (string) ($profile['date_detection']['format'] ?? 'Y-m-d'),
            decimalMark: (string) ($profile['decimal_mark'] ?? '.'),
            smartNormalize: true,
            autoGenerateIds: ($mapping['sale_id'] ?? null) === null || ($mapping['line_id'] ?? null) === null,
            autoGenerateSkus: ($mapping['sku'] ?? null) === null,
            skipSummaryRows: true,
            discountMode: (string) ($semantic['discount_mode'] ?? 'amount'),
            datasetType: (string) $semantic['dataset']['type'],
        );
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
            if ($currencyError = $this->currencyError($lockedBusiness, $csv, $options->columns)) {
                throw ValidationException::withMessages(['mapping' => $currencyError]);
            }
            $meta = $current->ingestion_metadata ?? [];
            $profile = $meta['profile'] ?? $this->inspector->inspect($csv);
            $datasetType = $options->datasetType !== '' ? $options->datasetType : ($current->dataset_type ?: DatasetClassifier::TYPE_DETAILED);

            if (SummaryDatasetImporter::isSummaryType($datasetType)) {
                if ($this->classifier->classify($profile, $options->columns)['type'] === DatasetClassifier::TYPE_DETAILED) {
                    throw ValidationException::withMessages(['dataset_type' => 'These columns represent detailed invoices. Select Detailed sales transactions to preserve the document IDs and exact dates.']);
                }
                $wideYear = isset($current->format_options['wide_year']) ? (int) $current->format_options['wide_year'] : null;
                $review = $this->summaries->process(
                    $lockedBusiness, $csv, $datasetType, $options->source, $options->columns,
                    $profile, $options->dateFormat, $options->decimalMark, $wideYear, null,
                );
            } else {
                $review = $this->review->inspect($lockedBusiness, $csv, $options);
            }
            $this->validateSummaryCoverage($review, $options);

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
            if ($currencyError = $this->currencyError($lockedBusiness, $csv, $options->columns)) {
                throw ValidationException::withMessages(['mapping' => $currencyError]);
            }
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
            $this->validateSummaryCoverage($review, $options);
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
            $meta['first_partial_period'] = $review['first_partial_period'] ?? null;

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
            if (SummaryDatasetImporter::isSummaryType($datasetType) && $recordedPeriods > 0) {
                $grains = $current->salesSummaries()->whereNotNull('period_start')->distinct()->pluck('granularity');
                $frequency = $grains->count() === 1 ? $grains->first() : ($grains->isEmpty() ? $frequency : 'irregular');
            }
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
                'customer_key' => $saleData['customer_key'],
                'customer_segment' => $saleData['customer_segment'],
                ...$saleData['document'],
            ]);

            foreach ($saleData['lines'] as $row => $line) {
                $rows[] = [
                    'business_id' => $lockedBusiness->id, 'transaction_id' => $sale->id,
                    'product_id' => $productIds[$line['sku']], 'external_line_id' => $line['line_id'],
                    'source_row_number' => $row, 'quantity' => $line['quantity'], 'unit_price' => $line['unit_price'],
                    'line_discount' => $line['line_discount'], 'unit_cost' => $line['unit_cost'],
                    'reported_gross' => $line['reported_gross'], 'reported_cogs' => $line['reported_cogs'],
                    'shipping' => $line['shipping'],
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

    public function resolveCustomerIdentifier(DataImport $import, string $key): ?string
    {
        $column = $import->column_mapping['customer_id'] ?? null;
        if ($column === null || $import->source_system === null) {
            return null;
        }
        try {
            $csv = $this->read($import);
        } catch (ValidationException) {
            return null;
        }
        foreach ($csv->rows() as $cells) {
            $identifier = trim($cells[$column] ?? '');
            $candidate = CustomerFields::key($import->business_id, $import->source_system, $identifier);
            if ($candidate !== null && hash_equals($key, $candidate)) {
                return $identifier;
            }
        }

        return null;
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

    private function validateSummaryCoverage(array $review, ImportOptions $options): void
    {
        if ($options->coverageEnd === null || ($review['first_partial_period'] ?? null) === null) {
            return;
        }

        $latestConfirmableDay = DataCoverageIntelligence::dayBefore($review['first_partial_period']);
        if ($options->coverageEnd > $latestConfirmableDay) {
            throw ValidationException::withMessages(['coverage_end' => 'Complete coverage can only be confirmed through '.$latestConfirmableDay.'.']);
        }
    }

    private function currencyError(Business $business, CsvFile $csv, array $mapping): ?string
    {
        $currencies = ValueNormalizer::mappedMoneyCurrencies($csv->headers, $mapping);

        return $currencies === [] || $currencies === [$business->currency_code] ? null
            : 'Mapped amounts use '.implode(', ', $currencies).', but this business uses '.$business->currency_code.'. Select a business with the matching currency or provide an explicitly converted export.';
    }

    private function reinterpretsCommittedFile(Business $business, DataImport $import, ImportOptions $options, int $newSales): bool
    {
        return $newSales > 0
            && $business->imports()->where('status', ImportStatus::Committed->value)
                ->whereNull('superseded_revision')->where('source_system', $options->source)->where('file_hash', $import->file_hash)->exists();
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

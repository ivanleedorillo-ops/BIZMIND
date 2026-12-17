<?php

namespace App\Http\Controllers;

use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\DataImport;
use App\Models\User;
use App\Services\Analytics\DataCoverageIntelligence;
use App\Services\DataImport\CsvFile;
use App\Services\DataImport\DatasetClassifier;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\DataImport\SummaryDatasetImporter;
use App\Services\Workflows\Workflows;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SalesImportController extends Controller
{
    public function __construct(
        private SalesImports $imports,
        private Workflows $workflows,
        private DataCoverageIntelligence $coverage,
    ) {}

    public function index(Business $business): Response
    {
        return Inertia::render('businesses/imports/index', $this->indexData($business));
    }

    public function indexData(Business $business, bool $office = false): array
    {
        Gate::authorize('view', $business);
        $canWrite = Gate::allows('writeSalesData', $business);
        $canRunAnalysis = Gate::allows('runAnalysis', $business);
        $page = $business->imports()->when(! $canWrite, fn ($query) => $query->where('status', ImportStatus::Committed->value))
            ->with('qualityReport')->latest('id')->paginate(15);

        if ($office) {
            $page->appends(['panel' => 'data']);
        }

        return [
            'embedded' => $office,
            'business' => ['name' => $business->name, 'currency' => $business->currency_code, 'url' => route('businesses.show', $business)],
            'uploadUrl' => $canWrite ? route('businesses.imports.store', ['business' => $business, 'office' => $office ? 1 : null]) : null,
            'templateUrl' => $canWrite ? route('businesses.imports.template', $business) : null,
            'sampleUrl' => $canWrite ? route('businesses.imports.sample', $business) : null,
            'canRunAnalysis' => $canRunAnalysis,
            'profileCount' => $business->importProfiles()->count(),
            'maxKilobytes' => CsvFile::maxUploadKilobytes(),
            'imports' => [
                'data' => $page->getCollection()->map(fn (DataImport $import) => [
                    'id' => $import->id,
                    'name' => $import->original_name,
                    'status' => $import->status->value,
                    'simulated' => $import->isSimulated(),
                    'dataset_type' => $import->dataset_type ?? DatasetClassifier::TYPE_DETAILED,
                    'dataset_label' => DatasetClassifier::LABELS[$import->dataset_type ?? DatasetClassifier::TYPE_DETAILED] ?? 'Detailed sales transactions',
                    'quality_score' => $import->ingestion_metadata['quality']['score'] ?? null,
                    'quality_label' => $import->ingestion_metadata['quality']['label'] ?? null,
                    'created' => $import->created_at?->toIso8601String(),
                    'source' => $import->source_system,
                    'revision' => $import->committed_revision,
                    'superseded_revision' => $import->superseded_revision,
                    'new_sales' => $import->qualityReport?->validation_summary['new_sales'] ?? null,
                    'url' => $office ? OfficeLinks::panel($business, 'data', ['import' => $import->id])
                        : route('businesses.imports.show', [$business, $import]),
                ])->all(),
                'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
                'prev_page_url' => $page->previousPageUrl(), 'next_page_url' => $page->nextPageUrl(),
            ],
        ];
    }

    public function template(Business $business): StreamedResponse
    {
        Gate::authorize('writeSalesData', $business);

        return response()->streamDownload(function () {
            echo implode(',', array_keys(ImportOptions::FIELDS))."\r\n";
        }, 'bizmind-sales-template.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function sample(Business $business): StreamedResponse
    {
        Gate::authorize('writeSalesData', $business);
        $sample = file_get_contents(base_path('tests/Fixtures/Sales/synthetic-weekly-forecast.csv'));
        abort_if($sample === false, 503);

        return response()->streamDownload(function () use ($sample, $business) {
            echo str_replace(',SGD,', ','.$business->currency_code.',', $sample);
        }, 'synthetic-weekly-forecast.csv', ['Content-Type' => 'text/csv; charset=UTF-8', 'Cache-Control' => 'no-store, private']);
    }

    public function rejected(Business $business, DataImport $import): StreamedResponse
    {
        Gate::authorize('view', $business);
        if ($import->status !== ImportStatus::Committed) {
            Gate::authorize('writeSalesData', $business);
        }
        $csv = $this->imports->rejectedRowsCsv($business, $import);
        $name = 'rejected-rows-import-'.$import->id.'.csv';

        return response()->streamDownload(static function () use ($csv): void {
            echo $csv;
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8', 'Cache-Control' => 'no-store, private']);
    }

    public function store(Request $request, Business $business): RedirectResponse
    {
        Gate::authorize('writeSalesData', $business);
        $file = $request->file('file');
        $sizeError = CsvFile::sizeError();
        $uploadError = match ($file instanceof UploadedFile ? $file->getError() : null) {
            UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => $sizeError,
            UPLOAD_ERR_PARTIAL => 'The upload stopped before the file finished. Select the CSV and try again.',
            UPLOAD_ERR_NO_TMP_DIR, UPLOAD_ERR_CANT_WRITE => 'The server could not save the CSV to temporary storage. Ask the server administrator to check the upload folder.',
            default => 'The server could not receive the CSV. Select the file and try again.',
        };
        $data = $request->validate([
            'file' => ['required', 'file', 'extensions:csv,tsv,psv,txt', 'max:'.CsvFile::maxUploadKilobytes()],
            'delimiter' => ['nullable', 'in:comma,semicolon,tab,pipe'],
            'encoding' => ['nullable', 'string', Rule::in(CsvFile::ENCODINGS)],
            'skip_rows' => ['nullable', 'integer', 'min:0', 'max:10000'],
            'has_header' => ['nullable', 'boolean'],
            'smart_mode' => ['nullable', 'boolean'],
            'auto_analyze' => ['nullable', 'boolean'],
            'simulated' => ['nullable', 'boolean'],
        ], [
            'file.extensions' => 'Choose a CSV, TSV, PSV, or delimited text export.',
            'file.uploaded' => $uploadError,
            'file.max' => $sizeError,
        ]);
        $user = $request->user();
        abort_unless($file instanceof UploadedFile && $user instanceof User, 422);

        $separators = ['comma' => ',', 'semicolon' => ';', 'tab' => "\t", 'pipe' => '|'];
        $format = array_filter([
            'delimiter' => $separators[$data['delimiter'] ?? ''] ?? null,
            'encoding' => $data['encoding'] ?? null,
            'skip_rows' => $data['skip_rows'] ?? 0,
            'has_header' => $request->boolean('has_header', true),
            'simulated' => $request->boolean('simulated'),
        ], fn ($value) => $value !== null);

        $smartMode = $request->boolean('smart_mode', false);
        $autoAnalyze = $request->boolean('auto_analyze', false);
        $office = $request->boolean('office');

        if ($smartMode) {
            $result = $this->imports->smartImport($business, $user, $file, $format, allowAi: true);
            $import = $result['import'];

            if ($result['auto_committed']) {
                if ($autoAnalyze && Gate::allows('runAnalysis', $business)) {
                    try {
                        $workflow = $this->workflows->start(
                            $business,
                            $user,
                            source: $import->source_system,
                            inputImportId: $import->id,
                        );
                        Inertia::flash('toast', [
                            'type' => 'success',
                            'message' => 'Mira organized and imported '.$import->original_name.' and started AI workforce analysis.',
                        ]);

                        return $office
                            ? redirect(route('businesses.headquarters', ['business' => $business, 'run' => $workflow->id]))
                            : to_route('businesses.workflows.show', [$business, $workflow]);
                    } catch (ValidationException) {
                        // Fall back cleanly to showing the committed import summary if another run is active
                    }
                }
                Inertia::flash('toast', [
                    'type' => 'success',
                    'message' => 'Mira automatically organized and imported '.$import->original_name.'.',
                ]);
            } elseif ($result['reason'] !== null) {
                Inertia::flash('toast', [
                    'type' => 'info',
                    'message' => $result['reason'],
                ]);
            }
        } else {
            $import = $this->imports->stage($business, $user, $file, $format, allowAi: false);
        }

        return $office
            ? redirect(OfficeLinks::panel($business, 'data', ['import' => $import->id]))
            : to_route('businesses.imports.show', [$business, $import]);
    }

    public function show(Business $business, DataImport $import): Response
    {
        return Inertia::render('businesses/imports/show', $this->showData($business, $import));
    }

    public function showData(Business $business, DataImport $import, bool $office = false): array
    {
        Gate::authorize('view', $business);
        $canWrite = Gate::allows('writeSalesData', $business);
        if ($import->status !== ImportStatus::Committed) {
            abort_unless($canWrite, 404);
        }
        $canConfirmCoverage = Gate::allows('update', $business);
        $canEdit = $canWrite && $import->status !== ImportStatus::Committed;

        $meta = $import->ingestion_metadata ?? [];
        $semantic = $meta['semantic'] ?? null;
        $proposedMapping = is_array($semantic['mapping'] ?? null)
            ? $semantic['mapping']
            : ImportOptions::suggestMapping($import->headers);
        $format = $import->format_options ?? [];
        $current = $import->preview_revision === $business->data_revision && $import->currency_code === $business->currency_code;

        $effectiveMapping = $import->column_mapping ?? $proposedMapping;
        foreach (array_keys(ImportOptions::EXTENDED_FIELDS) as $fieldKey) {
            if (! array_key_exists($fieldKey, $effectiveMapping)) {
                $effectiveMapping[$fieldKey] = null;
            }
        }

        $datasetType = $import->dataset_type ?: ($semantic['dataset']['type'] ?? DatasetClassifier::TYPE_DETAILED);
        $isSummary = SummaryDatasetImporter::isSummaryType($datasetType);
        $report = $import->qualityReport?->validation_summary;
        $hasErrors = is_array($report) && ($report['error_count'] ?? 0) > 0;

        return [
            'embedded' => $office,
            'business' => ['name' => $business->name, 'currency' => $business->currency_code],
            'importRecord' => [
                'name' => $import->original_name,
                'simulated' => $import->isSimulated(),
                'superseded_revision' => $import->superseded_revision,
                'status' => $import->status->value,
                'dataset_type' => $datasetType,
                'dataset_label' => DatasetClassifier::LABELS[$datasetType] ?? 'Detailed sales transactions',
                'processing_stage' => $import->processing_stage,
                'source' => $import->source_system,
                'headers' => $import->headers,
                'mapping' => $effectiveMapping,
                'create_products' => $import->create_products || $import->status === ImportStatus::Staged,
                'coverage_start' => $import->coverage_start,
                'coverage_end' => $import->coverage_end,
                'completeness_status' => $import->completeness_status ?? DataCoverageIntelligence::COMPLETENESS_UNCONFIRMED,
                'reporting_frequency' => $import->reporting_frequency,
                'recorded_start' => $import->recorded_start,
                'recorded_end' => $import->recorded_end,
                'coverage_end_before_partial' => $import->status === ImportStatus::Committed
                    ? $this->coverage->coverageEndBeforePartial($import)
                    : null,
                'recorded_periods' => $import->recorded_periods,
                'confirmed_zero_dates' => $import->confirmed_zero_dates ?? [],
                'coverage_confirmed_at' => $import->coverage_confirmed_at?->toIso8601String(),
                'coverage_confirmation_method' => $import->coverage_confirmation_method,
                'revision' => $import->committed_revision,
                'format' => [
                    'delimiter' => $format['delimiter'] ?? null,
                    'encoding' => $format['encoding'] ?? null,
                    'date_format' => $format['date_format'] ?? 'Y-m-d',
                    'decimal_mark' => $format['decimal_mark'] ?? '.',
                    'one_line_per_sale' => (bool) ($format['one_line_per_sale'] ?? false),
                    'smart_normalize' => (bool) ($format['smart_normalize'] ?? true),
                    'auto_generate_ids' => (bool) ($format['auto_generate_ids'] ?? (($effectiveMapping['sale_id'] ?? null) === null || ($effectiveMapping['line_id'] ?? null) === null)),
                    'auto_generate_skus' => (bool) ($format['auto_generate_skus'] ?? (($effectiveMapping['sku'] ?? null) === null)),
                    'skip_summary_rows' => (bool) ($format['skip_summary_rows'] ?? true),
                    'discount_mode' => (string) ($format['discount_mode'] ?? 'amount'),
                    'wide_year' => $format['wide_year'] ?? null,
                ],
            ],
            'ingestion' => [
                'profile_matched' => (bool) ($semantic['profile_matched'] ?? false),
                'ai_assisted' => (bool) ($semantic['ai_assisted'] ?? false),
                'ai_provider' => $semantic['ai_provider'] ?? null,
                'ai_note' => $semantic['ai_note'] ?? null,
                'confidence' => $semantic['confidence'] ?? null,
                'dataset' => $semantic['dataset'] ?? null,
                'details' => $semantic['details'] ?? [],
                'transformations' => $semantic['transformations'] ?? [],
                'clarifications' => $semantic['clarifications'] ?? [],
                'quality' => $meta['quality'] ?? null,
                'stages' => $meta['stages'] ?? null,
                'optional_reporting_period' => $meta['optional_reporting_period'] ?? null,
                'profile_summary' => isset($meta['profile']) ? [
                    'row_count' => $meta['profile']['row_count'] ?? 0,
                    'summary_rows' => $meta['profile']['summary_rows'] ?? 0,
                    'malformed_rows' => $meta['profile']['malformed_rows'] ?? 0,
                    'detected_currencies' => $meta['profile']['detected_currencies'] ?? [],
                    'date_evidence' => $meta['profile']['date_detection']['evidence'] ?? null,
                    'date_ambiguous' => (bool) ($meta['profile']['date_detection']['ambiguous'] ?? false),
                ] : null,
            ],
            'fields' => collect(ImportOptions::EXTENDED_FIELDS)->map(fn (string $label, string $field) => [
                'key' => $field, 'label' => $label, 'required' => in_array($field, ImportOptions::REQUIRED, true),
            ])->values()->all(),
            'report' => $report,
            'rejectedUrl' => $hasErrors ? route('businesses.imports.rejected', [$business, $import]) : null,
            'confirmCoverageUrl' => $import->status === ImportStatus::Committed
                && $import->superseded_revision === null
                && $canConfirmCoverage
                && $import->reporting_frequency !== 'undated'
                && $import->completeness_status !== DataCoverageIntelligence::COMPLETENESS_UNDATED
                ? route('businesses.imports.coverage', ['business' => $business, 'import' => $import, 'office' => $office ? 1 : null])
                : null,
            'previewStale' => $import->status === ImportStatus::Ready && ! $current,
            'canConfirmCoverage' => $canConfirmCoverage,
            'previewUrl' => $canEdit ? route('businesses.imports.preview', ['business' => $business, 'import' => $import, 'office' => $office ? 1 : null]) : null,
            'commitUrl' => $canEdit && $current && $import->status === ImportStatus::Ready
                && ($import->coverage_start === null || $canConfirmCoverage) ? route('businesses.imports.commit', ['business' => $business, 'import' => $import, 'office' => $office ? 1 : null]) : null,
            'previewToken' => $canEdit ? $import->preview_token : null,
            'historyUrl' => $office ? OfficeLinks::panel($business, 'data') : route('businesses.imports.index', $business),
            'salesUrl' => $office ? OfficeLinks::panel($business, 'sales', ['source' => $import->source_system, 'revision' => $import->superseded_revision === null ? null : $import->superseded_revision - 1])
                : route('businesses.sales.index', ['business' => $business, 'source' => $import->source_system, 'revision' => $import->superseded_revision === null ? null : $import->superseded_revision - 1]),
            'analyticsUrl' => $office ? OfficeLinks::panel($business, 'analytics', ['source' => $import->source_system]) : route('businesses.analytics.index', ['business' => $business, 'source' => $import->source_system]),
            'analyzeFileUrl' => $import->status === ImportStatus::Committed && $import->superseded_revision === null && Gate::allows('runAnalysis', $business)
                ? route('businesses.workflows.store', ['business' => $business, 'office' => $office ? 1 : null, 'input_import' => $import->id]) : null,
            'analysisUrl' => $office && $import->status === ImportStatus::Committed
                ? OfficeLinks::panel($business, 'runs', ['source' => $import->source_system]) : null,
            'forecastUrl' => $office && $import->reporting_frequency !== 'undated' && $import->status === ImportStatus::Committed
                ? OfficeLinks::panel($business, 'forecast', ['source' => $import->source_system]) : null,
        ];
    }

    public function preview(Request $request, Business $business, DataImport $import): RedirectResponse
    {
        Gate::authorize('writeSalesData', $business);

        $smartNormalize = $request->boolean('smart_normalize', false);
        $autoGenerateIds = $request->boolean('auto_generate_ids', false);
        $autoGenerateSkus = $request->boolean('auto_generate_skus', false);
        $skipSummaryRows = $request->boolean('skip_summary_rows', false);
        $datasetType = (string) $request->input('dataset_type', $import->dataset_type ?: DatasetClassifier::TYPE_DETAILED);
        $isSummary = SummaryDatasetImporter::isSummaryType($datasetType);

        $allowedFieldKeys = array_keys(ImportOptions::EXTENDED_FIELDS);
        $rules = [
            'source_system' => ['required', 'regex:'.ImportOptions::IDENTIFIER],
            'mapping' => ['required', 'array:'.implode(',', $allowedFieldKeys)],
            'create_products' => ['required', 'boolean'],
            'date_format' => ['nullable', Rule::in(ImportOptions::DATE_FORMATS)],
            'decimal_mark' => ['nullable', Rule::in(['.', ','])],
            'one_line_per_sale' => ['nullable', 'boolean'],
            'smart_normalize' => ['nullable', 'boolean'],
            'auto_generate_ids' => ['nullable', 'boolean'],
            'auto_generate_skus' => ['nullable', 'boolean'],
            'skip_summary_rows' => ['nullable', 'boolean'],
            'discount_mode' => ['nullable', Rule::in(['amount', 'percent'])],
            'dataset_type' => ['nullable', Rule::in(array_keys(DatasetClassifier::LABELS))],
            'wide_year' => ['nullable', 'integer', 'min:1990', 'max:2100'],
            'optional_period_start' => ['nullable', 'required_with:optional_period_end', 'date_format:Y-m-d', 'after_or_equal:1000-01-01'],
            'optional_period_end' => ['nullable', 'required_with:optional_period_start', 'date_format:Y-m-d', 'after_or_equal:optional_period_start'],
            'coverage_start' => ['nullable', 'required_with:coverage_end', 'date_format:Y-m-d', 'after_or_equal:1000-01-01'],
            'coverage_end' => ['nullable', 'required_with:coverage_start', 'date_format:Y-m-d', 'after_or_equal:coverage_start'],
        ];
        if ($request->filled('coverage_start') || $request->filled('coverage_end')) {
            $rules['confirm_coverage'] = ['accepted'];
        }

        $hasGrossRevenue = $request->filled('mapping.gross_revenue');
        $hasRevenue = $hasGrossRevenue || $request->filled('mapping.revenue');
        $hasProductName = $request->filled('mapping.product_name');
        $hasSku = $request->filled('mapping.sku');
        $hasPeriod = $request->filled('mapping.period');
        $hasDate = $request->filled('mapping.sale_date');
        $hasUnitPrice = $request->filled('mapping.unit_price');
        $hasQuantity = $request->filled('mapping.quantity');

        foreach ($allowedFieldKeys as $field) {
            $required = false;
            if (! $isSummary && in_array($field, ImportOptions::REQUIRED, true)) {
                $required = match ($field) {
                    'sale_id' => ! $autoGenerateIds,
                    'line_id' => ! $request->boolean('one_line_per_sale') && ! $autoGenerateIds,
                    'sku' => ! ($autoGenerateSkus && $hasProductName),
                    'unit_price' => ! ($smartNormalize && $hasRevenue),
                    default => true,
                };
            } elseif ($datasetType === DatasetClassifier::TYPE_DAILY_SUMMARY) {
                $required = $field === 'sale_date' || ($field === 'revenue' && ! $hasGrossRevenue && ! ($hasQuantity && $hasUnitPrice));
            } elseif ($datasetType === DatasetClassifier::TYPE_MONTHLY_SUMMARY) {
                $required = ($field === 'period' && ! $hasDate) || ($field === 'revenue' && ! $hasGrossRevenue && ! ($hasQuantity && $hasUnitPrice));
            } elseif ($datasetType === DatasetClassifier::TYPE_PRODUCT_SUMMARY) {
                $required = ($field === 'product_name' && ! $hasSku)
                    || ($field === 'revenue' && ! $hasGrossRevenue && ! ($hasQuantity && $hasUnitPrice));
            }
            $rules['mapping.'.$field] = [
                $required ? 'required' : 'nullable',
                'integer',
                Rule::in(array_keys($import->headers)),
            ];
        }

        $data = $request->validate($rules);
        $columns = [];
        foreach ($allowedFieldKeys as $field) {
            $value = $field === 'line_id' && $request->boolean('one_line_per_sale') ? null : ($data['mapping'][$field] ?? null);
            $columns[$field] = $value === null ? null : (int) $value;
        }
        $assigned = array_filter($columns, fn (?int $index) => $index !== null);
        if (count($assigned) !== count(array_unique($assigned))) {
            throw ValidationException::withMessages(['mapping' => 'Assign each CSV column to only one field.']);
        }

        if ($request->filled('wide_year')) {
            $fmt = $import->format_options ?? [];
            $fmt['wide_year'] = (int) $data['wide_year'];
            $import->update(['format_options' => $fmt]);
        }

        $this->imports->preview($business, $import, new ImportOptions(
            strtolower($data['source_system']),
            $columns,
            $request->boolean('create_products'),
            $data['coverage_start'] ?? null,
            $data['coverage_end'] ?? null,
            $data['date_format'] ?? 'Y-m-d',
            $data['decimal_mark'] ?? '.',
            $request->boolean('one_line_per_sale'),
            $smartNormalize,
            $autoGenerateIds,
            $autoGenerateSkus,
            $skipSummaryRows,
            $data['discount_mode'] ?? 'amount',
            $datasetType,
            $data['optional_period_start'] ?? null,
            $data['optional_period_end'] ?? null,
        ));

        return $request->boolean('office')
            ? redirect(OfficeLinks::panel($business, 'data', ['import' => $import->id]))
            : to_route('businesses.imports.show', [$business, $import]);
    }

    public function commit(Request $request, Business $business, DataImport $import): RedirectResponse
    {
        Gate::authorize('writeSalesData', $business);
        $request->validate(['preview_token' => ['required', 'uuid']]);
        $user = $request->user();
        abort_unless($user instanceof User, 401);

        $this->imports->commit($business, $import, $user, $request->string('preview_token')->toString());

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Sales import committed.']);

        return $request->boolean('office')
            ? redirect(OfficeLinks::panel($business, 'data', ['import' => $import->id]))
            : to_route('businesses.imports.show', [$business, $import]);
    }

    public function confirmCoverage(Request $request, Business $business, DataImport $import): RedirectResponse
    {
        Gate::authorize('update', $business);
        $data = $request->validate([
            'decision' => ['required', Rule::in(['complete', 'partial', 'unsure'])],
            'coverage_start' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:1000-01-01'],
            'coverage_end' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:coverage_start'],
            'reporting_frequency' => ['nullable', Rule::in(DataCoverageIntelligence::FREQUENCIES)],
            'confirmed_zero_dates' => ['nullable', 'array', 'max:366'],
            'confirmed_zero_dates.*' => ['date_format:Y-m-d'],
            'return_to' => ['nullable', Rule::in(['analytics', 'import'])],
        ]);
        $user = $request->user();
        abort_unless($user instanceof User, 401);

        $updated = $this->coverage->confirmCoverage(
            $business,
            $import,
            $user,
            $data['decision'],
            $data['coverage_start'] ?? null,
            $data['coverage_end'] ?? null,
            $data['confirmed_zero_dates'] ?? [],
            $data['reporting_frequency'] ?? null,
        );

        $message = match ($data['decision']) {
            'complete' => 'Reporting coverage confirmed ('.$updated->coverage_start.' to '.$updated->coverage_end.'). Analytics and revenue growth refreshed.',
            'partial' => 'Marked as partial sales coverage. Provisional analytics preserved.',
            default => 'Coverage saved as unconfirmed. You can confirm completeness anytime.',
        };
        Inertia::flash('toast', ['type' => 'success', 'message' => $message]);

        if (($data['return_to'] ?? null) === 'analytics') {
            return $request->boolean('office')
                ? redirect(OfficeLinks::panel($business, 'analytics'))
                : to_route('businesses.analytics.index', $business);
        }

        return $request->boolean('office')
            ? redirect(OfficeLinks::panel($business, 'data', ['import' => $import->id]))
            : to_route('businesses.imports.show', [$business, $import]);
    }
}

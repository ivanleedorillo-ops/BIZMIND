<?php

namespace App\Http\Controllers;

use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\DataImport;
use App\Models\User;
use App\Services\DataImport\CsvFile;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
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
    public function __construct(private SalesImports $imports) {}

    public function index(Business $business): Response
    {
        return Inertia::render('businesses/imports/index', $this->indexData($business));
    }

    public function indexData(Business $business, bool $office = false): array
    {
        Gate::authorize('view', $business);
        $canWrite = Gate::allows('writeSalesData', $business);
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
            'maxKilobytes' => CsvFile::maxUploadKilobytes(),
            'imports' => [
                'data' => $page->getCollection()->map(fn (DataImport $import) => [
                    'id' => $import->id, 'name' => $import->original_name, 'status' => $import->status->value,
                    'created' => $import->created_at?->toIso8601String(), 'source' => $import->source_system,
                    'revision' => $import->committed_revision,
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
        ], [
            'file.extensions' => 'Choose a CSV, TSV, PSV, or delimited text export.',
            'file.uploaded' => $uploadError,
            'file.max' => $sizeError,
        ]);
        $user = $request->user();
        abort_unless($file instanceof UploadedFile && $user instanceof User, 422);

        $separators = ['comma' => ',', 'semicolon' => ';', 'tab' => "\t", 'pipe' => '|'];
        $import = $this->imports->stage($business, $user, $file, array_filter([
            'delimiter' => $separators[$data['delimiter'] ?? ''] ?? null,
            'encoding' => $data['encoding'] ?? null,
            'skip_rows' => $data['skip_rows'] ?? 0,
            'has_header' => $request->boolean('has_header', true),
        ], fn ($value) => $value !== null));

        return $request->boolean('office')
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
        $proposedMapping = ImportOptions::suggestMapping($import->headers);
        $format = $import->format_options ?? [];
        $current = $import->preview_revision === $business->data_revision && $import->currency_code === $business->currency_code;

        return [
            'embedded' => $office,
            'business' => ['name' => $business->name, 'currency' => $business->currency_code],
            'importRecord' => [
                'name' => $import->original_name, 'status' => $import->status->value,
                'source' => $import->source_system, 'headers' => $import->headers,
                'mapping' => $import->column_mapping ?? $proposedMapping, 'create_products' => $import->create_products,
                'coverage_start' => $import->coverage_start, 'coverage_end' => $import->coverage_end,
                'revision' => $import->committed_revision,
                'format' => [
                    'delimiter' => $format['delimiter'] ?? null,
                    'encoding' => $format['encoding'] ?? null,
                    'date_format' => $format['date_format'] ?? 'Y-m-d',
                    'decimal_mark' => $format['decimal_mark'] ?? '.',
                    'one_line_per_sale' => $format['one_line_per_sale'] ?? false,
                ],
            ],
            'fields' => collect(ImportOptions::FIELDS)->map(fn (string $label, string $field) => [
                'key' => $field, 'label' => $label, 'required' => in_array($field, ImportOptions::REQUIRED, true),
            ])->values()->all(),
            'report' => $import->qualityReport?->validation_summary,
            'previewStale' => $import->status === ImportStatus::Ready && ! $current,
            'canConfirmCoverage' => $canConfirmCoverage,
            'previewUrl' => $canEdit ? route('businesses.imports.preview', ['business' => $business, 'import' => $import, 'office' => $office ? 1 : null]) : null,
            'commitUrl' => $canEdit && $current && $import->status === ImportStatus::Ready
                && ($import->coverage_start === null || $canConfirmCoverage) ? route('businesses.imports.commit', ['business' => $business, 'import' => $import, 'office' => $office ? 1 : null]) : null,
            'previewToken' => $canEdit ? $import->preview_token : null,
            'historyUrl' => $office ? OfficeLinks::panel($business, 'data') : route('businesses.imports.index', $business),
            'salesUrl' => $office ? OfficeLinks::panel($business, 'sales') : route('businesses.sales.index', $business),
            'analyzeFileUrl' => $office && $import->status === ImportStatus::Committed && Gate::allows('runAnalysis', $business)
                ? route('businesses.workflows.store', ['business' => $business, 'office' => 1, 'input_import' => $import->id]) : null,
            'analysisUrl' => $office && $import->status === ImportStatus::Committed
                ? OfficeLinks::panel($business, 'runs', ['source' => $import->source_system]) : null,
            'forecastUrl' => $office && $import->status === ImportStatus::Committed
                ? OfficeLinks::panel($business, 'forecast', ['source' => $import->source_system]) : null,
        ];
    }

    public function preview(Request $request, Business $business, DataImport $import): RedirectResponse
    {
        Gate::authorize('writeSalesData', $business);
        $rules = [
            'source_system' => ['required', 'regex:'.ImportOptions::IDENTIFIER],
            'mapping' => ['required', 'array:'.implode(',', array_keys(ImportOptions::FIELDS))],
            'create_products' => ['required', 'boolean'],
            'date_format' => ['nullable', Rule::in(ImportOptions::DATE_FORMATS)],
            'decimal_mark' => ['nullable', Rule::in(['.', ','])],
            'one_line_per_sale' => ['nullable', 'boolean'],
            'coverage_start' => ['nullable', 'required_with:coverage_end', 'date_format:Y-m-d', 'after_or_equal:1000-01-01'],
            'coverage_end' => ['nullable', 'required_with:coverage_start', 'date_format:Y-m-d', 'after_or_equal:coverage_start'],
        ];
        if ($request->filled('coverage_start') || $request->filled('coverage_end')) {
            $rules['confirm_coverage'] = ['accepted'];
        }
        foreach (ImportOptions::FIELDS as $field => $label) {
            $rules['mapping.'.$field] = [
                in_array($field, ImportOptions::REQUIRED, true)
                    && ($field !== 'line_id' || ! $request->boolean('one_line_per_sale')) ? 'required' : 'nullable',
                'integer', Rule::in(array_keys($import->headers)),
            ];
        }

        $data = $request->validate($rules);
        $columns = [];
        foreach (ImportOptions::FIELDS as $field => $label) {
            $value = $field === 'line_id' && $request->boolean('one_line_per_sale') ? null : ($data['mapping'][$field] ?? null);
            $columns[$field] = $value === null ? null : (int) $value;
        }
        $assigned = array_filter($columns, fn (?int $index) => $index !== null);
        if (count($assigned) !== count(array_unique($assigned))) {
            throw ValidationException::withMessages(['mapping' => 'Assign each CSV column to only one field.']);
        }

        $this->imports->preview($business, $import, new ImportOptions(
            strtolower($data['source_system']), $columns, $request->boolean('create_products'),
            $data['coverage_start'] ?? null, $data['coverage_end'] ?? null,
            $data['date_format'] ?? 'Y-m-d', $data['decimal_mark'] ?? '.', $request->boolean('one_line_per_sale'),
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
}

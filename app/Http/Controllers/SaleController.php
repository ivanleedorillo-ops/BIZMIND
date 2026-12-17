<?php

namespace App\Http\Controllers;

use App\Models\Business;
use App\Models\Category;
use App\Models\Sale;
use App\Models\SaleLine;
use App\Models\SalesSummary;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\Analytics\TransactionAmounts;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SummaryFinancialFields;
use App\Services\DataImport\ValueNormalizer;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SaleController extends Controller
{
    private const SUMMARY_COLUMNS = [
        'period_start' => 'Period start', 'period_end' => 'Period end', 'period_status' => 'Period status',
        'source' => 'Source', 'channel' => 'Sales channel', 'category' => 'Product category', 'product' => 'Product / SKU',
        'reported_orders' => 'Reported orders', 'units' => 'Units sold', 'currency' => 'Currency',
        'gross' => 'Gross revenue', 'discounts' => 'Discounts', 'refunds' => 'Returns and refunds',
        'net' => 'Net revenue', 'cogs' => 'COGS', 'profit' => 'Gross profit', 'row' => 'CSV row',
        'shipping' => 'Shipping and fulfillment', 'marketing' => 'Marketing expenditure', 'contribution_profit' => 'Contribution profit',
        'contribution_pct' => 'Reported contribution margin %', 'reported_gross_pct' => 'Reported gross margin %',
        'reported_average_order' => 'Reported average order value', 'reported_average_unit' => 'Reported average unit price',
        'store' => 'Store or branch', 'region' => 'Region',
        'data_origin' => 'Data origin',
    ];

    public function index(Request $request, Business $business, SalesAnalytics $analytics): Response
    {
        return Inertia::render('businesses/sales/index', $this->indexData($request, $business, $analytics));
    }

    public function indexData(Request $request, Business $business, SalesAnalytics $analytics, bool $office = false): array
    {
        Gate::authorize('view', $business);
        $filters = $this->filters($request, $business);
        $revision = $filters['revision'] ?? null;
        $query = $this->documentQuery($analytics, $business, $filters);
        $documentBase = $analytics->committedSales($business, null, $revision);
        $page = $query->with('dataImport:id,ingestion_metadata')->withCount('lines')->orderByDesc('business_date')->orderByDesc('id')->paginate(20)->withQueryString();
        $summaryBase = $analytics->committedSummaries($business, null, $revision);
        $hasSummaries = (clone $summaryBase)->exists();
        $summaryPage = $hasSummaries ? $this->summaryQuery($analytics, $business, $filters)->paginate(20, ['*'], 'summary_page')->withQueryString() : null;
        $context = $office ? ['panel' => 'sales', ...$request->only('run')] : [];

        return [
            'embedded' => $office,
            'business' => ['name' => $business->name, 'url' => route('businesses.show', $business)],
            'importsUrl' => $office ? OfficeLinks::panel($business, 'data') : route('businesses.imports.index', $business),
            'clearFiltersUrl' => $filters !== [] ? ($office ? OfficeLinks::panel($business, 'sales') : route('businesses.sales.index', $business)) : null,
            'filters' => ['from' => null, 'to' => null, 'source' => null, 'revision' => null, 'channel' => null, 'category' => null, 'kind' => null, ...$filters],
            'recordKinds' => ['summary' => $hasSummaries, 'detailed' => (clone $documentBase)->exists()],
            'filterOptions' => [
                'url' => $office ? route('businesses.headquarters', $business) : route('businesses.sales.index', $business),
                'context' => (object) $context,
                'sources' => $analytics->committedImports($business, null, $revision)->whereNotNull('source_system')->orderBy('source_system')->distinct()->pluck('source_system'),
                'channels' => (clone $documentBase)->whereNotNull('sales_channel')->distinct()->pluck('sales_channel')->concat(
                    $hasSummaries ? (clone $summaryBase)->whereNotNull('sales_channel')->distinct()->pluck('sales_channel') : [],
                )->unique()->sort()->values(),
                'hasCredits' => (clone $documentBase)->where('document_kind', Sale::CREDIT_NOTE)->exists(),
                'categories' => $hasSummaries ? (clone $summaryBase)->whereNotNull('category_label')->orderBy('category_label')->distinct()->pluck('category_label') : [],
            ],
            'summaries' => $summaryPage === null ? null : [
                'data' => $summaryPage->getCollection()->map(fn (SalesSummary $row) => [
                    'id' => $row->id, ...$this->summaryFields($row),
                    'import_url' => $office ? OfficeLinks::panel($business, 'data', ['import' => $row->data_import_id]) : route('businesses.imports.show', [$business, $row->data_import_id]),
                ])->all(),
                'total' => $summaryPage->total(),
                'current_page' => $summaryPage->currentPage(), 'last_page' => $summaryPage->lastPage(),
                'prev_page_url' => $summaryPage->previousPageUrl(), 'next_page_url' => $summaryPage->nextPageUrl(),
                'export_url' => route('businesses.sales.summaries.export', ['business' => $business, ...$filters, 'revision' => $revision ?? $business->data_revision]),
            ],
            'sales' => [
                'data' => $page->getCollection()->map(fn (Sale $sale) => [
                    'id' => $sale->id, 'external_id' => $sale->external_id, 'date' => $sale->business_date,
                    'source' => $sale->source_system, 'line_count' => $sale->lines_count,
                    'simulated' => $sale->dataImport->isSimulated(),
                    'kind' => $sale->document_kind, 'channel' => $sale->sales_channel, 'region' => $sale->region,
                    'url' => $office ? OfficeLinks::panel($business, 'sales', ['sale' => $sale->id, ...$filters]) : route('businesses.sales.show', [$business, $sale]),
                ])->all(),
                'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
                'prev_page_url' => $page->previousPageUrl(), 'next_page_url' => $page->nextPageUrl(),
                'export_url' => route('businesses.sales.documents.export', ['business' => $business, ...$filters, 'revision' => $revision ?? $business->data_revision]),
            ],
        ];
    }

    public function exportDocuments(Request $request, Business $business, SalesAnalytics $analytics): StreamedResponse
    {
        Gate::authorize('view', $business);
        $filters = $this->filters($request, $business);
        $filters['revision'] ??= $business->data_revision;
        $documents = $this->documentQuery($analytics, $business, $filters)
            ->with(['dataImport:id,currency_code,ingestion_metadata', 'lines.product.category']);

        return response()->streamDownload(function () use ($documents) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Document ID', 'Document type', 'Source status', 'Invoice date', 'Fiscal period', 'Original invoice reference', 'Source', 'Channel', 'Region', 'Line ID', 'SKU', 'Category', 'Quantity', 'Unit price', 'Gross sales', 'Signed discount', 'Net sales', 'COGS', 'Gross profit', 'Shipping', 'Currency', 'CSV row', 'Data origin'], escape: '');
            foreach ($documents->lazyById(50) as $document) {
                $currency = $document->dataImport->currency_code;
                $scale = in_array($currency, ['JPY', 'VND'], true) ? 0 : 2;
                foreach ($document->lines as $line) {
                    $amounts = TransactionAmounts::calculate($line, $scale);
                    $labels = array_map(ValueNormalizer::safeCsvCell(...), [
                        $document->external_id, $document->document_kind, $document->document_status ?? '', $document->business_date,
                        $document->fiscal_period ?? '', $document->original_document ?? '', $document->source_system,
                        $document->sales_channel ?? '', $document->region ?? '', $line->external_line_id,
                        $line->product->sku, $line->product->category?->name ?? '',
                    ]);
                    fputcsv($out, [
                        ...$labels, $line->quantity, $line->unit_price, (string) $amounts['gross'], (string) $amounts['discount'],
                        (string) $amounts['net'], $amounts['cost'] === null ? null : (string) $amounts['cost'],
                        $amounts['cost'] === null ? null : (string) $amounts['net']->minus($amounts['cost']),
                        $line->shipping, $currency, $line->source_row_number, $document->dataImport->isSimulated() ? 'Simulated' : 'Unspecified',
                    ], escape: '');
                }
            }
            fclose($out);
        }, 'sales-documents.csv', ['Content-Type' => 'text/csv; charset=UTF-8', 'Cache-Control' => 'no-store, private']);
    }

    /** @return Builder<Sale> */
    private function documentQuery(SalesAnalytics $analytics, Business $business, array $filters): Builder
    {
        return $analytics->committedSales($business, $filters['source'] ?? null, $filters['revision'] ?? null)
            ->when(isset($filters['from'], $filters['to']), fn ($query) => $query->whereBetween('business_date', [$filters['from'], $filters['to']]))
            ->when(isset($filters['channel']), fn ($query) => $query->where('sales_channel', $filters['channel']))
            ->when(isset($filters['kind']), fn ($query) => $query->where('document_kind', $filters['kind']))
            ->when(isset($filters['category']), fn ($query) => $query->whereHas('lines.product.category', fn ($category) => $category->where('name_key', Category::keyFor($filters['category']))));
    }

    public function exportSummaries(Request $request, Business $business, SalesAnalytics $analytics): StreamedResponse
    {
        Gate::authorize('view', $business);
        $filters = $this->filters($request, $business);
        $filters['revision'] ??= $business->data_revision;
        $query = $this->summaryQuery($analytics, $business, $filters);

        return response()->streamDownload(function () use ($query) {
            $out = fopen('php://output', 'w');
            fputcsv($out, array_values(self::SUMMARY_COLUMNS), escape: '');
            foreach ($query->lazy(500) as $row) {
                $fields = $this->summaryFields($row);
                foreach (['source', 'channel', 'category', 'product', 'store', 'region'] as $key) {
                    $fields[$key] = ValueNormalizer::safeCsvCell($fields[$key] ?? '');
                }
                fputcsv($out, array_map(fn (string $key) => $fields[$key], array_keys(self::SUMMARY_COLUMNS)), escape: '');
            }
            fclose($out);
        }, 'sales-summary.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function filters(Request $request, Business $business): array
    {
        $filters = array_filter($request->validate([
            'from' => ['nullable', 'required_with:to', 'date_format:Y-m-d', 'after_or_equal:'.SalesWindow::FIRST_DATE],
            'to' => ['nullable', 'required_with:from', 'date_format:Y-m-d', 'after_or_equal:from'],
            'source' => ['nullable', 'regex:'.ImportOptions::IDENTIFIER],
            'revision' => ['nullable', 'integer', 'min:0', 'max:'.$business->data_revision],
            'channel' => ['nullable', 'string', 'max:120'],
            'category' => ['nullable', 'string', 'max:120'],
            'kind' => ['nullable', 'in:sale,credit_note'],
        ]), static fn ($value) => $value !== null);
        if (isset($filters['source'])) {
            $filters['source'] = strtolower($filters['source']);
        }
        if (isset($filters['revision'])) {
            $filters['revision'] = (int) $filters['revision'];
        }

        return $filters;
    }

    /** @return Builder<SalesSummary> */
    private function summaryQuery(SalesAnalytics $analytics, Business $business, array $filters): Builder
    {
        return $analytics->committedSummaries($business, $filters['source'] ?? null, $filters['revision'] ?? null)
            ->with('dataImport:id,currency_code,ingestion_metadata')
            ->when(isset($filters['kind']), fn ($query) => $query->whereRaw('1 = 0'))
            ->when(isset($filters['from'], $filters['to']), fn ($query) => $query->where('period_start', '<=', $filters['to'])->where('period_end', '>=', $filters['from']))
            ->when(isset($filters['channel']), fn ($query) => $query->where('sales_channel', $filters['channel']))
            ->when(isset($filters['category']), fn ($query) => $query->whereRaw('LOWER(TRIM(category_label)) = ?', [mb_strtolower(trim($filters['category']))]))
            ->orderByDesc('period_start')->orderByDesc('id');
    }

    private function summaryFields(SalesSummary $row): array
    {
        return [
            'period_start' => $row->period_start, 'period_end' => $row->period_end,
            'period_status' => $row->reporting_period_status,
            'source' => $row->source_system, 'channel' => $row->sales_channel,
            'category' => $row->category_label, 'product' => $row->product_label,
            'reported_orders' => $row->reported_orders, 'units' => $row->units_sold,
            'currency' => $row->currency_code ?? $row->dataImport->currency_code,
            'gross' => $row->gross_revenue, 'discounts' => $row->discount_amount, 'refunds' => $row->returns_refunds,
            'net' => $row->net_revenue, 'cogs' => $row->total_cost, 'profit' => $row->gross_profit,
            'row' => $row->source_row_number,
            'data_origin' => $row->dataImport->isSimulated() ? 'Simulated' : 'Unspecified',
            ...array_replace(array_fill_keys(array_keys(SummaryFinancialFields::LABELS), null), $row->reported_financials ?? []),
        ];
    }

    public function show(Business $business, Sale $sale): Response
    {
        return Inertia::render('businesses/sales/show', $this->showData($business, $sale));
    }

    public function showData(Business $business, Sale $sale, bool $office = false): array
    {
        Gate::authorize('view', $business);
        $page = $sale->lines()->with('product:id,name,sku')->orderBy('source_row_number')->paginate(30)->withQueryString();
        $import = $sale->dataImport;

        return [
            'embedded' => $office,
            'sale' => [
                'external_id' => $sale->external_id, 'date' => $sale->business_date, 'source' => $sale->source_system,
                'currency' => $import->currency_code, 'importName' => $import->original_name,
                'simulated' => $import->isSimulated(),
                'kind' => $sale->document_kind, 'status' => $sale->document_status, 'originalDocument' => $sale->original_document,
                'fiscalPeriod' => $sale->fiscal_period, 'channel' => $sale->sales_channel, 'region' => $sale->region,
                'revision' => $import->committed_revision, 'fingerprint' => $sale->source_fingerprint,
            ],
            'lines' => [
                'data' => $page->getCollection()->map(fn (SaleLine $line) => [
                    'id' => $line->id, 'external_id' => $line->external_line_id,
                    'sku' => $line->product->sku, 'product' => $line->product->name, 'row' => $line->source_row_number,
                    'quantity' => $line->quantity, 'unit_price' => $line->unit_price,
                    'line_discount' => $line->line_discount, 'unit_cost' => $line->unit_cost,
                    'reportedCogs' => $line->reported_cogs, 'shipping' => $line->shipping,
                ])->all(),
                'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
                'prev_page_url' => $page->previousPageUrl(), 'next_page_url' => $page->nextPageUrl(),
            ],
            'importUrl' => $office ? OfficeLinks::panel($business, 'data', ['import' => $import->id]) : route('businesses.imports.show', [$business, $import]),
            'salesUrl' => $office ? OfficeLinks::panel($business, 'sales', request()->only(['from', 'to', 'source', 'revision', 'channel', 'category', 'kind'])) : route('businesses.sales.index', $business),
        ];
    }
}

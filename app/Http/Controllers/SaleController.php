<?php

namespace App\Http\Controllers;

use App\Models\Business;
use App\Models\Sale;
use App\Models\SaleLine;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\ImportOptions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class SaleController extends Controller
{
    public function index(Request $request, Business $business, SalesAnalytics $analytics): Response
    {
        return Inertia::render('businesses/sales/index', $this->indexData($request, $business, $analytics));
    }

    public function indexData(Request $request, Business $business, SalesAnalytics $analytics, bool $office = false): array
    {
        Gate::authorize('view', $business);
        $filters = $request->validate([
            'from' => ['nullable', 'required_with:to', 'date_format:Y-m-d', 'after_or_equal:'.SalesWindow::FIRST_DATE],
            'to' => ['nullable', 'required_with:from', 'date_format:Y-m-d', 'after_or_equal:from'],
            'source' => ['nullable', 'regex:'.ImportOptions::IDENTIFIER],
            'revision' => ['nullable', 'integer', 'min:0', 'max:'.$business->data_revision],
        ]);
        $revision = isset($filters['revision']) ? (int) $filters['revision'] : null;
        $source = isset($filters['source']) ? strtolower($filters['source']) : null;
        $query = $analytics->committedSales($business, $source, $revision);
        if (isset($filters['from'], $filters['to'])) {
            $query->whereBetween('business_date', [$filters['from'], $filters['to']]);
        }
        $page = $query->withCount('lines')->orderByDesc('business_date')->orderByDesc('id')->paginate(20)->withQueryString();

        return [
            'embedded' => $office,
            'business' => ['name' => $business->name, 'url' => route('businesses.show', $business)],
            'importsUrl' => $office ? OfficeLinks::panel($business, 'data') : route('businesses.imports.index', $business),
            'clearFiltersUrl' => $filters !== [] ? ($office ? OfficeLinks::panel($business, 'sales') : route('businesses.sales.index', $business)) : null,
            'filters' => ['from' => $filters['from'] ?? null, 'to' => $filters['to'] ?? null, 'source' => $source, 'revision' => $revision],
            'sales' => [
                'data' => $page->getCollection()->map(fn (Sale $sale) => [
                    'id' => $sale->id, 'external_id' => $sale->external_id, 'date' => $sale->business_date,
                    'source' => $sale->source_system, 'line_count' => $sale->lines_count,
                    'url' => $office ? OfficeLinks::panel($business, 'sales', ['sale' => $sale->id, ...$filters]) : route('businesses.sales.show', [$business, $sale]),
                ])->all(),
                'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
                'prev_page_url' => $page->previousPageUrl(), 'next_page_url' => $page->nextPageUrl(),
            ],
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
                'revision' => $import->committed_revision, 'fingerprint' => $sale->source_fingerprint,
            ],
            'lines' => [
                'data' => $page->getCollection()->map(fn (SaleLine $line) => [
                    'id' => $line->id, 'external_id' => $line->external_line_id,
                    'sku' => $line->product->sku, 'product' => $line->product->name, 'row' => $line->source_row_number,
                    'quantity' => $line->quantity, 'unit_price' => $line->unit_price,
                    'line_discount' => $line->line_discount, 'unit_cost' => $line->unit_cost,
                ])->all(),
                'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
                'prev_page_url' => $page->previousPageUrl(), 'next_page_url' => $page->nextPageUrl(),
            ],
            'importUrl' => $office ? OfficeLinks::panel($business, 'data', ['import' => $import->id]) : route('businesses.imports.show', [$business, $import]),
            'salesUrl' => $office ? OfficeLinks::panel($business, 'sales', request()->only(['from', 'to', 'source', 'revision'])) : route('businesses.sales.index', $business),
        ];
    }
}

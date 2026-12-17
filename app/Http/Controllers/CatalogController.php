<?php

namespace App\Http\Controllers;

use App\Models\Business;
use App\Models\Category;
use App\Models\Product;
use App\Services\Analytics\SalesAnalytics;
use App\Services\DataImport\ImportOptions;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class CatalogController extends Controller
{
    private const NAME = ['required', 'string', 'max:120', 'regex:/\A[^\x00-\x1f\x7f]+\z/u'];

    public function __construct(private SalesAnalytics $analytics) {}

    public function index(Business $business): Response
    {
        return Inertia::render('businesses/catalog', $this->indexData($business));
    }

    public function indexData(Business $business, bool $office = false): array
    {
        Gate::authorize('view', $business);
        $canWrite = Gate::allows('writeSalesData', $business);
        $page = $business->products()->with('category')->withExists('saleLines')->orderBy('sku')->paginate(20);

        $context = $office ? ['office' => 1] : [];
        if ($office) {
            $page->appends(['panel' => 'catalog']);
        }
        $categories = $business->categories()->withExists(['products as has_sales' => fn ($query) => $query->whereHas('saleLines')])->orderBy('name')->get();

        return [
            'embedded' => $office,
            'business' => ['name' => $business->name, 'url' => route('businesses.show', $business)],
            'categories' => $categories->map(fn (Category $category) => [
                'id' => $category->id, 'name' => $category->name,
                'edit_url' => $canWrite && ! $category->has_sales ? route('businesses.categories.update', ['business' => $business, 'category' => $category, ...$context]) : null,
            ])->all(),
            'summaryCategories' => $this->summaryCategories($business, $categories->pluck('name', 'name_key')->all(), $office),
            'products' => [
                'data' => $page->getCollection()->map(fn (Product $product) => [
                    'id' => $product->id, 'name' => $product->name, 'sku' => $product->sku,
                    'category_id' => $product->category_id, 'category' => $product->category?->name,
                    'edit_url' => $canWrite && ! $product->sale_lines_exists ? route('businesses.products.update', ['business' => $business, 'product' => $product, ...$context]) : null,
                ])->all(),
                'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(),
                'prev_page_url' => $page->previousPageUrl(), 'next_page_url' => $page->nextPageUrl(),
            ],
            'productUrl' => $canWrite ? route('businesses.products.store', ['business' => $business, ...$context]) : null,
            'categoryUrl' => $canWrite ? route('businesses.categories.store', ['business' => $business, ...$context]) : null,
        ];
    }

    private function summaryCategories(Business $business, array $catalogNames, bool $office): array
    {
        $groups = [];
        $rows = $this->analytics->committedSummaries($business)->whereNotNull('category_label')
            ->select(['category_label', 'source_system', 'currency_code', 'net_revenue', 'total_cost'])->cursor();
        $scale = in_array($business->currency_code, ['JPY', 'VND'], true) ? 0 : 2;
        foreach ($rows as $row) {
            $key = Category::keyFor($row->category_label);
            $groups[$key] ??= ['name' => $catalogNames[$key] ?? $row->category_label, 'sources' => []];
            $currency = $row->currency_code ?? $business->currency_code;
            $sourceKey = $row->source_system.'|'.$currency;
            $group = &$groups[$key]['sources'][$sourceKey];
            $group ??= ['source' => $row->source_system, 'label' => $row->category_label, 'currency' => $currency, 'rows' => 0, 'net' => BigDecimal::zero(), 'profit' => BigDecimal::zero(), 'complete_cost' => true];
            $net = BigDecimal::of($row->net_revenue)->toScale($scale, RoundingMode::HalfUp);
            $group['net'] = $group['net']->plus($net);
            $group['rows']++;
            if ($row->total_cost === null) {
                $group['complete_cost'] = false;
            } else {
                $group['profit'] = $group['profit']->plus($net->minus(BigDecimal::of($row->total_cost)->toScale($scale, RoundingMode::HalfUp)));
            }
            unset($group);
        }

        usort($groups, fn (array $a, array $b) => strnatcasecmp($a['name'], $b['name']));

        return array_map(function (array $category) use ($business, $office) {
            return ['name' => $category['name'], 'sources' => array_values(array_map(function (array $source) use ($business, $office) {
                $filters = ['source' => $source['source'], 'category' => $source['label']];

                return [
                    'source' => $source['source'], 'currency' => $source['currency'], 'rows' => $source['rows'],
                    'net' => (string) $source['net'], 'profit' => $source['complete_cost'] ? (string) $source['profit'] : null,
                    'url' => $office ? OfficeLinks::panel($business, 'sales', $filters) : route('businesses.sales.index', ['business' => $business, ...$filters]),
                ];
            }, $category['sources']))];
        }, $groups);
    }

    public function saveProduct(Request $request, Business $business, ?Product $product = null): RedirectResponse
    {
        Gate::authorize('writeSalesData', $business);
        $data = $request->validate([
            'name' => self::NAME, 'sku' => ['required', 'regex:'.ImportOptions::IDENTIFIER], 'category_id' => ['nullable', 'integer'],
        ]);

        DB::transaction(function () use ($business, $product, $data) {
            $locked = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::authorize('writeSalesData', $locked);
            $current = $product === null ? $locked->products()->make() : $locked->products()->findOrFail($product->id);
            if ($current->exists && $current->saleLines()->exists()) {
                throw ValidationException::withMessages(['name' => 'Products referenced by sales are locked to preserve their history.']);
            }

            $sku = strtoupper($data['sku']);
            if ($locked->products()->where('sku', $sku)->when($current->exists, fn ($query) => $query->whereKeyNot($current->id))->exists()) {
                throw ValidationException::withMessages(['sku' => 'This SKU already exists in this business.']);
            }
            $category = $data['category_id'] ?? null;
            if ($category !== null && ! $locked->categories()->whereKey($category)->exists()) {
                throw ValidationException::withMessages(['category_id' => 'Choose a category in this business.']);
            }

            $current->fill(['name' => $data['name'], 'sku' => $sku, 'category_id' => $category]);
            if ($current->isDirty()) {
                $current->save();
                $locked->increment('data_revision');
            }
        }, 3);

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Product saved.']);

        return $request->boolean('office')
            ? redirect(OfficeLinks::panel($business, 'catalog'))
            : to_route('businesses.catalog', $business);
    }

    public function saveCategory(Request $request, Business $business, ?Category $category = null): RedirectResponse
    {
        Gate::authorize('writeSalesData', $business);
        $data = $request->validate(['name' => self::NAME]);

        DB::transaction(function () use ($business, $category, $data) {
            $locked = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::authorize('writeSalesData', $locked);
            $current = $category === null ? $locked->categories()->make() : $locked->categories()->findOrFail($category->id);
            if ($current->exists && $current->products()->whereHas('saleLines')->exists()) {
                throw ValidationException::withMessages(['name' => 'Categories referenced by sales are locked to preserve their history.']);
            }

            $key = Category::keyFor($data['name']);
            if ($locked->categories()->where('name_key', $key)->when($current->exists, fn ($query) => $query->whereKeyNot($current->id))->exists()) {
                throw ValidationException::withMessages(['name' => 'This category already exists in this business.']);
            }

            $current->fill(['name' => $data['name'], 'name_key' => $key]);
            if ($current->isDirty()) {
                $current->save();
                $locked->increment('data_revision');
            }
        }, 3);

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Category saved.']);

        return $request->boolean('office')
            ? redirect(OfficeLinks::panel($business, 'catalog'))
            : to_route('businesses.catalog', $business);
    }
}

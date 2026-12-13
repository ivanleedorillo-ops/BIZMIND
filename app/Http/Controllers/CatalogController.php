<?php

namespace App\Http\Controllers;

use App\Models\Business;
use App\Models\Category;
use App\Models\Product;
use App\Services\DataImport\ImportOptions;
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

        return [
            'embedded' => $office,
            'business' => ['name' => $business->name, 'url' => route('businesses.show', $business)],
            'categories' => $business->categories()->withExists(['products as has_sales' => fn ($query) => $query->whereHas('saleLines')])->orderBy('name')->get()
                ->map(fn (Category $category) => [
                    'id' => $category->id, 'name' => $category->name,
                    'edit_url' => $canWrite && ! $category->has_sales ? route('businesses.categories.update', ['business' => $business, 'category' => $category, ...$context]) : null,
                ])->all(),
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

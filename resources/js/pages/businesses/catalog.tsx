import { Link, useForm } from '@inertiajs/react';
import { Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import BusinessPagination from '@/components/businesses/business-pagination';
import type { Paginated } from '@/components/businesses/business-pagination';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmptyState } from '@/components/ui/empty-state';
import { money } from '@/lib/sales-display';
import { cn } from '@/lib/utils';

type Category = { id: number; name: string; edit_url: string | null };
type Product = {
    id: number;
    name: string;
    sku: string;
    category_id: number | null;
    category: string | null;
    edit_url: string | null;
};
type Props = {
    embedded?: boolean;
    business: { name: string; url: string };
    categories: Category[];
    summaryCategories: {
        name: string;
        sources: {
            source: string;
            currency: string;
            rows: number;
            net: string;
            profit: string | null;
            url: string;
        }[];
    }[];
    products: Paginated<Product>;
    productUrl: string | null;
    categoryUrl: string | null;
};

function ProductForm({
    url,
    product,
    categories,
    onCancel,
}: {
    url: string;
    product?: Product;
    categories: Category[];
    onCancel: () => void;
}) {
    const form = useForm({
        name: product?.name ?? '',
        sku: product?.sku ?? '',
        category_id: product?.category_id ?? '',
    });

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.submit(product ? 'patch' : 'post', url, { onSuccess: onCancel });
    }

    return (
        <form
            onSubmit={submit}
            className="pixel-panel grid gap-3 p-4 sm:grid-cols-3"
            aria-label={product ? 'Edit product' : 'Add product'}
        >
            <div className="space-y-2">
                <Label htmlFor="catalog-product-name">Product name</Label>
                <Input
                    id="catalog-product-name"
                    required
                    value={form.data.name}
                    maxLength={120}
                    onChange={(event) =>
                        form.setData('name', event.target.value)
                    }
                />
                <InputError message={form.errors.name} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="catalog-sku">SKU</Label>
                <Input
                    id="catalog-sku"
                    required
                    value={form.data.sku}
                    maxLength={64}
                    onChange={(event) =>
                        form.setData('sku', event.target.value)
                    }
                />
                <InputError message={form.errors.sku} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="catalog-category">Category</Label>
                <select
                    id="catalog-category"
                    value={form.data.category_id}
                    className="pixel-select"
                    onChange={(event) =>
                        form.setData(
                            'category_id',
                            event.target.value === ''
                                ? ''
                                : Number(event.target.value),
                        )
                    }
                >
                    <option value="">Uncategorized</option>
                    {categories.map((category) => (
                        <option value={category.id} key={category.id}>
                            {category.name}
                        </option>
                    ))}
                </select>
                <InputError message={form.errors.category_id} />
            </div>
            <div className="flex gap-2 sm:col-span-3">
                <Button size="sm" type="submit" disabled={form.processing}>
                    Save product
                </Button>
                <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={onCancel}
                >
                    Cancel
                </Button>
            </div>
        </form>
    );
}

function CategoryForm({
    url,
    category,
    onCancel,
}: {
    url: string;
    category?: Category;
    onCancel: () => void;
}) {
    const form = useForm({ name: category?.name ?? '' });

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.submit(category ? 'patch' : 'post', url, { onSuccess: onCancel });
    }

    return (
        <form
            onSubmit={submit}
            className="space-y-3 rounded-md border bg-muted/25 p-3"
        >
            <div className="space-y-2">
                <Label htmlFor="category-name">Category name</Label>
                <Input
                    id="category-name"
                    required
                    value={form.data.name}
                    maxLength={120}
                    onChange={(event) =>
                        form.setData('name', event.target.value)
                    }
                />
                <InputError message={form.errors.name} />
            </div>
            <div className="flex gap-2">
                <Button size="sm" type="submit" disabled={form.processing}>
                    Save category
                </Button>
                <Button
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={onCancel}
                >
                    Cancel
                </Button>
            </div>
        </form>
    );
}

export default function Catalog({
    business,
    categories,
    summaryCategories,
    products,
    productUrl,
    categoryUrl,
    embedded,
}: Props) {
    const [editingProduct, setEditingProduct] = useState<
        Product | 'new' | null
    >(null);
    const [editingCategory, setEditingCategory] = useState<
        Category | 'new' | null
    >(null);
    const [query, setQuery] = useState('');
    const productFormUrl =
        editingProduct === 'new' ? productUrl : editingProduct?.edit_url;
    const categoryFormUrl =
        editingCategory === 'new' ? categoryUrl : editingCategory?.edit_url;

    const filteredProducts = useMemo(() => {
        const needle = query.trim().toLowerCase();
        if (!needle) return products.data;
        return products.data.filter(
            (product) =>
                product.name.toLowerCase().includes(needle) ||
                product.sku.toLowerCase().includes(needle) ||
                (product.category ?? '').toLowerCase().includes(needle),
        );
    }, [products.data, query]);

    return (
        <DataPage
            embedded={embedded}
            title="Product catalog"
            description="Products and categories used in your business’s sales records."
            back={{ label: business.name, href: business.url }}
        >
            {summaryCategories.length > 0 && (
                <section
                    aria-labelledby="summary-categories-heading"
                    className="space-y-3"
                >
                    <div>
                        <h2
                            id="summary-categories-heading"
                            className="text-lg font-semibold"
                        >
                            Category sales
                        </h2>
                        <p className="text-sm text-muted-foreground">
                            Categories reported by summary files. Totals are
                            shown separately for each sales source.
                        </p>
                    </div>
                    <div className="pixel-panel overflow-x-auto">
                        <table className="w-full text-left text-sm [&_td]:p-3 [&_th]:p-3">
                            <thead className="border-b bg-muted/60">
                                <tr>
                                    {[
                                        'Category',
                                        'Sales source',
                                        'Summary records',
                                        'Net revenue',
                                        'Gross profit',
                                    ].map((label) => (
                                        <th scope="col" key={label}>
                                            {label}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            {summaryCategories.map((category) => (
                                <tbody
                                    key={category.name}
                                    className="border-b last:border-0"
                                >
                                    {category.sources.map((source, index) => (
                                        <tr
                                            key={`${source.source}-${source.currency}`}
                                        >
                                            {index === 0 && (
                                                <th
                                                    scope="rowgroup"
                                                    rowSpan={
                                                        category.sources.length
                                                    }
                                                    className="align-top"
                                                >
                                                    {category.name}
                                                </th>
                                            )}
                                            <td>
                                                <Link
                                                    href={source.url}
                                                    className="underline-offset-4 hover:underline"
                                                >
                                                    {source.source}
                                                </Link>
                                            </td>
                                            <td className="tabular-nums">
                                                {source.rows}
                                            </td>
                                            <td className="whitespace-nowrap tabular-nums">
                                                {money(
                                                    source.net,
                                                    source.currency,
                                                )}
                                            </td>
                                            <td className="whitespace-nowrap tabular-nums">
                                                {money(
                                                    source.profit,
                                                    source.currency,
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            ))}
                        </table>
                    </div>
                </section>
            )}
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(250px,1fr)]">
                <section
                    className="space-y-3"
                    aria-labelledby="products-heading"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <h2
                                id="products-heading"
                                className="text-lg font-semibold"
                            >
                                Products
                            </h2>
                            <span className="rounded-sm border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                                {products.data.length}
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {products.data.length > 5 && (
                                <div className="relative w-52">
                                    <Search
                                        aria-hidden="true"
                                        className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                                    />
                                    <Input
                                        type="search"
                                        aria-label="Filter products"
                                        placeholder="Filter products..."
                                        value={query}
                                        onChange={(event) =>
                                            setQuery(event.target.value)
                                        }
                                        className="h-8 pl-8 text-xs"
                                    />
                                </div>
                            )}
                            {productUrl && (
                                <Button
                                    size="sm"
                                    onClick={() => setEditingProduct('new')}
                                >
                                    <Plus aria-hidden="true" /> New product
                                </Button>
                            )}
                        </div>
                    </div>
                    {productFormUrl && (
                        <ProductForm
                            key={productFormUrl}
                            url={productFormUrl}
                            product={
                                editingProduct && editingProduct !== 'new'
                                    ? editingProduct
                                    : undefined
                            }
                            categories={categories}
                            onCancel={() => setEditingProduct(null)}
                        />
                    )}
                    {products.data.length === 0 ? (
                        <EmptyState
                            variant="no-data"
                            title={
                                summaryCategories.length
                                    ? 'No individual products recorded'
                                    : 'No products yet'
                            }
                            description={
                                summaryCategories.length
                                    ? 'The summary data identifies categories. Add a product when you have a verified name and SKU.'
                                    : 'Add a product or create products from your first import.'
                            }
                            action={
                                productUrl
                                    ? {
                                          label: 'New product',
                                          onClick: () =>
                                              setEditingProduct('new'),
                                      }
                                    : undefined
                            }
                        />
                    ) : filteredProducts.length === 0 ? (
                        <EmptyState
                            variant="no-results"
                            title="No matching products"
                            description={`No products on this page match "{query}".`}
                        />
                    ) : (
                        <div className="pixel-panel overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="border-b bg-muted/60">
                                    <tr>
                                        <th
                                            scope="col"
                                            className="p-3 font-medium"
                                        >
                                            SKU
                                        </th>
                                        <th
                                            scope="col"
                                            className="p-3 font-medium"
                                        >
                                            Name
                                        </th>
                                        <th
                                            scope="col"
                                            className="p-3 font-medium"
                                        >
                                            Category
                                        </th>
                                        {productUrl && (
                                            <th
                                                scope="col"
                                                className="p-3 font-medium"
                                            >
                                                Actions
                                            </th>
                                        )}
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {filteredProducts.map((product) => {
                                        const isEditing =
                                            editingProduct !== null &&
                                            editingProduct !== 'new' &&
                                            editingProduct.id === product.id;
                                        return (
                                            <tr
                                                key={product.id}
                                                className={cn(
                                                    isEditing && 'bg-accent/60',
                                                )}
                                            >
                                                <td className="p-3 font-mono text-xs">
                                                    {product.sku}
                                                </td>
                                                <td className="p-3 font-medium">
                                                    {product.name}
                                                </td>
                                                <td className="p-3 text-muted-foreground">
                                                    {product.category ??
                                                        'Uncategorized'}
                                                </td>
                                                {productUrl && (
                                                    <td className="p-3">
                                                        {product.edit_url ? (
                                                            <Button
                                                                size="sm"
                                                                variant="ghost"
                                                                aria-label={`Edit ${product.name}`}
                                                                onClick={() =>
                                                                    setEditingProduct(
                                                                        product,
                                                                    )
                                                                }
                                                            >
                                                                Edit
                                                            </Button>
                                                        ) : (
                                                            <span className="text-xs text-muted-foreground">
                                                                In use
                                                            </span>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <BusinessPagination page={products} />
                </section>
                <section
                    className="pixel-panel space-y-3 p-4"
                    aria-labelledby="categories-heading"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <h2
                                id="categories-heading"
                                className="text-lg font-semibold"
                            >
                                Categories
                            </h2>
                            <span className="rounded-sm border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                                {categories.length}
                            </span>
                        </div>
                        {categoryUrl && (
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setEditingCategory('new')}
                            >
                                New category
                            </Button>
                        )}
                    </div>
                    {categoryFormUrl && (
                        <CategoryForm
                            key={categoryFormUrl}
                            url={categoryFormUrl}
                            category={
                                editingCategory && editingCategory !== 'new'
                                    ? editingCategory
                                    : undefined
                            }
                            onCancel={() => setEditingCategory(null)}
                        />
                    )}
                    {categories.length === 0 ? (
                        <EmptyState
                            variant="no-data"
                            title="No categories yet"
                            description="Create a category to organize your products."
                            action={
                                categoryUrl
                                    ? {
                                          label: 'New category',
                                          onClick: () =>
                                              setEditingCategory('new'),
                                      }
                                    : undefined
                            }
                        />
                    ) : (
                        <ul className="divide-y text-sm">
                            {categories.map((category) => (
                                <li
                                    key={category.id}
                                    className="flex items-center justify-between gap-2 py-2"
                                >
                                    <span className="break-words">
                                        {category.name}
                                    </span>
                                    {category.edit_url && (
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            aria-label={`Rename ${category.name}`}
                                            onClick={() =>
                                                setEditingCategory(category)
                                            }
                                        >
                                            Rename
                                        </Button>
                                    )}
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </DataPage>
    );
}

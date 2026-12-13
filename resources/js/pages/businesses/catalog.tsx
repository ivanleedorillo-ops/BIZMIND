import { useForm } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import BusinessPagination from '@/components/businesses/business-pagination';
import type { Paginated } from '@/components/businesses/business-pagination';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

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
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2"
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
        <form onSubmit={submit} className="space-y-3 rounded-lg border p-3">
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
    const productFormUrl =
        editingProduct === 'new' ? productUrl : editingProduct?.edit_url;
    const categoryFormUrl =
        editingCategory === 'new' ? categoryUrl : editingCategory?.edit_url;

    return (
        <DataPage
            embedded={embedded}
            title="Product catalog"
            description="Products and categories used in your business’s sales records."
            back={{ label: business.name, href: business.url }}
        >
            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(250px,1fr)]">
                <section
                    className="space-y-3"
                    aria-labelledby="products-heading"
                >
                    <div className="flex items-center justify-between gap-3">
                        <h2
                            id="products-heading"
                            className="text-lg font-semibold"
                        >
                            Products
                        </h2>
                        {productUrl && (
                            <Button
                                size="sm"
                                onClick={() => setEditingProduct('new')}
                            >
                                New product
                            </Button>
                        )}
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
                        <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
                            Add a product or create products from your first
                            import.
                        </p>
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
                                    {products.data.map((product) => (
                                        <tr key={product.id}>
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
                                    ))}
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
                        <h2
                            id="categories-heading"
                            className="text-lg font-semibold"
                        >
                            Categories
                        </h2>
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
                        <p className="text-sm text-muted-foreground">
                            No categories yet.
                        </p>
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

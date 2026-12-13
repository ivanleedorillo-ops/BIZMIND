import { Link, useForm } from '@inertiajs/react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import BusinessPagination from '@/components/businesses/business-pagination';
import type { Paginated } from '@/components/businesses/business-pagination';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { salesFileAccept, salesFileError } from '@/lib/sales-files';

type ImportRow = {
    id: number;
    name: string;
    status: string;
    created: string;
    source: string | null;
    revision: number | null;
    new_sales: number | null;
    url: string;
};
type Props = {
    embedded?: boolean;
    business: { name: string; currency: string; url: string };
    uploadUrl: string | null;
    templateUrl: string | null;
    sampleUrl: string | null;
    maxKilobytes: number;
    imports: Paginated<ImportRow>;
};

export default function Imports({
    business,
    uploadUrl,
    templateUrl,
    sampleUrl,
    maxKilobytes,
    imports,
    embedded,
}: Props) {
    const upload = useForm({
        file: null as File | null,
        delimiter: '',
        encoding: '',
        skip_rows: '0',
        has_header: true,
    });
    const selectClass =
        'h-9 w-full rounded-md border border-input bg-background px-3 text-sm';
    const picker = useRef<HTMLInputElement>(null);
    const [loadingSample, setLoadingSample] = useState(false);
    const [sampleSelected, setSampleSelected] = useState(false);
    const maxMebibytes = (maxKilobytes / 1024).toLocaleString();

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (uploadUrl && upload.data.file && !loadingSample) {
            upload.post(uploadUrl, { forceFormData: true });
        }
    }

    async function useSample() {
        if (!sampleUrl) return;
        setLoadingSample(true);
        upload.clearErrors('file');
        try {
            const response = await fetch(sampleUrl, {
                headers: { Accept: 'text/csv' },
            });
            if (
                !response.ok ||
                !response.headers.get('Content-Type')?.startsWith('text/csv')
            ) {
                throw new Error('Sample CSV unavailable.');
            }
            const file = new File(
                [await response.blob()],
                'synthetic-weekly-forecast.csv',
                { type: 'text/csv' },
            );
            if (picker.current) picker.current.value = '';
            upload.setData({
                file,
                delimiter: '',
                encoding: '',
                skip_rows: '0',
                has_header: true,
            });
            setSampleSelected(true);
        } catch {
            upload.setError(
                'file',
                'The sample CSV could not load. Reload the page and try again.',
            );
        } finally {
            setLoadingSample(false);
        }
    }

    return (
        <DataPage
            embedded={embedded}
            title="CSV imports"
            description={`Upload ${business.currency} sales data and review each file before committing.`}
            back={{ href: business.url, label: business.name }}
            actions={
                templateUrl && (
                    <Button asChild variant="outline">
                        <a href={templateUrl}>
                            <Download aria-hidden="true" /> CSV template
                        </a>
                    </Button>
                )
            }
        >
            {uploadUrl && (
                <form onSubmit={submit} className="pixel-panel space-y-4 p-5">
                    <div>
                        <Label htmlFor="sales-file">Sales CSV</Label>
                        <p
                            id="csv-limits"
                            className="mt-1 text-sm text-muted-foreground"
                        >
                            CSV, TSV, PSV, or delimited text. Up to{' '}
                            {maxMebibytes} MiB per upload.
                        </p>
                        <details className="mt-2 text-sm text-muted-foreground">
                            <summary className="w-fit cursor-pointer font-medium text-foreground">
                                What should my CSV include?
                            </summary>
                            <p className="mt-2">
                                Include a sale ID, line ID, sale date, product
                                SKU, quantity and unit price. Choose the date
                                format and decimal mark during mapping. Include
                                product names if you want to add new SKUs during
                                import. Use {business.currency} for prices.
                            </p>
                        </details>
                    </div>
                    <details className="rounded border bg-muted/40 p-3 text-sm">
                        <summary className="w-fit cursor-pointer font-semibold">
                            File format
                        </summary>
                        <p className="mt-2 text-muted-foreground">
                            Override detection for headerless files, older
                            exports, or files with notes above the column names.
                        </p>
                        <div className="mt-3 grid gap-3 sm:grid-cols-3">
                            <label className="space-y-1">
                                Separator
                                <select
                                    className={selectClass}
                                    value={upload.data.delimiter}
                                    onChange={(event) =>
                                        upload.setData(
                                            'delimiter',
                                            event.target.value,
                                        )
                                    }
                                >
                                    <option value="">
                                        Detect automatically
                                    </option>
                                    <option value="comma">Comma</option>
                                    <option value="semicolon">Semicolon</option>
                                    <option value="tab">Tab</option>
                                    <option value="pipe">Pipe</option>
                                </select>
                            </label>
                            <label className="space-y-1">
                                Text encoding
                                <select
                                    className={selectClass}
                                    value={upload.data.encoding}
                                    onChange={(event) =>
                                        upload.setData(
                                            'encoding',
                                            event.target.value,
                                        )
                                    }
                                >
                                    <option value="">
                                        Detect UTF-8 or UTF-16 BOM
                                    </option>
                                    <option value="UTF-8">UTF-8</option>
                                    <option value="UTF-16LE">UTF-16 LE</option>
                                    <option value="UTF-16BE">UTF-16 BE</option>
                                    <option value="Windows-1252">
                                        Windows-1252
                                    </option>
                                </select>
                            </label>
                            <label className="space-y-1">
                                Leading records to skip
                                <Input
                                    type="number"
                                    min={0}
                                    max={10000}
                                    required
                                    value={upload.data.skip_rows}
                                    onChange={(event) =>
                                        upload.setData(
                                            'skip_rows',
                                            event.target.value,
                                        )
                                    }
                                />
                            </label>
                            <label className="flex items-center gap-2 sm:col-span-3">
                                <input
                                    type="checkbox"
                                    checked={upload.data.has_header}
                                    onChange={(event) =>
                                        upload.setData(
                                            'has_header',
                                            event.target.checked,
                                        )
                                    }
                                />
                                First row contains column names
                            </label>
                        </div>
                        <InputError
                            message={
                                upload.errors.delimiter ??
                                upload.errors.encoding ??
                                upload.errors.skip_rows ??
                                upload.errors.has_header
                            }
                        />
                    </details>
                    <div className="flex flex-wrap gap-3">
                        <Input
                            ref={picker}
                            id="sales-file"
                            type="file"
                            accept={salesFileAccept}
                            required={!upload.data.file}
                            disabled={loadingSample || upload.processing}
                            aria-invalid={!!upload.errors.file}
                            aria-describedby="csv-limits csv-error"
                            className="w-full max-w-sm"
                            onChange={(event) => {
                                upload.clearErrors('file');
                                setSampleSelected(false);
                                const file = event.target.files?.[0] ?? null;
                                const message = file
                                    ? salesFileError(file, maxKilobytes)
                                    : undefined;
                                if (message) {
                                    event.target.value = '';
                                    upload.setData('file', null);
                                    upload.setError('file', message);
                                    return;
                                }
                                upload.setData('file', file);
                            }}
                        />
                        <Button
                            type="submit"
                            disabled={
                                loadingSample ||
                                upload.processing ||
                                !upload.data.file
                            }
                        >
                            <FileSpreadsheet aria-hidden="true" />{' '}
                            {upload.processing
                                ? upload.progress?.percentage === 100
                                    ? 'Inspecting file'
                                    : 'Uploading ' +
                                      (upload.progress?.percentage ?? 0) +
                                      '%'
                                : 'Upload for preview'}
                        </Button>
                        {sampleUrl && (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={loadingSample || upload.processing}
                                onClick={() => void useSample()}
                            >
                                {loadingSample
                                    ? 'Loading sample…'
                                    : 'Use sample CSV'}
                            </Button>
                        )}
                    </div>
                    {sampleSelected && (
                        <p
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            Synthetic weekly sales selected in{' '}
                            {business.currency}. Choose Upload for preview to
                            continue.
                        </p>
                    )}
                    <div id="csv-error">
                        <InputError message={upload.errors.file} />
                    </div>
                </form>
            )}
            <section className="space-y-3" aria-labelledby="import-history">
                <h2 id="import-history" className="text-lg font-semibold">
                    Import history
                </h2>
                {imports.data.length === 0 ? (
                    <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
                        No imports to display yet.
                    </p>
                ) : (
                    <ul className="pixel-panel divide-y">
                        {imports.data.map((item) => (
                            <li key={item.id}>
                                <Link
                                    href={item.url}
                                    className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/60 focus-visible:outline-2"
                                >
                                    <div className="min-w-0">
                                        <span className="block font-medium break-words">
                                            {item.name}
                                        </span>
                                        <span className="text-sm text-muted-foreground">
                                            {new Date(
                                                item.created,
                                            ).toLocaleString()}
                                            {item.source && ` · ${item.source}`}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3 text-xs">
                                        {item.status === 'committed' && (
                                            <span>
                                                {item.new_sales ?? 0} new sales
                                            </span>
                                        )}
                                        <span className="rounded-md border px-2 py-1 capitalize">
                                            {item.status}
                                        </span>
                                    </div>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
                <BusinessPagination page={imports} />
            </section>
        </DataPage>
    );
}

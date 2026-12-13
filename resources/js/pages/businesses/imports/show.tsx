import { Link, useForm, usePage } from '@inertiajs/react';
import { Check, ClipboardCheck } from 'lucide-react';
import type { FormEvent } from 'react';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Sample = {
    row: number;
    sale_id: string;
    sku: string;
    quantity: string;
    unit_price: string;
    line_discount: string;
    unit_cost: string | null;
};
type Report = {
    rows: number;
    new_sales: number;
    new_lines: number;
    duplicate_sales: number;
    duplicate_lines: number;
    repeated_rows: number;
    error_count: number;
    errors: { row: number; message: string }[];
    sample: Sample[];
};
type Props = {
    embedded?: boolean;
    business: { name: string; currency: string };
    importRecord: {
        name: string;
        status: string;
        source: string | null;
        headers: string[];
        mapping: Record<string, number | null>;
        create_products: boolean;
        coverage_start: string | null;
        coverage_end: string | null;
        revision: number | null;
        format: {
            delimiter: string | null;
            encoding: string | null;
            date_format: string;
            decimal_mark: string;
            one_line_per_sale: boolean;
        };
    };
    fields: { key: string; label: string; required: boolean }[];
    report: Report | null;
    previewStale: boolean;
    canConfirmCoverage: boolean;
    previewUrl: string | null;
    commitUrl: string | null;
    previewToken: string | null;
    historyUrl: string;
    salesUrl: string;
    analysisUrl?: string | null;
    analyzeFileUrl?: string | null;
    forecastUrl?: string | null;
};

const selectClass =
    'h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2';

export default function ImportDetail({
    business,
    importRecord,
    fields,
    report,
    previewStale,
    canConfirmCoverage,
    previewUrl,
    commitUrl,
    previewToken,
    historyUrl,
    salesUrl,
    analysisUrl,
    analyzeFileUrl,
    forecastUrl,
    embedded,
}: Props) {
    const preview = useForm({
        source_system: importRecord.source ?? '',
        mapping: Object.fromEntries(
            Object.entries(importRecord.mapping).map(([field, index]) => [
                field,
                index === null ? '' : String(index),
            ]),
        ),
        create_products: importRecord.create_products,
        date_format: importRecord.format.date_format,
        decimal_mark: importRecord.format.decimal_mark,
        one_line_per_sale: importRecord.format.one_line_per_sale,
        confirm_coverage: importRecord.coverage_start !== null,
        coverage_start: importRecord.coverage_start ?? '',
        coverage_end: importRecord.coverage_end ?? '',
    });
    const commit = useForm({ preview_token: previewToken ?? '' });
    const completed = importRecord.status === 'committed';
    const { errors } = usePage().props;
    const pageError =
        errors.preview ?? errors.file ?? errors.workflow ?? errors.input_import;

    function runPreview(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (previewUrl) {
            preview.post(previewUrl, {
                preserveState: 'errors',
                onSuccess: () =>
                    requestAnimationFrame(() => {
                        const result = document.getElementById('import-review');
                        result?.focus({ preventScroll: true });
                        result?.scrollIntoView({ block: 'start' });
                    }),
            });
        }
    }

    function commitFile(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (commitUrl && !preview.isDirty)
            commit.post(commitUrl, { preserveScroll: true });
    }

    return (
        <DataPage
            embedded={embedded}
            title={importRecord.name}
            description={`${business.name} · ${business.currency} · ${importRecord.status}`}
            back={{ href: historyUrl, label: 'CSV imports' }}
            actions={
                completed && (
                    <div className="flex flex-wrap gap-2">
                        <Button asChild variant="outline">
                            <Link href={salesUrl}>View sales records</Link>
                        </Button>
                        {forecastUrl && (
                            <Button asChild variant="outline">
                                <Link href={forecastUrl}>View forecast</Link>
                            </Button>
                        )}
                        {analyzeFileUrl ? (
                            <Button asChild>
                                <Link
                                    href={analyzeFileUrl}
                                    method="post"
                                    as="button"
                                >
                                    Analyze this file
                                </Link>
                            </Button>
                        ) : (
                            analysisUrl && (
                                <Button asChild>
                                    <Link href={analysisUrl}>
                                        Analyze this source
                                    </Link>
                                </Button>
                            )
                        )}
                    </div>
                )
            }
        >
            <ol
                aria-label="CSV import progress"
                className="grid grid-cols-3 gap-2 text-xs font-medium sm:text-sm"
            >
                {['Map columns', 'Review & commit', 'Imported'].map(
                    (label, index) => {
                        const step = completed
                            ? 2
                            : report && !preview.isDirty
                              ? 1
                              : 0;
                        const current = step === index;
                        return (
                            <li
                                key={label}
                                aria-current={current ? 'step' : undefined}
                                className={
                                    'flex items-center gap-2 border-b-2 px-2 py-2 ' +
                                    (current
                                        ? 'border-primary bg-accent text-accent-foreground'
                                        : 'text-muted-foreground')
                                }
                            >
                                {index < step ? (
                                    <Check
                                        aria-hidden="true"
                                        className="size-3.5 shrink-0"
                                    />
                                ) : (
                                    <span
                                        aria-hidden="true"
                                        className={
                                            'size-1.5 shrink-0 ' +
                                            (current
                                                ? 'bg-primary'
                                                : 'bg-input')
                                        }
                                    />
                                )}
                                {label}
                            </li>
                        );
                    },
                )}
            </ol>
            {pageError && (
                <div
                    role="alert"
                    className="rounded-lg border border-destructive/40 p-3"
                >
                    <InputError
                        message={
                            Array.isArray(pageError) ? pageError[0] : pageError
                        }
                    />
                </div>
            )}
            {completed && (
                <div
                    className="flex items-center gap-2 rounded-xl border bg-card p-4 text-sm"
                    role="status"
                >
                    <Check aria-hidden="true" className="size-4" /> Import
                    committed from {importRecord.source}.
                    {importRecord.revision !== null &&
                        ` Dataset revision ${importRecord.revision}.`}
                </div>
            )}
            {previewUrl && (
                <form
                    onSubmit={runPreview}
                    className="pixel-panel space-y-5 p-4 md:p-5"
                    aria-labelledby="mapping-title"
                >
                    <div>
                        <h2
                            id="mapping-title"
                            className="text-lg font-semibold"
                        >
                            Map CSV columns
                        </h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                            Check the suggested columns and fill in any missing
                            fields.
                            {importRecord.format.encoding &&
                                ' Detected encoding: ' +
                                    importRecord.format.encoding +
                                    '.'}
                        </p>
                    </div>
                    <div className="max-w-xs space-y-2">
                        <Label htmlFor="source-system">Sales source name</Label>
                        <Input
                            id="source-system"
                            required
                            maxLength={64}
                            placeholder="e.g. register-1"
                            value={preview.data.source_system}
                            onChange={(event) =>
                                preview.setData(
                                    'source_system',
                                    event.target.value,
                                )
                            }
                        />
                        <p className="text-xs text-muted-foreground">
                            Use the same name for repeat exports from the same
                            system, such as register-1. Choose a separate name
                            for test data.
                        </p>
                        <InputError message={preview.errors.source_system} />
                    </div>
                    <details
                        className="rounded border bg-muted/40 p-3 text-sm"
                        open={
                            preview.data.one_line_per_sale ||
                            preview.data.date_format !== 'Y-m-d' ||
                            preview.data.decimal_mark !== '.'
                                ? true
                                : undefined
                        }
                    >
                        <summary className="w-fit cursor-pointer font-semibold">
                            Dates, numbers, and line IDs
                        </summary>
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <label className="space-y-1">
                                Sale date format
                                <select
                                    className={selectClass}
                                    value={preview.data.date_format}
                                    onChange={(event) =>
                                        preview.setData(
                                            'date_format',
                                            event.target.value,
                                        )
                                    }
                                >
                                    <option value="Y-m-d">YYYY-MM-DD</option>
                                    <option value="m/d/Y">MM/DD/YYYY</option>
                                    <option value="d/m/Y">DD/MM/YYYY</option>
                                    <option value="d.m.Y">DD.MM.YYYY</option>
                                    <option value="Y/m/d">YYYY/MM/DD</option>
                                </select>
                                <InputError
                                    message={preview.errors.date_format}
                                />
                            </label>
                            <label className="space-y-1">
                                Decimal mark
                                <select
                                    className={selectClass}
                                    value={preview.data.decimal_mark}
                                    onChange={(event) =>
                                        preview.setData(
                                            'decimal_mark',
                                            event.target.value,
                                        )
                                    }
                                >
                                    <option value=".">Dot, e.g. 12.50</option>
                                    <option value=",">Comma, e.g. 12,50</option>
                                </select>
                                <InputError
                                    message={preview.errors.decimal_mark}
                                />
                            </label>
                            <label className="flex items-center gap-2 sm:col-span-2">
                                <input
                                    type="checkbox"
                                    checked={preview.data.one_line_per_sale}
                                    onChange={(event) =>
                                        preview.setData(
                                            'one_line_per_sale',
                                            event.target.checked,
                                        )
                                    }
                                />
                                My export has one row per sale and no line ID
                            </label>
                        </div>
                    </details>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {fields
                            .filter(
                                (field) =>
                                    field.key !== 'line_id' ||
                                    !preview.data.one_line_per_sale,
                            )
                            .map((field) => (
                                <div className="space-y-2" key={field.key}>
                                    <Label htmlFor={`column-${field.key}`}>
                                        {field.label}
                                        {!field.required && (
                                            <span className="text-xs font-normal text-muted-foreground">
                                                Optional
                                            </span>
                                        )}
                                    </Label>
                                    <select
                                        id={`column-${field.key}`}
                                        className={selectClass}
                                        required={field.required}
                                        value={
                                            preview.data.mapping[field.key] ??
                                            ''
                                        }
                                        onChange={(event) =>
                                            preview.setData('mapping', {
                                                ...preview.data.mapping,
                                                [field.key]: event.target.value,
                                            })
                                        }
                                    >
                                        <option value="">
                                            {field.required
                                                ? 'Choose a column'
                                                : 'Unmapped'}
                                        </option>
                                        {importRecord.headers.map(
                                            (header, index) => (
                                                <option
                                                    value={index}
                                                    key={header}
                                                >
                                                    {header}
                                                </option>
                                            ),
                                        )}
                                    </select>
                                    <InputError
                                        message={
                                            preview.errors[
                                                `mapping.${field.key}`
                                            ]
                                        }
                                    />
                                </div>
                            ))}
                    </div>
                    <InputError message={preview.errors.mapping} />
                    <label className="flex items-start gap-2 text-sm">
                        <input
                            type="checkbox"
                            className="mt-1 accent-primary"
                            id="create-products"
                            checked={preview.data.create_products}
                            onChange={(event) =>
                                preview.setData(
                                    'create_products',
                                    event.target.checked,
                                )
                            }
                        />
                        <span>
                            Create missing products and their categories. Map
                            product names to use this option.
                        </span>
                    </label>
                    {canConfirmCoverage && (
                        <fieldset className="space-y-3 border-t pt-4">
                            <legend className="pr-2 text-sm font-medium">
                                Dates covered by this export
                            </legend>
                            <label className="flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    className="accent-primary"
                                    checked={preview.data.confirm_coverage}
                                    onChange={(event) => {
                                        const checked = event.target.checked;
                                        preview.setData({
                                            ...preview.data,
                                            confirm_coverage: checked,
                                            coverage_start: checked
                                                ? preview.data.coverage_start
                                                : '',
                                            coverage_end: checked
                                                ? preview.data.coverage_end
                                                : '',
                                        });
                                    }}
                                />
                                I confirm this export covers every day in the
                                selected range.
                            </label>
                            <p className="text-xs text-muted-foreground">
                                Forecasting needs 16 consecutive confirmed
                                weeks. Only confirm the dates if this file
                                includes all sales within that period, including
                                days with zero sales.
                            </p>
                            {preview.data.confirm_coverage && (
                                <div className="grid max-w-lg gap-3 sm:grid-cols-2">
                                    <div className="space-y-2">
                                        <Label htmlFor="coverage-start">
                                            First covered day
                                        </Label>
                                        <Input
                                            id="coverage-start"
                                            type="date"
                                            required
                                            value={preview.data.coverage_start}
                                            onChange={(event) =>
                                                preview.setData(
                                                    'coverage_start',
                                                    event.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={
                                                preview.errors.coverage_start
                                            }
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="coverage-end">
                                            Last covered day
                                        </Label>
                                        <Input
                                            id="coverage-end"
                                            type="date"
                                            required
                                            value={preview.data.coverage_end}
                                            onChange={(event) =>
                                                preview.setData(
                                                    'coverage_end',
                                                    event.target.value,
                                                )
                                            }
                                        />
                                        <InputError
                                            message={
                                                preview.errors.coverage_end
                                            }
                                        />
                                    </div>
                                </div>
                            )}
                            <InputError
                                message={preview.errors.confirm_coverage}
                            />
                        </fieldset>
                    )}
                    <Button
                        type="submit"
                        disabled={preview.processing || commit.processing}
                    >
                        <ClipboardCheck aria-hidden="true" />
                        {preview.processing
                            ? 'Checking…'
                            : 'Run validation preview'}
                    </Button>
                </form>
            )}
            {report && (
                <section
                    id="import-review"
                    tabIndex={-1}
                    className="pixel-panel scroll-mt-4 space-y-4 p-4 md:p-5"
                    aria-labelledby="report-title"
                >
                    <h2 id="report-title" className="text-lg font-semibold">
                        Data quality report
                    </h2>
                    {previewStale && (
                        <p role="status" className="text-sm text-destructive">
                            Business data changed. Run a new preview to confirm
                            this file.
                        </p>
                    )}
                    {preview.isDirty && previewUrl && (
                        <p
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            Run a fresh preview to use the changed mapping or
                            settings.
                        </p>
                    )}
                    {report.error_count > 0 && (
                        <p role="alert" className="text-sm text-destructive">
                            Fix the issues and upload a corrected file, or
                            adjust the mapping and preview again.
                        </p>
                    )}
                    {commitUrl && (
                        <form
                            onSubmit={commitFile}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-sm border bg-accent p-3 text-accent-foreground"
                        >
                            <div>
                                <p className="text-sm font-semibold">
                                    {preview.isDirty
                                        ? 'Preview your latest changes'
                                        : 'Ready to import'}
                                </p>
                                <p className="mt-0.5 text-sm text-muted-foreground">
                                    {preview.isDirty
                                        ? 'Run validation again before committing.'
                                        : 'Check the totals below, then commit to save this file.'}
                                </p>
                                <InputError
                                    message={commit.errors.preview_token}
                                />
                            </div>
                            <Button
                                type="submit"
                                disabled={
                                    preview.isDirty ||
                                    commit.processing ||
                                    preview.processing
                                }
                            >
                                {commit.processing
                                    ? 'Committing…'
                                    : 'Commit import'}
                            </Button>
                        </form>
                    )}
                    <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                        {[
                            [report.rows, 'CSV rows'],
                            [report.new_sales, 'New sales'],
                            [report.new_lines, 'New sale lines'],
                            [report.duplicate_sales, 'Existing sales skipped'],
                            [report.duplicate_lines, 'Existing lines skipped'],
                            [report.repeated_rows, 'Repeated CSV rows skipped'],
                            [report.error_count, 'Issues'],
                        ].map(([count, label]) => (
                            <div key={label} className="rounded-lg border p-3">
                                <dt className="text-muted-foreground">
                                    {label}
                                </dt>
                                <dd className="text-xl font-semibold tabular-nums">
                                    {count}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    {report.error_count > 0 && (
                        <div>
                            <h3 className="mb-2 font-medium">
                                Validation issues
                            </h3>
                            <ul className="max-h-72 divide-y overflow-y-auto rounded-md border text-sm">
                                {report.errors.map((issue, index) => (
                                    <li
                                        key={`${issue.row}-${index}`}
                                        className="p-3"
                                    >
                                        <span className="font-medium">
                                            Row {issue.row}
                                        </span>{' '}
                                        · {issue.message}
                                    </li>
                                ))}
                            </ul>
                            {report.error_count > report.errors.length && (
                                <p className="mt-2 text-xs text-muted-foreground">
                                    Showing the first {report.errors.length}{' '}
                                    issues.
                                </p>
                            )}
                        </div>
                    )}
                    {report.sample.length > 0 && (
                        <div className="overflow-x-auto rounded-md border">
                            <table className="w-full text-left text-sm">
                                <caption className="px-3 py-2 text-left font-medium">
                                    Sample of new sale lines
                                </caption>
                                <thead className="border-y bg-muted/60">
                                    <tr>
                                        {[
                                            'Row',
                                            'Sale ID',
                                            'SKU',
                                            'Quantity',
                                            'Unit price',
                                            'Discount',
                                            'Unit cost',
                                        ].map((label) => (
                                            <th
                                                key={label}
                                                scope="col"
                                                className="px-3 py-2 font-medium whitespace-nowrap"
                                            >
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {report.sample.map((line) => (
                                        <tr
                                            key={line.row}
                                            className="tabular-nums"
                                        >
                                            <td className="p-3">{line.row}</td>
                                            <td className="p-3">
                                                {line.sale_id}
                                            </td>
                                            <td className="p-3">{line.sku}</td>
                                            <td className="p-3">
                                                {line.quantity}
                                            </td>
                                            <td className="p-3">
                                                {line.unit_price}
                                            </td>
                                            <td className="p-3">
                                                {line.line_discount}
                                            </td>
                                            <td className="p-3">
                                                {line.unit_cost ?? 'Unknown'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}
        </DataPage>
    );
}

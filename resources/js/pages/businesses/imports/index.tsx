import { Link, useForm } from '@inertiajs/react';
import {
    BookmarkCheck,
    ChevronRight,
    Download,
    FileSpreadsheet,
    Sparkles,
    Upload,
    X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import BusinessPagination from '@/components/businesses/business-pagination';
import type { Paginated } from '@/components/businesses/business-pagination';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { markWorkflowStarted } from '@/features/headquarters/workflow-stage';
import { salesFileAccept, salesFileError } from '@/lib/sales-files';
import { cn } from '@/lib/utils';

type ImportRow = {
    id: number;
    name: string;
    simulated?: boolean;
    status: string;
    dataset_type?: string;
    dataset_label?: string;
    quality_score?: number | null;
    quality_label?: string | null;
    created: string;
    source: string | null;
    revision: number | null;
    superseded_revision?: number | null;
    new_sales: number | null;
    url: string;
};
type Props = {
    embedded?: boolean;
    business: { name: string; currency: string; url: string };
    uploadUrl: string | null;
    templateUrl: string | null;
    sampleUrl: string | null;
    canRunAnalysis?: boolean;
    profileCount?: number;
    maxKilobytes: number;
    imports: Paginated<ImportRow>;
};

function formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

export default function Imports({
    business,
    uploadUrl,
    templateUrl,
    sampleUrl,
    canRunAnalysis = false,
    profileCount = 0,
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
        smart_mode: true,
        auto_analyze: canRunAnalysis,
        simulated: false,
    });
    const picker = useRef<HTMLInputElement>(null);
    const [loadingSample, setLoadingSample] = useState(false);
    const [sampleSelected, setSampleSelected] = useState(false);
    const [dragging, setDragging] = useState(false);
    const maxMebibytes = (maxKilobytes / 1024).toLocaleString();

    function applyFile(file: File | null) {
        upload.clearErrors('file');
        setSampleSelected(false);
        if (sampleSelected) upload.setData('simulated', false);
        const message = file ? salesFileError(file, maxKilobytes) : undefined;
        if (message) {
            if (picker.current) picker.current.value = '';
            upload.setData('file', null);
            upload.setError('file', message);
            return;
        }
        upload.setData('file', file);
    }

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (uploadUrl && upload.data.file && !loadingSample) {
            if (upload.data.smart_mode && upload.data.auto_analyze) {
                markWorkflowStarted();
            }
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
                smart_mode: upload.data.smart_mode,
                auto_analyze: upload.data.auto_analyze,
                simulated: true,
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

    function onDrop(event: DragEvent<HTMLDivElement>) {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        setDragging(false);
        const files = event.dataTransfer.files;
        if (!files.length) return;
        if (files.length > 1) {
            upload.setError('file', 'Choose one file at a time.');
            return;
        }
        applyFile(files[0]);
    }

    const activeStageLabel = upload.processing
        ? (upload.progress?.percentage ?? 0) < 100
            ? `Uploading file (${upload.progress?.percentage ?? 0}%)…`
            : upload.data.smart_mode
              ? 'Mira is inspecting, mapping, cleaning & validating your CSV…'
              : 'Inspecting CSV structure…'
        : null;

    return (
        <DataPage
            embedded={embedded}
            title="CSV imports"
            description={`Drop any ${business.currency} business sales CSV — Mira inspects, maps, cleans, and prepares it automatically.`}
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
                    <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                            <Label
                                htmlFor="sales-file"
                                className="flex items-center gap-1.5 text-sm font-semibold"
                            >
                                <Sparkles
                                    aria-hidden="true"
                                    className="size-4 text-primary"
                                />
                                Smart Sales CSV Upload
                            </Label>
                            <p
                                id="csv-limits"
                                className="mt-1 text-sm text-muted-foreground"
                            >
                                Supports Excel, Google Sheets, POS, accounting,
                                e-commerce, and summary exports (CSV, TSV, PSV,
                                TXT up to {maxMebibytes} MiB).
                            </p>
                        </div>
                        {profileCount > 0 && (
                            <span className="inline-flex items-center gap-1.5 rounded-sm border bg-muted/40 px-2.5 py-1 text-xs font-medium text-muted-foreground">
                                <BookmarkCheck
                                    aria-hidden="true"
                                    className="size-3.5 text-emerald-600 dark:text-emerald-400"
                                />
                                {profileCount} saved format{' '}
                                {profileCount === 1 ? 'profile' : 'profiles'}
                            </span>
                        )}
                    </div>

                    <div className="grid gap-2.5 rounded-md border bg-muted/25 p-3 text-sm sm:grid-cols-2">
                        <label className="flex items-start gap-2.5">
                            <input
                                type="checkbox"
                                className="mt-0.5 accent-primary"
                                checked={upload.data.simulated}
                                onChange={(event) =>
                                    upload.setData(
                                        'simulated',
                                        event.target.checked,
                                    )
                                }
                            />
                            <span>
                                <span className="block font-medium text-foreground">
                                    Simulated or sample data
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    Label this export as training or test data
                                    in reports and forecasts.
                                </span>
                            </span>
                        </label>
                        <label className="flex items-start gap-2.5">
                            <input
                                type="checkbox"
                                className="mt-0.5 accent-primary"
                                checked={upload.data.smart_mode}
                                onChange={(event) =>
                                    upload.setData(
                                        'smart_mode',
                                        event.target.checked,
                                    )
                                }
                            />
                            <span>
                                <span className="block font-medium text-foreground">
                                    Smart Auto Import (Recommended)
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    Mira maps columns, cleans dates & currency,
                                    generates missing IDs/SKUs, and imports when
                                    unambiguous.
                                </span>
                            </span>
                        </label>
                        {canRunAnalysis && (
                            <label
                                className={cn(
                                    'flex items-start gap-2.5',
                                    !upload.data.smart_mode && 'opacity-50',
                                )}
                            >
                                <input
                                    type="checkbox"
                                    className="mt-0.5 accent-primary"
                                    disabled={!upload.data.smart_mode}
                                    checked={
                                        upload.data.smart_mode &&
                                        upload.data.auto_analyze
                                    }
                                    onChange={(event) =>
                                        upload.setData(
                                            'auto_analyze',
                                            event.target.checked,
                                        )
                                    }
                                />
                                <span>
                                    <span className="block font-medium text-foreground">
                                        Automatically analyze after import
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                        Send validated sales straight to Jon,
                                        Lina, Amara, and Dev in AI Headquarters.
                                    </span>
                                </span>
                            </label>
                        )}
                    </div>

                    <div
                        onDragOver={(event) => {
                            if (event.dataTransfer.types.includes('Files')) {
                                event.preventDefault();
                                setDragging(true);
                            }
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={onDrop}
                        className={cn(
                            'rounded-md border border-dashed p-4 transition-colors',
                            dragging
                                ? 'border-primary bg-accent/60'
                                : 'border-border bg-muted/25',
                        )}
                    >
                        <div className="flex flex-wrap items-center gap-3">
                            <Upload
                                aria-hidden="true"
                                className="size-5 shrink-0 text-muted-foreground"
                            />
                            <Input
                                ref={picker}
                                id="sales-file"
                                type="file"
                                accept={salesFileAccept}
                                required={!upload.data.file}
                                disabled={loadingSample || upload.processing}
                                aria-invalid={!!upload.errors.file}
                                aria-describedby="csv-limits csv-error"
                                className="w-full max-w-sm bg-background"
                                onChange={(event) => {
                                    applyFile(event.target.files?.[0] ?? null);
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
                                {activeStageLabel ??
                                    (upload.data.smart_mode
                                        ? 'Smart import CSV'
                                        : 'Upload for manual review')}
                            </Button>
                            {sampleUrl && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    disabled={
                                        loadingSample || upload.processing
                                    }
                                    onClick={() => void useSample()}
                                >
                                    {loadingSample
                                        ? 'Loading sample…'
                                        : 'Use sample CSV'}
                                </Button>
                            )}
                        </div>
                        {upload.data.file && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sm border bg-card px-3 py-2 text-xs">
                                <span className="font-medium break-all">
                                    {upload.data.file.name}{' '}
                                    <span className="font-normal text-muted-foreground tabular-nums">
                                        ({formatFileSize(upload.data.file.size)}
                                        )
                                    </span>
                                </span>
                                <button
                                    type="button"
                                    aria-label="Clear selected file"
                                    onClick={() => {
                                        if (picker.current)
                                            picker.current.value = '';
                                        upload.setData('file', null);
                                        setSampleSelected(false);
                                    }}
                                    className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                                >
                                    <X
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                    Clear
                                </button>
                            </div>
                        )}
                    </div>

                    {activeStageLabel && (
                        <div
                            role="status"
                            className="pixel-callout flex items-center gap-2 text-xs font-medium"
                        >
                            <Sparkles
                                aria-hidden="true"
                                className="size-3.5 animate-pulse text-primary"
                            />
                            {activeStageLabel}
                        </div>
                    )}

                    <details className="rounded border bg-muted/40 p-3 text-sm">
                        <summary className="w-fit cursor-pointer font-semibold">
                            Advanced file format overrides
                        </summary>
                        <p className="mt-2 text-xs text-muted-foreground">
                            Optional — Mira automatically detects separators,
                            UTF-8/UTF-16 encodings, introductory title rows,
                            currency symbols, and column names. Override only
                            for unusual exports.
                        </p>
                        <div className="mt-3 grid gap-3 sm:grid-cols-3">
                            <label className="space-y-1">
                                Separator
                                <select
                                    className="pixel-select"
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
                                    className="pixel-select"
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
                                    className="accent-primary"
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

                    {sampleSelected && (
                        <p
                            role="status"
                            className="text-sm text-muted-foreground"
                        >
                            Synthetic weekly sales selected in{' '}
                            {business.currency}. Submit to let Mira import it.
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
                    <EmptyState variant="no-data" />
                ) : (
                    <ul className="pixel-panel divide-y">
                        {imports.data.map((item) => (
                            <li key={item.id}>
                                <Link
                                    href={item.url}
                                    className="flex flex-wrap items-center justify-between gap-3 p-4 transition-colors hover:bg-accent/60 focus-visible:outline-2"
                                >
                                    <div className="min-w-0">
                                        <span className="block font-medium break-words">
                                            {item.name}
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            {new Date(
                                                item.created,
                                            ).toLocaleString()}
                                            {item.source && ` · ${item.source}`}
                                            {item.dataset_label &&
                                                ` · ${item.dataset_label}`}
                                            {item.simulated &&
                                                ' · Simulated data'}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2.5 text-xs">
                                        {item.quality_score !== null &&
                                            item.quality_score !==
                                                undefined && (
                                                <span className="rounded-sm border bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                                                    DQ {item.quality_score}/100
                                                </span>
                                            )}
                                        {item.status === 'committed' && (
                                            <span className="text-muted-foreground tabular-nums">
                                                {item.new_sales ?? 0} imported
                                            </span>
                                        )}
                                        <StatusBadge
                                            label={
                                                item.superseded_revision != null
                                                    ? 'Replaced by correction'
                                                    : item.status
                                            }
                                            status={item.status}
                                            dot
                                        />
                                        <ChevronRight
                                            aria-hidden="true"
                                            className="size-4 text-muted-foreground"
                                        />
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

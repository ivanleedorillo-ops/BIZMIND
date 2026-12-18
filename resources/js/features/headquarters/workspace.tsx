import { Link, router, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Boxes,
    ChartNoAxesCombined,
    ChevronDown,
    ChevronUp,
    ClipboardList,
    FileSpreadsheet,
    ListChecks,
    Maximize2,
    Minimize2,
    ReceiptText,
    TrendingUp,
    Upload,
    X,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import type { ComponentProps, DragEvent, ReactNode } from 'react';
import { ErrorBoundary } from '@/components/error-boundary';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { markWorkflowStarted } from '@/features/headquarters/workflow-stage';
import { salesFileAccept, salesFileError } from '@/lib/sales-files';
import type { WorkflowSummary } from '@/lib/workflow-display';
import { cn } from '@/lib/utils';

const Analytics = lazy(() => import('@/pages/businesses/analytics'));
const Catalog = lazy(() => import('@/pages/businesses/catalog'));
const Forecast = lazy(() => import('@/pages/businesses/forecasts'));
const Imports = lazy(() => import('@/pages/businesses/imports/index'));
const ImportDetail = lazy(() => import('@/pages/businesses/imports/show'));
const Sales = lazy(() => import('@/pages/businesses/sales/index'));
const SaleDetail = lazy(() => import('@/pages/businesses/sales/show'));
const Runs = lazy(() => import('@/pages/businesses/workflows/index'));
const Plan = lazy(() => import('@/pages/businesses/workflows/report'));

export const panels = {
    data: { label: 'Sales data', Icon: FileSpreadsheet },
    runs: { label: 'Analysis runs', Icon: ListChecks },
    analytics: { label: 'Sales overview', Icon: ChartNoAxesCombined },
    forecast: { label: 'Forecast', Icon: TrendingUp },
    plan: { label: 'Strategic plan', Icon: ClipboardList },
    sales: { label: 'Sales records', Icon: ReceiptText },
    catalog: { label: 'Catalog', Icon: Boxes },
};

export type Panel = keyof typeof panels;
type Content =
    | {
          panel: 'data';
          content:
              | ComponentProps<typeof Imports>
              | ComponentProps<typeof ImportDetail>;
      }
    | { panel: 'runs'; content: ComponentProps<typeof Runs> }
    | { panel: 'analytics'; content: ComponentProps<typeof Analytics> }
    | { panel: 'catalog'; content: ComponentProps<typeof Catalog> }
    | { panel: 'forecast'; content: ComponentProps<typeof Forecast> }
    | { panel: 'plan'; content: ComponentProps<typeof Plan> | null }
    | {
          panel: 'sales';
          content:
              | ComponentProps<typeof Sales>
              | ComponentProps<typeof SaleDetail>;
      };

export type MiraImportState = {
    id: number;
    name: string;
    status: string;
    stage: string | null;
    completenessStatus?: string | null;
    datasetLabel: string;
    qualityLabel: string | null;
    needsClarification: boolean;
    needsCoverageConfirmation?: boolean;
    recordedStart?: string | null;
    recordedEnd?: string | null;
    importUrl?: string | null;
};

export type Workspace = Content & {
    links: Record<Panel, string>;
    guide: {
        hasSales: boolean;
        canRun: boolean;
        latestRevision: number;
        draftUrl: string | null;
    };
    miraImport?: MiraImportState | null;
    officeUrl: string;
    uploadUrl: string | null;
    uploadMaxKilobytes: number;
    cancelUrl: string | null;
    latestRunUrl: string | null;
};

export function workspaceHref(href: string): string {
    return href + '#hq-workspace';
}

export function workspaceDocument(
    officeUrl: string,
    panel: 'analytics' | 'forecast' | 'plan',
    record: 'snapshot' | 'forecast' | 'report',
    href: string | null,
    runId: number,
): string | null {
    if (!href) return null;
    const id = new URL(href, officeUrl).pathname.split('/').at(-1);
    return id && /^\d+$/.test(id)
        ? workspaceHref(
              officeUrl +
                  '?' +
                  new URLSearchParams({
                      panel,
                      [record]: id,
                      run: String(runId),
                  }),
          )
        : href;
}

export function useOfficeUpload(
    url: string | null,
    maxKilobytes: number,
    onSuccess?: () => void,
    options?: { smartMode?: boolean; autoAnalyze?: boolean },
) {
    const { errors } = usePage().props;
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [localError, setLocalError] = useState<string>();
    const inFlight = useRef(false);
    const message = localError ?? errors.file;

    function upload(files: FileList | File[] | null) {
        const list = files ? Array.from(files) : [];
        if (!url || !list.length || inFlight.current) return;
        const file = list[0];
        const error =
            list.length > 1
                ? 'Choose one file at a time.'
                : salesFileError(file, maxKilobytes);
        if (error) {
            setLocalError(error);
            return;
        }
        const smartMode = options?.smartMode ?? true;
        const autoAnalyze = options?.autoAnalyze ?? false;
        setProgress(0);
        setLocalError(undefined);
        inFlight.current = true;
        setUploading(true);
        if (smartMode && autoAnalyze) {
            markWorkflowStarted();
        }
        router.post(
            url,
            {
                file,
                delimiter: '',
                encoding: '',
                skip_rows: '0',
                has_header: true,
                smart_mode: smartMode,
                auto_analyze: autoAnalyze,
            },
            {
                forceFormData: true,
                preserveState: true,
                preserveScroll: true,
                onProgress: (event) => setProgress(event?.percentage ?? 0),
                onSuccess: () => {
                    setLocalError(undefined);
                    onSuccess?.();
                },
                onError: (serverErrors) => {
                    const first = Object.values(serverErrors)
                        .flat()
                        .find((item) => typeof item === 'string' && item);
                    setLocalError(
                        first ??
                            'Could not upload the CSV file. Check the file format and try again.',
                    );
                },
                onFinish: () => {
                    inFlight.current = false;
                    setUploading(false);
                },
            },
        );
    }

    return {
        upload,
        uploading,
        progress,
        message,
        clearError: () => setLocalError(undefined),
    };
}

export function OfficeUploadTrigger({
    uploading,
    progress,
    onFiles,
}: {
    uploading: boolean;
    progress: number;
    onFiles: (files: FileList | File[] | null) => void;
}) {
    const inputId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    return (
        <label
            htmlFor={inputId}
            title="Upload a CSV file or drop one directly onto the office floor"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[var(--office-mint)] px-2 py-1 text-xs font-semibold text-[#1e231d] transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--office-mint)] hover:bg-[#bdd0b0]"
        >
            <Upload className="size-3.5" aria-hidden="true" />
            <span>
                {uploading
                    ? progress === 100
                        ? 'Inspecting…'
                        : `Uploading ${progress}%`
                    : 'Choose CSV'}
            </span>
            <input
                ref={inputRef}
                id={inputId}
                type="file"
                className="sr-only"
                accept={salesFileAccept}
                disabled={uploading}
                onChange={(event) => {
                    const selected = Array.from(event.target.files ?? []);
                    if (selected.length > 0) {
                        onFiles(selected);
                    }
                    queueMicrotask(() => {
                        if (inputRef.current) inputRef.current.value = '';
                    });
                }}
            />
        </label>
    );
}

export function OfficeFileDrop({
    uploading,
    message,
    dataUrl,
    onFiles,
    onOpenData,
    children,
}: {
    uploading: boolean;
    message?: string | string[];
    dataUrl: string;
    onFiles: (files: FileList | File[] | null) => void;
    onOpenData?: () => void;
    children: ReactNode;
}) {
    const [dragging, setDragging] = useState(false);
    const depth = useRef(0);

    function fileDrag(event: DragEvent): boolean {
        return Array.from(event.dataTransfer?.types ?? []).includes('Files');
    }

    return (
        <div
            data-office-drop
            className={cn(
                'relative flex min-h-0 min-w-0 flex-1 flex-col rounded-md',
                dragging && 'ring-2 ring-emerald-300',
            )}
            onDragEnter={(event) => {
                if (!fileDrag(event)) return;
                event.preventDefault();
                event.stopPropagation();
                depth.current++;
                setDragging(true);
            }}
            onDragLeave={(event) => {
                if (!fileDrag(event)) return;
                event.stopPropagation();
                depth.current = Math.max(0, depth.current - 1);
                if (!depth.current) setDragging(false);
            }}
            onDragOver={(event) => {
                if (!fileDrag(event)) return;
                event.preventDefault();
                event.stopPropagation();
                event.dataTransfer.dropEffect = uploading ? 'none' : 'copy';
            }}
            onDrop={(event) => {
                if (!fileDrag(event)) return;
                event.preventDefault();
                event.stopPropagation();
                depth.current = 0;
                setDragging(false);
                const dropped = Array.from(event.dataTransfer?.files ?? []);
                if (dropped.length > 0) {
                    onFiles(dropped);
                }
            }}
        >
            {message && (
                <div
                    role="alert"
                    className="mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-destructive/50 bg-destructive/15 px-3 py-1.5 text-xs"
                >
                    <InputError
                        message={Array.isArray(message) ? message[0] : message}
                    />
                    <Link
                        href={workspaceHref(dataUrl)}
                        preserveState
                        preserveScroll
                        onClick={onOpenData}
                        className="font-medium underline underline-offset-4"
                    >
                        Open CSV imports
                    </Link>
                </div>
            )}
            {dragging && (
                <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-30 grid place-items-center rounded-md border-2 border-dashed border-[var(--office-mint)] bg-[#20221f]/85 p-6 text-center backdrop-blur-[1px]"
                >
                    <div className="space-y-2 rounded-md border border-white/15 bg-[#2b2e29] px-6 py-4 shadow-xl">
                        <Upload className="mx-auto size-7 text-[var(--office-mint)]" />
                        <p className="text-sm font-semibold text-[var(--office-ink)]">
                            Drop CSV file for Mira to import & analyze
                        </p>
                        <p className="text-xs text-[#c2beb2]">
                            Mira will automatically inspect, map, clean, and
                            validate your sales data
                        </p>
                    </div>
                </div>
            )}
            {children}
        </div>
    );
}

function WorkspaceSkeleton() {
    return (
        <div
            role="status"
            aria-label="Loading workspace"
            className="space-y-4 py-2"
        >
            <div className="flex items-center justify-between gap-4 border-b pb-4">
                <div className="space-y-2">
                    <div className="pixel-skeleton h-6 w-44" />
                    <div className="pixel-skeleton h-4 w-72" />
                </div>
                <div className="pixel-skeleton h-9 w-28" />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
                <div className="pixel-skeleton h-20" />
                <div className="pixel-skeleton h-20" />
                <div className="pixel-skeleton h-20" />
            </div>
            <div className="pixel-skeleton h-40 w-full" />
        </div>
    );
}

function WorkspaceBody({
    workspace,
    workflow,
    onWorkflowStarted,
}: {
    workspace: Workspace;
    workflow: WorkflowSummary | null;
    onWorkflowStarted?: () => void;
}) {
    switch (workspace.panel) {
        case 'data':
            return 'importRecord' in workspace.content ? (
                <ImportDetail
                    {...workspace.content}
                    onStarted={onWorkflowStarted}
                />
            ) : (
                <Imports {...workspace.content} />
            );
        case 'runs':
            return (
                <Runs
                    {...workspace.content}
                    currentRun={workflow}
                    onStarted={onWorkflowStarted}
                />
            );
        case 'analytics':
            return <Analytics {...workspace.content} />;
        case 'catalog':
            return <Catalog {...workspace.content} />;
        case 'forecast':
            return <Forecast {...workspace.content} />;
        case 'sales':
            return 'sale' in workspace.content ? (
                <SaleDetail {...workspace.content} />
            ) : (
                <Sales {...workspace.content} />
            );
        case 'plan':
            return workspace.content ? (
                <Plan {...workspace.content} />
            ) : (
                <div className="pixel-panel space-y-2 p-5">
                    <h2 className="text-xl font-semibold">Strategic plan</h2>
                    <p className="text-sm text-muted-foreground">
                        {workflow?.active
                            ? 'The plan will appear here when the agents finish this run.'
                            : 'This run has no published plan. Select a completed run to view its plan.'}
                    </p>
                    <Link
                        className="inline-block text-sm font-medium underline underline-offset-4"
                        href={workspaceHref(workspace.links.runs)}
                        preserveState
                        preserveScroll
                    >
                        View analysis runs
                    </Link>
                </div>
            );
    }
}

export function resolveNextStep(
    workspace: Workspace,
    workflow: WorkflowSummary | null,
    reportUrl?: string | null,
): {
    title: string;
    detail: string;
    action: { title: string; url: string } | null;
} {
    const { guide, links, uploadUrl } = workspace;
    const currentPlan = workflow && workflow.revision === guide.latestRevision;

    if (workflow?.status === 'cancelling') {
        return {
            title: 'Cancellation requested',
            detail: 'Waiting for the executing task and provider usage to settle.',
            action: null,
        };
    }
    if (workflow?.active) {
        return {
            title:
                workflow.status === 'queued'
                    ? 'Analysis is queued'
                    : 'Analysis is underway',
            detail: 'Follow recorded tasks live on the office floor.',
            action: null,
        };
    }
    if (guide.draftUrl) {
        return {
            title: 'Pending CSV import',
            detail: 'Finish validation and commit the file.',
            action: {
                title: 'Review import',
                url: workspaceHref(guide.draftUrl),
            },
        };
    }
    if (reportUrl && (currentPlan || !guide.canRun)) {
        return {
            title: currentPlan ? 'Plan ready' : 'Earlier plan available',
            detail: currentPlan
                ? 'Open the published plan to review prioritized actions.'
                : 'An owner can run analysis to include newer sales data.',
            action: { title: 'Open plan', url: reportUrl },
        };
    }
    if (!guide.hasSales) {
        return {
            title: 'Import sales data',
            detail: uploadUrl
                ? 'Drop a CSV onto the office floor or open Sales data.'
                : 'Sales appear here once an owner or staff member imports data.',
            action: uploadUrl
                ? { title: 'Open sales data', url: workspaceHref(links.data) }
                : null,
        };
    }
    if (
        guide.canRun &&
        (workflow?.status === 'failed' || workflow?.status === 'cancelled')
    ) {
        return {
            title:
                workflow.status === 'failed'
                    ? 'Analysis needs attention'
                    : 'Analysis cancelled',
            detail: 'Review run history and start again when ready.',
            action: {
                title: 'Review analysis runs',
                url: workspaceHref(links.runs),
            },
        };
    }
    if (guide.canRun) {
        return {
            title: reportUrl ? 'New data ready' : 'Ready for analysis',
            detail: 'Start a run to publish an evidence-linked strategic plan.',
            action: { title: 'Run analysis', url: workspaceHref(links.runs) },
        };
    }
    return {
        title: 'Sales ready to review',
        detail: 'Explore sales metrics while an owner prepares analysis.',
        action: {
            title: 'View sales overview',
            url: workspaceHref(links.analytics),
        },
    };
}

export function OfficeNextAction({
    workspace,
    workflow,
    reportUrl,
    onOpenWorkspace,
}: {
    workspace: Workspace;
    workflow: WorkflowSummary | null;
    reportUrl?: string | null;
    onOpenWorkspace: () => void;
}) {
    const step = resolveNextStep(workspace, workflow, reportUrl);
    if (!step.action) return null;

    return (
        <Button asChild size="sm" className="h-7 px-2.5 text-xs">
            <Link
                href={step.action.url}
                preserveState
                preserveScroll
                onClick={onOpenWorkspace}
                title={step.detail}
            >
                {step.action.title}
                <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
        </Button>
    );
}

export function OfficeWorkspaceDrawer({
    workspace,
    workflow,
    open,
    expanded,
    onOpenChange,
    onExpandedChange,
    onWorkflowStarted,
}: {
    workspace: Workspace;
    workflow: WorkflowSummary | null;
    open: boolean;
    expanded: boolean;
    onOpenChange: (open: boolean) => void;
    onExpandedChange: (expanded: boolean) => void;
    onWorkflowStarted?: () => void;
}) {
    const activePanel = panels[workspace.panel];
    const ActiveIcon = activePanel.Icon;
    const printingPlan =
        workspace.panel === 'plan' && Boolean(workspace.content);
    const panelRecord =
        workspace.panel === 'plan' ? workspace.content?.workflow : workflow;

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onOpenChange(false);
            }
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onOpenChange]);

    if (!open) return null;

    return (
        <div
            data-slot="hq-workspace-drawer"
            className={cn(
                'z-30 flex flex-col lg:absolute lg:inset-x-0 lg:top-0 lg:bottom-11 lg:justify-end',
                printingPlan && 'print:static print:block',
            )}
        >
            <div
                aria-hidden="true"
                onClick={() => onOpenChange(false)}
                className="hidden bg-black/25 backdrop-blur-[1px] lg:absolute lg:inset-0 lg:block print:hidden"
            />
            <section
                aria-label={`${activePanel.label} workspace panel`}
                className={cn(
                    'relative z-10 flex flex-col border bg-card text-foreground shadow-2xl',
                    'm-2 rounded-md lg:mx-3 lg:mt-2 lg:mb-0 lg:rounded-t-md lg:rounded-b-none lg:border-b-0',
                    expanded ? 'lg:h-[calc(100%-0.5rem)]' : 'lg:h-[82%]',
                    printingPlan &&
                        'print:m-0 print:h-auto print:border-0 print:shadow-none',
                )}
            >
                <div className="flex shrink-0 items-center justify-between gap-2 border-b bg-muted/45 px-3.5 py-2 print:hidden">
                    <div className="flex min-w-0 items-center gap-2">
                        <ActiveIcon
                            aria-hidden="true"
                            className="size-4 shrink-0 text-primary"
                        />
                        <span className="truncate text-sm font-semibold">
                            {activePanel.label}
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => onExpandedChange(!expanded)}
                            aria-label={
                                expanded
                                    ? 'Restore compact workspace panel'
                                    : 'Expand reading view'
                            }
                            className="hidden h-7 gap-1 px-2 text-xs lg:inline-flex"
                        >
                            {expanded ? (
                                <>
                                    <Minimize2 className="size-3.5" />
                                    Restore
                                </>
                            ) : (
                                <>
                                    <Maximize2 className="size-3.5" />
                                    Expand
                                </>
                            )}
                        </Button>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => onOpenChange(false)}
                            aria-label="Close workspace panel"
                            className="size-7"
                        >
                            <X className="size-4" />
                        </Button>
                    </div>
                </div>
                <div className="hq-scroll min-h-0 flex-1 overflow-y-auto p-4 md:p-5 print:overflow-visible print:p-0">
                    <Suspense fallback={<WorkspaceSkeleton />}>
                        <ErrorBoundary
                            resetKey={`${workspace.panel}:${panelRecord?.id ?? 'none'}`}
                            title="This workspace panel could not be displayed"
                            description="The rest of Headquarters remains available. Try again, choose another panel, or reload the page."
                        >
                            <WorkspaceBody
                                key={
                                    workspace.panel === 'runs'
                                        ? (workspace.content.selectedSource ??
                                          '')
                                        : undefined
                                }
                                workspace={workspace}
                                workflow={workflow}
                                onWorkflowStarted={onWorkflowStarted}
                            />
                        </ErrorBoundary>
                    </Suspense>
                </div>
            </section>
        </div>
    );
}

export function OfficeWorkspaceDock({
    workspace,
    open,
    onOpenChange,
}: {
    workspace: Workspace;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    return (
        <nav
            data-slot="hq-chrome"
            aria-label="Headquarters operations"
            className="relative z-30 flex min-h-11 shrink-0 items-center gap-1 overflow-x-auto border-t bg-card px-2 py-1.5 lg:px-3 print:hidden"
        >
            {(Object.keys(panels) as Panel[]).map((panel) => {
                const { label, Icon } = panels[panel];
                const isActive = panel === workspace.panel;
                return (
                    <Button
                        key={panel}
                        asChild
                        variant={isActive && open ? 'secondary' : 'ghost'}
                        size="sm"
                        className={cn(
                            'h-8 shrink-0 gap-1.5 px-2.5 text-xs',
                            isActive &&
                                open &&
                                'border border-primary/40 shadow-[inset_0_-2px_0_var(--primary)]',
                        )}
                    >
                        <Link
                            href={workspaceHref(workspace.links[panel])}
                            preserveState
                            preserveScroll
                            onClick={(event) => {
                                if (isActive && open) {
                                    event.preventDefault();
                                    onOpenChange(false);
                                } else {
                                    onOpenChange(true);
                                }
                            }}
                            className="pixel-tab"
                            aria-current={isActive ? 'page' : undefined}
                        >
                            <Icon aria-hidden="true" className="size-3.5!" />
                            {label}
                        </Link>
                    </Button>
                );
            })}
            <div className="ml-auto flex shrink-0 items-center gap-1.5 pl-2">
                {workspace.latestRunUrl && (
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 px-2.5 text-xs"
                    >
                        <Link href={workspace.latestRunUrl}>
                            Follow latest run
                        </Link>
                    </Button>
                )}
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenChange(!open)}
                    aria-expanded={open}
                    aria-label={
                        open
                            ? 'Minimize workspace drawer'
                            : 'Open workspace drawer'
                    }
                    className="h-8 gap-1 px-2.5 text-xs"
                >
                    {open ? (
                        <>
                            <ChevronDown className="size-3.5" />
                            <span className="hidden sm:inline">Hide</span>
                        </>
                    ) : (
                        <>
                            <ChevronUp className="size-3.5" />
                            <span className="hidden sm:inline">Open</span>
                        </>
                    )}
                </Button>
            </div>
        </nav>
    );
}

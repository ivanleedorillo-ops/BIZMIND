import { Link, router, usePage } from '@inertiajs/react';
import {
    Boxes,
    ChartNoAxesCombined,
    ClipboardList,
    FileSpreadsheet,
    ListChecks,
    ReceiptText,
    TrendingUp,
    Upload,
} from 'lucide-react';
import { lazy, Suspense, useId, useRef, useState } from 'react';
import type { ComponentProps, DragEvent, ReactNode } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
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

const panels = {
    data: { label: 'Sales data', Icon: FileSpreadsheet },
    runs: { label: 'Analysis runs', Icon: ListChecks },
    analytics: { label: 'Sales overview', Icon: ChartNoAxesCombined },
    forecast: { label: 'Forecast', Icon: TrendingUp },
    plan: { label: 'Strategic plan', Icon: ClipboardList },
    sales: { label: 'Sales records', Icon: ReceiptText },
    catalog: { label: 'Catalog', Icon: Boxes },
};

type Panel = keyof typeof panels;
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

export type Workspace = Content & {
    links: Record<Panel, string>;
    guide: {
        hasSales: boolean;
        canRun: boolean;
        latestRevision: number;
        draftUrl: string | null;
    };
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

export function OfficeFileDrop({
    url,
    maxKilobytes,
    dataUrl,
    children,
}: {
    url: string;
    maxKilobytes: number;
    dataUrl: string;
    children: ReactNode;
}) {
    const inputId = useId();
    const { errors } = usePage().props;
    const [dragging, setDragging] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [localError, setLocalError] = useState<string>();
    const inFlight = useRef(false);
    const depth = useRef(0);
    const message = localError ?? errors.file;

    function upload(files: FileList | null) {
        if (!files?.length || inFlight.current) return;
        const file = files[0];
        const error =
            files.length > 1
                ? 'Choose one file at a time.'
                : salesFileError(file, maxKilobytes);
        if (error) {
            setLocalError(error);
            return;
        }
        setProgress(0);
        setLocalError(undefined);
        inFlight.current = true;
        setUploading(true);
        router.post(
            url,
            { file },
            {
                preserveScroll: true,
                onProgress: (upload) => setProgress(upload?.percentage ?? 0),
                onSuccess: () =>
                    requestAnimationFrame(() => {
                        const panel = document.getElementById('hq-workspace');
                        panel?.focus({ preventScroll: true });
                        panel?.scrollIntoView({ block: 'start' });
                    }),
                onFinish: () => {
                    inFlight.current = false;
                    setUploading(false);
                },
            },
        );
    }

    function fileDrag(event: DragEvent): boolean {
        return event.dataTransfer.types.includes('Files');
    }

    return (
        <div
            data-office-drop
            className={cn(
                'space-y-2 rounded-xl ring-offset-4 ring-offset-[#132627]',
                dragging && 'ring-2 ring-emerald-300',
            )}
            onDragEnter={(event) => {
                if (!fileDrag(event)) return;
                event.preventDefault();
                depth.current++;
                setDragging(true);
            }}
            onDragLeave={(event) => {
                if (!fileDrag(event)) return;
                depth.current = Math.max(0, depth.current - 1);
                if (!depth.current) setDragging(false);
            }}
            onDragOver={(event) => {
                if (!fileDrag(event)) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = uploading ? 'none' : 'copy';
            }}
            onDrop={(event) => {
                if (!fileDrag(event)) return;
                event.preventDefault();
                depth.current = 0;
                setDragging(false);
                upload(event.dataTransfer.files);
            }}
        >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-dashed border-[#749a88] bg-[#244037] px-3 py-3">
                <p className="flex items-center gap-2 text-sm" role="status">
                    <span className="grid size-7 shrink-0 place-items-center rounded-sm border border-white/15 bg-white/10 text-[var(--office-mint)]">
                        <Upload className="size-4" aria-hidden="true" />
                    </span>
                    {uploading
                        ? progress === 100
                            ? 'Inspecting file'
                            : 'Uploading ' + progress + '%'
                        : dragging
                          ? 'Release to upload your CSV'
                          : 'Drop a sales CSV anywhere on the office floor'}
                </p>
                <label
                    className="cursor-pointer rounded-sm bg-[var(--office-mint)] px-3 py-2 text-xs font-semibold text-[#14382a] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--office-mint)] hover:bg-[#d1efdd]"
                    htmlFor={inputId}
                >
                    Choose CSV
                    <input
                        id={inputId}
                        type="file"
                        className="sr-only"
                        accept={salesFileAccept}
                        disabled={uploading}
                        onChange={(event) => {
                            upload(event.target.files);
                            event.target.value = '';
                        }}
                    />
                </label>
                {message && (
                    <div className="w-full space-y-1">
                        <InputError
                            className="text-red-300"
                            message={
                                Array.isArray(message) ? message[0] : message
                            }
                        />
                        <Link
                            href={workspaceHref(dataUrl)}
                            className="text-xs underline"
                        >
                            Open File format options
                        </Link>
                    </div>
                )}
            </div>
            {children}
        </div>
    );
}

function WorkspaceBody({
    workspace,
    workflow,
}: {
    workspace: Workspace;
    workflow: WorkflowSummary | null;
}) {
    switch (workspace.panel) {
        case 'data':
            return 'importRecord' in workspace.content ? (
                <ImportDetail {...workspace.content} />
            ) : (
                <Imports {...workspace.content} />
            );
        case 'runs':
            return <Runs {...workspace.content} currentRun={workflow} />;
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
                <div className="space-y-2">
                    <h2 className="text-xl font-semibold">Strategic plan</h2>
                    <p className="text-sm text-muted-foreground">
                        {workflow?.active
                            ? 'The plan will appear here when the agents finish this run.'
                            : 'This run has no published plan. Select a completed run to view its plan.'}
                    </p>
                    <Link
                        className="text-sm underline"
                        href={workspaceHref(workspace.links.runs)}
                    >
                        View analysis runs
                    </Link>
                </div>
            );
    }
}

export function OfficeNextStep({
    workspace,
    workflow,
    reportUrl,
}: {
    workspace: Workspace;
    workflow: WorkflowSummary | null;
    reportUrl?: string | null;
}) {
    const { guide, links, uploadUrl } = workspace;
    const currentPlan = workflow && workflow.revision === guide.latestRevision;
    let title: string;
    let detail: string;
    let action: { title: string; url: string } | null = null;

    if (workflow?.active) {
        title =
            workflow.status === 'queued'
                ? 'Analysis is queued'
                : 'Analysis is underway';
        detail =
            'Follow the recorded tasks on the office floor. The strategic plan opens here after review.';
    } else if (guide.draftUrl) {
        title = 'Review your latest CSV import';
        detail =
            'Finish validation and commit the file so the next analysis includes its sales.';
        action = { title: 'Review import', url: workspaceHref(guide.draftUrl) };
    } else if (reportUrl && (currentPlan || !guide.canRun)) {
        title = currentPlan
            ? 'Your strategic plan is ready'
            : 'Earlier strategic plan available';
        detail = currentPlan
            ? 'Open the plan to see what to do first and how to measure the result.'
            : 'The business owner can start a new run to include changes to the dataset.';
        action = { title: 'Open plan', url: reportUrl };
    } else if (!guide.hasSales) {
        title = 'Start with your sales data';
        detail = uploadUrl
            ? 'Drop a sales CSV onto the office floor or choose a file in Sales data.'
            : 'Sales and analysis will appear here after a business owner or staff member imports the data.';
        if (uploadUrl) {
            action = {
                title: 'Open sales data',
                url: workspaceHref(links.data),
            };
        }
    } else if (
        guide.canRun &&
        (workflow?.status === 'failed' || workflow?.status === 'cancelled')
    ) {
        title =
            workflow.status === 'failed'
                ? 'Analysis needs attention'
                : 'Analysis was cancelled';
        detail = 'Review the run status and start again when ready.';
        action = {
            title: 'Review analysis runs',
            url: workspaceHref(links.runs),
        };
    } else if (guide.canRun) {
        title = reportUrl
            ? 'New data is ready for analysis'
            : 'Sales are ready for analysis';
        detail = reportUrl
            ? 'The previous plan used an earlier dataset revision. Start a new run to review the latest sales.'
            : 'Choose a sales source and start a run to receive an evidence-linked plan.';
        action = { title: 'Run analysis', url: workspaceHref(links.runs) };
    } else {
        title = 'Sales are available to review';
        detail =
            'Open the sales overview. A business owner can start an analysis and publish a plan for the team.';
        action = {
            title: 'View sales overview',
            url: workspaceHref(links.analytics),
        };
    }

    return (
        <section
            aria-label="Next step"
            className="pixel-panel flex flex-wrap items-center justify-between gap-3 p-4 print:hidden"
        >
            <div className="min-w-0">
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
            </div>
            {action && (
                <Button asChild size="sm">
                    <Link href={action.url}>{action.title}</Link>
                </Button>
            )}
        </section>
    );
}

export default function OfficeWorkspace({
    workspace,
    workflow,
}: {
    workspace: Workspace;
    workflow: WorkflowSummary | null;
}) {
    return (
        <section
            id="hq-workspace"
            tabIndex={-1}
            aria-label="Business workspace"
            className="pixel-panel scroll-mt-4 space-y-5 p-4 md:p-5 print:border-0 print:p-0 print:shadow-none"
        >
            <nav
                aria-label="Headquarters operations"
                className="flex flex-wrap items-center gap-1 rounded-sm border bg-muted/50 p-1.5 print:hidden"
            >
                {(Object.keys(panels) as Panel[]).map((panel) => {
                    const { label, Icon } = panels[panel];
                    return (
                        <Button
                            key={panel}
                            asChild
                            variant={
                                panel === workspace.panel
                                    ? 'secondary'
                                    : 'ghost'
                            }
                            size="sm"
                        >
                            <Link
                                href={workspaceHref(workspace.links[panel])}
                                className="pixel-tab"
                                aria-current={
                                    panel === workspace.panel
                                        ? 'page'
                                        : undefined
                                }
                            >
                                <Icon aria-hidden="true" className="size-4!" />
                                {label}
                            </Link>
                        </Button>
                    );
                })}
                {workspace.latestRunUrl && (
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="sm:ml-auto"
                    >
                        <Link href={workspace.latestRunUrl}>
                            Follow latest run
                        </Link>
                    </Button>
                )}
            </nav>
            <Suspense
                fallback={
                    <p role="status" className="text-sm text-muted-foreground">
                        Loading workspace...
                    </p>
                }
            >
                <WorkspaceBody
                    key={
                        workspace.panel === 'runs'
                            ? (workspace.content.selectedSource ?? '')
                            : undefined
                    }
                    workspace={workspace}
                    workflow={workflow}
                />
            </Suspense>
        </section>
    );
}

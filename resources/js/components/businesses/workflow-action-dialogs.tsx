import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    Archive,
    Loader2,
    RotateCcw,
    ShieldCheck,
    Trash2,
} from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { providerDisplayName } from '@/lib/workflow-display';
import type { WorkflowMode } from '@/lib/workflow-display';

export type RestartConfig = {
    reason: string | null;
    configuration?: {
        revision: number;
        source: string | null;
        period: string;
        from: string | null;
        to: string | null;
        provider: WorkflowMode;
        model: string;
        calculation_version: number;
        billing: string;
    };
    changes?: string[];
    confirmation?: string;
    key?: string;
    url?: string;
};

function firstServerError(errors: Record<string, string | string[]>): string {
    const first = Object.values(errors)
        .flat()
        .find((item) => typeof item === 'string' && item.trim().length > 0);
    return first ?? 'The action could not be completed. Please try again.';
}

export function DeleteWorkflowDialog({
    open,
    onOpenChange,
    workflowId,
    workflowLabel,
    deleteUrl,
    onSuccess,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    workflowId: number;
    workflowLabel: string;
    deleteUrl: string | null;
    onSuccess?: () => void;
}) {
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) {
            setError(null);
            setSubmitting(false);
        }
    }, [open]);

    function handleDelete() {
        if (!deleteUrl || submitting) return;
        setSubmitting(true);
        setError(null);
        router.delete(deleteUrl, {
            data: { confirmed: true },
            preserveScroll: true,
            onSuccess: () => {
                onOpenChange(false);
                onSuccess?.();
            },
            onError: (errors) => {
                setError(firstServerError(errors));
            },
            onFinish: () => {
                setSubmitting(false);
            },
        });
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => !submitting && onOpenChange(next)}
        >
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-destructive/12 text-destructive">
                            <Trash2 className="size-4" aria-hidden="true" />
                        </span>
                        Delete analysis #{workflowId}?
                    </DialogTitle>
                    <DialogDescription className="pt-1 text-left">
                        This permanently removes{' '}
                        <span className="font-medium text-foreground">
                            {workflowLabel}
                        </span>
                        , its agent stage records, and its activity history.
                        This action cannot be undone.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-2.5 rounded-md border bg-muted/45 p-3 text-xs text-muted-foreground">
                    <div className="flex items-start gap-2">
                        <ShieldCheck
                            className="mt-0.5 size-3.5 shrink-0 text-primary"
                            aria-hidden="true"
                        />
                        <p>
                            <span className="font-medium text-foreground">
                                Your business data stays safe:
                            </span>{' '}
                            Uploaded CSV files, imported sales records, product
                            catalog, categories, dataset revisions, and other
                            completed strategic reports will not be deleted.
                        </p>
                    </div>
                    <p className="pl-5.5">
                        Required provider usage totals and an audit log entry
                        are retained for financial and security accounting.
                    </p>
                </div>

                {error && (
                    <div
                        role="alert"
                        className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                        {error}
                    </div>
                )}

                <DialogFooter className="pt-1">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={submitting}
                        onClick={() => onOpenChange(false)}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="destructive"
                        disabled={submitting || !deleteUrl}
                        onClick={handleDelete}
                    >
                        {submitting ? (
                            <>
                                <Loader2
                                    className="size-3.5 animate-spin"
                                    aria-hidden="true"
                                />
                                Deleting…
                            </>
                        ) : (
                            'Delete analysis'
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export function RestartWorkflowDialog({
    open,
    onOpenChange,
    workflowId,
    restart,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    workflowId: number;
    restart: RestartConfig | null;
}) {
    const checkboxId = useId();
    const [confirmed, setConfirmed] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) {
            setConfirmed(false);
            setError(null);
            setSubmitting(false);
        }
    }, [open]);

    const config = restart?.configuration;
    const canSubmit =
        Boolean(restart?.url && restart?.confirmation && restart?.key) &&
        confirmed &&
        !submitting;

    function handleRestart() {
        if (
            !restart?.url ||
            !restart.confirmation ||
            !restart.key ||
            !canSubmit
        ) {
            return;
        }
        setSubmitting(true);
        setError(null);
        router.post(
            restart.url,
            {
                confirmation: restart.confirmation,
                key: restart.key,
                confirmed: true,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    onOpenChange(false);
                },
                onError: (errors) => {
                    setError(firstServerError(errors));
                },
                onFinish: () => {
                    setSubmitting(false);
                },
            },
        );
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => !submitting && onOpenChange(next)}
        >
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base">
                        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/12 text-primary">
                            <RotateCcw className="size-4" aria-hidden="true" />
                        </span>
                        Restart analysis #{workflowId}
                    </DialogTitle>
                    <DialogDescription className="pt-1 text-left">
                        Creates a fresh analysis run with a new run ID and
                        evidence snapshot. Additional AI provider usage or
                        charges may apply.
                    </DialogDescription>
                </DialogHeader>

                {config ? (
                    <div className="space-y-3">
                        <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-md border bg-muted/35 p-3 text-xs">
                            <div>
                                <dt className="text-muted-foreground">
                                    Sales source
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {config.source ?? 'All committed sources'}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Dataset revision
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    Revision {config.revision}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Analysis period
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {config.period}
                                    {config.from && config.to
                                        ? ` (${config.from} to ${config.to})`
                                        : ''}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Provider & model
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {providerDisplayName(config.provider)} ·{' '}
                                    {config.model}
                                </dd>
                            </div>
                            <div className="col-span-2">
                                <dt className="text-muted-foreground">
                                    Billing classification
                                </dt>
                                <dd className="mt-0.5 font-medium text-foreground">
                                    {config.billing}
                                </dd>
                            </div>
                        </dl>

                        {restart?.changes && restart.changes.length > 0 && (
                            <div className="rounded-md border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-100">
                                <p className="flex items-center gap-1.5 font-medium">
                                    <AlertTriangle
                                        className="size-3.5 shrink-0"
                                        aria-hidden="true"
                                    />
                                    Configuration differences from original run
                                </p>
                                <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                                    {restart.changes.map((change) => (
                                        <li key={change}>{change}</li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        <label
                            htmlFor={checkboxId}
                            className="flex cursor-pointer items-start gap-2.5 rounded-md border bg-card p-3 text-xs"
                        >
                            <input
                                id={checkboxId}
                                type="checkbox"
                                checked={confirmed}
                                onChange={(e) => setConfirmed(e.target.checked)}
                                className="mt-0.5 size-4 rounded border-input accent-primary"
                            />
                            <span className="leading-relaxed text-foreground">
                                I reviewed the proposed configuration and
                                understand that restarting creates a new
                                analysis run.
                            </span>
                        </label>
                    </div>
                ) : (
                    <p className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
                        {restart?.reason ??
                            'This run cannot be restarted directly. Start a new analysis from Analysis runs.'}
                    </p>
                )}

                {error && (
                    <div
                        role="alert"
                        className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                    >
                        {error}
                    </div>
                )}

                <DialogFooter className="pt-1">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={submitting}
                        onClick={() => onOpenChange(false)}
                    >
                        Cancel
                    </Button>
                    {config && (
                        <Button
                            type="button"
                            disabled={!canSubmit}
                            onClick={handleRestart}
                        >
                            {submitting ? (
                                <>
                                    <Loader2
                                        className="size-3.5 animate-spin"
                                        aria-hidden="true"
                                    />
                                    Starting…
                                </>
                            ) : (
                                'Start fresh analysis'
                            )}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}

export type ConfirmActionKind =
    | 'cancel'
    | 'continue'
    | 'resume'
    | 'archive'
    | 'restore';

const actionCopy: Record<
    ConfirmActionKind,
    {
        title: (id: number) => string;
        description: string;
        confirmLabel: string;
        pendingLabel: string;
        variant: 'default' | 'destructive' | 'outline';
        sendConfirmed: boolean;
    }
> = {
    cancel: {
        title: (id) => `Cancel analysis #${id}?`,
        description:
            'Any executing task will settle cleanly and completed, verified agent outputs remain saved. Unfinished stages will stop.',
        confirmLabel: 'Cancel analysis',
        pendingLabel: 'Cancelling…',
        variant: 'destructive',
        sendConfirmed: false,
    },
    continue: {
        title: (id) => `Continue analysis #${id}?`,
        description:
            'Resumes this cancelled run from its saved, verified progress without re-running completed stages.',
        confirmLabel: 'Continue analysis',
        pendingLabel: 'Continuing…',
        variant: 'default',
        sendConfirmed: false,
    },
    resume: {
        title: (id) => `Resume failed stage on #${id}?`,
        description:
            'Retries the failed stage using saved, verified outputs from completed stages. Additional provider usage may apply for the retried stage.',
        confirmLabel: 'Resume stage',
        pendingLabel: 'Resuming…',
        variant: 'default',
        sendConfirmed: false,
    },
    archive: {
        title: (id) => `Archive analysis #${id}?`,
        description:
            'Moves this run out of the active analysis list into Archived runs. Audit events, usage logs, and imported sales data remain intact, and you can restore it anytime.',
        confirmLabel: 'Archive analysis',
        pendingLabel: 'Archiving…',
        variant: 'default',
        sendConfirmed: true,
    },
    restore: {
        title: (id) => `Restore analysis #${id}?`,
        description:
            'Moves this archived run back to your active analysis history list.',
        confirmLabel: 'Restore analysis',
        pendingLabel: 'Restoring…',
        variant: 'default',
        sendConfirmed: false,
    },
};

export function ConfirmWorkflowActionDialog({
    open,
    onOpenChange,
    workflowId,
    kind,
    actionUrl,
    extraNote,
    onSuccess,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    workflowId: number;
    kind: ConfirmActionKind | null;
    actionUrl: string | null;
    extraNote?: string | null;
    onSuccess?: () => void;
}) {
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) {
            setError(null);
            setSubmitting(false);
        }
    }, [open]);

    const copy = kind ? actionCopy[kind] : null;

    function handleConfirm() {
        if (!actionUrl || !copy || submitting) return;
        setSubmitting(true);
        setError(null);
        router.post(actionUrl, copy.sendConfirmed ? { confirmed: true } : {}, {
            preserveScroll: true,
            onSuccess: () => {
                onOpenChange(false);
                onSuccess?.();
            },
            onError: (errors) => {
                setError(firstServerError(errors));
            },
            onFinish: () => {
                setSubmitting(false);
            },
        });
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(next) => !submitting && onOpenChange(next)}
        >
            <DialogContent className="sm:max-w-md">
                {copy && (
                    <>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 text-base">
                                {kind === 'archive' && (
                                    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
                                        <Archive
                                            className="size-4"
                                            aria-hidden="true"
                                        />
                                    </span>
                                )}
                                {copy.title(workflowId)}
                            </DialogTitle>
                            <DialogDescription className="pt-1 text-left">
                                {copy.description}
                            </DialogDescription>
                        </DialogHeader>

                        {extraNote && (
                            <p className="rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                                {extraNote}
                            </p>
                        )}

                        {error && (
                            <div
                                role="alert"
                                className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                            >
                                {error}
                            </div>
                        )}

                        <DialogFooter className="pt-1">
                            <Button
                                type="button"
                                variant="outline"
                                disabled={submitting}
                                onClick={() => onOpenChange(false)}
                            >
                                Keep current state
                            </Button>
                            <Button
                                type="button"
                                variant={copy.variant}
                                disabled={submitting || !actionUrl}
                                onClick={handleConfirm}
                            >
                                {submitting ? (
                                    <>
                                        <Loader2
                                            className="size-3.5 animate-spin"
                                            aria-hidden="true"
                                        />
                                        {copy.pendingLabel}
                                    </>
                                ) : (
                                    copy.confirmLabel
                                )}
                            </Button>
                        </DialogFooter>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}

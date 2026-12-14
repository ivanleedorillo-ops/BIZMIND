import { Link, router, useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import type { FormEvent } from 'react';
import DataPage from '@/components/businesses/data-page';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import {
    eventLabel,
    workflowError,
    workflowTime,
    workflowTitle,
} from '@/lib/workflow-display';
import type { WorkflowBusiness, WorkflowSummary } from '@/lib/workflow-display';

type Task = {
    id: number;
    role: string;
    revision: number;
    status: string;
    attempts: number;
    code: string | null;
};
type Activity = {
    sequence: number;
    type: string;
    status: string;
    role: string | null;
    code: string | null;
    at: string;
};
type Usage = {
    attempts: number;
    simulated_microusd: number;
    reserved_or_unknown: number;
    billed_microusd: number | null;
    estimated_microusd: number;
};

const panel = 'space-y-3 pixel-panel p-4 md:p-5';
const dollars = (amount: number) => `USD ${(amount / 1000000).toFixed(6)}`;

export default function WorkflowShow({
    business,
    workflow,
    tasks,
    events,
    usage,
    cancelUrl,
    reportUrl,
    hqUrl,
}: {
    business: WorkflowBusiness;
    workflow: WorkflowSummary;
    tasks: Task[];
    events: Activity[];
    usage: Usage;
    cancelUrl: string | null;
    reportUrl: string | null;
    hqUrl: string | null;
}) {
    const cancel = useForm({});

    useEffect(() => {
        if (!workflow.active) return;
        const timer = window.setInterval(() => {
            if (!document.hidden) router.reload();
        }, 2000);
        return () => window.clearInterval(timer);
    }, [workflow.active]);

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (cancelUrl) cancel.post(cancelUrl);
    }

    return (
        <DataPage
            title={workflowTitle(workflow)}
            description={`${workflow.purpose === 'analysis' ? `Dataset revision ${workflow.revision} · ` : ''}${workflow.model} · Started ${workflowTime(workflow.started_at)}`}
            back={{ href: business.workflowsUrl, label: 'Analysis workflows' }}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    {hqUrl && (
                        <Button asChild variant="outline">
                            <Link href={hqUrl}>Open AI Headquarters</Link>
                        </Button>
                    )}
                    {reportUrl && (
                        <Button asChild>
                            <Link href={reportUrl}>Open strategic plan</Link>
                        </Button>
                    )}
                    {cancelUrl && (
                        <form onSubmit={submit}>
                            <Button
                                variant="outline"
                                disabled={cancel.processing}
                            >
                                Cancel analysis
                            </Button>
                        </form>
                    )}
                </div>
            }
        >
            <section aria-labelledby="workflow-status" className={panel}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="workflow-status" className="font-semibold">
                        Analysis status
                    </h2>
                    <div aria-live="polite">
                        <StatusBadge
                            label={workflow.status}
                            status={workflow.status}
                            dot
                            pulse={workflow.active}
                        />
                    </div>
                </div>
                {workflow.failure && (
                    <p
                        role="status"
                        className="pixel-callout pixel-callout-danger text-sm text-destructive"
                    >
                        {workflowError(workflow.failure)}
                    </p>
                )}
                {workflow.purpose === 'analysis' && (
                    <p className="text-sm text-muted-foreground">
                        Review revisions used {workflow.review_round} of 2
                    </p>
                )}
                <dl className="grid gap-3 border-t pt-3 text-sm sm:grid-cols-3">
                    <div className="rounded-sm border bg-muted/25 p-3">
                        <dt className="text-xs text-muted-foreground">
                            Provider attempts
                        </dt>
                        <dd className="mt-1 text-lg font-semibold tabular-nums">
                            {usage.attempts}
                        </dd>
                    </div>
                    <div className="rounded-sm border bg-muted/25 p-3">
                        <dt className="text-xs text-muted-foreground">
                            {workflow.mode === 'mock'
                                ? 'Simulated cost'
                                : 'Estimated API cost'}
                        </dt>
                        <dd className="mt-1 text-lg font-semibold tabular-nums">
                            {dollars(
                                workflow.mode === 'mock'
                                    ? usage.simulated_microusd
                                    : usage.estimated_microusd,
                            )}
                        </dd>
                    </div>
                    <div className="rounded-sm border bg-muted/25 p-3">
                        <dt className="text-xs text-muted-foreground">
                            Provider charges
                        </dt>
                        <dd className="mt-1 font-medium tabular-nums">
                            {usage.billed_microusd === null
                                ? 'Awaiting billing reconciliation'
                                : dollars(usage.billed_microusd)}
                        </dd>
                    </div>
                    {usage.reserved_or_unknown > 0 && (
                        <div className="rounded-sm border bg-muted/25 p-3">
                            <dt className="text-xs text-muted-foreground">
                                Reserved or unknown
                            </dt>
                            <dd className="mt-1 font-medium tabular-nums">
                                {dollars(usage.reserved_or_unknown)}
                            </dd>
                        </div>
                    )}
                </dl>
            </section>
            <div className="grid items-start gap-4 md:grid-cols-2">
                <section className={panel} aria-labelledby="workflow-tasks">
                    <h2 id="workflow-tasks" className="font-semibold">
                        Agent tasks
                    </h2>
                    <ul className="divide-y">
                        {tasks.map((task) => (
                            <li
                                key={task.id}
                                className="space-y-1 py-2.5 text-sm"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                    <span className="font-medium">
                                        {task.role}
                                        {task.revision > 0
                                            ? ` · Round ${task.revision}`
                                            : ''}
                                    </span>
                                    <StatusBadge
                                        label={task.status}
                                        status={task.status}
                                        dot
                                        pulse={[
                                            'queued',
                                            'running',
                                            'waiting',
                                        ].includes(task.status)}
                                    />
                                </div>
                                {task.code && (
                                    <p className="text-xs text-destructive">
                                        {workflowError(task.code)}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
                <section className={panel} aria-labelledby="workflow-events">
                    <h2 id="workflow-events" className="font-semibold">
                        Activity
                    </h2>
                    <ol className="max-h-96 divide-y overflow-y-auto">
                        {[...events].reverse().map((event) => (
                            <li key={event.sequence} className="py-2.5 text-sm">
                                <p className="font-medium">
                                    {workflow.purpose === 'diagnostic' &&
                                    event.type === 'workflow_completed'
                                        ? 'Connection diagnostic passed'
                                        : eventLabel(event.type)}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                    {event.role && `${event.role} · `}
                                    {workflowTime(event.at)}
                                </p>
                            </li>
                        ))}
                    </ol>
                </section>
            </div>
        </DataPage>
    );
}

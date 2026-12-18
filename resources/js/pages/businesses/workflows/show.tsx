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
type FailureDetails = {
    agent: string | null;
    stage: string | null;
    attempts: number | null;
    review_round: number | null;
    http_status: number | null;
    finish_reason: string | null;
    resume_reason: string | null;
    resume_url: string | null;
};

const failureCategories: Record<string, [string, string]> = {
    invalid_output: [
        'Response validation',
        'Resume the failed stage if eligible. If it fails again, review the provider configuration before starting a new analysis.',
    ],
    invalid_json: [
        'Malformed JSON',
        'Resume the failed stage if eligible so the provider can return a new structured response.',
    ],
    invalid_evidence: [
        'Evidence validation',
        'Resume if eligible. BIZMIND will check the new response against the same verified evidence.',
    ],
    truncated_output: [
        'Output token limit',
        'If this recurs, review the model’s output limit in AI configuration and start a new analysis after changing it.',
    ],
    incomplete_output: [
        'Incomplete response',
        'Resume if eligible to request a complete response.',
    ],
    provider_unavailable: [
        'Provider availability',
        'Wait for the provider to recover, then resume if eligible.',
    ],
    rate_limited: [
        'Provider rate limit',
        'Wait until the retry time or until your rate limit has reset.',
    ],
    provider_quota: [
        'Provider quota exhausted',
        'Check the provider’s usage and wait for the quota to reset before starting another analysis.',
    ],
    provider_model: [
        'Model unavailable',
        'Check that this exact model supports the request and is available to your credential, then start a new analysis.',
    ],
    provider_auth: [
        'Provider authentication',
        'Check the API key and its permissions in AI configuration, then start a new analysis.',
    ],
    provider_disabled: [
        'Provider configuration',
        'Check the configured provider and approved credential, then start a new analysis.',
    ],
    provider_rejected: [
        'Provider request configuration',
        'Review the model and request settings in AI configuration before starting a new analysis.',
    ],
    timeout: [
        'Provider connection or timeout',
        'Check the provider status or network connection before retrying.',
    ],
};

const panel = 'space-y-3 pixel-panel p-4 md:p-5';
const dollars = (amount: number) => `USD ${(amount / 1000000).toFixed(6)}`;

export default function WorkflowShow({
    business,
    workflow,
    tasks,
    events,
    usage,
    failureDetails,
    cancelUrl,
    reportUrl,
    hqUrl,
}: {
    business: WorkflowBusiness;
    workflow: WorkflowSummary;
    tasks: Task[];
    events: Activity[];
    usage: Usage;
    failureDetails?: FailureDetails | null;
    cancelUrl: string | null;
    reportUrl: string | null;
    hqUrl: string | null;
}) {
    const cancel = useForm({});
    const resume = useForm<{ resume?: string }>({});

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
                {workflow.failure && !failureDetails && (
                    <p
                        role="status"
                        className="pixel-callout pixel-callout-danger text-sm text-destructive"
                    >
                        {workflowError(workflow.failure)}
                    </p>
                )}
                {workflow.failure && failureDetails && (
                    <section
                        aria-label="Failure details"
                        className="space-y-3 rounded border p-4"
                    >
                        <h3 className="font-semibold">Failure details</h3>
                        <p role="status">{workflowError(workflow.failure)}</p>
                        <dl className="grid gap-3 text-sm sm:grid-cols-2">
                            <div>
                                <dt className="text-muted-foreground">
                                    Failed agent
                                </dt>
                                <dd>
                                    {failureDetails.agent ?? 'Unavailable'}
                                    {failureDetails.stage
                                        ? ` · ${failureDetails.stage}`
                                        : ''}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Failure category
                                </dt>
                                <dd>
                                    {failureCategories[workflow.failure]?.[0] ??
                                        'Analysis processing'}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Provider HTTP status
                                </dt>
                                <dd>
                                    {failureDetails.http_status ??
                                        'Unavailable'}
                                    {failureDetails.finish_reason
                                        ? ` · ${failureDetails.finish_reason}`
                                        : ''}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Attempts at this stage
                                </dt>
                                <dd>
                                    {failureDetails.attempts ?? 'Unavailable'}
                                    {failureDetails.review_round
                                        ? ` · Review revision ${failureDetails.review_round}`
                                        : ''}
                                </dd>
                            </div>
                            <div className="sm:col-span-2">
                                <dt className="text-muted-foreground">
                                    Resume eligibility
                                </dt>
                                <dd>
                                    {failureDetails.resume_reason ??
                                        'Eligible. Validated outputs from completed stages will be reused.'}
                                </dd>
                            </div>
                            <div className="sm:col-span-2">
                                <dt className="text-muted-foreground">
                                    Recommended next action
                                </dt>
                                <dd>
                                    {failureCategories[workflow.failure]?.[1] ??
                                        'Review the recorded failure and the current analysis settings before starting again.'}
                                </dd>
                            </div>
                        </dl>
                        {failureDetails.resume_url && (
                            <Button
                                type="button"
                                disabled={resume.processing}
                                onClick={() => {
                                    if (failureDetails.resume_url)
                                        resume.post(failureDetails.resume_url);
                                }}
                            >
                                Resume failed stage
                            </Button>
                        )}
                        {resume.errors.resume && (
                            <p
                                role="alert"
                                className="text-sm text-destructive"
                            >
                                {resume.errors.resume}
                            </p>
                        )}
                        <Button asChild variant="outline">
                            <Link href={business.workflowsUrl}>
                                Open analysis setup
                            </Link>
                        </Button>
                    </section>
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

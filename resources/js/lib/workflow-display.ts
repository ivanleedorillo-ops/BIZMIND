export type WorkflowMode = 'mock' | 'openai' | 'gemini';

export type WorkflowRowActions = {
    cancel_url: string | null;
    archive_url: string | null;
    restore_url: string | null;
    delete_url: string | null;
    delete_reason: string | null;
    report_url: string | null;
};

export type WorkflowSummary = {
    id: number;
    source?: string | null;
    input_import_id?: number | null;
    period?: {
        preset: string;
        label: string;
        from: string | null;
        to: string | null;
        days: number;
    } | null;
    status: string;
    active: boolean;
    revision: number;
    review_round: number;
    failure: string | null;
    mode: WorkflowMode;
    model: string;
    purpose: 'analysis' | 'diagnostic';
    started_at: string;
    finished_at?: string | null;
    started_at_ms?: number | null;
    finished_at_ms?: number | null;
    url: string;
    details_url?: string;
    archived_at?: string | null;
    cancel_requested_at?: string | null;
    resumed_at?: string | null;
    calculation_version?: number | null;
    workflow_version?: string | null;
    plan_version?: string | null;
    execution_generation?: number | null;
    restarted_from_id?: number | null;
    actions?: WorkflowRowActions;
};

export type WorkflowBusiness = {
    name: string;
    url: string;
    workflowsUrl: string;
};

const labels: Record<string, string> = {
    workflow_started: 'Run queued',
    task_assigned: 'Task queued',
    task_started: 'Task started',
    task_completed: 'Task completed',
    task_failed: 'Task attempt failed',
    analysis_started: 'Analysis started',
    meeting_started: 'Review meeting started',
    report_created: 'Report saved',
    report_sent: 'Analyst reports sent for review',
    revision_requested: 'Revision requested',
    workflow_completed: 'Strategic plan published',
    workflow_resumed: 'Analysis resumed',
    workflow_failed: 'Analysis failed',
    workflow_cancelled: 'Analysis cancelled',
    cancellation_requested: 'Cancellation requested',
    task_cancelled: 'Task stopped',
    workflow_archived: 'Analysis archived',
    workflow_restored: 'Analysis restored',
};

const errors: Record<string, string> = {
    budget_limit: 'The simulated usage budget was reached.',
    processing_error: 'Data preparation could not finish.',
    calculation_version_mismatch:
        'This analysis used a different calculation version. Start a new analysis after the workflow worker has been restarted.',
    invalid_output: 'The response failed structured output or evidence checks.',
    invalid_json:
        'The provider returned a response that could not be read as JSON.',
    invalid_evidence:
        'The response did not match the verified findings or evidence required for this stage.',
    truncated_output:
        'The provider reached its output token limit before completing the response.',
    provider_unavailable: 'The provider reported a temporary service problem.',
    financial_evidence_conflict:
        'The report could not be published because its financial calculations did not reconcile. Review the source sales and costs before starting another run.',
    worker_interrupted: 'The queue worker stopped before finishing the task.',
    rate_limited: 'The provider reported a rate limit.',
    provider_rate_limited: 'The provider reported a rate limit.',
    cancelled_by_owner: 'Cancelled by business owner.',
    timeout: 'The provider reported a timeout.',
    usage_unknown: 'The provider attempt ended with unknown usage.',
    provider_refused: 'The provider declined to complete the task.',
    provider_error: 'The provider could not complete the task.',
    provider_auth:
        'The AI provider rejected the API credential or its permissions.',
    provider_model: 'The configured model is unavailable to this credential.',
    provider_quota: 'The AI provider reported insufficient quota.',
    provider_disabled:
        'Live access was disabled or the pinned credential was revoked.',
    provider_rejected: 'The AI provider rejected the request configuration.',
    input_limit: 'The estimated input exceeded the reserved token limit.',
    usage_out_of_bounds: 'Reported usage exceeded the reserved token limits.',
    incomplete_output: 'The AI provider returned an incomplete result.',
};

export function providerDisplayName(mode: WorkflowMode): string {
    if (mode === 'gemini') return 'Gemini';
    if (mode === 'openai') return 'OpenAI';
    return 'Mock';
}

export function workflowTitle(workflow: WorkflowSummary): string {
    const label = providerDisplayName(workflow.mode);
    if (workflow.purpose === 'diagnostic')
        return `${label} diagnostic #${workflow.id}`;
    return `${label} analysis #${workflow.id}`;
}

export function eventLabel(type: string): string {
    return labels[type] ?? type;
}

export function workflowError(code: string): string {
    return errors[code] ?? 'The analysis could not proceed.';
}

export function workflowTime(value: string | null | undefined): string {
    if (!value || Number.isNaN(Date.parse(value))) return 'Unavailable';
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value));
}

export function workflowPreciseTime(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    const h = String(date.getHours()).padStart(2, '0');
    const m = String(date.getMinutes()).padStart(2, '0');
    const s = String(date.getSeconds()).padStart(2, '0');
    const ms = String(date.getMilliseconds()).padStart(3, '0');
    return `${h}:${m}:${s}.${ms}`;
}

export function formatDurationMs(ms: number | null | undefined): string {
    if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0)
        return '—';
    if (ms < 1000) return `${Math.round(ms)} ms`;
    if (ms < 60_000) return `${(ms / 1000).toFixed(2)} s`;
    const mins = Math.floor(ms / 60_000);
    const secs = Math.floor((ms % 60_000) / 1000);
    return `${mins} min ${secs} s`;
}

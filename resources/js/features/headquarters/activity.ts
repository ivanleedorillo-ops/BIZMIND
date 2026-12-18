export type RoleCode = 'A01' | 'A02' | 'A03' | 'A04' | 'A05';

export type Activity = {
    workflow_id?: number;
    sequence: number;
    type: string;
    status: string;
    stage?: string;
    description?: string;
    role: string | null;
    role_code: RoleCode | null;
    task_id: number | null;
    code: string | null;
    at: string;
    at_ms?: number;
};

export type Task = {
    id: number;
    role_code: RoleCode;
    status: string;
    revision: number;
    attempts: number;
    code: string | null;
    started_at_ms?: number | null;
    completed_at_ms?: number | null;
    request_id?: string | null;
};

export type Snapshot = {
    sequence?: number;
    generation?: number;
    workflow_id?: number;
    status: string;
    provider?: 'mock' | 'openai' | 'gemini';
    model?: string;
    queue_driver?: string;
    started_at_ms?: number | null;
    finished_at_ms?: number | null;
    server_time_ms?: number;
    channel: string | null;
    tasks: Task[];
    usage: {
        attempts: number;
        simulated_microusd: number;
        estimated_microusd: number;
        reserved_or_unknown: number;
        input_tokens: number;
        output_tokens: number;
    };
    review_round: number;
    input_file?: { id: number; name: string; rows: number | null } | null;
    disposition: {
        accepted: string[];
        rejected: string[];
        unresolved_roles: RoleCode[];
    } | null;
    documents: {
        analytics: string | null;
        forecast: string | null;
        report: string | null;
    };
};

export type Socket = {
    key: string;
    host: string;
    port: number;
    secure: boolean;
    authUrl: string;
};

export type Selection = RoleCode | Room | 'operations' | `object:${string}`;
export type State =
    | 'idle'
    | 'queued'
    | 'working'
    | 'meeting'
    | 'waiting'
    | 'complete'
    | 'error'
    | 'cancelled';

const labels: Record<State, string> = {
    idle: 'Idle',
    queued: 'Queued',
    working: 'Working',
    meeting: 'In review',
    waiting: 'Waiting to retry',
    complete: 'Completed',
    error: 'Failed',
    cancelled: 'Cancelled',
};

export function agentState(role: RoleCode, snapshot: Snapshot): State {
    const task = snapshot.tasks.findLast(
        (candidate) => candidate.role_code === role,
    );
    if (!task) return 'idle';
    if (
        ['cancelling', 'cancelled'].includes(snapshot.status) &&
        ['queued', 'waiting', 'running'].includes(task.status)
    )
        return 'cancelled';
    switch (task.status) {
        case 'queued':
            return 'queued';
        case 'waiting':
            return 'waiting';
        case 'running':
            return role === 'A04' ? 'meeting' : 'working';
        case 'completed':
            return 'complete';
        case 'failed':
            return 'error';
        case 'cancelled':
            return 'cancelled';
        default:
            return 'idle';
    }
}

export function stateLabel(state: State): string {
    return labels[state];
}

const workLabels: Record<RoleCode, string> = {
    A01: 'Profiling CSV, metrics & forecast',
    A02: 'Analyzing sales & financial trends',
    A03: 'Evaluating marketing opportunities',
    A04: 'Reviewing analyst findings',
    A05: 'Drafting executive strategic plan',
};

const openAiWorkLabels: Record<Exclude<RoleCode, 'A01'>, string> = {
    A02: 'Analyzing sales · waiting for AI',
    A03: 'Evaluating marketing · waiting for AI',
    A04: 'Reviewing findings · waiting for AI',
    A05: 'Drafting plan · waiting for AI',
};

const ACTIVE_STATUSES = new Set(['queued', 'running', 'waiting', 'reviewing']);

export function waitingDependency(
    role: RoleCode,
    snapshot: Snapshot | null,
): string | null {
    if (!snapshot || !ACTIVE_STATUSES.has(snapshot.status)) return null;
    if (agentState(role, snapshot) !== 'idle') return null;

    const dataState = agentState('A01', snapshot);
    const salesState = agentState('A02', snapshot);
    const marketingState = agentState('A03', snapshot);
    const reviewState = agentState('A04', snapshot);

    if (role === 'A02' || role === 'A03') {
        return dataState !== 'complete' ? 'Waiting on Mira (Data)' : null;
    }
    if (role === 'A04') {
        if (dataState !== 'complete') return 'Waiting on Data & Analysts';
        if (salesState !== 'complete' && marketingState !== 'complete')
            return 'Waiting on Jon & Lina';
        if (salesState !== 'complete') return 'Waiting on Jon (Sales)';
        if (marketingState !== 'complete') return 'Waiting on Lina (Marketing)';
        return null;
    }
    if (role === 'A05') {
        if (dataState !== 'complete') return 'Waiting on Data & Review';
        if (reviewState !== 'complete') return 'Waiting on Amara (Review)';
    }
    return null;
}

export function taskLabel(
    role: RoleCode,
    state: State,
    code?: string | null,
    provider?: 'mock' | 'openai' | 'gemini',
    dependency?: string | null,
) {
    const liveAi = provider === 'openai' || provider === 'gemini';
    if (state === 'idle') return dependency ?? 'Waiting for a task';
    if (state === 'meeting') {
        if (role === 'A04') {
            return liveAi ? openAiWorkLabels.A04 : workLabels.A04;
        }
        return 'Analyst review participant';
    }
    if (state === 'working') {
        if (role !== 'A01' && liveAi) {
            return openAiWorkLabels[role];
        }
        return workLabels[role];
    }
    if (state === 'waiting' && code === 'rate_limited')
        return 'API rate limit · waiting to retry';
    if (state === 'error' && code === 'provider_quota')
        return 'Failed · provider quota exhausted';
    return stateLabel(state);
}
import type { Room } from './office-map';

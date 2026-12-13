export type RoleCode = 'A01' | 'A02' | 'A03' | 'A04' | 'A05';

export type Activity = {
    sequence: number;
    type: string;
    status: string;
    role: string | null;
    role_code: RoleCode | null;
    task_id: number | null;
    code: string | null;
    at: string;
};

export type Task = {
    id: number;
    role_code: RoleCode;
    status: string;
    revision: number;
    attempts: number;
    code: string | null;
};

export type Snapshot = {
    status: string;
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
    A01: 'Preparing data and forecast',
    A02: 'Analyzing sales and financial evidence',
    A03: 'Reviewing marketing opportunities',
    A04: 'Verifying findings and evidence',
    A05: 'Preparing strategic recommendations',
};

export function taskLabel(role: RoleCode, state: State, code?: string | null) {
    if (state === 'idle') return 'Waiting for a task';
    if (state === 'meeting')
        return role === 'A04' ? workLabels[role] : 'Analyst review participant';
    if (state === 'working') return workLabels[role];
    if (state === 'waiting' && code === 'rate_limited')
        return 'API rate limit · waiting to retry';
    if (state === 'error' && code === 'provider_quota')
        return 'Failed · provider quota exhausted';
    return stateLabel(state);
}
import type { Room } from './office-map';

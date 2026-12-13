import type { Activity, RoleCode, Snapshot, State } from './activity';
import type { BubbleKind } from './office-dialogue';

export type WorkNote = {
    key: string;
    text: string;
    kind: Extract<BubbleKind, 'achievement' | 'technical' | 'review'>;
};
const roles: RoleCode[] = ['A01', 'A02', 'A03', 'A04', 'A05'];

export function workflowNotes(
    states: Record<RoleCode, State>,
    events: Activity[],
    snapshot: Snapshot | null,
    replay: boolean,
) {
    const notes: Partial<Record<RoleCode, WorkNote>> = {};
    for (const role of roles) {
        const state = states[role];
        const recent = events.filter((event) => event.role_code === role);
        const task = replay
            ? undefined
            : snapshot?.tasks.findLast((entry) => entry.role_code === role);
        if (state === 'meeting' && role === 'A04') {
            const meeting = recent.findLast(
                ({ type }) => type === 'meeting_started',
            );
            if (meeting)
                notes[role] = {
                    key: `review:${meeting.sequence}`,
                    kind: 'review',
                    text: 'Reviewing the submitted findings and their evidence.',
                };
        } else if (state === 'waiting' || state === 'error') {
            const failed = recent.findLast(
                ({ type }) => type === 'task_failed',
            );
            if (!failed && !task?.code) continue;
            const code = failed?.code ?? task?.code;
            const text =
                code === 'rate_limited'
                    ? state === 'waiting'
                        ? 'Provider rate limit. Waiting to retry.'
                        : 'Task failed after a provider rate limit.'
                    : code === 'provider_quota'
                      ? 'The provider reported insufficient quota.'
                      : state === 'waiting'
                        ? 'Waiting for the next task attempt.'
                        : 'Task failed. See the workflow for details.';
            notes[role] = {
                key: `issue:${role}:${failed?.sequence ?? task?.id}:${state}`,
                kind: 'technical',
                text,
            };
        } else if (state === 'complete') {
            const finished = recent.findLast(
                ({ type }) => type === 'task_completed',
            );
            if (!finished) continue;
            const saved = recent.some(
                ({ type, task_id }) =>
                    type === 'report_created' && task_id === finished.task_id,
            );
            const accepted =
                !replay && role === 'A04'
                    ? snapshot?.disposition?.accepted.length
                    : undefined;
            const text =
                accepted === undefined
                    ? saved
                        ? 'The findings were saved.'
                        : 'Task completed.'
                    : `Review complete. ${accepted} ${accepted === 1 ? 'finding' : 'findings'} accepted.`;
            notes[role] = {
                key: `complete:${finished.sequence}:${saved}:${accepted}`,
                kind: accepted === undefined ? 'achievement' : 'review',
                text,
            };
        }
    }
    return notes;
}

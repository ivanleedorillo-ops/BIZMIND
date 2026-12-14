import type { Activity, RoleCode, Snapshot, State } from './activity';
import type { Prop } from './office-dialogue';
import type { WorkNote } from './office-work-notes';

export type StagePhase = 'start' | 'mid' | 'end';

export type StageTransfer = {
    id: string;
    giver: RoleCode;
    receiver: RoleCode;
    prop: Prop;
};

export type StageBeat = {
    id: string;
    phase: StagePhase;
    label: string;
    agents: Record<RoleCode, State>;
    meeting: boolean;
    /** Explicit Conference Room attendees when meeting is true */
    meetingParticipants?: readonly RoleCode[];
    /** Who is actively presenting/speaking at the table or desk */
    presentingRole?: RoleCode | null;
    /** Hand-to-hand document/tablet transfers animated once both agents are seated */
    transfers?: readonly StageTransfer[];
    /** Triggers visual celebration sparkles around the team on completion */
    celebrate?: boolean;
    /** Location-gated workflow speech cues for this stage */
    notes: Partial<Record<RoleCode, WorkNote>>;
    focusRoles: readonly RoleCode[];
    /** Minimum time (ms) to hold once focus agents have physically arrived & sat down */
    settledHoldMs: number;
    /** Maximum time (ms) to wait if an agent walks from far across the office */
    maxWaitMs: number;
    /** Whether all real backend tasks represented by this beat have finished */
    backendDone: boolean;
    /** Events up to this beat */
    upToSequence: number;
};

const ALL_QUEUED: Record<RoleCode, State> = {
    A01: 'queued',
    A02: 'queued',
    A03: 'queued',
    A04: 'queued',
    A05: 'queued',
};

function taskFinished(
    events: Activity[],
    role: RoleCode,
    afterSeq: number,
): number | null {
    const done = events.find(
        (event) =>
            event.sequence > afterSeq &&
            event.role_code === role &&
            (event.type === 'task_completed' || event.type === 'task_failed'),
    );
    return done?.sequence ?? null;
}

/**
 * Converts a workflow's real persisted event stream into a cohesive
 * Start -> Mid -> End live visual choreography with inter-agent handoffs,
 * multi-turn Conference Room review meetings, and an All-Hands Executive
 * Briefing — strictly enforcing that no agent says they are analyzing or
 * reviewing until physically seated in their assigned office or meeting room.
 */
export function buildStageBeats(
    events: Activity[],
    snapshot: Snapshot | null,
): StageBeat[] {
    if (!events.length && !snapshot) return [];

    const beats: StageBeat[] = [];
    const providerName =
        snapshot?.provider === 'gemini'
            ? 'Gemini'
            : snapshot?.provider === 'openai'
              ? 'OpenAI'
              : null;
    const aiTag = providerName ? ` (${providerName})` : '';
    const aiWith = providerName ? ` with ${providerName}` : '';

    // START · Beat 0: Kickoff rally (all 5 agents walk to their offices; zero premature work speech)
    const startEvent = events[0];
    const dataStart = events.find(
        (e) => e.role_code === 'A01' && e.type === 'task_started',
    );
    if (!dataStart) {
        beats.push({
            id: 'start-rally',
            phase: 'start',
            label: 'All specialists heading to their offices',
            agents: { ...ALL_QUEUED },
            meeting: false,
            notes: {},
            focusRoles: ['A01', 'A02', 'A03', 'A04', 'A05'],
            settledHoldMs: 900,
            maxWaitMs: 2400,
            backendDone: false,
            upToSequence: startEvent?.sequence ?? 0,
        });
        return beats;
    }

    // START · Beat 1: Mira profiles CSV & computes forecast at Data Intelligence while team settles in
    const dataDoneSeq = taskFinished(events, 'A01', dataStart.sequence);
    const recordCount = snapshot?.input_file?.rows;
    const recordText =
        typeof recordCount === 'number' && recordCount > 0
            ? `${new Intl.NumberFormat('en-US').format(recordCount)} sales records`
            : 'the uploaded sales CSV';

    beats.push({
        id: `start-data-${dataStart.sequence}`,
        phase: 'start',
        label: 'Mira · Validating CSV & computing forecast',
        agents: {
            ...ALL_QUEUED,
            A01: 'working',
        },
        meeting: false,
        presentingRole: 'A01',
        notes: {
            A01: {
                key: `stage:data:${dataStart.sequence}`,
                kind: 'technical',
                text: `Validating ${recordText} and computing the forecast baseline.`,
                require: 'office',
            },
            A02: {
                key: `stage:a02-wait:${dataStart.sequence}`,
                kind: 'speech',
                text: 'At my desk — waiting for Mira’s validated dataset.',
                require: 'office',
            },
            A03: {
                key: `stage:a03-wait:${dataStart.sequence}`,
                kind: 'speech',
                text: 'Ready in Marketing once the data check finishes.',
                require: 'office',
            },
        },
        focusRoles: ['A01'],
        settledHoldMs: 2200,
        maxWaitMs: 5000,
        backendDone: dataDoneSeq !== null,
        upToSequence: dataStart.sequence,
    });

    // START · Beat 2: Mira completes profiling and hands off dataset to Jon & Lina
    if (dataDoneSeq !== null) {
        beats.push({
            id: `start-handoff-${dataDoneSeq}`,
            phase: 'start',
            label: 'Mira · Validated dataset handed off to Sales & Marketing',
            agents: {
                A01: 'complete',
                A02: 'queued',
                A03: 'queued',
                A04: 'queued',
                A05: 'queued',
            },
            meeting: false,
            notes: {
                A01: {
                    key: `stage:data-done:${dataDoneSeq}`,
                    kind: 'achievement',
                    text: 'CSV profile and forecast are ready — sending to Jon & Lina.',
                    require: 'office',
                },
                A02: {
                    key: `stage:a02-ack:${dataDoneSeq}`,
                    kind: 'speech',
                    text: 'Got the dataset — opening sales and margin checks.',
                    require: 'office',
                },
                A03: {
                    key: `stage:a03-ack:${dataDoneSeq}`,
                    kind: 'speech',
                    text: 'Received — starting marketing opportunity review.',
                    require: 'office',
                },
            },
            focusRoles: ['A01', 'A02', 'A03'],
            settledHoldMs: 1800,
            maxWaitMs: 3600,
            backendDone: true,
            upToSequence: dataDoneSeq,
        });
    }

    // MID -> END: Walk chronologically through specialist office work, Conference meetings, revisions & executive plan
    let cursor = dataDoneSeq ?? dataStart.sequence;
    let round = 0;
    let reviewIndex = 0;

    while (cursor < (events.at(-1)?.sequence ?? 0)) {
        const nextAnalystStart = events.find(
            (e) =>
                e.sequence > cursor &&
                (e.role_code === 'A02' || e.role_code === 'A03') &&
                e.type === 'task_started',
        );
        const nextMeeting = events.find(
            (e) =>
                e.sequence > cursor &&
                e.role_code === 'A04' &&
                (e.type === 'meeting_started' || e.type === 'task_started'),
        );
        const nextStrategy = events.find(
            (e) =>
                e.sequence > cursor &&
                e.role_code === 'A05' &&
                e.type === 'task_started',
        );

        const nextSeq = Math.min(
            nextAnalystStart?.sequence ?? Infinity,
            nextMeeting?.sequence ?? Infinity,
            nextStrategy?.sequence ?? Infinity,
        );
        if (!Number.isFinite(nextSeq)) break;

        if (nextAnalystStart && nextAnalystStart.sequence === nextSeq) {
            const boundarySeq =
                nextMeeting?.sequence ?? nextStrategy?.sequence ?? Infinity;
            const roundAnalysts = events.filter(
                (e) =>
                    e.sequence > cursor &&
                    e.sequence < boundarySeq &&
                    (e.role_code === 'A02' || e.role_code === 'A03') &&
                    e.type === 'task_started',
            );
            const activeRoles = Array.from(
                new Set(roundAnalysts.map((e) => e.role_code as RoleCode)),
            );
            const lastStartSeq =
                roundAnalysts.at(-1)?.sequence ?? nextAnalystStart.sequence;
            const doneSeqs = activeRoles.map((role) => {
                const startForRole = roundAnalysts.find(
                    (e) => e.role_code === role,
                );
                return startForRole
                    ? taskFinished(events, role, startForRole.sequence)
                    : null;
            });
            const allAnalystsDone =
                doneSeqs.length > 0 && doneSeqs.every((seq) => seq !== null);
            const maxDoneSeq = allAnalystsDone
                ? Math.max(...(doneSeqs as number[]))
                : lastStartSeq;

            const agents: Record<RoleCode, State> = {
                A01: 'complete',
                A02: activeRoles.includes('A02')
                    ? 'working'
                    : round > 0
                      ? 'complete'
                      : 'queued',
                A03: activeRoles.includes('A03')
                    ? 'working'
                    : round > 0
                      ? 'complete'
                      : 'queued',
                A04: 'queued',
                A05: 'queued',
            };
            const who =
                activeRoles.includes('A02') && activeRoles.includes('A03')
                    ? 'Jon & Lina'
                    : activeRoles.includes('A02')
                      ? 'Jon'
                      : 'Lina';

            const analystNotes: Partial<Record<RoleCode, WorkNote>> = {};
            if (activeRoles.includes('A02')) {
                analystNotes.A02 = {
                    key: `stage:a02-work:${round}:${lastStartSeq}`,
                    kind: 'technical',
                    text:
                        round === 0
                            ? `Analyzing sales trends, top SKUs, and margins${aiWith}.`
                            : `Tightening sales evidence for Amara’s review${aiWith}.`,
                    require: 'office',
                };
            }
            if (activeRoles.includes('A03')) {
                analystNotes.A03 = {
                    key: `stage:a03-work:${round}:${lastStartSeq}`,
                    kind: 'technical',
                    text:
                        round === 0
                            ? `Evaluating marketing opportunities and growth channels${aiWith}.`
                            : `Refining marketing recommendations with stricter evidence${aiWith}.`,
                    require: 'office',
                };
            }
            if (round === 0) {
                analystNotes.A04 = {
                    key: `stage:a04-prep:${lastStartSeq}`,
                    kind: 'speech',
                    text: 'Preparing the Conference Room review checklist.',
                    require: 'office',
                };
            }

            beats.push({
                id: `mid-analysts-r${round}-${lastStartSeq}`,
                phase: 'mid',
                label:
                    round === 0
                        ? `${who} · Analyzing sales & marketing${aiTag}`
                        : `${who} · Revising findings in office${aiTag}`,
                agents,
                meeting: false,
                notes: analystNotes,
                focusRoles: activeRoles,
                settledHoldMs: round === 0 ? 2500 : 1900,
                maxWaitMs: round === 0 ? 5200 : 4200,
                backendDone: allAnalystsDone,
                upToSequence: lastStartSeq,
            });

            cursor = allAnalystsDone ? maxDoneSeq : Infinity;
            round++;
            continue;
        }

        if (nextMeeting && nextMeeting.sequence === nextSeq) {
            const meetingEvent =
                events.find(
                    (e) =>
                        e.sequence >= nextMeeting.sequence &&
                        e.role_code === 'A04' &&
                        e.type === 'meeting_started',
                ) ?? nextMeeting;
            const reviewDoneSeq = taskFinished(
                events,
                'A04',
                nextMeeting.sequence,
            );
            const revisionRequested =
                reviewDoneSeq !== null &&
                events.some(
                    (e) =>
                        e.sequence > nextMeeting.sequence &&
                        e.sequence <= reviewDoneSeq &&
                        e.type === 'revision_requested',
                );
            const acceptedCount = snapshot?.disposition?.accepted.length;
            const participants: RoleCode[] = ['A02', 'A03', 'A04'];

            // Turn 1 of Conference Meeting (first review round): Jon & Lina present & hand documents to Amara
            if (reviewIndex === 0) {
                beats.push({
                    id: `mid-meeting-present-${meetingEvent.sequence}`,
                    phase: 'mid',
                    label: 'Conference Room · Jon & Lina presenting findings to Amara',
                    agents: {
                        A01: 'complete',
                        A02: 'meeting',
                        A03: 'meeting',
                        A04: 'meeting',
                        A05: 'queued',
                    },
                    meeting: true,
                    meetingParticipants: participants,
                    presentingRole: 'A02',
                    transfers: [
                        {
                            id: `handoff-a02-a04-${meetingEvent.sequence}`,
                            giver: 'A02',
                            receiver: 'A04',
                            prop: 'document',
                        },
                    ],
                    notes: {
                        A02: {
                            key: `stage:mtg-jon:${meetingEvent.sequence}`,
                            kind: 'review',
                            text: 'Sales report ready — top products and weak weeks are mapped.',
                            require: 'conference',
                        },
                        A03: {
                            key: `stage:mtg-lina:${meetingEvent.sequence}`,
                            kind: 'review',
                            text: 'Marketing ideas are aligned with those sales drivers.',
                            require: 'conference',
                        },
                    },
                    focusRoles: participants,
                    settledHoldMs: 2500,
                    maxWaitMs: 7000,
                    backendDone: true,
                    upToSequence: meetingEvent.sequence,
                });
            }

            // Turn 2 of Conference Meeting: Amara cross-checks & decides (approve or request revision)
            const decideNotes: Partial<Record<RoleCode, WorkNote>> = {
                A04: {
                    key: `stage:mtg-amara:${meetingEvent.sequence}:${revisionRequested}`,
                    kind: 'review',
                    text: revisionRequested
                        ? 'Good start — let’s tighten the evidence before sign-off.'
                        : typeof acceptedCount === 'number' && acceptedCount > 0
                          ? `Evidence verified — approving ${acceptedCount} ${acceptedCount === 1 ? 'finding' : 'findings'} for Dev.`
                          : `Cross-checking both reports for consistency${aiWith}.`,
                    require: 'conference',
                },
            };
            if (revisionRequested) {
                decideNotes.A03 = {
                    key: `stage:mtg-revise-ack:${meetingEvent.sequence}`,
                    kind: 'speech',
                    text: 'Understood — heading back to my desk to revise.',
                    require: 'conference',
                };
            } else if (reviewDoneSeq !== null) {
                decideNotes.A02 = {
                    key: `stage:mtg-ok-ack:${meetingEvent.sequence}`,
                    kind: 'speech',
                    text: 'Great — ready for Dev’s executive plan.',
                    require: 'conference',
                };
            }

            beats.push({
                id: `mid-meeting-decide-${meetingEvent.sequence}`,
                phase: 'mid',
                label: revisionRequested
                    ? 'Conference Room · Amara requesting targeted revision'
                    : reviewIndex > 0
                      ? `Conference Room · Final review sign-off${aiTag}`
                      : `Conference Room · Amara reviewing & verifying findings${aiTag}`,
                agents: {
                    A01: 'complete',
                    A02: 'meeting',
                    A03: 'meeting',
                    A04: 'meeting',
                    A05: 'queued',
                },
                meeting: true,
                meetingParticipants: participants,
                presentingRole: 'A04',
                transfers: [
                    {
                        id: `handoff-a03-a04-${meetingEvent.sequence}`,
                        giver: 'A03',
                        receiver: 'A04',
                        prop: 'document',
                    },
                ],
                notes: decideNotes,
                focusRoles: participants,
                settledHoldMs: 2400,
                maxWaitMs: 5600,
                backendDone: reviewDoneSeq !== null,
                upToSequence: reviewDoneSeq ?? meetingEvent.sequence,
            });

            reviewIndex++;
            cursor = reviewDoneSeq ?? Infinity;
            continue;
        }

        if (nextStrategy && nextStrategy.sequence === nextSeq) {
            const strategyDoneSeq = taskFinished(
                events,
                'A05',
                nextStrategy.sequence,
            );
            const workflowCompleted = events.some(
                (e) => e.type === 'workflow_completed',
            );

            // END · Beat A: Dev drafts the Executive Strategic Plan in Executive Office
            beats.push({
                id: `end-strategy-${nextStrategy.sequence}`,
                phase: 'end',
                label: `Dev · Drafting executive Strategic Plan${aiTag}`,
                agents: {
                    A01: 'complete',
                    A02: 'complete',
                    A03: 'complete',
                    A04: 'complete',
                    A05: 'working',
                },
                meeting: false,
                presentingRole: 'A05',
                notes: {
                    A05: {
                        key: `stage:dev-draft:${nextStrategy.sequence}`,
                        kind: 'technical',
                        text: `Synthesizing approved findings into the Strategic Plan${aiWith}.`,
                        require: 'office',
                    },
                    A04: {
                        key: `stage:amara-handoff:${nextStrategy.sequence}`,
                        kind: 'achievement',
                        text: 'Review approved — Dev is assembling the final plan.',
                        require: 'office',
                    },
                },
                focusRoles: ['A05'],
                settledHoldMs: 2500,
                maxWaitMs: 5000,
                backendDone: strategyDoneSeq !== null && workflowCompleted,
                upToSequence: nextStrategy.sequence,
            });

            // END · Beat B: All-Hands Executive Briefing & Celebration in Conference Room once published!
            if (strategyDoneSeq !== null && workflowCompleted) {
                const completedEvent = events.findLast(
                    (e) => e.type === 'workflow_completed',
                );
                const allFive: RoleCode[] = ['A01', 'A02', 'A03', 'A04', 'A05'];
                beats.push({
                    id: `end-briefing-${completedEvent?.sequence ?? strategyDoneSeq}`,
                    phase: 'end',
                    label: 'All-Hands Briefing · Strategic Plan published!',
                    agents: {
                        A01: 'meeting',
                        A02: 'meeting',
                        A03: 'meeting',
                        A04: 'meeting',
                        A05: 'meeting',
                    },
                    meeting: true,
                    meetingParticipants: allFive,
                    presentingRole: 'A05',
                    transfers: [
                        {
                            id: `handoff-a05-a04-${completedEvent?.sequence ?? strategyDoneSeq}`,
                            giver: 'A05',
                            receiver: 'A04',
                            prop: 'document',
                        },
                    ],
                    celebrate: true,
                    notes: {
                        A05: {
                            key: `stage:final-dev:${completedEvent?.sequence ?? strategyDoneSeq}`,
                            kind: 'achievement',
                            text: 'Strategic Plan is published and ready to review!',
                            require: 'conference',
                        },
                        A02: {
                            key: `stage:final-jon:${completedEvent?.sequence ?? strategyDoneSeq}`,
                            kind: 'speech',
                            text: 'Great teamwork everyone — plan is live!',
                            require: 'conference',
                        },
                    },
                    focusRoles: allFive,
                    settledHoldMs: 3000,
                    maxWaitMs: 7600,
                    backendDone: true,
                    upToSequence: completedEvent?.sequence ?? strategyDoneSeq,
                });
            }

            cursor = strategyDoneSeq ?? Infinity;
            continue;
        }

        break;
    }

    return beats;
}

const STARTED_STORAGE_KEY = 'bizmind.hq.startedAt';
const STARTED_WINDOW_MS = 15_000;

export function markWorkflowStarted(): void {
    try {
        window.sessionStorage?.setItem(STARTED_STORAGE_KEY, String(Date.now()));
    } catch {
        // Ignore storage restrictions in private browsing modes.
    }
}

export function consumeWorkflowStarted(): boolean {
    try {
        const raw = window.sessionStorage?.getItem(STARTED_STORAGE_KEY);
        if (!raw) return false;
        window.sessionStorage?.removeItem(STARTED_STORAGE_KEY);
        const at = Number(raw);
        return Number.isFinite(at) && Date.now() - at <= STARTED_WINDOW_MS;
    } catch {
        return false;
    }
}

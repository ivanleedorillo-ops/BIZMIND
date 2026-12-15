import type { RoleCode, State } from './activity';
import {
    buildConversation,
    defaultDialogue,
    frequencyWeight,
    idleEmotion,
    readingDuration,
} from './office-dialogue';
import type {
    BubbleCue,
    DialogueSettings,
    Emotion,
    Gesture,
    Prop,
} from './office-dialogue';
import {
    activitySpots,
    adjacentFloor,
    canStepBetween,
    extraSocialSpot,
    findPath,
    fixtureKey,
    isShared,
    isSharedBreak,
    objectAt,
    roomAt,
    sameTile,
    seatAt,
    stations,
    sharedBreaks,
    sharedSpots,
    tileKey,
    wallBetween,
} from './office-map';
import type {
    Room,
    Seat,
    SharedActivity,
    SharedBreak,
    Spot,
    Tile,
} from './office-map';
import { activities, needs, personalities } from './office-personalities';
import type { ActivityName, Need, Needs } from './office-personalities';

export type OfficeInput = {
    agents: Record<RoleCode, State>;
    meeting: boolean;
    meetingParticipants?: readonly RoleCode[];
    enabled: boolean;
    celebration: number | null;
    dialogue?: DialogueSettings;
};

type BookStage = 'collect' | 'read' | 'return' | 'shelf';
type Plan = {
    activity: ActivityName;
    face?: Tile;
    deadline: number;
    bookStage?: BookStage;
    origin?: Spot;
};
type Agenda =
    | { phase: 'available'; until: number }
    | { phase: 'travel'; plan: Plan }
    | { phase: 'activity'; plan: Plan; since: number; until: number }
    | { phase: 'business' };

type Step = { tile: Tile; elapsed: number };
type Agent = {
    station: (typeof stations)[number];
    tile: Tile;
    goal: Tile;
    face: Tile;
    path: Tile[];
    move: Step | null;
    retry: number;
    blockedCount: number;
    agenda: Agenda;
    needs: Needs;
    recent: Partial<Record<ActivityName, number>>;
    meal: boolean;
    cup: boolean;
    decorated: number;
    celebration: number | null;
    state: State;
    yielding: boolean;
    history: ActivityName[];
    conversations: ConversationRecord[];
    suggestion: ActivityName | null;
    suggestUntil: number;
    socialAfter: number;
    posture: number;
    seat: Seat | null;
    workSince: number;
};

type SocialActivity = SharedActivity | SharedBreak;
type Conversation = {
    id: number;
    activity: SocialActivity | 'celebrate';
    members: Agent[];
    script: ReturnType<typeof buildConversation>;
    since: number | null;
    strolled: boolean;
};

type ConversationRecord = { id: number; title: string; with: RoleCode[] };
type SocialAnimation = {
    gesture: Gesture;
    mood: Emotion;
    speaker: boolean;
    since: number;
    partner: Tile;
    display: boolean;
};
export type PropTransfer = {
    id: string;
    prop: Prop;
    giver: RoleCode;
    receiver: RoleCode;
    progress: number;
};

export type OfficeLifeStatus = {
    activity: ActivityName | null;
    phase: Agenda['phase'];
    needs: Needs;
    speech: string | null;
    location: Room | null;
    destination: Room | null;
    object: string | null;
    history: readonly ActivityName[];
    companions: readonly RoleCode[];
    conversations: readonly ConversationRecord[];
    suggestion: ActivityName | null;
    bubble: BubbleCue | null;
    social: SocialAnimation | null;
    mood: Emotion;
    activityElapsed: number;
    objectTile?: Tile;
    posture: number;
    seat: Seat | null;
    supplies: { cup: boolean; meal: boolean; book: boolean };
    bookStage?: BookStage;
    workElapsed: number;
};

export type OfficeLifeSnapshot = Partial<Record<RoleCode, OfficeLifeStatus>>;

export const meetingRoles: ReadonlySet<RoleCode> = new Set([
    'A02',
    'A03',
    'A04',
]);
export const officeDutyStates: ReadonlySet<State> = new Set([
    'queued',
    'working',
    'meeting',
    'waiting',
]);
const needKeys = Object.keys(needs) as Need[];
const activityNames = Object.keys(activities) as ActivityName[];
const decay: Needs = {
    energy: -0.4,
    hunger: 0.53,
    social: -0.55,
    happiness: -0.26,
    entertainment: -0.6,
    focus: -0.47,
    stress: 0.44,
};
const stepDuration = 172;
const decisionInterval = 320;
const restInterval = 850;
const suggestionLifetime = 70_000;
const socialRequestPatience = 8_000;
const seatedActivities = new Set<ActivityName>([
    'rest',
    'eat',
    'read',
    'chess',
    'tv',
]);
const optionalFurniture = new Set<ActivityName>([
    'decorate',
    'water',
    'tv',
    'window',
    'organize',
    'board',
    'clock',
]);

const bounded = (value: number) => Math.min(100, Math.max(0, value));
const hasPlan = (agenda: Agenda): agenda is Extract<Agenda, { plan: Plan }> =>
    agenda.phase === 'travel' || agenda.phase === 'activity';

export class OfficeLife {
    private readonly agents: Agent[] = stations.map((station, index) => ({
        station,
        tile: station.seat,
        goal: station.seat,
        face: station.desk,
        path: [],
        move: null,
        retry: 0,
        blockedCount: 0,
        agenda: { phase: 'available', until: 480 + index * 280 },
        needs: { ...personalities[station.role].initial },
        recent: {},
        meal: false,
        cup: false,
        decorated: 0,
        celebration: null,
        state: 'idle',
        yielding: false,
        history: [],
        conversations: [],
        suggestion: null,
        suggestUntil: 0,
        socialAfter: 0,
        posture: 0,
        seat: null,
        workSince: 0,
    }));

    private clock = 0;
    private visualClock = 0;
    private sinceDecision = 0;
    private enabled = true;
    private celebration: { sequence: number; until: number } | null = null;
    private lastGathering: number | null = null;
    private dialogue = defaultDialogue;
    private readonly conversations = new Set<Conversation>();
    private readonly activeGroups = new Map<Agent, Conversation>();
    private readonly relationships = new Map<string, number>();
    private readonly recentTopics = new Map<string, number>();
    private readonly lastPartner = new Map<string, number>();
    private nextGroup = 1;
    private nextOfficeEvent = 29_000;
    private readonly doors = new Map<string, { open: number; hold: number }>();
    private readonly random: () => number;

    constructor(random = Math.random) {
        this.random = random;
    }

    apply(input: OfficeInput, immediate = false) {
        this.enabled = input.enabled;
        this.dialogue = input.dialogue ?? defaultDialogue;
        if (this.dialogue.social === 'off')
            for (const session of this.conversations)
                this.interrupt(session.members[0]);
        if (
            input.celebration !== null &&
            this.celebration?.sequence !== input.celebration
        ) {
            this.celebration = {
                sequence: input.celebration,
                until: this.clock + 32_000,
            };
            for (const agent of this.agents) {
                if (agent.agenda.phase === 'available')
                    agent.agenda.until = this.clock;
            }
        }

        const participants = input.meetingParticipants
            ? new Set(input.meetingParticipants)
            : meetingRoles;

        for (const agent of this.agents) {
            const { station } = agent;
            const attending = input.meeting && participants.has(station.role);
            const prior = agent.state;
            agent.state = attending ? 'meeting' : input.agents[station.role];
            const assigned = officeDutyStates.has(agent.state);
            const returningToDesk =
                !input.enabled && agent.state === 'complete';
            if (assigned && agent.agenda.phase !== 'business') {
                this.interrupt(agent);
            }
            if (assigned) {
                agent.suggestion = null;
                agent.cup = false;
                if (prior !== agent.state) agent.workSince = this.visualClock;
                agent.yielding = false;
                agent.agenda = { phase: 'business' };
            } else if (agent.agenda.phase === 'business') {
                this.setGoal(
                    agent,
                    returningToDesk
                        ? station.seat
                        : (agent.move?.tile ?? agent.tile),
                );
                this.makeAvailable(agent);
            }
            if (assigned || returningToDesk || immediate) {
                const destination = attending ? station.meeting : station.seat;
                this.setGoal(agent, destination);
                if (immediate) {
                    agent.tile = destination;
                    agent.move = null;
                    agent.path = [];
                    agent.retry = 0;
                    agent.blockedCount = 0;
                    agent.seat = null;
                    agent.posture = 0;
                }
                if (!agent.move && sameTile(agent.tile, destination))
                    agent.face = attending
                        ? (seatAt(station.meeting)?.face ?? station.desk)
                        : station.desk;
            }
        }
    }

    setNeed(role: RoleCode, need: Need, value: number) {
        const agent = this.agents.find((entry) => entry.station.role === role);
        if (!agent || !Number.isFinite(value)) return;
        agent.needs[need] = bounded(value);
        if (agent.agenda.phase === 'available') agent.agenda.until = this.clock;
    }

    suggest(role: RoleCode, activity: ActivityName) {
        const agent = this.agents.find((entry) => entry.station.role === role);
        if (
            !agent ||
            !this.enabled ||
            agent.agenda.phase === 'business' ||
            activity === 'celebrate' ||
            (isShared(activity) && this.dialogue.social === 'off')
        )
            return false;
        agent.suggestion = activity;
        agent.suggestUntil = this.clock + suggestionLifetime;
        if (agent.agenda.phase === 'available') agent.agenda.until = this.clock;
        return true;
    }

    doorOpenness(key: string) {
        return this.doors.get(key)?.open ?? 0;
    }

    step(delta: number) {
        const elapsed = Math.max(0, Math.min(100, delta));
        this.visualClock += elapsed;
        const running = this.enabled;
        const moving = this.agents.filter(
            (agent) =>
                running ||
                agent.yielding ||
                agent.agenda.phase === 'business' ||
                agent.state === 'complete',
        );
        if (running || moving.length) {
            for (const { tile, move } of this.agents) {
                const wall = move ? wallBetween(tile, move.tile) : undefined;
                const door = wall?.door ? this.doors.get(wall.key) : undefined;
                if (door) door.hold = 850;
            }
            for (const [key, door] of this.doors) {
                door.open =
                    bounded(
                        door.open * 100 +
                            (door.hold > 0 ? elapsed / 2 : -elapsed / 3),
                    ) / 100;
                door.hold = Math.max(0, door.hold - elapsed);
                if (door.open === 0 && door.hold === 0) this.doors.delete(key);
            }
        }
        for (const agent of moving) {
            const move = agent.move;
            if (move) {
                move.elapsed += elapsed;
                if (move.elapsed >= stepDuration) {
                    agent.tile = move.tile;
                    agent.move = null;
                    if (sameTile(agent.tile, agent.goal))
                        agent.workSince = this.visualClock;
                }
            }
            if (
                agent.agenda.phase === 'business' &&
                !agent.move &&
                sameTile(agent.tile, agent.goal)
            )
                agent.face =
                    agent.state === 'meeting' &&
                    sameTile(agent.goal, agent.station.meeting)
                        ? (seatAt(agent.station.meeting)?.face ??
                          agent.station.desk)
                        : agent.station.desk;
            if (agent.yielding && sameTile(agent.tile, agent.goal))
                agent.yielding = false;
            agent.retry = Math.max(0, agent.retry - elapsed);
        }

        if (running) {
            this.clock += elapsed;
            this.sinceDecision += elapsed;
            if (this.sinceDecision >= decisionInterval) {
                this.schedule(this.sinceDecision / 1000);
                this.sinceDecision = 0;
            }
        }

        for (const agent of moving) this.updatePosture(agent, elapsed);
        // Work routes reserve their next cells before break traffic can claim them.
        for (const agent of moving.filter(
            (entry) => entry.agenda.phase === 'business',
        ))
            this.move(agent);
        for (const agent of moving.filter(
            (entry) => entry.agenda.phase !== 'business',
        ))
            this.move(agent);
    }

    *frames(interpolate: boolean) {
        for (const agent of this.agents) {
            const status = this.status(agent);
            const fraction = interpolate
                ? (agent.move?.elapsed ?? 0) / stepDuration
                : 0;
            const [c, r] = agent.tile;
            const [nextC, nextR] = agent.move?.tile ?? agent.tile;
            yield {
                role: agent.station.role,
                state: agent.state,
                tile: agent.tile,
                next: agent.move?.tile ?? null,
                column: c + (nextC - c) * fraction,
                row: r + (nextR - r) * fraction,
                face:
                    agent.move?.tile ??
                    status.social?.partner ??
                    agent.seat?.face ??
                    agent.face,
                decorated: agent.decorated,
                ...status,
            };
        }
    }

    *navigation() {
        for (const { station, tile, goal, path } of this.agents)
            yield { role: station.role, tile, goal, path };
    }

    *debugState() {
        for (const agent of this.agents) {
            yield {
                role: agent.station.role,
                tile: agent.tile,
                next: agent.move?.tile ?? null,
                goal: agent.goal,
                path: agent.path,
                seat: agent.seat,
                posture: agent.posture,
                blockedCount: agent.blockedCount,
                phase: agent.agenda.phase,
                activity: hasPlan(agent.agenda)
                    ? agent.agenda.plan.activity
                    : null,
            };
        }
    }

    private updatePosture(agent: Agent, elapsed: number) {
        const { agenda, goal, tile } = agent;
        const validAction =
            agenda.phase === 'activity' &&
            seatedActivities.has(agenda.plan.activity) &&
            (agenda.plan.activity !== 'read' ||
                agenda.plan.bookStage === 'read' ||
                this.activeGroups.has(agent));
        const atSeat =
            !agent.move &&
            sameTile(tile, goal) &&
            (agenda.phase === 'business' ||
                (!this.enabled &&
                    agent.state === 'complete' &&
                    sameTile(tile, agent.station.seat)) ||
                validAction)
                ? seatAt(tile)
                : undefined;
        if (atSeat && (!agent.seat || sameTile(atSeat.tile, agent.seat.tile))) {
            agent.seat = atSeat;
            agent.posture = Math.min(1, agent.posture + elapsed / 470);
        } else if (agent.seat) {
            agent.posture = Math.max(0, agent.posture - elapsed / 410);
            if (!agent.posture) agent.seat = null;
        }
    }

    *transfers(): Iterable<PropTransfer> {
        for (const session of this.conversations) {
            const turn = this.turn(session);
            if (!turn) continue;
            const { beat, elapsed } = turn;
            if (!beat.prop) continue;
            const giver = session.members[beat.speaker].station.role;
            const receiver =
                session.members[beat.speaker === 0 ? 1 : 0].station.role;
            yield {
                id: `${session.id}:${beat.from}`,
                giver,
                receiver,
                prop: beat.prop,
                progress: Math.max(0, Math.min(1, (elapsed - 380) / 800)),
            };
        }
    }

    private turn(session: Conversation | undefined) {
        if (session?.since == null) return null;
        const time = this.clock - session.since;
        const beat = session.script.beats.find(
            (entry) => time < entry.from + entry.duration,
        );
        return beat ? { beat, elapsed: time - beat.from } : null;
    }

    snapshot(): OfficeLifeSnapshot {
        return Object.fromEntries(
            this.agents.map((agent) => [
                agent.station.role,
                { ...this.status(agent), needs: { ...agent.needs } },
            ]),
        );
    }

    private status(agent: Agent): OfficeLifeStatus {
        const agenda = agent.agenda;
        const activity = hasPlan(agenda) ? agenda.plan.activity : null;
        const conversation = this.activeGroups.get(agent);
        const turn = this.turn(conversation);
        const role = agent.station.role;
        const activityElapsed =
            agenda.phase === 'activity' ? this.clock - agenda.since : 0;
        let bubble: BubbleCue | null = null;
        let social: SocialAnimation | null = null;
        const mood = idleEmotion(agent.needs);
        if (conversation && turn && agenda.phase === 'activity') {
            const { beat, elapsed } = turn;
            const speaker = conversation.members[beat.speaker];
            const partner = conversation.members[beat.speaker === 0 ? 1 : 0];
            const speaking = agent === speaker;
            const responding = agent === partner;
            const contact =
                beat.gesture === 'handshake' || beat.gesture === 'highFive';
            const adjacent =
                Math.abs(speaker.tile[0] - partner.tile[0]) +
                    Math.abs(speaker.tile[1] - partner.tile[1]) ===
                1;
            const important = contact || beat.prop;
            const kind = important && !responding ? 'listen' : beat.response;
            social = {
                speaker: speaking,
                mood: beat.mood,
                since: elapsed,
                gesture:
                    contact && !adjacent
                        ? speaking
                            ? 'greet'
                            : 'nod'
                        : speaking
                          ? beat.gesture
                          : kind,
                partner: speaking ? partner.tile : speaker.tile,
                display: Boolean(this.dialogue.reactions),
            };
            if (speaking && this.dialogue.dialogue !== 'off') {
                bubble = {
                    key: `${conversation.id}:${beat.from}`,
                    text: beat.text,
                    kind: beat.kind,
                    elapsed,
                    duration: beat.duration,
                    prepare: 260,
                };
            }
        } else if (
            agenda.phase === 'activity' &&
            !conversation &&
            this.dialogue.dialogue !== 'off'
        ) {
            const styles = personalities[role].dialogue;
            const thoughtful =
                activity === 'read' ||
                activity === 'window' ||
                activity === 'decorate';
            const amused = activity === 'play' || activity === 'celebrate';
            const quietEnough =
                this.dialogue.dialogue !== 'less' ||
                Math.floor(agenda.since / 640) % 3 === 0;
            const thought =
                mood === 'confused'
                    ? 'Where did I leave my notes?'
                    : 'A quiet moment to think.';
            const text =
                activity === 'celebrate'
                    ? styles.celebrate[0]
                    : (styles.activity[agenda.plan.activity] ??
                      (thoughtful ? thought : null));
            const duration = text ? readingDuration(text) : 0;
            if (text && quietEnough && activityElapsed < duration)
                bubble = {
                    key: `${role}:${agenda.since}`,
                    text,
                    kind: thoughtful
                        ? mood === 'confused'
                            ? 'confused'
                            : 'thought'
                        : amused
                          ? 'excited'
                          : 'speech',
                    elapsed: activityElapsed,
                    duration,
                    prepare: 160,
                };
        }
        const fixture =
            hasPlan(agenda) && activity !== 'clock'
                ? objectAt(agenda.plan.face)
                : undefined;
        return {
            activity,
            phase: agenda.phase,
            needs: agent.needs,
            speech: bubble?.text ?? null,
            location: roomAt(agent.tile) ?? null,
            destination: roomAt(agent.goal) ?? null,
            object: fixture ? fixtureKey(fixture) : null,
            history: agent.history,
            companions:
                conversation?.members
                    .filter((other) => other !== agent)
                    .map((other) => other.station.role) ?? [],
            conversations: agent.conversations,
            suggestion: agent.suggestion,
            bubble,
            social,
            mood: social?.mood ?? mood,
            activityElapsed,
            objectTile: hasPlan(agenda) ? agenda.plan.face : undefined,
            posture: agent.posture,
            seat: agent.seat,
            supplies: {
                cup: agent.cup,
                meal: agent.meal,
                book:
                    hasPlan(agenda) &&
                    agenda.plan.activity === 'read' &&
                    (agenda.plan.bookStage === 'read' ||
                        (agenda.plan.bookStage === 'return' &&
                            agenda.phase === 'travel')),
            },
            bookStage: hasPlan(agenda) ? agenda.plan.bookStage : undefined,
            workElapsed:
                agenda.phase === 'business'
                    ? this.visualClock - agent.workSince
                    : 0,
        };
    }

    private schedule(seconds: number) {
        for (const agent of this.agents) {
            if (agent.agenda.phase === 'business') continue;
            if (agent.suggestion && this.clock > agent.suggestUntil)
                agent.suggestion = null;
            for (const need of needKeys) {
                agent.needs[need] = bounded(
                    agent.needs[need] + decay[need] * seconds,
                );
            }
            const agenda = agent.agenda;
            if (
                agenda.phase === 'travel' &&
                !this.isCoordinated(agent, agenda.plan.activity)
            ) {
                if (sameTile(agent.tile, agent.goal) && !agent.move)
                    this.begin(agent, agenda.plan);
                else if (this.clock >= agenda.plan.deadline)
                    this.interrupt(agent);
            }
            if (
                agenda.phase === 'activity' &&
                !this.isCoordinated(agent, agenda.plan.activity) &&
                this.clock >= agenda.until
            ) {
                if (!this.advanceBook(agent, agenda.plan))
                    this.complete(agent, agenda.plan.activity);
            }
        }
        this.updateConversations();
        if (this.gatherAfterProject()) return;
        this.inviteForBreak();
        for (const agent of this.agents) {
            if (
                agent.agenda.phase === 'available' &&
                this.clock >= agent.agenda.until &&
                !agent.move &&
                !agent.yielding
            )
                this.choose(agent);
        }
    }

    private choose(agent: Agent) {
        const priorities = personalities[agent.station.role].priorities;
        const canCelebrate =
            this.celebration !== null &&
            this.clock < this.celebration.until &&
            this.celebration.sequence !== agent.celebration;
        const candidates = activityNames
            .filter(
                (name) =>
                    (name !== 'celebrate' || canCelebrate) &&
                    ((name !== 'cook' && name !== 'collectFood') ||
                        !agent.meal) &&
                    (name !== 'eat' || agent.meal) &&
                    (name !== 'cleanCup' || agent.cup) &&
                    (!optionalFurniture.has(name) ||
                        this.dialogue.environment !== 'off') &&
                    (!isShared(name) || this.dialogue.social !== 'off'),
            )
            .map((name) => {
                const cue = activities[name].cue;
                const demand =
                    cue === 'hunger' || cue === 'stress'
                        ? agent.needs[cue]
                        : 100 - agent.needs[cue];
                const preference =
                    (priorities[name] ?? 1) *
                    (optionalFurniture.has(name)
                        ? frequencyWeight[this.dialogue.environment]
                        : 1);
                const lastUsed = agent.recent[name];
                const recent =
                    lastUsed !== undefined && this.clock - lastUsed < 13_000
                        ? 31
                        : 0;
                const variety =
                    Math.min(34, (this.clock - (lastUsed ?? 0)) / 2000) *
                    (preference - 0.45);
                const bonus =
                    name === 'celebrate'
                        ? 140
                        : name === 'eat' && agent.meal
                          ? 90
                          : name === 'cleanCup'
                            ? 44
                            : name === 'walk'
                              ? 24
                              : 0;
                const personalSetup =
                    name === 'decorate' &&
                    preference > 1.4 &&
                    agent.decorated === 0 &&
                    this.clock > 12_000
                        ? 25
                        : 0;
                const suggestion = agent.suggestion === name ? 250 : 0;
                return {
                    name,
                    score:
                        (12 + demand) * preference +
                        bonus +
                        personalSetup +
                        suggestion +
                        variety +
                        this.random() * 17 -
                        recent,
                };
            })
            .sort((a, b) => b.score - a.score);

        const occupied = this.occupied(agent);
        for (const { name } of candidates) {
            if (isShared(name)) {
                if (this.startConversation(agent, name, occupied)) return;
                if (
                    agent.suggestion === name &&
                    this.clock <
                        agent.suggestUntil -
                            suggestionLifetime +
                            socialRequestPatience
                ) {
                    this.makeAvailable(agent);
                    return;
                }
                continue;
            }
            if (
                isSharedBreak(name) &&
                (name === 'eat' ||
                    agent.needs.social <
                        (agent.suggestion === name ? 101 : 72)) &&
                this.startConversation(agent, name, occupied)
            )
                return;
            const spots =
                name === 'decorate'
                    ? [{ tile: agent.station.seat, face: agent.station.desk }]
                    : activitySpots[name];
            const paths = spots
                .filter(({ tile }) => !occupied.has(tileKey(tile)))
                .map((spot) => ({
                    ...spot,
                    path: findPath(agent.tile, spot.tile, occupied),
                }))
                .filter(
                    ({ path, tile }) =>
                        path.length > 0 || sameTile(agent.tile, tile),
                )
                .sort((a, b) => a.path.length - b.path.length);
            const spot = paths[0];
            if (!spot) continue;
            this.start(agent, name, spot.tile, spot.face, spot.path);
            if (name === 'celebrate')
                agent.celebration = this.celebration?.sequence ?? null;
            return;
        }
        this.makeAvailable(agent);
    }

    private isCoordinated(agent: Agent, activity: ActivityName) {
        return this.activeGroups.get(agent)?.activity === activity;
    }

    private inviteForBreak() {
        if (this.dialogue.social === 'off' || this.clock < this.nextOfficeEvent)
            return;
        this.nextOfficeEvent =
            this.clock + 43_000 / frequencyWeight[this.dialogue.social];
        const phase = Math.floor(this.clock / 35_000) % 4;
        const activity: SocialActivity = (
            ['coffee', 'eat', 'chess', 'rest'] as const
        )[phase];
        const initiator = this.agents
            .filter(
                (agent) =>
                    agent.agenda.phase === 'available' &&
                    !agent.move &&
                    !agent.suggestion &&
                    (activity !== 'eat' || agent.meal) &&
                    !agent.yielding,
            )
            .sort((a, b) => a.needs.social - b.needs.social)[0];
        if (initiator)
            this.startConversation(
                initiator,
                activity,
                this.occupied(initiator),
            );
    }

    private gatherAfterProject() {
        const project = this.celebration;
        if (
            !project ||
            this.lastGathering === project.sequence ||
            this.clock >= project.until ||
            this.agents.some(({ agenda }) => agenda.phase === 'business')
        )
            return false;
        if (this.dialogue.social === 'off') return false;
        for (const session of this.conversations)
            this.interrupt(session.members[0]);
        this.lastGathering = project.sequence;
        this.openConversation(this.agents, 'celebrate', 'conference');
        for (const agent of this.agents) {
            const target = agent.station.meeting;
            agent.celebration = project.sequence;
            this.start(
                agent,
                'celebrate',
                target,
                seatAt(target)?.face,
                findPath(agent.move?.tile ?? agent.tile, target),
            );
        }
        return true;
    }

    private startConversation(
        agent: Agent,
        activity: SocialActivity,
        occupied: ReadonlySet<string>,
    ) {
        const weight = frequencyWeight[this.dialogue.social];
        const requested = agent.suggestion === activity;
        if (!weight || (!requested && this.clock < agent.socialAfter))
            return false;
        const role = agent.station.role;
        const friends = personalities[role].friends;
        const partners = this.agents
            .filter(
                (entry) =>
                    entry !== agent &&
                    (!entry.suggestion || entry.suggestion === activity) &&
                    (entry.agenda.phase === 'available' ||
                        (requested &&
                            entry.agenda.phase === 'travel' &&
                            !entry.suggestion &&
                            !this.activeGroups.has(entry))) &&
                    (activity !== 'eat' || entry.meal) &&
                    !entry.move &&
                    !entry.yielding &&
                    (requested || this.clock >= entry.socialAfter),
            )
            .map((entry) => {
                const pair = this.pair(agent, entry);
                return {
                    entry,
                    affinity:
                        (this.relationships.get(pair) ?? 0) +
                        (friends.includes(entry.station.role) ? 6 : 0) -
                        entry.needs.social / 8 -
                        (this.clock - (this.lastPartner.get(pair) ?? -90_000) <
                        17_000 / weight
                            ? 15
                            : 0),
                };
            })
            .sort((a, b) => b.affinity - a.affinity);
        const locations = isShared(activity)
            ? sharedSpots[activity]
            : sharedBreaks[activity];
        for (const { entry: other } of partners) {
            for (const seats of locations) {
                const [first, second] = seats;
                const chosen = [
                    { agent, spot: first, occupied },
                    {
                        agent: other,
                        spot: second,
                        occupied: this.occupied(other),
                    },
                ];
                const extra = extraSocialSpot(activity, seats);
                const third =
                    extra && (role === 'A03' || role === 'A05' || weight > 1)
                        ? partners.find(({ entry }) => entry !== other)?.entry
                        : undefined;
                if (extra && third) {
                    const group = [
                        ...chosen,
                        {
                            agent: third,
                            spot: extra,
                            occupied: this.occupied(third),
                        },
                    ];
                    if (this.beginGroup(activity, group)) return true;
                }
                if (this.beginGroup(activity, chosen)) return true;
            }
        }
        return false;
    }

    private beginGroup(
        activity: SocialActivity,
        group: { agent: Agent; spot: Spot; occupied: ReadonlySet<string> }[],
    ) {
        const routes = group.map(({ agent, spot, occupied }) => {
            const reserved = new Set(occupied);
            for (const peer of group)
                if (peer.agent !== agent) reserved.add(tileKey(peer.spot.tile));
            if (reserved.has(tileKey(spot.tile))) return null;
            const path = findPath(agent.tile, spot.tile, reserved);
            return path.length || sameTile(agent.tile, spot.tile) ? path : null;
        });
        if (routes.some((route) => route === null)) return false;
        this.openConversation(
            group.map(({ agent }) => agent),
            activity,
            roomAt(group[0].spot.tile),
        );
        group.forEach(({ agent, spot }, index) =>
            this.start(
                agent,
                activity,
                spot.tile,
                spot.face,
                routes[index] ?? [],
            ),
        );
        return true;
    }

    private pair(a: Agent, b: Agent) {
        return [a.station.role, b.station.role].sort().join('/');
    }

    private openConversation(
        members: Agent[],
        activity: SocialActivity | 'celebrate',
        room?: Room,
    ) {
        const first = members[0];
        const script = buildConversation({
            activity,
            room,
            participants: members.map(({ station }) => station.role),
            clock: this.clock,
            affinity:
                this.relationships.get(this.pair(first, members[1])) ??
                (personalities[first.station.role].friends.includes(
                    members[1].station.role,
                )
                    ? 5
                    : 0),
            recentTopics: new Set(
                [...this.recentTopics]
                    .filter(([, time]) => this.clock - time < 75_000)
                    .map(([topic]) => topic),
            ),
            recentActivities: members.flatMap(({ history }) =>
                history.slice(0, 2),
            ),
            needs: first.needs,
            random: this.random,
        });
        this.recentTopics.set(script.id, this.clock);
        const session = {
            id: this.nextGroup++,
            activity,
            members,
            script,
            since: null,
            strolled: false,
        };
        this.conversations.add(session);
        for (const member of members) this.activeGroups.set(member, session);
    }

    private releaseGroup(session: Conversation) {
        this.conversations.delete(session);
        for (const member of session.members) this.activeGroups.delete(member);
    }

    private updateConversations() {
        for (const session of this.conversations) {
            const { members, activity, script } = session;
            if (session.since === null) {
                if (
                    members.some(
                        (agent) =>
                            agent.agenda.phase === 'travel' &&
                            this.clock >= agent.agenda.plan.deadline,
                    )
                ) {
                    this.interrupt(members[0]);
                } else if (
                    members.every(
                        (agent) =>
                            sameTile(agent.tile, agent.goal) && !agent.move,
                    )
                ) {
                    session.since = this.clock;
                    for (const agent of members)
                        if (agent.agenda.phase === 'travel')
                            this.begin(agent, agent.agenda.plan);
                }
                continue;
            }
            const elapsed = this.clock - session.since;
            if (
                activity === 'walk' &&
                !session.strolled &&
                elapsed > script.beats[1].from
            ) {
                session.strolled = true;
                const destinations: Tile[] = [
                    [4, 13],
                    [5, 13],
                ];
                const routes = members.map((agent, index) => {
                    const taken = this.occupied(agent);
                    taken.add(tileKey(destinations[1 - index]));
                    return findPath(agent.tile, destinations[index], taken);
                });
                if (routes.every((route) => route.length))
                    members.forEach((agent, index) => {
                        this.setGoal(agent, destinations[index]);
                        agent.path = routes[index];
                    });
            }
            if (elapsed < script.duration) continue;
            this.releaseGroup(session);
            for (const [index, agent] of members.entries()) {
                if (isSharedBreak(activity))
                    agent.needs.social = bounded(agent.needs.social + 17);
                agent.socialAfter =
                    this.clock +
                    4500 / (frequencyWeight[this.dialogue.social] || 1);
                agent.conversations = [
                    {
                        id: session.id,
                        title: script.title,
                        with: members
                            .filter((peer) => peer !== agent)
                            .map(({ station }) => station.role),
                    },
                    ...agent.conversations,
                ].slice(0, 5);
                for (const peer of members.slice(index + 1)) {
                    const pair = this.pair(agent, peer);
                    this.lastPartner.set(pair, this.clock);
                    this.relationships.set(
                        pair,
                        Math.min(18, (this.relationships.get(pair) ?? 0) + 2),
                    );
                }
                this.complete(agent, activity);
            }
        }
    }

    private start(
        agent: Agent,
        activity: ActivityName,
        target: Tile,
        face: Tile | undefined,
        path: Tile[],
    ) {
        this.setGoal(agent, target);
        agent.path = path;
        agent.agenda = {
            phase: 'travel',
            plan: {
                activity,
                face,
                bookStage:
                    activity === 'read' && !this.activeGroups.has(agent)
                        ? 'collect'
                        : undefined,
                origin:
                    activity === 'read' ? { tile: target, face } : undefined,
                deadline: this.clock + 5500 + path.length * 500,
            },
        };
    }

    private begin(agent: Agent, plan: Plan) {
        if (agent.suggestion === plan.activity) agent.suggestion = null;
        if (plan.face) agent.face = plan.face;
        agent.agenda = {
            phase: 'activity',
            plan,
            since: this.clock,
            until:
                this.clock +
                (plan.bookStage === 'collect' || plan.bookStage === 'return'
                    ? 1250
                    : activities[plan.activity].duration),
        };
    }

    private advanceBook(agent: Agent, plan: Plan) {
        if (plan.activity !== 'read' || !plan.origin) return false;
        if (plan.bookStage === 'collect') {
            for (const candidate of [seatAt([9, 16]), seatAt([8, 16])]) {
                if (
                    candidate &&
                    this.routeBook(
                        agent,
                        plan,
                        { tile: candidate.tile, face: candidate.face },
                        'read',
                    )
                )
                    return true;
            }
            this.begin(agent, { ...plan, bookStage: 'shelf' });
            return true;
        }
        return (
            plan.bookStage === 'read' &&
            this.routeBook(agent, plan, plan.origin, 'return')
        );
    }

    private routeBook(
        agent: Agent,
        plan: Plan,
        target: Spot,
        stage: BookStage,
    ) {
        const path = findPath(agent.tile, target.tile, this.occupied(agent));
        if (!path.length) return false;
        this.start(agent, 'read', target.tile, target.face, path);
        if (agent.agenda.phase === 'travel') {
            agent.agenda.plan.bookStage = stage;
            agent.agenda.plan.origin = plan.origin;
        }
        return true;
    }

    private complete(agent: Agent, activity: ActivityName) {
        const effects: Partial<Needs> = activities[activity].effects;
        for (const need of needKeys)
            agent.needs[need] = bounded(
                agent.needs[need] + (effects[need] ?? 0),
            );
        if (activity === 'cook' || activity === 'collectFood')
            agent.meal = true;
        if (activity === 'eat') agent.meal = false;
        if (activity === 'coffee') agent.cup = true;
        if (activity === 'cleanCup') agent.cup = false;
        if (activity === 'decorate') agent.decorated++;
        agent.recent[activity] = this.clock;
        agent.history = [activity, ...agent.history].slice(0, 5);
        this.makeAvailable(agent);
    }

    private makeAvailable(agent: Agent) {
        agent.agenda = { phase: 'available', until: this.clock + restInterval };
    }

    private interrupt(agent: Agent) {
        const group = this.activeGroups.get(agent);
        if (group) this.releaseGroup(group);
        for (const entry of group?.members ?? [agent]) {
            this.setGoal(entry, entry.move?.tile ?? entry.tile);
            this.makeAvailable(entry);
        }
    }

    private occupied(agent: Agent): Set<string> {
        const taken = new Set<string>();
        for (const other of this.agents) {
            if (other === agent) continue;
            taken.add(tileKey(other.tile));
            if (other.move) taken.add(tileKey(other.move.tile));
            if (
                hasPlan(other.agenda) ||
                other.agenda.phase === 'business' ||
                other.yielding ||
                (!this.enabled && other.state === 'complete')
            )
                taken.add(tileKey(other.goal));
        }
        return taken;
    }

    private setGoal(agent: Agent, target: Tile) {
        if (sameTile(agent.goal, target)) return;
        agent.goal = target;
        agent.path = [];
        agent.retry = 0;
        agent.blockedCount = 0;
    }

    private move(agent: Agent) {
        if (
            agent.move ||
            agent.posture > 0 ||
            sameTile(agent.tile, agent.goal) ||
            agent.retry > 0
        )
            return;
        const occupied = this.occupied(agent);
        if (
            !agent.path[0] ||
            occupied.has(tileKey(agent.path[0])) ||
            !canStepBetween(agent.tile, agent.path[0])
        ) {
            agent.path = findPath(agent.tile, agent.goal, occupied);
        }
        const next = agent.path[0];
        if (!next || !canStepBetween(agent.tile, next)) {
            if (this.yieldToPeer(agent, occupied)) {
                agent.blockedCount = 0;
                return;
            }
            agent.blockedCount++;
            agent.retry = 330;
            if (agent.agenda.phase === 'business') {
                this.clearWorkRoute(agent, occupied);
            } else if (
                agent.agenda.phase === 'travel' &&
                agent.blockedCount >= 6
            ) {
                // Bounded retry recovery: cleanly release unreachable/contested target
                agent.blockedCount = 0;
                this.interrupt(agent);
            }
            return;
        }
        // Final anti-overlap guard: ensure no peer occupies or is stepping onto `next`
        if (
            this.agents.some(
                (other) =>
                    other !== agent &&
                    (sameTile(other.tile, next) ||
                        (other.move && sameTile(other.move.tile, next))),
            )
        ) {
            agent.path = [];
            agent.retry = 160;
            return;
        }
        agent.blockedCount = 0;
        agent.face = next;
        const wall = wallBetween(agent.tile, next);
        if (wall?.door) {
            const door = this.doors.get(wall.key) ?? { open: 0, hold: 0 };
            door.hold = 850;
            this.doors.set(wall.key, door);
            if (door.open < 1) return;
        }
        agent.path.shift();
        agent.move = { tile: next, elapsed: 0 };
    }

    private yieldToPeer(agent: Agent, occupied: ReadonlySet<string>) {
        const [next] = findPath(agent.tile, agent.goal);
        if (!next) return false;
        const peer = this.agents.find(
            (entry) =>
                entry !== agent && !entry.move && sameTile(entry.tile, next),
        );
        if (
            !peer ||
            (agent.agenda.phase === 'business' &&
                peer.agenda.phase !== 'business')
        )
            return false;
        const isDoor = Boolean(wallBetween(agent.tile, next)?.door);
        const [opposite, exit] = findPath(peer.tile, peer.goal);
        const headOn = Boolean(opposite && sameTile(opposite, agent.tile));
        // Yield at door thresholds or head-on narrow aisle encounters
        if (!isDoor && !headOn) return false;
        // Step aside without changing the desk or activity reservation. The
        // other agent can then clear the threshold/aisle before we retry.
        const landing = adjacentFloor(agent.tile).find(
            (tile) =>
                !sameTile(tile, next) &&
                (!exit || !sameTile(tile, exit)) &&
                !occupied.has(tileKey(tile)) &&
                !wallBetween(agent.tile, tile)?.door,
        );
        if (!landing) return false;
        agent.face = landing;
        agent.path = [];
        agent.move = { tile: landing, elapsed: 0 };
        return true;
    }

    private clearWorkRoute(agent: Agent, occupied: ReadonlySet<string>) {
        const route = findPath(agent.tile, agent.goal);
        const routeKeys = new Set(route.map(tileKey));
        for (const blocked of route.filter((tile) =>
            occupied.has(tileKey(tile)),
        )) {
            const coworker = this.agents.find(
                (entry) =>
                    !entry.yielding &&
                    entry.agenda.phase !== 'business' &&
                    [
                        entry.tile,
                        entry.move?.tile,
                        hasPlan(entry.agenda) ? entry.goal : undefined,
                    ].some((tile) => tile && sameTile(tile, blocked)),
            );
            if (!coworker) continue;
            const landing = coworker.move?.tile ?? coworker.tile;
            const taken = this.occupied(coworker);
            const detour = routeKeys.has(tileKey(landing))
                ? adjacentFloor(landing).find(
                      (tile) =>
                          !taken.has(tileKey(tile)) &&
                          !routeKeys.has(tileKey(tile)),
                  )
                : landing;
            if (!detour) continue;
            this.interrupt(coworker);
            this.setGoal(coworker, detour);
            coworker.yielding =
                Boolean(coworker.move) || !sameTile(coworker.tile, detour);
            return;
        }
    }
}

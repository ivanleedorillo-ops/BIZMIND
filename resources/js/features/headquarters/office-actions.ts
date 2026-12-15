import type { RoleCode, State } from './activity';
import { choosePose } from './office-animation';
import type { Pose } from './office-characters';
import type { Prop } from './office-dialogue';
import type { OfficeLifeStatus } from './office-life';
import type { ActivityName } from './office-personalities';

export type ActionStage =
    | 'idle'
    | 'navigate'
    | 'approach'
    | 'align'
    | 'prepare'
    | 'start'
    | 'action'
    | 'finish'
    | 'cleanup';
type Step = {
    until: number;
    stage: ActionStage;
    frames: readonly Pose[];
    prop?: Prop;
    active?: boolean;
};
export type ActionFrame = {
    pose: Pose;
    stage: ActionStage;
    prop?: Prop;
    equipment: boolean;
    beat: number;
};

const sequences = {
    coffee: [
        { until: 270, stage: 'align', frames: ['look', 'grip'] },
        {
            until: 720,
            stage: 'prepare',
            frames: ['grip', 'cup', 'reach'],
            prop: 'cup',
        },
        {
            until: 920,
            stage: 'prepare',
            frames: ['reach', 'grip'],
            active: true,
        },
        {
            until: 2340,
            stage: 'start',
            frames: ['watch', 'look', 'grip'],
            active: true,
        },
        {
            until: 2790,
            stage: 'finish',
            frames: ['grip', 'cup', 'cup'],
            prop: 'cup',
        },
        {
            until: 3600,
            stage: 'action',
            frames: ['cup', 'sip', 'sip', 'cup'],
            prop: 'cup',
        },
        {
            until: 4400,
            stage: 'cleanup',
            frames: ['cup', 'look', 'cup'],
            prop: 'cup',
        },
    ],
    collectFood: [
        { until: 290, stage: 'align', frames: ['look'] },
        {
            until: 960,
            stage: 'prepare',
            frames: ['grip', 'reach'],
            active: true,
        },
        {
            until: 1720,
            stage: 'action',
            frames: ['look', 'reach', 'serve'],
            active: true,
        },
        {
            until: 2400,
            stage: 'finish',
            frames: ['grip', 'serve', 'carry'],
            active: true,
            prop: 'plate',
        },
        {
            until: 3100,
            stage: 'cleanup',
            frames: ['watch', 'carry'],
            prop: 'plate',
        },
    ],
    cook: [
        { until: 530, stage: 'align', frames: ['look', 'grip'] },
        {
            until: 1370,
            stage: 'prepare',
            frames: ['reach', 'grip', 'pour'],
            active: true,
        },
        {
            until: 4250,
            stage: 'action',
            frames: ['cook', 'pour', 'grip', 'cook'],
            active: true,
        },
        {
            until: 5180,
            stage: 'finish',
            frames: ['reach', 'serve', 'carry'],
            prop: 'plate',
        },
        {
            until: 5600,
            stage: 'cleanup',
            frames: ['look', 'carry'],
            prop: 'plate',
        },
    ],
    eat: [
        {
            until: 650,
            stage: 'align',
            frames: ['sit-prep', 'sit'],
            prop: 'plate',
        },
        {
            until: 1110,
            stage: 'prepare',
            frames: ['sit-reach', 'sit-nod'],
            active: true,
        },
        {
            until: 3680,
            stage: 'action',
            frames: ['sit-reach', 'eat', 'sit-chew', 'sit-nod', 'sit-chew'],
            prop: 'bite',
            active: true,
        },
        {
            until: 4550,
            stage: 'finish',
            frames: ['sit-reach', 'sit-sip', 'sit-nod'],
            active: true,
            prop: 'glass',
        },
        {
            until: 5300,
            stage: 'cleanup',
            frames: ['sit-reach', 'sit-nod'],
            active: true,
        },
    ],
    hydrate: [
        {
            until: 750,
            stage: 'prepare',
            frames: ['grip', 'reach'],
            active: true,
        },
        {
            until: 1550,
            stage: 'start',
            frames: ['cup', 'watch', 'cup'],
            prop: 'glass',
            active: true,
        },
        {
            until: 2590,
            stage: 'action',
            frames: ['cup', 'sip', 'sip', 'cup'],
            prop: 'glass',
        },
        {
            until: 3400,
            stage: 'cleanup',
            frames: ['grip', 'reach'],
            active: true,
        },
    ],
    cleanCup: [
        {
            until: 750,
            stage: 'prepare',
            frames: ['grip', 'reach'],
            prop: 'cup',
        },
        {
            until: 2450,
            stage: 'action',
            frames: ['grip', 'pour', 'reach'],
            prop: 'cup',
            active: true,
        },
        {
            until: 3100,
            stage: 'cleanup',
            frames: ['reach', 'look'],
            active: true,
        },
    ],
    water: [
        {
            until: 690,
            stage: 'prepare',
            frames: ['look', 'grip', 'reach'],
            prop: 'can',
        },
        { until: 1450, stage: 'start', frames: ['grip', 'pour'], prop: 'can' },
        {
            until: 3930,
            stage: 'action',
            frames: ['pour', 'water', 'pour'],
            prop: 'can',
            active: true,
        },
        {
            until: 4900,
            stage: 'cleanup',
            frames: ['water', 'grip', 'reach'],
            prop: 'can',
        },
    ],
} as const satisfies Partial<Record<ActivityName, readonly Step[]>>;

const walk: readonly Pose[] = [
    'walk-a',
    'walk-b',
    'walk-c',
    'walk-d',
    'walk-e',
    'walk-f',
];
const carry: readonly Pose[] = [
    'carry-walk-a',
    'carry-walk-b',
    'carry-walk-c',
    'carry-walk-d',
    'carry-walk-e',
    'carry-walk-f',
];
const work: Record<RoleCode, readonly Pose[]> = {
    A01: ['type', 'type-tap', 'mouse', 'type', 'sit-tilt', 'type-tap'],
    A02: ['type', 'type-tap', 'mouse', 'sit-read', 'write', 'type'],
    A03: ['type', 'mouse', 'sit-page', 'write', 'type-tap'],
    A04: ['sit-read', 'sit-page', 'write', 'sit-tilt', 'type', 'type-tap'],
    A05: ['sit-page', 'write', 'sit-read', 'mouse', 'type', 'type-tap'],
};

type ActionInput = Pick<
    OfficeLifeStatus,
    | 'phase'
    | 'activity'
    | 'activityElapsed'
    | 'workElapsed'
    | 'posture'
    | 'social'
    | 'speech'
    | 'mood'
    | 'supplies'
    | 'bookStage'
    | 'companions'
> & {
    role: RoleCode;
    state: State;
    moving: boolean;
    settled: boolean;
    time: number;
    animate: boolean;
    reactions: boolean;
    presentingRole?: RoleCode | null;
    transferRole?: 'giver' | 'receiver' | null;
};

const at = (frames: readonly Pose[], beat: number) =>
    frames[beat % frames.length];

export function officeAction(input: ActionInput): ActionFrame {
    const {
        activity,
        role,
        state,
        phase,
        animate,
        moving,
        settled,
        posture,
        supplies,
        time,
        reactions,
    } = input;
    const active = phase === 'activity' ? activity : null;
    const elapsed = input.activityElapsed;
    const carried = supplies.book
        ? 'book'
        : supplies.meal
          ? 'plate'
          : supplies.cup
            ? 'cup'
            : undefined;
    const result = (
        pose: Pose,
        stage: ActionStage,
        equipment = false,
        prop?: Prop,
    ): ActionFrame => ({
        pose,
        stage,
        equipment,
        prop,
        beat: Math.floor(elapsed / 150),
    });

    if (moving)
        return result(
            animate
                ? at(
                      carried && phase !== 'business' ? carry : walk,
                      Math.floor(time / 55),
                  )
                : 'idle',
            'navigate',
            false,
            phase === 'business' ? undefined : carried,
        );
    if (posture > 0 && posture < 1) {
        const pose =
            posture < 0.33
                ? 'sit-prep'
                : posture < 0.66
                  ? 'sit-bend'
                  : 'sit-lower';
        return result(
            animate ? pose : posture > 0.5 ? 'sit' : 'idle',
            'align',
            false,
            phase === 'business' ? undefined : carried,
        );
    }
    if (phase === 'business') {
        if (!settled || posture < 1) return result('look', 'approach');
        const beat = Math.floor(input.workElapsed / 490);
        if (state === 'meeting') {
            if (input.transferRole === 'giver')
                return result('sit-offer', 'action', true, 'document');
            if (input.transferRole === 'receiver')
                return result('sit-receive', 'action', true);
            const isPresenter = (input.presentingRole ?? 'A04') === role;
            return result(
                isPresenter
                    ? at(
                          [
                              'sit-talk',
                              'sit-raise-start',
                              'sit-present',
                              'sit-point',
                              'sit-raise-start',
                              'sit-page',
                          ],
                          beat,
                      )
                    : at(['listen', 'sit-nod', 'write', 'sit-read'], beat),
                'action',
                true,
                isPresenter
                    ? beat % 3 === 1
                        ? 'tablet'
                        : 'document'
                    : beat % 4 === 2
                      ? 'pen'
                      : undefined,
            );
        }
        if (state === 'working') {
            const pose = animate ? at(work[role], beat) : 'type';
            return result(
                pose,
                'action',
                true,
                pose === 'sit-read' || pose === 'sit-page'
                    ? 'document'
                    : pose === 'write'
                      ? 'pen'
                      : undefined,
            );
        }
        return result(state === 'waiting' ? 'sit-tilt' : 'sit', 'prepare');
    }
    if (!active && posture >= 1 && state === 'complete') {
        return result(
            animate
                ? at(
                      ['sit', 'sit-nod', 'sit', 'sit-tilt'],
                      Math.floor(time / 900),
                  )
                : 'sit',
            'idle',
        );
    }

    if (active === 'read') {
        if (input.bookStage === 'collect' || input.bookStage === 'return')
            return result(
                elapsed < 360 ? 'look' : 'reach',
                input.bookStage === 'return' ? 'cleanup' : 'prepare',
                true,
                input.bookStage === 'return' || elapsed > 720
                    ? 'book'
                    : undefined,
            );
        if (input.social && input.social.since < 800)
            return result(
                choosePose({ ...input, walking: false }),
                'action',
                false,
                'book',
            );
        return result(
            at(
                posture
                    ? ['sit-read', 'sit-read', 'sit-page']
                    : ['read', 'read', 'page'],
                animate ? Math.floor(elapsed / 560) : 0,
            ),
            'action',
            false,
            'book',
        );
    }

    const table = active
        ? (sequences as Partial<Record<ActivityName, readonly Step[]>>)[active]
        : undefined;
    const beat = table?.find((step) => elapsed < step.until);
    if (beat) {
        const index = table?.indexOf(beat) ?? 0;
        const duration = elapsed - (table?.[index - 1]?.until ?? 0);
        return result(
            at(beat.frames, animate ? Math.floor(duration / 160) : 0),
            beat.stage,
            beat.active,
            beat.prop,
        );
    }
    if ((active === 'coffee' || active === 'eat') && input.social)
        return result(
            choosePose({ ...input, walking: false }),
            'action',
            false,
            active === 'coffee' ? 'cup' : undefined,
        );

    if (active === 'chess' || active === 'pool') {
        // Each reserved participant has a different turn, including a possible observer.
        const order = [role, ...input.companions].sort();
        const actor =
            order[Math.floor(elapsed / 1750) % Math.min(2, order.length)];
        const takingTurn = actor === role;
        if (takingTurn && elapsed % 1750 > 570) {
            const pose: Pose =
                active === 'pool'
                    ? elapsed % 1750 > 1120
                        ? 'strike'
                        : 'aim'
                    : 'sit-reach';
            return result(
                pose,
                'action',
                active === 'chess' || pose === 'strike',
                active === 'pool' ? 'cue' : undefined,
            );
        }
        return result(
            active === 'pool'
                ? takingTurn
                    ? 'aim'
                    : 'look'
                : takingTurn
                  ? 'sit-tilt'
                  : 'sit-nod',
            'prepare',
            false,
            active === 'pool' && takingTurn ? 'cue' : undefined,
        );
    }
    if (active === 'play' || active === 'console') {
        if (elapsed < 450) return result('reach', 'prepare', true);
        if (input.social?.speaker && input.social.since < 620)
            return result(
                choosePose({ ...input, walking: false }),
                'action',
                true,
            );
        return result(
            active === 'console'
                ? at(
                      ['game', 'arcade-left', 'arcade-right'],
                      Math.floor(elapsed / 210),
                  )
                : at(
                      ['arcade-left', 'arcade-right', 'game'],
                      Math.floor(elapsed / 180),
                  ),
            'action',
            true,
        );
    }
    if (active === 'board') {
        const pose = at(
            [
                'look',
                'raise-start',
                'point',
                'present',
                'reach',
                'raise-start',
                'look',
            ],
            Math.floor(elapsed / 420),
        );
        return result(
            pose,
            'action',
            true,
            pose === 'reach' ? 'pen' : undefined,
        );
    }
    if (active === 'celebrate') {
        const pose = at(
            ['raise-start', 'wave', 'raise-start', 'laugh', 'idle'],
            Math.floor(elapsed / 380),
        );
        return result(pose, 'action', false);
    }
    if (active === 'tv') {
        const pose = at(
            ['sit', 'sit-nod', 'sit-tilt', 'listen'],
            Math.floor(elapsed / 730),
        );
        return result(pose, 'action', true);
    }
    if (active === 'rest' && supplies.cup && elapsed % 4100 > 2800)
        return result('sit-sip', 'action', false, 'cup');
    if (active === 'rest' && !input.social)
        return result(
            at(
                ['sit', 'sit-tilt', 'sit', 'sit-nod'],
                Math.floor(elapsed / 680),
            ),
            'action',
        );
    const pose = choosePose({
        ...input,
        activity: active,
        walking: false,
        mood: reactions ? input.mood : undefined,
    });
    if (!active && animate && Math.floor(time / 190) % 29 >= 25)
        return result(
            role === 'A01' || role === 'A04'
                ? 'adjust'
                : role === 'A02' || role === 'A05'
                  ? 'watch'
                  : 'idle-breath',
            'idle',
            false,
            carried,
        );
    return result(
        pose,
        active ? 'action' : phase === 'travel' ? 'approach' : 'idle',
        active !== null,
        active === 'organize'
            ? 'document'
            : active === 'clock'
              ? 'phone'
              : carried,
    );
}

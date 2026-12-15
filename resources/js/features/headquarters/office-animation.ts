import type { RoleCode, State } from './activity';
import type { Pose } from './office-characters';
import type { Emotion, Gesture } from './office-dialogue';
import type { ActivityName } from './office-personalities';

type Action = {
    role: RoleCode;
    state: State;
    activity: ActivityName | null;
    walking: boolean;
    speech: string | null;
    time: number;
    animate: boolean;
    social?: {
        gesture: Gesture;
        mood: Emotion;
        since: number;
        speaker: boolean;
        display: boolean;
    } | null;
    mood?: Emotion;
};

const strides: Pose[] = ['walk-a', 'walk-b', 'walk-c', 'walk-d'];
const actions: Partial<Record<ActivityName, readonly [Pose, Pose]>> = {
    organize: ['reach', 'carry'],
    board: ['point', 'reach'],
    cleanCup: ['cup', 'reach'],
    clock: ['look', 'think'],
    coffee: ['cup', 'sip'],
    hydrate: ['cup', 'sip'],
    cook: ['cook', 'reach'],
    collectFood: ['reach', 'carry'],
    eat: ['sit', 'eat'],
    read: ['read', 'look'],
    play: ['game', 'reach'],
    console: ['game', 'reach'],
    pool: ['think', 'game'],
    chess: ['think', 'reach'],
    tv: ['sit', 'listen'],
    water: ['water', 'reach'],
    decorate: ['carry', 'reach'],
    rest: ['sit', 'yawn'],
    window: ['look', 'idle'],
    celebrate: ['wave', 'stretch'],
};

function socialPose(action: Action, seated: boolean): Pose {
    const { social, activity, animate, role } = action;
    if (!social) return 'idle';
    const { since, speaker, gesture, display } = social;
    const speechPose = seated
        ? 'sit-talk'
        : Math.floor(since / 165) % 2
          ? 'speech-open'
          : 'talk';
    if (!animate)
        return speaker
            ? seated
                ? 'sit-talk'
                : 'talk'
            : seated
              ? 'listen'
              : 'idle';
    if (gesture === 'give') return seated ? 'sit-offer' : 'offer';
    if (gesture === 'receive') return seated ? 'sit-receive' : 'receive';
    const pair = activity ? actions[activity] : undefined;
    if (
        since > 1200 &&
        pair &&
        !speaker &&
        (Math.floor(since / 420) + Number(role.at(-1))) % 4 < 2
    )
        return pair[1];
    if (!display) return speaker ? speechPose : seated ? 'listen' : 'idle';
    if (gesture === 'handshake' && !seated && since < 760) return 'shake';
    if (gesture === 'highFive' && since < 720)
        return since < 160 || since > 560 ? 'raise-start' : 'high-five';
    if (gesture === 'greet' || gesture === 'goodbye') {
        if (since < 180) return seated ? 'sit-raise-start' : 'raise-start';
        if (since < 560) return seated ? 'sit-wave' : 'wave';
        if (since < 720) return seated ? 'sit-raise-start' : 'raise-start';
        return speechPose;
    }
    if (gesture === 'nod')
        return since % 980 < 260
            ? seated
                ? 'sit-nod'
                : 'nod'
            : seated
              ? 'listen'
              : 'idle';
    if (gesture === 'tilt') return seated ? 'sit-tilt' : 'tilt';
    if (gesture === 'surprise' && since < 650) return 'surprise';
    if (gesture === 'laugh' && since % 950 < 530) return 'laugh';
    if (gesture === 'point' && since % 970 < 540) {
        const step = since % 970;
        if (step < 140 || step > 420)
            return seated ? 'sit-raise-start' : 'raise-start';
        return seated ? 'sit-point' : 'point';
    }
    if (gesture === 'shrug') return 'shrug';
    if (gesture === 'arms') return 'fold';
    if (gesture === 'think') return 'think';
    if (speaker && !seated && since % 1230 > 820) return 'speech-accent';
    return speaker ? speechPose : seated ? 'listen' : 'idle';
}

export function choosePose(action: Action): Pose {
    const {
        role,
        state,
        activity,
        walking,
        speech,
        time,
        animate,
        social,
        mood,
    } = action;
    const phase = Math.floor(time / 480) % 4;
    if (walking)
        return animate
            ? strides[Math.floor(time / 85) % strides.length]
            : 'idle';
    if (state === 'meeting')
        return role === 'A04' && phase < 2 ? 'sit-present' : 'listen';
    if (state === 'working') {
        if (role === 'A01') return phase === 3 ? 'mouse' : 'type';
        return phase === 2 ? 'think' : phase === 3 ? 'read' : 'write';
    }
    if (social)
        return socialPose(action, activity === 'eat' || activity === 'rest');
    if (speech && (activity === 'chat' || !activity))
        return phase === 1 ? 'speech-open' : 'talk';
    if (activity === 'chat') return 'look';
    const pair = activity ? actions[activity] : undefined;
    if (pair) return pair[animate && phase >= 2 ? 1 : 0];
    if (!animate) return 'idle';
    const beat = (Math.floor(time / 140) + Number(role.at(-1)) * 6) % 53;
    if (beat > 23 && beat < 28 && mood) {
        if (mood === 'tired') return 'yawn';
        if (mood === 'frustrated') return 'fold';
        if (mood === 'confused') return 'shrug';
        if (mood === 'curious') return 'tilt';
        if (mood === 'surprised') return 'surprise';
        if (mood === 'satisfied' || mood === 'happy') return 'laugh';
        if (mood === 'focused') return 'think';
    }
    if (beat === 16) return 'blink';
    if (beat > 44 && beat < 48) return 'look';
    return 'idle';
}

import type { RoleCode } from './activity';
import type { ActivityName, Needs } from './office-personalities';

export type BubbleKind =
    | 'speech'
    | 'thought'
    | 'excited'
    | 'confused'
    | 'achievement'
    | 'technical'
    | 'review';
export type Emotion =
    | 'happy'
    | 'excited'
    | 'curious'
    | 'surprised'
    | 'confused'
    | 'focused'
    | 'tired'
    | 'frustrated'
    | 'relaxed'
    | 'satisfied';
export type Gesture =
    | 'greet'
    | 'talk'
    | 'listen'
    | 'nod'
    | 'tilt'
    | 'shrug'
    | 'arms'
    | 'laugh'
    | 'point'
    | 'think'
    | 'surprise'
    | 'goodbye'
    | 'give'
    | 'receive'
    | 'handshake'
    | 'highFive';
export type Prop =
    | 'cup'
    | 'book'
    | 'document'
    | 'pen'
    | 'tablet'
    | 'glass'
    | 'plate'
    | 'bite'
    | 'phone'
    | 'cue'
    | 'can';
export type Frequency = 'off' | 'less' | 'normal' | 'more';

export type DialogueSettings = {
    speech: boolean;
    thoughts: boolean;
    textSize: number;
    typewriter: boolean;
    animations: boolean;
    reactions: boolean;
    dialogue: Frequency;
    social: Frequency;
    environment: Frequency;
};

export const defaultDialogue: DialogueSettings = {
    speech: true,
    thoughts: true,
    textSize: 13,
    typewriter: true,
    animations: true,
    reactions: true,
    dialogue: 'normal',
    social: 'normal',
    environment: 'normal',
};

export const frequencyWeight: Record<Frequency, number> = {
    off: 0,
    less: 0.65,
    normal: 1,
    more: 1.45,
};
export type BubbleCue = {
    key: string;
    text: string;
    kind: BubbleKind;
    elapsed: number;
    duration: number;
    prepare: number;
    actual?: boolean;
};
export type Beat = {
    speaker: number;
    text: string;
    gesture: Gesture;
    response: Gesture;
    mood: Emotion;
    kind: BubbleKind;
    from: number;
    duration: number;
    prop?: Prop;
};

type Topic = {
    id: string;
    title: string;
    opening: string;
    answer: string;
    followup: string;
    resolution: string;
    mood?: Emotion;
    prop?: Prop;
};

const coffee: Topic[] = [
    {
        id: 'roast',
        title: 'A lighter roast',
        opening: 'Want to try the lighter roast?',
        answer: 'Yes. Is that the bag that smells like oranges?',
        followup: 'That’s the one. I’ll pour you a small cup first.',
        resolution: 'Good call. It’s brighter than our usual roast.',
        prop: 'cup',
    },
    {
        id: 'mug',
        title: 'The spare mug',
        opening: 'Is the striped mug yours?',
        answer: 'It’s the spare. I left it by the clean cups.',
        followup: 'Great. I’ll use it and bring it back washed.',
        resolution: 'Thanks. I’ll keep a spot free on the rack.',
    },
    {
        id: 'decaf',
        title: 'Decaf for later',
        opening: 'Should we make the second pot decaf?',
        answer: 'Please. I’d like another cup without the caffeine.',
        followup: 'I’ll put a little label on the pot.',
        resolution: 'Good idea. That’ll save someone a surprise.',
        mood: 'relaxed',
    },
];
const meals: Topic[] = [
    {
        id: 'lunch',
        title: 'Lunch at the kitchen table',
        opening: 'Mind if I sit here for lunch?',
        answer: 'Of course. I’ve saved the chair next to the window.',
        followup: 'Thanks. I made enough for tomorrow, too.',
        resolution: 'Future you is going to be very pleased.',
        mood: 'happy',
    },
    {
        id: 'herbs',
        title: 'Herbs from the office garden',
        opening: 'Is that mint from the office garden?',
        answer: 'It is. I put a few leaves in the dressing.',
        followup: 'That explains the fresh taste. Does it keep overnight?',
        resolution: 'The dressing does. I’d add the leaves tomorrow.',
    },
];
const recreation: Topic[] = [
    {
        id: 'chess',
        title: 'A chess rematch',
        opening: 'Ready for a chess rematch?',
        answer: 'If you promise to leave my queen alone this time.',
        followup: 'No promises. You can have the first move, though.',
        resolution: 'Deal. I’ve been practicing that opening.',
        mood: 'excited',
    },
    {
        id: 'endgame',
        title: 'A chess endgame',
        opening: 'Could we replay that last endgame?',
        answer: 'Sure. You were one move away from a draw.',
        followup: 'Was I meant to move the king first?',
        resolution: 'Exactly. That would have freed the rook.',
        mood: 'curious',
    },
    {
        id: 'pool',
        title: 'A billiards break',
        opening: 'Do you want to break this round?',
        answer: 'Go ahead. I want to see how you aim that shot.',
        followup: 'I’m lining up with the center of the cue ball.',
        resolution: 'Nice. I’ll try that on my next turn.',
    },
    {
        id: 'arcade',
        title: 'A two-player arcade run',
        opening: 'Want to try the two-player mode?',
        answer: 'Yes. I’ll cover the left side if you take the right.',
        followup: 'Deal. Let’s save the boost for the final round.',
        resolution: 'Good plan. Ready when you are.',
        mood: 'excited',
    },
];
const books: Topic[] = [
    {
        id: 'book',
        title: 'A book to borrow',
        opening: 'Have you finished the book you were reading?',
        answer: 'Nearly. The chapter on spotting patterns was my favorite.',
        followup: 'Could I borrow it when you’re done?',
        resolution: 'Here, take it now. I saved my place with a bookmark.',
        mood: 'curious',
        prop: 'book',
    },
    {
        id: 'bookmark',
        title: 'A bookmark in the lounge',
        opening: 'I found this book beside the sofa. Is it yours?',
        answer: 'Yes! I thought I’d left it at my desk.',
        followup: 'Your bookmark is still on the right page.',
        resolution: 'Thanks. I was looking forward to that ending.',
        mood: 'surprised',
        prop: 'book',
    },
];
const garden: Topic[] = [
    {
        id: 'garden',
        title: 'Checking the planters',
        opening: 'Would you check the planter on your side?',
        answer: 'The top looks dry, but underneath it’s still damp.',
        followup: 'Then let’s leave that one and water the fern.',
        resolution: 'Good eye. The fern could use a little.',
        mood: 'focused',
    },
    {
        id: 'bench',
        title: 'A quiet moment in the garden',
        opening: 'This corner is a good place to take a breath.',
        answer: 'Definitely. It’s the quietest spot in the office.',
        followup: 'Did you notice the new leaves by the bench?',
        resolution: 'I did. They’ve grown since yesterday.',
        mood: 'relaxed',
    },
];
const general: Topic[] = [
    {
        id: 'morning',
        title: 'A morning check-in',
        opening: 'Morning. Have you had a chance to settle in?',
        answer: 'Just about. I’ve cleared my desk and filled my water bottle.',
        followup: 'Nice. Shall we check in again after lunch?',
        resolution: 'Sounds good. I’ll find you in the lounge.',
    },
    {
        id: 'late',
        title: 'Wrapping up the afternoon',
        opening: 'Are you taking a break before we wrap up?',
        answer: 'Yes. A couple of quiet minutes would be good.',
        followup: 'Let’s sit here. The lounge is free.',
        resolution: 'Perfect. I’ll tidy my desk after this.',
        mood: 'tired',
    },
    {
        id: 'swap',
        title: 'A desk organization tip',
        opening: 'How do you keep track of all those notebooks?',
        answer: 'I keep one for things to do and one for things to look up.',
        followup: 'That would save me from flipping through everything.',
        resolution: 'Try a bright tab for the next page you need.',
        mood: 'curious',
    },
    {
        id: 'waiting',
        title: 'A break between assignments',
        opening: 'I’ve got a few minutes between assignments. How about you?',
        answer: 'Same here. I’m taking a quiet moment before the next one.',
        followup:
            'I’ll leave the workstations ready for when something comes in.',
        resolution: 'Good. We can pick things up from there.',
    },
    {
        id: 'walk',
        title: 'A short walk',
        opening: 'Want to stretch your legs for a minute?',
        answer: 'Yes. Let’s go past the garden and back.',
        followup: 'Good route. There’s more room there than by the desks.',
        resolution: 'That helped. I’m ready to head back.',
        mood: 'relaxed',
    },
];
const exchange: Topic[] = [
    {
        id: 'document',
        title: 'Returning the office checklist',
        opening: 'Is this the office checklist you lent me?',
        answer: 'Yes. I was going to file it after lunch.',
        followup: 'Here you go. The corner is still marked.',
        resolution: 'Thanks. I’ll put it back in the shared folder.',
        prop: 'document',
    },
    {
        id: 'tablet',
        title: 'Showing a layout sketch',
        opening: 'Want to see my sketch for the notice board?',
        answer: 'Sure. Is there a spot for the room rota?',
        followup: 'Yes, it’s in the top corner. Here, take a look.',
        resolution: 'That’s easy to find. The spacing works well.',
        prop: 'tablet',
        mood: 'curious',
    },
    {
        id: 'pen',
        title: 'Lending a pen',
        opening: 'Is your pen still running out?',
        answer: 'It is. Could I borrow yours for a minute?',
        followup: 'Of course. This one writes a little finer.',
        resolution: 'Thanks. I’ll return it when I’m done.',
        prop: 'pen',
    },
];

const voice: Record<RoleCode, readonly [string, string]> = {
    A01: ['That makes sense.', 'All sorted, then.'],
    A02: ['That works for me.', 'Thanks for making the time.'],
    A03: ['Oh, I like that!', 'Let’s do this again.'],
    A04: ['I’m glad you pointed that out.', 'See you after the break.'],
    A05: ['That’s a good idea.', 'I’ll catch up with you later.'],
};

export type DialogueContext = {
    activity: ActivityName;
    participants: readonly RoleCode[];
    room?: string;
    clock: number;
    affinity: number;
    recentTopics: ReadonlySet<string>;
    recentActivities: readonly ActivityName[];
    needs: Needs;
    random: () => number;
};

export function readingDuration(text: string) {
    return Math.min(4900, Math.max(1850, 1250 + Array.from(text).length * 39));
}

export function buildConversation(context: DialogueContext) {
    const {
        activity,
        participants,
        room,
        clock,
        affinity,
        recentTopics,
        recentActivities,
        needs,
        random,
    } = context;
    const topics =
        activity === 'coffee'
            ? coffee
            : activity === 'eat'
              ? meals
              : activity === 'read'
                ? books
                : activity === 'chess'
                  ? recreation.slice(0, 2)
                  : activity === 'pool'
                    ? recreation.slice(2, 3)
                    : activity === 'play'
                      ? recreation.slice(3)
                      : activity === 'water' || room === 'garden'
                        ? garden
                        : activity === 'exchange'
                          ? exchange
                          : activity === 'walk'
                            ? general.slice(-1)
                            : [...general, ...(room === 'lounge' ? books : [])];
    const period = Math.floor(clock / 35_000) % 4;
    const scored = topics
        .map((topic) => ({
            topic,
            score:
                random() * 4 -
                (recentTopics.has(topic.id) ? 10 : 0) +
                (topic.id === 'morning' && period === 0 ? 3 : 0) +
                (topic.id === 'late' && (period >= 2 || needs.energy < 32)
                    ? 4
                    : 0) +
                (topic.id === 'book' && recentActivities.includes('read')
                    ? 3
                    : 0) +
                (topic.id === 'swap' && participants.includes('A01') ? 1.5 : 0),
        }))
        .sort((a, b) => b.score - a.score);
    const { topic } = scored[0];
    const whoCloses = participants.length > 2 ? 2 : 0;
    const mood = topic.mood ?? (affinity > 9 ? 'happy' : 'focused');
    const celebration = activity === 'celebrate';
    const rows: Omit<Beat, 'from' | 'duration'>[] = celebration
        ? [
              {
                  speaker: 0,
                  text: 'The project is wrapped up. Thanks, everyone!',
                  gesture: 'greet',
                  response: 'nod',
                  mood: 'happy',
                  kind: 'excited',
              },
              {
                  speaker: 1,
                  text: 'Good work, team. Let’s take a moment together.',
                  gesture: 'highFive',
                  response: 'highFive',
                  mood: 'excited',
                  kind: 'excited',
              },
              ...participants
                  .slice(2)
                  .map((role, index): Omit<Beat, 'from' | 'duration'> => ({
                      speaker: index + 2,
                      text: voice[role][0],
                      gesture: 'talk',
                      response: 'nod',
                      mood: 'satisfied',
                      kind: 'speech',
                  })),
          ]
        : [
              {
                  speaker: 0,
                  text: topic.opening,
                  gesture: affinity > 4 ? 'handshake' : 'greet',
                  response: affinity > 4 ? 'handshake' : 'listen',
                  mood: 'happy',
                  kind: 'speech',
              },
              {
                  speaker: 1,
                  text: topic.answer,
                  gesture: mood === 'surprised' ? 'surprise' : 'talk',
                  response: 'nod',
                  mood,
                  kind: mood === 'surprised' ? 'excited' : 'speech',
              },
              {
                  speaker: 0,
                  text: topic.followup,
                  gesture: topic.prop && topic.id !== 'book' ? 'give' : 'point',
                  response:
                      topic.prop && topic.id !== 'book' ? 'receive' : 'tilt',
                  mood: 'curious',
                  kind: 'speech',
                  prop: topic.id !== 'book' ? topic.prop : undefined,
              },
              {
                  speaker: 1,
                  text: topic.resolution,
                  gesture:
                      topic.id === 'book'
                          ? 'give'
                          : mood === 'happy'
                            ? 'laugh'
                            : 'talk',
                  response: topic.id === 'book' ? 'receive' : 'nod',
                  mood: 'satisfied',
                  kind: 'speech',
                  prop: topic.id === 'book' ? topic.prop : undefined,
              },
              ...participants
                  .slice(2)
                  .map((role, index): Omit<Beat, 'from' | 'duration'> => ({
                      speaker: index + 2,
                      text: voice[role][0],
                      gesture: 'talk',
                      response: 'tilt',
                      mood,
                      kind: 'speech',
                  })),
              {
                  speaker: whoCloses,
                  text: voice[participants[whoCloses]][1],
                  gesture: activity === 'play' ? 'highFive' : 'goodbye',
                  response: activity === 'play' ? 'highFive' : 'nod',
                  mood: 'satisfied',
                  kind: 'speech',
              },
          ];
    let duration = 0;
    const beats = rows.map((row): Beat => {
        const beat = {
            ...row,
            from: duration,
            duration: readingDuration(row.text) + 360,
        };
        duration += beat.duration;
        return beat;
    });
    return {
        id: celebration ? 'celebration' : topic.id,
        title: celebration ? 'Project celebration' : topic.title,
        beats,
        duration,
    };
}

export function idleEmotion(needs: Needs): Emotion {
    if (needs.energy < 28) return 'tired';
    if (needs.stress > 73) return 'frustrated';
    if (needs.focus < 28) return 'confused';
    if (needs.happiness > 80) return 'happy';
    if (needs.stress < 24) return 'relaxed';
    return 'focused';
}

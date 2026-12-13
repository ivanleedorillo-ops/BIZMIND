import type { RoleCode } from './activity';

export const needs = {
    energy: 'Energy',
    hunger: 'Hunger',
    social: 'Social interaction',
    happiness: 'Happiness',
    entertainment: 'Entertainment',
    focus: 'Focus',
    stress: 'Stress',
} as const;

export type Need = keyof typeof needs;
export type Needs = Record<Need, number>;

type ActivityDetail = {
    label: string;
    duration: number;
    effects: Partial<Needs>;
    cue: Need;
};

export const activities = {
    organize: {
        label: 'Organizing office files',
        duration: 4700,
        effects: { focus: 29, stress: -13 },
        cue: 'focus',
    },
    board: {
        label: 'Updating the office whiteboard',
        duration: 5100,
        effects: { focus: 19, happiness: 23 },
        cue: 'happiness',
    },
    cleanCup: {
        label: 'Rinsing a coffee cup',
        duration: 3100,
        effects: { stress: -9, happiness: 6 },
        cue: 'stress',
    },
    clock: {
        label: 'Checking the wall clock',
        duration: 2100,
        effects: { focus: 14 },
        cue: 'focus',
    },
    exchange: {
        label: 'Sharing an office item',
        duration: 6500,
        effects: { social: 31, focus: 10, happiness: 10 },
        cue: 'social',
    },
    walk: {
        label: 'Walking around',
        duration: 1300,
        effects: { happiness: 12 },
        cue: 'happiness',
    },
    coffee: {
        label: 'Drinking coffee',
        duration: 4400,
        effects: { energy: 43, happiness: 8, focus: 16, stress: -6 },
        cue: 'energy',
    },
    hydrate: {
        label: 'Drinking water',
        duration: 3400,
        effects: { focus: 33, energy: 6 },
        cue: 'focus',
    },
    collectFood: {
        label: 'Getting food from the refrigerator',
        duration: 3100,
        effects: { happiness: 5 },
        cue: 'hunger',
    },
    cook: {
        label: 'Cooking a meal',
        duration: 5600,
        effects: { happiness: 15, energy: -6 },
        cue: 'hunger',
    },
    eat: {
        label: 'Eating a meal',
        duration: 5300,
        effects: { hunger: -68, energy: 10, happiness: 14 },
        cue: 'hunger',
    },
    chat: {
        label: 'Chatting with a coworker',
        duration: 7500,
        effects: { social: 55, happiness: 16 },
        cue: 'social',
    },
    read: {
        label: 'Reading a book',
        duration: 6500,
        effects: { entertainment: 39, happiness: 13 },
        cue: 'entertainment',
    },
    play: {
        label: 'Playing an arcade game',
        duration: 6500,
        effects: { entertainment: 59, happiness: 15, energy: -5 },
        cue: 'entertainment',
    },
    console: {
        label: 'Playing a console game',
        duration: 6400,
        effects: { stress: -24, entertainment: 49 },
        cue: 'entertainment',
    },
    chess: {
        label: 'Playing chess with a coworker',
        duration: 7500,
        effects: { entertainment: 48, social: 34, focus: 16 },
        cue: 'entertainment',
    },
    pool: {
        label: 'Playing billiards with a coworker',
        duration: 7500,
        effects: { entertainment: 45, social: 35, stress: -15 },
        cue: 'social',
    },
    tv: {
        label: 'Watching television',
        duration: 6300,
        effects: { entertainment: 31, stress: -33 },
        cue: 'stress',
    },
    water: {
        label: 'Watering plants',
        duration: 4900,
        effects: { happiness: 31, entertainment: 7, stress: -22 },
        cue: 'happiness',
    },
    rest: {
        label: 'Taking a seated break',
        duration: 7000,
        effects: { energy: 62, happiness: 9, stress: -36 },
        cue: 'energy',
    },
    decorate: {
        label: 'Decorating the workstation',
        duration: 5300,
        effects: { happiness: 33, entertainment: 16 },
        cue: 'happiness',
    },
    window: {
        label: 'Looking out the window',
        duration: 4300,
        effects: { happiness: 21, energy: 17 },
        cue: 'happiness',
    },
    celebrate: {
        label: 'Celebrating a completed project',
        duration: 12_100,
        effects: { happiness: 43, social: 22 },
        cue: 'happiness',
    },
} as const satisfies Record<string, ActivityDetail>;

export type ActivityName = keyof typeof activities;

type Personality = {
    name: string;
    traits: string;
    hobbies: string;
    socialStyle: string;
    dialogueStyle: string;
    friends: readonly RoleCode[];
    priorities: Partial<Record<ActivityName, number>>;
    initial: Needs;
    dialogue: {
        greet: readonly string[];
        familiar: readonly string[];
        reply: readonly string[];
        close: readonly string[];
        celebrate: readonly string[];
        activity: Partial<Record<ActivityName, string>>;
    };
};

export const personalities: Record<RoleCode, Personality> = {
    A01: {
        name: 'Mira',
        traits: 'Curious and methodical',
        hobbies: 'Puzzles, technical books and tinkering',
        socialStyle: 'Prefers one-on-one breaks',
        dialogueStyle: 'Brief and literal, with dry humor',
        friends: ['A04', 'A03'],
        priorities: {
            read: 1.65,
            chess: 1.45,
            coffee: 1.25,
            decorate: 1.38,
            chat: 0.85,
            exchange: 1.16,
        },
        initial: {
            energy: 64,
            hunger: 22,
            social: 62,
            happiness: 72,
            entertainment: 24,
            focus: 64,
            stress: 28,
        },
        dialogue: {
            greet: ['Got a minute for a puzzle?', 'Break time. Coffee first?'],
            familiar: ['I saved that puzzle for you.'],
            reply: ['That fits. I like it.', 'A quiet minute sounds good.'],
            close: ['Mystery solved. Mostly.'],
            celebrate: ['Everything checks out!', 'Nice. That came together.'],
            activity: {
                read: 'One more page.',
                coffee: 'A necessary variable.',
                decorate: 'Everything in its place.',
            },
        },
    },
    A02: {
        name: 'Jon',
        traits: 'Pragmatic and steady',
        hobbies: 'Cooking and caring for herbs',
        socialStyle: 'Starts conversations over a shared meal',
        dialogueStyle: 'Direct and reassuring',
        friends: ['A05', 'A01'],
        priorities: {
            cook: 1.65,
            eat: 1.22,
            water: 1.33,
            window: 1.18,
            pool: 1.26,
        },
        initial: {
            energy: 76,
            hunger: 71,
            social: 68,
            happiness: 67,
            entertainment: 65,
            focus: 70,
            stress: 24,
        },
        dialogue: {
            greet: ['Have you had lunch?', 'Fancy a quick break?'],
            familiar: ['I made enough for both of us.'],
            reply: ['Sounds sensible to me.', 'Count me in.'],
            close: ['Good break. Thanks.'],
            celebrate: ['Good work, everyone.', 'Lunch is on my list now.'],
            activity: {
                cook: 'Something warm for lunch.',
                eat: 'Worth making time for.',
                water: 'Just a splash for the herbs.',
            },
        },
    },
    A03: {
        name: 'Lina',
        traits: 'Expressive and adventurous',
        hobbies: 'Arcade games and arranging colorful objects',
        socialStyle: 'Invites coworkers to join activities',
        dialogueStyle: 'Playful and enthusiastic',
        friends: ['A02', 'A05'],
        priorities: {
            play: 1.65,
            chat: 1.38,
            decorate: 1.57,
            walk: 1.26,
            console: 1.38,
            pool: 1.23,
        },
        initial: {
            energy: 81,
            hunger: 26,
            social: 43,
            happiness: 76,
            entertainment: 18,
            focus: 68,
            stress: 18,
        },
        dialogue: {
            greet: [
                'New arcade high score. Want a turn?',
                'Tell me something fun!',
            ],
            familiar: ['Rematch after the break?'],
            reply: ['Oh, I love that!', 'That sounds like a plan!'],
            close: ['Round two later!'],
            celebrate: ['We did it, team!', 'Celebration break!'],
            activity: {
                play: 'This is my high-score run!',
                decorate: 'A little more color here.',
                walk: 'Taking the scenic route.',
            },
        },
    },
    A04: {
        name: 'Amara',
        traits: 'Reflective and patient',
        hobbies: 'Books, plants and quiet breaks',
        socialStyle: 'Listens first and checks in with teammates',
        dialogueStyle: 'Thoughtful and measured',
        friends: ['A01', 'A05'],
        priorities: {
            rest: 1.62,
            read: 1.28,
            water: 1.39,
            window: 1.56,
            tv: 1.38,
            chess: 1.18,
        },
        initial: {
            energy: 24,
            hunger: 24,
            social: 72,
            happiness: 52,
            entertainment: 61,
            focus: 82,
            stress: 39,
        },
        dialogue: {
            greet: [
                'How is your day going?',
                'Mind taking a quiet moment with me?',
            ],
            familiar: ['I saved you the quiet seat.'],
            reply: ['I appreciate hearing that.', 'That sounds worth trying.'],
            close: ['Thanks for making time.'],
            celebrate: [
                'Take a moment to enjoy this.',
                'Everyone brought something today.',
            ],
            activity: {
                rest: 'A quiet moment helps.',
                window: 'The light is lovely.',
                read: 'This deserves a bookmark.',
            },
        },
    },
    A05: {
        name: 'Dev',
        traits: 'Warm and encouraging',
        hobbies: 'Coffee, stories and tending plants',
        socialStyle: 'Brings people together and celebrates milestones',
        dialogueStyle: 'Conversational and encouraging',
        friends: ['A03', 'A02'],
        priorities: {
            chat: 1.71,
            coffee: 1.34,
            celebrate: 1.54,
            water: 1.3,
            collectFood: 1.19,
        },
        initial: {
            energy: 53,
            hunger: 33,
            social: 23,
            happiness: 67,
            entertainment: 62,
            focus: 55,
            stress: 32,
        },
        dialogue: {
            greet: [
                'Anyone up for a coffee break?',
                'What is your favorite part of the office?',
            ],
            familiar: ['You owe me the end of that story.'],
            reply: ['I like how you think.', 'That is a good story.'],
            close: ['Let us do this again soon.'],
            celebrate: [
                'Three cheers for the team!',
                'That is worth celebrating.',
            ],
            activity: {
                coffee: 'A good cup and good company.',
                water: 'Look at that new leaf.',
                window: 'Nice place to think.',
            },
        },
    },
};

/**
 * BIZMIND Cinematic Motion Graphics — Central Editable Configuration
 *
 * Edit scene durations, transition lengths, playback speed, colors, typography,
 * or text copy here. All animations and music synchronization markers recalculate
 * deterministically from this single file.
 */

export type AspectPreset = 'landscape' | 'vertical';

export interface SceneTimingConfig {
    id:
        | 'scene01_hook'
        | 'scene02_imagine'
        | 'scene03_plan'
        | 'scene04_build'
        | 'scene05_meet_bizmind'
        | 'scene06_data_to_insights'
        | 'scene07_workforce'
        | 'scene08_future'
        | 'scene09_still_building'
        | 'scene10_ending';
    code: string;
    title: string;
    /** Duration of the scene in seconds at playbackSpeed = 1.0 */
    durationSec: number;
    /** Transition overlap into the NEXT scene in seconds (0 for last scene) */
    transitionAfterSec: number;
    /** Music-independent pacing profile for editors adding a soundtrack later */
    energy:
        | 'impact'
        | 'building'
        | 'structured'
        | 'kinetic'
        | 'cinematic'
        | 'focused'
        | 'visionary'
        | 'reflective'
        | 'finale';
    /** Internal visual emphasis moments (relative seconds from scene start) */
    accentCues: Array<{
        offsetSec: number;
        label: string;
        cueType: 'cut' | 'hit' | 'reveal' | 'swell' | 'hold';
    }>;
}

export const SHOWCASE_CONFIG = {
    fps: 60,
    /** Global speed multiplier (>1 speeds up, <1 slows down; 1.0 = default ~73.2s) */
    playbackSpeed: 1.0,
    resolutions: {
        landscape: { width: 1920, height: 1080 },
        vertical: { width: 1080, height: 1920 },
    },
    /** Safe area margins (in px) so titles & UI stay clear of social UI overlays */
    safeAreas: {
        landscape: { top: 64, right: 88, bottom: 64, left: 88 },
        vertical: { top: 140, right: 72, bottom: 230, left: 72 },
    },
    /** Authentic BIZMIND color system (derived directly from resources/css/app.css & brand SVGs) */
    palette: {
        // Dark studio / nighttime office tones
        charcoalDeep: '#141916',
        charcoal: '#1B201D',
        charcoalSurface: '#232824',
        charcoalElevated: '#2D332E',
        charcoalBorder: '#3C443E',

        // Warm daytime office paper tones
        paper: '#F4F1EA',
        paperCard: '#FFFDF8',
        paperMuted: '#EAE5DA',
        paperBorder: '#DCD6CA',
        inkDark: '#1E2A23',
        inkMuted: '#57635A',

        // Brand greens (connected-grid B monogram & daytime/nighttime office accents)
        forestDeep: '#15382C',
        forest: '#1D4A3B',
        emerald: '#42B585',
        mint: '#77D9AE',
        mintBright: '#A6EECA',
        sage: '#45654E',
        sageSoft: '#A6BB98',

        // Warm neutral highlights
        sand: '#C9A775',
        cream: '#F4F1E6',
        creamMuted: '#B8C0B9',

        // Authentic 5-agent department accents (matching pixel-workforce.tsx)
        agents: {
            A01: '#5B82A8', // Mira — Data Intelligence
            A02: '#598268', // Jon — Sales Intelligence
            A03: '#8A6B8C', // Lina — Marketing Intelligence
            A04: '#B07B57', // Amara — Strategic Intelligence
            A05: '#C29B50', // Dev — Executive Office
        },
    },
    /** Maximum of two complementary font families */
    typography: {
        display:
            "'Instrument Sans Variable', 'Instrument Sans', system-ui, sans-serif",
        mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    },
    /** Editable narrative copy */
    copy: {
        brand: 'BIZMIND',
        tagline: 'AN AI-POWERED BUSINESS STRATEGIST',
        motto: ['IMAGINE.', 'PLAN.', 'BUILD.'] as const,
        hookHeadline: [
            'WHAT IF YOUR BUSINESS',
            'HAD ITS OWN AI TEAM?',
        ] as const,
        imagineSub: 'EVERY SYSTEM BEGINS WITH AN IDEA.',
        planSub: 'TURNING COMPLEXITY INTO DIRECTION.',
        buildSub: 'TURNING IMAGINATION INTO REALITY.',
        meetSub: 'INTELLIGENCE AT WORK.',
        dataTextA: 'MORE THAN NUMBERS.',
        dataTextB: 'UNDERSTAND YOUR BUSINESS.',
        workforceLines: [
            'ONE SYSTEM.',
            'MULTIPLE INTELLIGENCES.',
            'ONE SHARED OBJECTIVE.',
        ] as const,
        futureIntro: 'WHAT COULD BIZMIND BECOME?',
        futureBadge: 'FUTURE CONCEPT · EXPLORING THE POSSIBILITIES',
        stillBuildingLines: [
            'STILL LEARNING.',
            'STILL IMPROVING.',
            'STILL BUILDING.',
        ] as const,
        stillBuildingClose: 'THE JOURNEY IS JUST BEGINNING.',
        endingSub: 'BUILDING THE FUTURE OF BUSINESS INTELLIGENCE.',
        endingStatus: 'Currently in development.',
    },
    /** Modular scene durations — edit independently to align with any music track */
    scenes: [
        {
            id: 'scene01_hook',
            code: '01',
            title: 'The Hook',
            durationSec: 4.0,
            transitionAfterSec: 0.2,
            energy: 'impact',
            accentCues: [
                {
                    offsetSec: 0.15,
                    label: 'Kinetic hook headline punch-in',
                    cueType: 'hit',
                },
                {
                    offsetSec: 1.6,
                    label: 'Rapid multi-frame flash montage (Data / Charts / Agents / HQ)',
                    cueType: 'cut',
                },
                {
                    offsetSec: 3.4,
                    label: 'Impact wipe into IMAGINE',
                    cueType: 'hit',
                },
            ],
        },
        {
            id: 'scene02_imagine',
            code: '02',
            title: 'Imagine',
            durationSec: 6.0,
            transitionAfterSec: 0.25,
            energy: 'building',
            accentCues: [
                {
                    offsetSec: 0.2,
                    label: 'IMAGINE hero word reveal',
                    cueType: 'hit',
                },
                {
                    offsetSec: 1.8,
                    label: 'Scattered data & pixel blocks converge into UI blueprint',
                    cueType: 'swell',
                },
                {
                    offsetSec: 4.3,
                    label: 'Supporting line: EVERY SYSTEM BEGINS WITH AN IDEA.',
                    cueType: 'reveal',
                },
            ],
        },
        {
            id: 'scene03_plan',
            code: '03',
            title: 'Plan',
            durationSec: 6.0,
            transitionAfterSec: 0.25,
            energy: 'structured',
            accentCues: [
                {
                    offsetSec: 0.2,
                    label: 'PLAN hero word reveal',
                    cueType: 'hit',
                },
                {
                    offsetSec: 1.2,
                    label: '5-stage intelligence pipeline locks into grid',
                    cueType: 'reveal',
                },
                {
                    offsetSec: 2.8,
                    label: 'Data pulse travels through all 5 stages & 5 agents',
                    cueType: 'swell',
                },
                {
                    offsetSec: 4.5,
                    label: 'Supporting line: TURNING COMPLEXITY INTO DIRECTION.',
                    cueType: 'reveal',
                },
            ],
        },
        {
            id: 'scene04_build',
            code: '04',
            title: 'Build',
            durationSec: 7.0,
            transitionAfterSec: 0.25,
            energy: 'kinetic',
            accentCues: [
                {
                    offsetSec: 0.2,
                    label: 'BUILD hero word reveal',
                    cueType: 'hit',
                },
                {
                    offsetSec: 1.3,
                    label: 'Real BIZMIND screens cascade into 3D editorial depth',
                    cueType: 'cut',
                },
                {
                    offsetSec: 3.6,
                    label: 'AI Headquarters + Analytics + Report lock-in',
                    cueType: 'hit',
                },
                {
                    offsetSec: 5.1,
                    label: 'BIZMIND connected-grid monogram reveal',
                    cueType: 'reveal',
                },
            ],
        },
        {
            id: 'scene05_meet_bizmind',
            code: '05',
            title: 'Meet BIZMIND',
            durationSec: 7.0,
            transitionAfterSec: 0.25,
            energy: 'cinematic',
            accentCues: [
                {
                    offsetSec: 0.25,
                    label: 'BIZMIND / AN AI-POWERED BUSINESS STRATEGIST title',
                    cueType: 'hit',
                },
                {
                    offsetSec: 1.8,
                    label: 'Cinematic camera glide across live Pixel AI Headquarters',
                    cueType: 'swell',
                },
                {
                    offsetSec: 4.2,
                    label: 'Focus on Conference Room & 5 animated specialists',
                    cueType: 'reveal',
                },
                {
                    offsetSec: 5.5,
                    label: 'INTELLIGENCE AT WORK. callout',
                    cueType: 'reveal',
                },
            ],
        },
        {
            id: 'scene06_data_to_insights',
            code: '06',
            title: 'From Data to Insights',
            durationSec: 9.0,
            transitionAfterSec: 0.25,
            energy: 'focused',
            accentCues: [
                {
                    offsetSec: 0.3,
                    label: 'CSV sales file enters Mira normalization pipeline',
                    cueType: 'hit',
                },
                {
                    offsetSec: 2.2,
                    label: 'Dynamic Revenue & Gross Profit bars animate from HarvestMart Demo',
                    cueType: 'swell',
                },
                {
                    offsetSec: 4.8,
                    label: 'Confirmed Weekly Forecast band & Report slide reveal',
                    cueType: 'cut',
                },
                { offsetSec: 6.4, label: 'MORE THAN NUMBERS.', cueType: 'hit' },
                {
                    offsetSec: 7.6,
                    label: 'UNDERSTAND YOUR BUSINESS.',
                    cueType: 'hit',
                },
            ],
        },
        {
            id: 'scene07_workforce',
            code: '07',
            title: 'A Collaborative AI Workforce',
            durationSec: 8.0,
            transitionAfterSec: 0.25,
            energy: 'kinetic',
            accentCues: [
                {
                    offsetSec: 0.3,
                    label: 'All 5 authentic pixel specialists stage in sequence',
                    cueType: 'reveal',
                },
                {
                    offsetSec: 1.5,
                    label: 'Mira -> Jon & Lina -> Amara Review -> Dev Strategic Plan handoffs',
                    cueType: 'swell',
                },
                {
                    offsetSec: 4.6,
                    label: 'Verified outputs merge into published Strategic Report',
                    cueType: 'hit',
                },
                {
                    offsetSec: 5.4,
                    label: 'ONE SYSTEM. / MULTIPLE INTELLIGENCES. / ONE SHARED OBJECTIVE.',
                    cueType: 'hit',
                },
            ],
        },
        {
            id: 'scene08_future',
            code: '08',
            title: 'The Future of BIZMIND',
            durationSec: 14.0,
            transitionAfterSec: 0.3,
            energy: 'visionary',
            accentCues: [
                {
                    offsetSec: 0.2,
                    label: 'WHAT COULD BIZMIND BECOME? + FUTURE CONCEPT badge',
                    cueType: 'hit',
                },
                {
                    offsetSec: 2.2,
                    label: 'Chapter 1: UNDERSTAND MORE. (Universal CSV/PDF/Image ingestion)',
                    cueType: 'cut',
                },
                {
                    offsetSec: 4.5,
                    label: 'Chapter 2: RESEARCH SMARTER. (Market, trends & expanded teams)',
                    cueType: 'cut',
                },
                {
                    offsetSec: 6.8,
                    label: 'Chapter 3: ANALYZE DEEPER. (Predictive seasonality, risk & scenarios)',
                    cueType: 'cut',
                },
                {
                    offsetSec: 9.1,
                    label: 'Chapter 4: PLAN BETTER. (Segmentation, retention & reliable support)',
                    cueType: 'cut',
                },
                {
                    offsetSec: 11.4,
                    label: 'Chapter 5: CONNECT EVERYTHING. (Live DB sync & living HQ)',
                    cueType: 'cut',
                },
            ],
        },
        {
            id: 'scene09_still_building',
            code: '09',
            title: 'Still Building',
            durationSec: 6.0,
            transitionAfterSec: 0.3,
            energy: 'reflective',
            accentCues: [
                {
                    offsetSec: 0.3,
                    label: 'Slow grounded montage: code, tests, UI iterations',
                    cueType: 'swell',
                },
                { offsetSec: 1.0, label: 'STILL LEARNING.', cueType: 'reveal' },
                {
                    offsetSec: 2.2,
                    label: 'STILL IMPROVING.',
                    cueType: 'reveal',
                },
                { offsetSec: 3.4, label: 'STILL BUILDING.', cueType: 'hit' },
                {
                    offsetSec: 4.6,
                    label: 'THE JOURNEY IS JUST BEGINNING.',
                    cueType: 'reveal',
                },
            ],
        },
        {
            id: 'scene10_ending',
            code: '10',
            title: 'The Signature Ending',
            durationSec: 8.0,
            transitionAfterSec: 0,
            energy: 'finale',
            accentCues: [
                {
                    offsetSec: 0.25,
                    label: 'Individual kinetic reveal: IMAGINE.',
                    cueType: 'hit',
                },
                {
                    offsetSec: 1.35,
                    label: 'Individual kinetic reveal: PLAN.',
                    cueType: 'hit',
                },
                {
                    offsetSec: 2.45,
                    label: 'Individual kinetic reveal: BUILD.',
                    cueType: 'hit',
                },
                {
                    offsetSec: 3.7,
                    label: 'Final lockup: BIZMIND mark + IMAGINE. PLAN. BUILD.',
                    cueType: 'hit',
                },
                {
                    offsetSec: 5.5,
                    label: '2.5s clean final brand hold (Currently in development.)',
                    cueType: 'hold',
                },
            ],
        },
    ] as SceneTimingConfig[],
};

export function secToFrames(seconds: number): number {
    return Math.max(
        1,
        Math.round(
            (seconds / SHOWCASE_CONFIG.playbackSpeed) * SHOWCASE_CONFIG.fps,
        ),
    );
}

export interface ComputedSceneTimeline {
    scene: SceneTimingConfig;
    startFrame: number;
    durationFrames: number;
    transitionAfterFrames: number;
    startSec: number;
    endSec: number;
}

export function computeTimeline(): {
    scenes: ComputedSceneTimeline[];
    totalFrames: number;
    totalSeconds: number;
} {
    const computed: ComputedSceneTimeline[] = [];
    let cursor = 0;

    for (let i = 0; i < SHOWCASE_CONFIG.scenes.length; i++) {
        const scene = SHOWCASE_CONFIG.scenes[i];
        const durationFrames = secToFrames(scene.durationSec);
        const transitionAfterFrames =
            i < SHOWCASE_CONFIG.scenes.length - 1 &&
            scene.transitionAfterSec > 0
                ? secToFrames(scene.transitionAfterSec)
                : 0;

        computed.push({
            scene,
            startFrame: cursor,
            durationFrames,
            transitionAfterFrames,
            startSec: cursor / SHOWCASE_CONFIG.fps,
            endSec: (cursor + durationFrames) / SHOWCASE_CONFIG.fps,
        });

        cursor += durationFrames - transitionAfterFrames;
    }

    return {
        scenes: computed,
        totalFrames: cursor,
        totalSeconds: cursor / SHOWCASE_CONFIG.fps,
    };
}

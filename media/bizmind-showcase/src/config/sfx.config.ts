/**
 * BIZMIND Showcase — Editable Sound Effects Cue Configuration
 *
 * Strictly SFX-only (no background music, no narration, no fixed musical BPM).
 * Every cue is anchored relative to its scene start (offsetSec), so re-timing
 * any scene in showcase.config.ts automatically keeps all sound effects synced.
 */
import type {
    ComputedSceneTimeline,
    SceneTimingConfig,
} from './showcase.config';

export type SfxId =
    | 'impact-deep'
    | 'impact-motto-1'
    | 'impact-motto-2'
    | 'impact-motto-3'
    | 'whoosh-transition'
    | 'whoosh-fast'
    | 'ui-click'
    | 'ui-confirm'
    | 'pixel-blip-1'
    | 'pixel-blip-2'
    | 'pixel-blip-3'
    | 'pixel-handoff'
    | 'riser-future'
    | 'riser-short'
    | 'bizmind-logo-signature';

export interface SfxCue {
    sceneId: SceneTimingConfig['id'];
    /** Seconds after the start of the scene (at playbackSpeed = 1.0) */
    offsetSec: number;
    sfx: SfxId;
    /** Subtle, balanced mix gain (0.0 to 1.0) leaving headroom for any music track */
    volume: number;
    /** Stereo placement (-1 left .. 0 center .. +1 right) */
    pan?: number;
    note: string;
}

export const SFX_CUES: readonly SfxCue[] = [
    // SCENE 01 — THE HOOK (0–4s)
    {
        sceneId: 'scene01_hook',
        offsetSec: 0.12,
        sfx: 'impact-deep',
        volume: 0.72,
        note: 'Hook headline punch-in',
    },
    {
        sceneId: 'scene01_hook',
        offsetSec: 1.5,
        sfx: 'whoosh-fast',
        volume: 0.5,
        note: 'Burst montage enter (Sales Chart)',
    },
    {
        sceneId: 'scene01_hook',
        offsetSec: 2.1,
        sfx: 'pixel-handoff',
        volume: 0.44,
        note: '5 Pixel AI agents burst',
    },
    {
        sceneId: 'scene01_hook',
        offsetSec: 2.66,
        sfx: 'whoosh-fast',
        volume: 0.45,
        note: 'Pixel AI Headquarters flash',
    },
    {
        sceneId: 'scene01_hook',
        offsetSec: 3.22,
        sfx: 'ui-confirm',
        volume: 0.42,
        note: 'Strategic report flash',
    },
    {
        sceneId: 'scene01_hook',
        offsetSec: 3.65,
        sfx: 'whoosh-transition',
        volume: 0.56,
        note: 'Wipe transition into IMAGINE',
    },

    // SCENE 02 — IMAGINE (4–10s)
    {
        sceneId: 'scene02_imagine',
        offsetSec: 0.16,
        sfx: 'impact-motto-1',
        volume: 0.76,
        note: 'IMAGINE. hero reveal',
    },
    {
        sceneId: 'scene02_imagine',
        offsetSec: 0.95,
        sfx: 'ui-click',
        volume: 0.34,
        pan: -0.25,
        note: 'Blueprint card snap 1',
    },
    {
        sceneId: 'scene02_imagine',
        offsetSec: 1.45,
        sfx: 'ui-click',
        volume: 0.34,
        pan: 0.25,
        note: 'Blueprint card snap 2',
    },
    {
        sceneId: 'scene02_imagine',
        offsetSec: 2.15,
        sfx: 'pixel-blip-2',
        volume: 0.36,
        pan: 0.15,
        note: 'Pixel workforce avatars lock in',
    },
    {
        sceneId: 'scene02_imagine',
        offsetSec: 5.55,
        sfx: 'whoosh-transition',
        volume: 0.5,
        note: 'Transition to PLAN',
    },

    // SCENE 03 — PLAN (10–16s)
    {
        sceneId: 'scene03_plan',
        offsetSec: 0.14,
        sfx: 'impact-motto-2',
        volume: 0.74,
        note: 'PLAN. hero reveal',
    },
    {
        sceneId: 'scene03_plan',
        offsetSec: 1.95,
        sfx: 'ui-click',
        volume: 0.32,
        pan: -0.4,
        note: 'Pipeline stage 1 pulse',
    },
    {
        sceneId: 'scene03_plan',
        offsetSec: 2.65,
        sfx: 'pixel-blip-1',
        volume: 0.34,
        pan: -0.18,
        note: 'Mira data stage pulse',
    },
    {
        sceneId: 'scene03_plan',
        offsetSec: 3.35,
        sfx: 'pixel-blip-2',
        volume: 0.34,
        pan: 0.12,
        note: 'Jon & Lina analysis stage pulse',
    },
    {
        sceneId: 'scene03_plan',
        offsetSec: 4.15,
        sfx: 'ui-confirm',
        volume: 0.44,
        pan: 0.35,
        note: 'Strategic Insights stage lock',
    },
    {
        sceneId: 'scene03_plan',
        offsetSec: 5.55,
        sfx: 'whoosh-transition',
        volume: 0.56,
        note: 'Slide transition into BUILD',
    },

    // SCENE 04 — BUILD (16–23s)
    {
        sceneId: 'scene04_build',
        offsetSec: 0.14,
        sfx: 'impact-motto-3',
        volume: 0.78,
        note: 'BUILD. hero reveal',
    },
    {
        sceneId: 'scene04_build',
        offsetSec: 1.25,
        sfx: 'whoosh-fast',
        volume: 0.46,
        note: 'Real application windows cascade',
    },
    {
        sceneId: 'scene04_build',
        offsetSec: 4.85,
        sfx: 'ui-confirm',
        volume: 0.48,
        note: 'BIZMIND monogram card lock-in',
    },
    {
        sceneId: 'scene04_build',
        offsetSec: 6.55,
        sfx: 'whoosh-transition',
        volume: 0.52,
        note: 'Fade transition into MEET BIZMIND',
    },

    // SCENE 05 — MEET BIZMIND (23–30s)
    {
        sceneId: 'scene05_meet_bizmind',
        offsetSec: 0.22,
        sfx: 'impact-deep',
        volume: 0.62,
        note: 'BIZMIND headline reveal',
    },
    {
        sceneId: 'scene05_meet_bizmind',
        offsetSec: 1.55,
        sfx: 'pixel-blip-1',
        volume: 0.32,
        pan: -0.25,
        note: 'Data Studio pin appear',
    },
    {
        sceneId: 'scene05_meet_bizmind',
        offsetSec: 3.25,
        sfx: 'pixel-blip-3',
        volume: 0.34,
        pan: 0.22,
        note: 'Conference Room pin appear',
    },
    {
        sceneId: 'scene05_meet_bizmind',
        offsetSec: 4.9,
        sfx: 'ui-click',
        volume: 0.34,
        note: 'INTELLIGENCE AT WORK. callout',
    },
    {
        sceneId: 'scene05_meet_bizmind',
        offsetSec: 6.55,
        sfx: 'whoosh-transition',
        volume: 0.5,
        note: 'Transition into Data to Insights',
    },

    // SCENE 06 — FROM DATA TO INSIGHTS (30–39s)
    {
        sceneId: 'scene06_data_to_insights',
        offsetSec: 0.35,
        sfx: 'ui-click',
        volume: 0.36,
        note: 'CSV metrics load',
    },
    {
        sceneId: 'scene06_data_to_insights',
        offsetSec: 1.05,
        sfx: 'ui-click',
        volume: 0.3,
        pan: -0.2,
        note: 'Revenue bars animate',
    },
    {
        sceneId: 'scene06_data_to_insights',
        offsetSec: 4.7,
        sfx: 'whoosh-fast',
        volume: 0.44,
        note: 'Switch to Forecast & Report view',
    },
    {
        sceneId: 'scene06_data_to_insights',
        offsetSec: 5.15,
        sfx: 'ui-confirm',
        volume: 0.38,
        note: 'Confirmed forecast baseline drawn',
    },
    {
        sceneId: 'scene06_data_to_insights',
        offsetSec: 6.46,
        sfx: 'impact-deep',
        volume: 0.64,
        note: 'MORE THAN NUMBERS.',
    },
    {
        sceneId: 'scene06_data_to_insights',
        offsetSec: 7.46,
        sfx: 'ui-confirm',
        volume: 0.42,
        note: 'UNDERSTAND YOUR BUSINESS.',
    },
    {
        sceneId: 'scene06_data_to_insights',
        offsetSec: 8.55,
        sfx: 'whoosh-transition',
        volume: 0.54,
        note: 'Slide into AI Workforce',
    },

    // SCENE 07 — A COLLABORATIVE AI WORKFORCE (39–47s)
    {
        sceneId: 'scene07_workforce',
        offsetSec: 0.42,
        sfx: 'pixel-blip-1',
        volume: 0.36,
        pan: -0.45,
        note: 'Mira active (Data Prep)',
    },
    {
        sceneId: 'scene07_workforce',
        offsetSec: 1.58,
        sfx: 'pixel-blip-2',
        volume: 0.36,
        pan: -0.2,
        note: 'Jon active (Financials)',
    },
    {
        sceneId: 'scene07_workforce',
        offsetSec: 1.92,
        sfx: 'pixel-blip-3',
        volume: 0.36,
        pan: 0.0,
        note: 'Lina active (Growth)',
    },
    {
        sceneId: 'scene07_workforce',
        offsetSec: 3.08,
        sfx: 'pixel-handoff',
        volume: 0.42,
        pan: 0.25,
        note: 'Amara review handoff',
    },
    {
        sceneId: 'scene07_workforce',
        offsetSec: 4.08,
        sfx: 'pixel-handoff',
        volume: 0.44,
        pan: 0.45,
        note: 'Dev strategic synthesis',
    },
    {
        sceneId: 'scene07_workforce',
        offsetSec: 4.75,
        sfx: 'ui-confirm',
        volume: 0.46,
        note: 'Merged report checks complete',
    },
    {
        sceneId: 'scene07_workforce',
        offsetSec: 5.25,
        sfx: 'impact-deep',
        volume: 0.62,
        note: 'ONE SYSTEM. / ONE SHARED OBJECTIVE.',
    },
    {
        sceneId: 'scene07_workforce',
        offsetSec: 7.2,
        sfx: 'riser-future',
        volume: 0.58,
        note: 'Cinematic riser into The Future of BIZMIND',
    },

    // SCENE 08 — THE FUTURE OF BIZMIND (47–61s)
    {
        sceneId: 'scene08_future',
        offsetSec: 0.14,
        sfx: 'impact-deep',
        volume: 0.68,
        note: 'WHAT COULD BIZMIND BECOME?',
    },
    {
        sceneId: 'scene08_future',
        offsetSec: 1.95,
        sfx: 'riser-short',
        volume: 0.42,
        note: 'Lift into Chapter 1: UNDERSTAND MORE.',
    },
    {
        sceneId: 'scene08_future',
        offsetSec: 2.25,
        sfx: 'ui-confirm',
        volume: 0.38,
        note: 'Chapter 1 visual reveal',
    },
    {
        sceneId: 'scene08_future',
        offsetSec: 4.35,
        sfx: 'whoosh-fast',
        volume: 0.42,
        note: 'Chapter 2: RESEARCH SMARTER.',
    },
    {
        sceneId: 'scene08_future',
        offsetSec: 6.7,
        sfx: 'riser-short',
        volume: 0.42,
        note: 'Chapter 3: ANALYZE DEEPER.',
    },
    {
        sceneId: 'scene08_future',
        offsetSec: 9.05,
        sfx: 'whoosh-fast',
        volume: 0.42,
        note: 'Chapter 4: PLAN BETTER.',
    },
    {
        sceneId: 'scene08_future',
        offsetSec: 11.4,
        sfx: 'riser-short',
        volume: 0.46,
        note: 'Chapter 5: CONNECT EVERYTHING.',
    },
    {
        sceneId: 'scene08_future',
        offsetSec: 13.5,
        sfx: 'whoosh-transition',
        volume: 0.48,
        note: 'Transition into Still Building',
    },

    // SCENE 09 — STILL BUILDING (61–67s) — Calm, subtle, reflective cadence
    {
        sceneId: 'scene09_still_building',
        offsetSec: 0.4,
        sfx: 'ui-click',
        volume: 0.3,
        note: 'STILL LEARNING. + code line',
    },
    {
        sceneId: 'scene09_still_building',
        offsetSec: 1.35,
        sfx: 'ui-click',
        volume: 0.3,
        note: 'STILL IMPROVING.',
    },
    {
        sceneId: 'scene09_still_building',
        offsetSec: 2.3,
        sfx: 'ui-confirm',
        volume: 0.38,
        note: 'STILL BUILDING. + passing checks',
    },
    {
        sceneId: 'scene09_still_building',
        offsetSec: 5.55,
        sfx: 'whoosh-transition',
        volume: 0.5,
        note: 'Transition into Signature Ending',
    },

    // SCENE 10 — THE SIGNATURE ENDING (67–75s)
    {
        sceneId: 'scene10_ending',
        offsetSec: 0.14,
        sfx: 'impact-motto-1',
        volume: 0.84,
        note: 'Solo impact: IMAGINE.',
    },
    {
        sceneId: 'scene10_ending',
        offsetSec: 1.32,
        sfx: 'impact-motto-2',
        volume: 0.86,
        note: 'Solo impact: PLAN.',
    },
    {
        sceneId: 'scene10_ending',
        offsetSec: 2.52,
        sfx: 'impact-motto-3',
        volume: 0.9,
        note: 'Solo impact: BUILD.',
    },
    {
        sceneId: 'scene10_ending',
        offsetSec: 3.72,
        sfx: 'bizmind-logo-signature',
        volume: 0.92,
        note: 'Final BIZMIND logo + IMAGINE. PLAN. BUILD. signature reveal',
    },
];

export interface ResolvedSfxCue extends SfxCue {
    absoluteFrame: number;
    absoluteSec: number;
    filePath: string;
}

export function resolveSfxTimeline(
    scenes: ComputedSceneTimeline[],
    fps: number,
    playbackSpeed: number,
): ResolvedSfxCue[] {
    const byId = new Map(scenes.map((s) => [s.scene.id, s]));
    const resolved: ResolvedSfxCue[] = [];

    for (const cue of SFX_CUES) {
        const sceneEntry = byId.get(cue.sceneId);
        if (!sceneEntry) continue;
        const absSec = sceneEntry.startSec + cue.offsetSec / playbackSpeed;
        const absFrame = Math.max(0, Math.round(absSec * fps));
        resolved.push({
            ...cue,
            absoluteFrame: absFrame,
            absoluteSec: Number(absSec.toFixed(3)),
            filePath: `audio/sfx/${cue.sfx}.wav`,
        });
    }

    return resolved.sort((a, b) => a.absoluteFrame - b.absoluteFrame);
}

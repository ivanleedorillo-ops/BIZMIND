/**
 * BIZMIND Showcase — Original Studio Sound Effects Synthesizer & Master Stem Mixer
 *
 * Generates 15 original, royalty-free, studio-crafted SFX WAV assets (48 kHz Stereo PCM)
 * AND mixes the complete frame-accurate standalone SFX audio track:
 *   out/bizmind-showcase-sfx-track.wav
 *
 * Zero background music, zero narration, zero fixed BPM. Balanced headroom (-3 dBTP)
 * so any background music genre can be layered cleanly during video editing.
 *
 * Usage: node scripts/generate-sfx.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const showcaseRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sfxDir = join(showcaseRoot, 'public', 'audio', 'sfx');
const outDir = join(showcaseRoot, 'out');
mkdirSync(sfxDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

const SAMPLE_RATE = 48000;
const TWO_PI = Math.PI * 2;

// Deterministic PRNG (Mulberry32) so generated air/whoosh textures are 100% reproducible
function makeRng(seed = 20261217) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function makeStereo(durationSec) {
    const length = Math.ceil(durationSec * SAMPLE_RATE);
    return {
        length,
        L: new Float64Array(length),
        R: new Float64Array(length),
    };
}

// Smooth stereo reverb (4 parallel comb delays + stereo cross-diffusion)
function applyStudioReverb(buf, wet = 0.24, decay = 0.42) {
    const delaysL = [1187, 1559, 1987, 2411];
    const delaysR = [1229, 1607, 2039, 2467];
    const outL = new Float64Array(buf.length);
    const outR = new Float64Array(buf.length);

    for (let c = 0; c < delaysL.length; c++) {
        const dL = delaysL[c];
        const dR = delaysR[c];
        const tapL = new Float64Array(dL);
        const tapR = new Float64Array(dR);
        let lpL = 0;
        let lpR = 0;
        let idxL = 0;
        let idxR = 0;
        for (let i = 0; i < buf.length; i++) {
            const rL = tapL[idxL];
            const rR = tapR[idxR];
            // Warm studio high-frequency damping inside feedback loop
            lpL = lpL * 0.45 + rL * 0.55;
            lpR = lpR * 0.45 + rR * 0.55;
            tapL[idxL] = buf.L[i] + lpL * decay;
            tapR[idxR] = buf.R[i] + lpR * decay;
            outL[i] += lpL * 0.25;
            outR[i] += lpR * 0.25;
            idxL = (idxL + 1) % dL;
            idxR = (idxR + 1) % dR;
        }
    }

    for (let i = 0; i < buf.length; i++) {
        buf.L[i] = buf.L[i] * (1 - wet * 0.35) + outL[i] * wet;
        buf.R[i] = buf.R[i] * (1 - wet * 0.35) + outR[i] * wet;
    }
    return buf;
}

function normalizeStereo(buf, targetPeak = 0.85) {
    let peak = 0;
    for (let i = 0; i < buf.length; i++) {
        const aL = Math.abs(buf.L[i]);
        const aR = Math.abs(buf.R[i]);
        if (aL > peak) peak = aL;
        if (aR > peak) peak = aR;
    }
    if (peak > 1e-6) {
        const scale = targetPeak / peak;
        for (let i = 0; i < buf.length; i++) {
            buf.L[i] = Math.tanh(buf.L[i] * scale);
            buf.R[i] = Math.tanh(buf.R[i] * scale);
        }
    }
    // Gentle 3ms de-click fade at ends
    const fade = Math.min(
        Math.floor(0.003 * SAMPLE_RATE),
        Math.floor(buf.length / 4),
    );
    for (let i = 0; i < fade; i++) {
        const g = i / fade;
        buf.L[i] *= g;
        buf.R[i] *= g;
        buf.L[buf.length - 1 - i] *= g;
        buf.R[buf.length - 1 - i] *= g;
    }
    return buf;
}

function writeWav16(filePath, buf) {
    const numChannels = 2;
    const bytesPerSample = 2;
    const dataBytes = buf.length * numChannels * bytesPerSample;
    const header = Buffer.alloc(44);
    header.write('RIFF', 0);
    header.writeUInt32LE(36 + dataBytes, 4);
    header.write('WAVE', 8);
    header.write('fmt ', 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20); // PCM
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(SAMPLE_RATE, 24);
    header.writeUInt32LE(SAMPLE_RATE * numChannels * bytesPerSample, 28);
    header.writeUInt16LE(numChannels * bytesPerSample, 32);
    header.writeUInt16LE(16, 34);
    header.write('data', 36);
    header.writeUInt32LE(dataBytes, 40);

    const pcm = Buffer.alloc(dataBytes);
    for (let i = 0; i < buf.length; i++) {
        const sL = Math.max(-1, Math.min(1, buf.L[i]));
        const sR = Math.max(-1, Math.min(1, buf.R[i]));
        pcm.writeInt16LE(Math.round(sL * 32767), i * 4);
        pcm.writeInt16LE(Math.round(sR * 32767), i * 4 + 2);
    }
    writeFileSync(filePath, Buffer.concat([header, pcm]));
}

// One-pole state-variable bandpass/lowpass helper for silky sweeps
function makeSvf() {
    let low = 0;
    let band = 0;
    return (input, cutoffHz, q = 1.1) => {
        const f = Math.min(
            0.85,
            2 *
                Math.sin(
                    (Math.PI * Math.min(cutoffHz, SAMPLE_RATE * 0.42)) /
                        SAMPLE_RATE,
                ),
        );
        const damp = Math.max(0.15, 1 / q);
        low += f * band;
        const high = input - low - damp * band;
        band += f * high;
        return { low, band, high };
    };
}

// =========================================================================
// 1. CINEMATIC IMPACTS (Clean sub-bass drop + warm transient + studio air)
// =========================================================================
function synthImpact({
    duration = 1.5,
    fStart = 135,
    fEnd = 42,
    chimeHz = 0,
    chime2Hz = 0,
    seed = 101,
}) {
    const buf = makeStereo(duration);
    const rng = makeRng(seed);
    const svfL = makeSvf();
    const svfR = makeSvf();
    let phaseSub = 0;
    let phaseBody = 0;

    for (let i = 0; i < buf.length; i++) {
        const t = i / SAMPLE_RATE;
        // Fast attack (4ms), deep controlled decay
        const att = Math.min(1, t / 0.004);
        const subEnv = att * Math.exp(-t * 3.1);
        const freq = fEnd + (fStart - fEnd) * Math.exp(-t * 16);
        phaseSub += (TWO_PI * freq) / SAMPLE_RATE;
        phaseBody += (TWO_PI * freq * 1.998) / SAMPLE_RATE;

        const sub =
            Math.sin(phaseSub) * subEnv * 0.78 +
            Math.sin(phaseBody) * subEnv * 0.14;

        // Crisp 22ms organic wooden/ceramic transient burst (gives punch on laptop/phone speakers!)
        const clickEnv = att * Math.exp(-t * 85);
        const nL =
            svfL(rng() * 2 - 1, 1400 * Math.exp(-t * 12) + 320, 1.3).band *
            clickEnv *
            0.34;
        const nR =
            svfR(rng() * 2 - 1, 1480 * Math.exp(-t * 12) + 320, 1.3).band *
            clickEnv *
            0.34;

        // Optional clean harmonic accent tone (for escalating IMAGINE / PLAN / BUILD trio)
        let chimeL = 0;
        let chimeR = 0;
        if (chimeHz > 0) {
            const cEnv = Math.min(1, t / 0.008) * Math.exp(-t * 4.4);
            chimeL = Math.sin(TWO_PI * chimeHz * t) * cEnv * 0.22;
            chimeR = Math.sin(TWO_PI * (chimeHz * 1.0018) * t) * cEnv * 0.22;
            if (chime2Hz > 0) {
                chimeL += Math.sin(TWO_PI * chime2Hz * t) * cEnv * 0.14;
                chimeR +=
                    Math.sin(TWO_PI * (chime2Hz * 0.9985) * t) * cEnv * 0.14;
            }
        }

        buf.L[i] = sub + nL + chimeL;
        buf.R[i] = sub + nR + chimeR;
    }

    return normalizeStereo(applyStudioReverb(buf, 0.26, 0.44), 0.86);
}

// =========================================================================
// 2. SMOOTH TRANSITION WHOOSHES (Filtered stereo air sweeps)
// =========================================================================
function synthWhoosh({
    duration = 0.72,
    peakHz = 2200,
    lowHz = 240,
    panSweep = 0.35,
    seed = 202,
}) {
    const buf = makeStereo(duration);
    const rng = makeRng(seed);
    const svfL = makeSvf();
    const svfR = makeSvf();

    for (let i = 0; i < buf.length; i++) {
        const u = i / buf.length; // 0..1
        // Bell-shaped envelope peaking slightly past midpoint for natural anticipation
        const env = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.82)), 1.65);
        const cutoff =
            lowHz + (peakHz - lowHz) * Math.pow(Math.sin(Math.PI * u), 1.3);

        const whiteL = rng() * 2 - 1;
        const whiteR = rng() * 2 - 1;
        const fL = svfL(whiteL, cutoff, 1.45);
        const fR = svfR(whiteR, cutoff * 1.04, 1.45);

        const pan = (u * 2 - 1) * panSweep; // subtle L->R glide
        const gainL = Math.cos(((pan + 1) * Math.PI) / 4);
        const gainR = Math.sin(((pan + 1) * Math.PI) / 4);

        // Blend soft low body + airy bandpass
        const sigL = (fL.band * 0.72 + fL.low * 0.28) * env;
        const sigR = (fR.band * 0.72 + fR.low * 0.28) * env;

        buf.L[i] = sigL * gainL;
        buf.R[i] = sigR * gainR;
    }

    return normalizeStereo(applyStudioReverb(buf, 0.22, 0.32), 0.78);
}

// =========================================================================
// 3. SUBTLE DIGITAL INTERFACE SOUNDS (Tactile glass click & clean confirm)
// =========================================================================
function synthUiClick() {
    const buf = makeStereo(0.14);
    for (let i = 0; i < buf.length; i++) {
        const t = i / SAMPLE_RATE;
        const att = Math.min(1, t / 0.0015);
        const env = att * Math.exp(-t * 58);
        const freq = 960 + 620 * Math.exp(-t * 140);
        const sig =
            (Math.sin(TWO_PI * freq * t) * 0.75 +
                Math.sin(TWO_PI * freq * 2.4 * t) * 0.25) *
            env;
        buf.L[i] = sig;
        buf.R[i] = sig * 0.96;
    }
    return normalizeStereo(applyStudioReverb(buf, 0.14, 0.22), 0.72);
}

function synthUiConfirm() {
    const buf = makeStereo(0.42);
    const notes = [
        { start: 0.0, freq: 659.25 }, // E5
        { start: 0.075, freq: 987.77 }, // B5
    ];
    for (let i = 0; i < buf.length; i++) {
        const t = i / SAMPLE_RATE;
        let sL = 0;
        let sR = 0;
        for (const n of notes) {
            const dt = t - n.start;
            if (dt < 0) continue;
            const env = Math.min(1, dt / 0.005) * Math.exp(-dt * 12);
            sL +=
                (Math.sin(TWO_PI * n.freq * dt) * 0.78 +
                    Math.sin(TWO_PI * n.freq * 2 * dt) * 0.14) *
                env;
            sR +=
                (Math.sin(TWO_PI * (n.freq * 1.002) * dt) * 0.78 +
                    Math.sin(TWO_PI * n.freq * 2 * dt) * 0.14) *
                env;
        }
        buf.L[i] = sL;
        buf.R[i] = sR;
    }
    return normalizeStereo(applyStudioReverb(buf, 0.24, 0.34), 0.76);
}

// =========================================================================
// 4. PIXEL-INSPIRED AI WORKFORCE SOUNDS (Warm modern chiptune micro-chimes)
// =========================================================================
function softPulse(phase, duty = 0.28) {
    const frac = (((phase / TWO_PI) % 1) + 1) % 1;
    // Softly band-limited pulse + triangle blend so it sounds retro-pixel WITHOUT harsh buzz
    const sq = frac < duty ? 1 : -1;
    const tri = 1 - 4 * Math.abs(Math.round(frac - 0.25) - (frac - 0.25));
    return sq * 0.35 + tri * 0.65;
}

function synthPixelBlip(baseFreq, jumpFreq) {
    const buf = makeStereo(0.26);
    const svfL = makeSvf();
    const svfR = makeSvf();
    let phase = 0;
    for (let i = 0; i < buf.length; i++) {
        const t = i / SAMPLE_RATE;
        const freq = t < 0.048 ? baseFreq : jumpFreq;
        phase += (TWO_PI * freq) / SAMPLE_RATE;
        const env = Math.min(1, t / 0.004) * Math.exp(-t * 16);
        const raw = softPulse(phase, 0.25) * env;
        buf.L[i] = svfL(raw, 3600, 0.85).low;
        buf.R[i] = svfR(raw * 0.96, 3800, 0.85).low;
    }
    return normalizeStereo(applyStudioReverb(buf, 0.18, 0.26), 0.74);
}

function synthPixelHandoff() {
    const buf = makeStereo(0.46);
    const svfL = makeSvf();
    const svfR = makeSvf();
    const steps = [
        { t0: 0.0, freq: 523.25, pan: -0.35 }, // C5
        { t0: 0.068, freq: 659.25, pan: 0.0 }, // E5
        { t0: 0.136, freq: 783.99, pan: 0.35 }, // G5
    ];
    for (let i = 0; i < buf.length; i++) {
        const t = i / SAMPLE_RATE;
        let accL = 0;
        let accR = 0;
        for (const st of steps) {
            const dt = t - st.t0;
            if (dt < 0) continue;
            const env = Math.min(1, dt / 0.004) * Math.exp(-dt * 15);
            const val = softPulse(TWO_PI * st.freq * dt, 0.28) * env;
            const gL = Math.cos(((st.pan + 1) * Math.PI) / 4);
            const gR = Math.sin(((st.pan + 1) * Math.PI) / 4);
            accL += val * gL;
            accR += val * gR;
        }
        buf.L[i] = svfL(accL, 3800, 0.8).low;
        buf.R[i] = svfR(accR, 3800, 0.8).low;
    }
    return normalizeStereo(applyStudioReverb(buf, 0.22, 0.3), 0.76);
}

// =========================================================================
// 5. RISING SOUND EFFECTS (Future Concept Reveals — clean airy harmonic swells)
// =========================================================================
function synthRiser({
    duration = 2.1,
    fStart = 174.61,
    fEnd = 523.25,
    seed = 505,
}) {
    const buf = makeStereo(duration);
    const rng = makeRng(seed);
    const svfL = makeSvf();
    const svfR = makeSvf();
    let ph1 = 0;
    let ph2 = 0;

    for (let i = 0; i < buf.length; i++) {
        const u = i / buf.length;
        // Smooth exponential rise cresting at 0.86 then clean decay tail
        const env =
            u < 0.86
                ? Math.pow(u / 0.86, 2.2)
                : Math.pow(Math.max(0, (1 - u) / 0.14), 1.6);
        const f = fStart + (fEnd - fStart) * Math.pow(u, 1.8);
        ph1 += (TWO_PI * f) / SAMPLE_RATE;
        ph2 += (TWO_PI * f * 1.498) / SAMPLE_RATE; // open fifth harmonic

        const airCut = 320 + 3800 * Math.pow(u, 2.0);
        const airL = svfL(rng() * 2 - 1, airCut, 1.8).band * 0.48;
        const airR = svfR(rng() * 2 - 1, airCut * 1.05, 1.8).band * 0.48;

        const toneL = (Math.sin(ph1) * 0.34 + Math.sin(ph2) * 0.18) * env;
        const toneR =
            (Math.sin(ph1 + 0.12) * 0.34 + Math.sin(ph2 - 0.08) * 0.18) * env;

        buf.L[i] = airL * env + toneL;
        buf.R[i] = airR * env + toneR;
    }

    return normalizeStereo(applyStudioReverb(buf, 0.3, 0.46), 0.78);
}

// =========================================================================
// 6. MEMORABLE FINAL BIZMIND LOGO SIGNATURE SOUND
// Warm sub-bloom + 5-node pixel shimmer ripple + luminous open Fmaj9 chime
// =========================================================================
function synthBizmindLogoSignature() {
    const buf = makeStereo(3.2);
    const svfL = makeSvf();
    const svfR = makeSvf();

    // 5 subtle ascending pixel shimmer specks matching the 5 intelligence nodes inside the BIZMIND monogram
    const nodes = [
        { t0: 0.0, freq: 698.46, pan: -0.45 }, // F5
        { t0: 0.055, freq: 880.0, pan: -0.22 }, // A5
        { t0: 0.11, freq: 1046.5, pan: 0.0 }, // C6
        { t0: 0.165, freq: 1318.51, pan: 0.22 }, // E6
        { t0: 0.22, freq: 1567.98, pan: 0.45 }, // G6
    ];

    // Warm resolving studio chord (Fmaj9: F3, C4, G4, A4, C5)
    const chord = [
        { freq: 174.61, amp: 0.28, detune: 1.001 },
        { freq: 261.63, amp: 0.24, detune: 0.999 },
        { freq: 392.0, amp: 0.22, detune: 1.0015 },
        { freq: 440.0, amp: 0.2, detune: 0.9985 },
        { freq: 523.25, amp: 0.18, detune: 1.002 },
    ];

    let subPh = 0;
    for (let i = 0; i < buf.length; i++) {
        const t = i / SAMPLE_RATE;

        // 1. Clean warm grounding sub bloom
        const subFreq = 87.31 + 28 * Math.exp(-t * 14);
        subPh += (TWO_PI * subFreq) / SAMPLE_RATE;
        const subEnv = Math.min(1, t / 0.012) * Math.exp(-t * 1.45);
        const sub = Math.sin(subPh) * subEnv * 0.42;

        // 2. 5-node pixel shimmer ripple
        let pixL = 0;
        let pixR = 0;
        for (const nd of nodes) {
            const dt = t - nd.t0;
            if (dt < 0) continue;
            const env = Math.min(1, dt / 0.004) * Math.exp(-dt * 11);
            const w = softPulse(TWO_PI * nd.freq * dt, 0.25) * env * 0.18;
            const gL = Math.cos(((nd.pan + 1) * Math.PI) / 4);
            const gR = Math.sin(((nd.pan + 1) * Math.PI) / 4);
            pixL += w * gL;
            pixR += w * gR;
        }
        const fPixL = svfL(pixL, 4800, 0.85).low;
        const fPixR = svfR(pixR, 4800, 0.85).low;

        // 3. Resonant acoustic-digital warm resolving bloom (enters right at 0.14s)
        let chL = 0;
        let chR = 0;
        const ct = t - 0.14;
        if (ct >= 0) {
            const cEnv = Math.min(1, ct / 0.09) * Math.exp(-ct * 1.18);
            for (const c of chord) {
                chL +=
                    (Math.sin(TWO_PI * c.freq * ct) +
                        0.12 * Math.sin(TWO_PI * c.freq * 2 * ct)) *
                    c.amp *
                    cEnv;
                chR +=
                    (Math.sin(TWO_PI * c.freq * c.detune * ct) +
                        0.12 * Math.sin(TWO_PI * c.freq * 2 * ct)) *
                    c.amp *
                    cEnv;
            }
        }

        buf.L[i] = sub + fPixL + chL;
        buf.R[i] = sub + fPixR + chR;
    }

    return normalizeStereo(applyStudioReverb(buf, 0.34, 0.52), 0.88);
}

// =========================================================================
// Synthesize & save every individual WAV sound effect
// =========================================================================
console.log(
    '1/2 Synthesizing 15 original studio SFX assets (48 kHz Stereo PCM)...',
);

const library = {
    'impact-deep': synthImpact({
        duration: 1.55,
        fStart: 138,
        fEnd: 40,
        seed: 101,
    }),
    'impact-motto-1': synthImpact({
        duration: 1.15,
        fStart: 122,
        fEnd: 44,
        chimeHz: 349.23,
        seed: 102,
    }),
    'impact-motto-2': synthImpact({
        duration: 1.15,
        fStart: 136,
        fEnd: 48,
        chimeHz: 440.0,
        seed: 103,
    }),
    'impact-motto-3': synthImpact({
        duration: 1.45,
        fStart: 152,
        fEnd: 42,
        chimeHz: 523.25,
        chime2Hz: 783.99,
        seed: 104,
    }),
    'whoosh-transition': synthWhoosh({
        duration: 0.72,
        peakHz: 2100,
        lowHz: 220,
        panSweep: 0.35,
        seed: 201,
    }),
    'whoosh-fast': synthWhoosh({
        duration: 0.38,
        peakHz: 2600,
        lowHz: 320,
        panSweep: 0.45,
        seed: 202,
    }),
    'ui-click': synthUiClick(),
    'ui-confirm': synthUiConfirm(),
    'pixel-blip-1': synthPixelBlip(587.33, 698.46), // D5 -> F5
    'pixel-blip-2': synthPixelBlip(698.46, 880.0), // F5 -> A5
    'pixel-blip-3': synthPixelBlip(880.0, 1046.5), // A5 -> C6
    'pixel-handoff': synthPixelHandoff(),
    'riser-future': synthRiser({
        duration: 2.15,
        fStart: 174.61,
        fEnd: 523.25,
        seed: 501,
    }),
    'riser-short': synthRiser({
        duration: 0.92,
        fStart: 261.63,
        fEnd: 587.33,
        seed: 502,
    }),
    'bizmind-logo-signature': synthBizmindLogoSignature(),
};

for (const [id, buf] of Object.entries(library)) {
    const outPath = join(sfxDir, `${id}.wav`);
    writeWav16(outPath, buf);
}
console.log(
    `   Saved ${Object.keys(library).length} individual SFX WAVs to public/audio/sfx/`,
);

// =========================================================================
// Mix exact timeline stem from src/config/sfx.config.ts -> out/bizmind-showcase-sfx-track.wav
// =========================================================================
console.log(
    '2/2 Mixing standalone editable SFX master stem aligned to showcase.config.ts...',
);
const { SHOWCASE_CONFIG, computeTimeline } = await import(
    new URL('../src/config/showcase.config.ts', import.meta.url)
);
const { resolveSfxTimeline } = await import(
    new URL('../src/config/sfx.config.ts', import.meta.url)
);

const { scenes, totalSeconds, totalFrames } = computeTimeline();
const cues = resolveSfxTimeline(
    scenes,
    SHOWCASE_CONFIG.fps,
    SHOWCASE_CONFIG.playbackSpeed,
);
const master = makeStereo(totalSeconds);

for (const cue of cues) {
    const clip = library[cue.sfx];
    if (!clip) continue;
    const startSample = Math.round(cue.absoluteSec * SAMPLE_RATE);
    const pan = cue.pan ?? 0;
    const gL = Math.cos(((pan + 1) * Math.PI) / 4) * cue.volume;
    const gR = Math.sin(((pan + 1) * Math.PI) / 4) * cue.volume;

    for (let i = 0; i < clip.length; i++) {
        const dst = startSample + i;
        if (dst < 0 || dst >= master.length) continue;
        master.L[dst] += clip.L[i] * gL;
        master.R[dst] += clip.R[i] * gR;
    }
}

// Gentle master bus soft-limiter leaving ~-3.5 dBTP headroom for layering any background music later
for (let i = 0; i < master.length; i++) {
    master.L[i] = Math.tanh(master.L[i] * 1.48) * 0.76;
    master.R[i] = Math.tanh(master.R[i] * 1.48) * 0.76;
}

const stemPath = join(outDir, 'bizmind-showcase-sfx-track.wav');
writeWav16(stemPath, master);
console.log(
    `   Mixed ${cues.length} SFX cues into ${stemPath} (${totalSeconds.toFixed(2)}s / ${totalFrames} frames @ 48 kHz Stereo PCM)`,
);

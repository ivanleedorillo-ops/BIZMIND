/**
 * Generates BIZMIND's original seamless-looping instrumental office background theme:
 * "Daylight at Headquarters" — 86 BPM, 4/4, F Major, 48 bars (~2:14),
 * warm Rhodes electric piano, mellow upright bass, soft brushed jazz percussion,
 * gentle analog pad, and restrained melodic felt-chime motif.
 *
 * Usage: node scripts/generate-bizmind-music.mjs
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public/audio');
mkdirSync(outDir, { recursive: true });

const sampleRate = 44100;
const bpm = 86;
const beatSec = 60 / bpm;
const barSec = beatSec * 4;
const totalBars = 48; // 133.95 seconds (~2 min 14 sec)
const totalSec = totalBars * barSec;
const totalSamples = Math.round(totalSec * sampleRate);

const left = new Float32Array(totalSamples);
const right = new Float32Array(totalSamples);

const midiToHz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Circular buffer write so decay/reverb tails wrap seamlessly from bar 48 into bar 1
function addStereo(sampleIndex, lVal, rVal) {
    const idx = ((sampleIndex % totalSamples) + totalSamples) % totalSamples;
    left[idx] += lVal;
    right[idx] += rVal;
}

function addRhodesNote(startBeat, durBeats, midi, velocity, pan = 0) {
    const hz = midiToHz(midi);
    const startSample = Math.round(startBeat * beatSec * sampleRate);
    const durSec = durBeats * beatSec + 0.9; // natural release tail
    const len = Math.round(durSec * sampleRate);
    const panL = Math.cos(((pan + 1) * Math.PI) / 4);
    const panR = Math.sin(((pan + 1) * Math.PI) / 4);
    const noteHold = durBeats * beatSec;

    for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const attack = Math.min(1, t / 0.012);
        const decay =
            t < noteHold
                ? Math.exp(-t * 1.15)
                : Math.exp(-noteHold * 1.15) * Math.exp(-(t - noteHold) * 4.2);
        const env = attack * decay * velocity;
        if (env < 0.0002) continue;

        const trem = 1 - 0.06 * Math.sin(2 * Math.PI * 3.8 * t);
        const fund = Math.sin(2 * Math.PI * hz * t);
        const harm2 =
            0.24 * Math.sin(2 * Math.PI * hz * 2 * t) * Math.exp(-t * 2.8);
        const tine =
            0.09 * Math.sin(2 * Math.PI * hz * 3.002 * t) * Math.exp(-t * 8.5);
        const sample = (fund + harm2 + tine) * env * trem;
        addStereo(startSample + i, sample * panL, sample * panR);
    }
}

function addBassNote(startBeat, durBeats, midi, velocity) {
    const hz = midiToHz(midi);
    const startSample = Math.round(startBeat * beatSec * sampleRate);
    const noteHold = durBeats * beatSec;
    const len = Math.round((noteHold + 0.35) * sampleRate);

    for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const attack = Math.min(1, t / 0.018);
        const decay =
            t < noteHold
                ? Math.exp(-t * 1.45)
                : Math.exp(-noteHold * 1.45) * Math.exp(-(t - noteHold) * 9.0);
        const env = attack * decay * velocity;
        if (env < 0.0002) continue;

        const body = Math.sin(2 * Math.PI * hz * t);
        const wood =
            0.22 * Math.sin(2 * Math.PI * hz * 2 * t) * Math.exp(-t * 5.2);
        const sample = (body + wood) * env;
        addStereo(startSample + i, sample * 0.72, sample * 0.72);
    }
}

function addMelodyNote(startBeat, durBeats, midi, velocity, pan = 0.12) {
    const hz = midiToHz(midi);
    const startSample = Math.round(startBeat * beatSec * sampleRate);
    const noteHold = durBeats * beatSec;
    const len = Math.round((noteHold + 1.1) * sampleRate);
    const panL = Math.cos(((pan + 1) * Math.PI) / 4);
    const panR = Math.sin(((pan + 1) * Math.PI) / 4);

    for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const attack = Math.min(1, t / 0.008);
        const decay =
            t < noteHold
                ? Math.exp(-t * 1.6)
                : Math.exp(-noteHold * 1.6) * Math.exp(-(t - noteHold) * 3.8);
        const env = attack * decay * velocity;
        if (env < 0.0002) continue;

        // Warm felt-piano + gentle pixel-chime overtone
        const s1 = Math.sin(2 * Math.PI * hz * t);
        const s2 =
            0.16 * Math.sin(2 * Math.PI * hz * 2 * t) * Math.exp(-t * 4.5);
        const s3 =
            0.045 * Math.sin(2 * Math.PI * hz * 4 * t) * Math.exp(-t * 11.0);
        const sample = (s1 + s2 + s3) * env;
        addStereo(startSample + i, sample * panL, sample * panR);
    }
}

function addPadChord(startBeat, durBeats, notes, velocity) {
    const startSample = Math.round(startBeat * beatSec * sampleRate);
    const hold = durBeats * beatSec;
    const len = Math.round((hold + 0.8) * sampleRate);
    const freqs = notes.map(midiToHz);

    for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const fadeIn = Math.min(1, t / 0.65);
        const fadeOut = t < hold ? 1 : Math.exp(-(t - hold) * 3.2);
        const env = fadeIn * fadeOut * velocity;
        if (env < 0.0001) continue;

        let lSum = 0;
        let rSum = 0;
        for (let n = 0; n < freqs.length; n++) {
            const f = freqs[n];
            const detune = 1 + (n % 2 ? 0.0014 : -0.0014);
            lSum += Math.sin(2 * Math.PI * f * t);
            rSum += Math.sin(2 * Math.PI * f * detune * t);
        }
        addStereo(
            startSample + i,
            (lSum / freqs.length) * env,
            (rSum / freqs.length) * env,
        );
    }
}

// Deterministic PRNG for warm brushed percussion
let seed = 20261215;
const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296 - 0.5;
};

function addSoftKick(startBeat, velocity) {
    const startSample = Math.round(startBeat * beatSec * sampleRate);
    const len = Math.round(0.22 * sampleRate);
    let phase = 0;
    for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const freq = 48 + 72 * Math.exp(-t * 28);
        phase += (2 * Math.PI * freq) / sampleRate;
        const env = Math.min(1, t / 0.004) * Math.exp(-t * 16) * velocity;
        const s = Math.sin(phase) * env;
        addStereo(startSample + i, s * 0.72, s * 0.72);
    }
}

function addBrushHat(startBeat, velocity, open = false) {
    const startSample = Math.round(startBeat * beatSec * sampleRate);
    const len = Math.round((open ? 0.18 : 0.065) * sampleRate);
    let prev = 0;
    let lp = 0;
    for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const raw = rand();
        // High-pass then soft low-pass for silky brush shimmer
        const hp = raw - prev * 0.75;
        prev = raw;
        lp = lp * 0.35 + hp * 0.65;
        const env =
            Math.min(1, t / 0.005) * Math.exp(-t * (open ? 16 : 48)) * velocity;
        const s = lp * env;
        addStereo(startSample + i, s * 0.62, s * 0.78);
    }
}

function addBrushSnare(startBeat, velocity) {
    const startSample = Math.round(startBeat * beatSec * sampleRate);
    const len = Math.round(0.14 * sampleRate);
    let lp = 0;
    for (let i = 0; i < len; i++) {
        const t = i / sampleRate;
        const n = rand();
        lp = lp * 0.65 + n * 0.35;
        const tone = Math.sin(2 * Math.PI * 195 * t) * Math.exp(-t * 32) * 0.3;
        const brush = lp * Math.exp(-t * 22) * 0.7;
        const s = (tone + brush) * Math.min(1, t / 0.006) * velocity;
        addStereo(startSample + i, s * 0.78, s * 0.65);
    }
}

// Cozy office jazz chord progressions (F Major)
// Section A (bars 0-15): Warm Daylight Theme — Fmaj9 | Dm9 | Gm9 | C13
// Section B (bars 16-31): Focused Flow — Fmaj9 | Am7 | Bbmaj7 | C9sus4 (x2) -> Dm9 | G13 | Gm9 | C13
// Section C (bars 32-39): Relaxed Bridge — Bbmaj7 | Am7 | Gm9 | Fmaj9 | Bbmaj7 | Am7 | Gm9 | C13
// Section A' (bars 40-47): Gentle Return to Bar 1 — Fmaj9 | Dm9 | Gm9 | C13 (x2)
const chords = {
    Fmaj9: { bass: 41, notes: [53, 57, 60, 64, 67] },
    Dm9: { bass: 38, notes: [53, 57, 60, 64, 69] },
    Gm9: { bass: 43, notes: [53, 58, 62, 65, 69] },
    C13: { bass: 36, notes: [52, 58, 62, 64, 69] },
    Am7: { bass: 45, notes: [55, 60, 64, 67] },
    Bbmaj7: { bass: 46, notes: [53, 58, 62, 65, 69] },
    C9sus4: { bass: 36, notes: [53, 58, 62, 65, 67] },
    G13: { bass: 43, notes: [53, 59, 64, 67] },
};

const progression = [
    // Bars 0-7: Intro + Theme A1
    'Fmaj9',
    'Dm9',
    'Gm9',
    'C13',
    'Fmaj9',
    'Dm9',
    'Gm9',
    'C13',
    // Bars 8-15: Theme A2
    'Fmaj9',
    'Dm9',
    'Gm9',
    'C13',
    'Fmaj9',
    'Am7',
    'Gm9',
    'C13',
    // Bars 16-23: Section B1
    'Fmaj9',
    'Am7',
    'Bbmaj7',
    'C9sus4',
    'Dm9',
    'G13',
    'Gm9',
    'C13',
    // Bars 24-31: Section B2
    'Fmaj9',
    'Am7',
    'Bbmaj7',
    'C9sus4',
    'Dm9',
    'Am7',
    'Gm9',
    'C13',
    // Bars 32-39: Warm Bridge C
    'Bbmaj7',
    'Am7',
    'Gm9',
    'Fmaj9',
    'Bbmaj7',
    'Am7',
    'Gm9',
    'C13',
    // Bars 40-47: Return A' (seamless loop back to Bar 0 Fmaj9)
    'Fmaj9',
    'Dm9',
    'Gm9',
    'C13',
    'Fmaj9',
    'Dm9',
    'Gm9',
    'C13',
];

// Render chords, bass, pads, and brushed percussion
for (let bar = 0; bar < totalBars; bar++) {
    const chord = chords[progression[bar]];
    const b0 = bar * 4;
    const isIntro = bar < 4;
    const isBridge = bar >= 32 && bar < 40;
    const isSectionB = bar >= 16 && bar < 32;

    // Rhodes electric piano gentle syncopated comping (arpeggiated slightly for warmth)
    const compPattern = isBridge
        ? [
              [0, 2.5, 0.105],
              [2.5, 1.5, 0.085],
          ]
        : [
              [0, 1.75, 0.115],
              [1.5, 1.25, 0.075],
              [2.5, 1.5, 0.095],
          ];
    for (const [offset, dur, vel] of compPattern) {
        chord.notes.forEach((midi, idx) => {
            const strum = idx * 0.025;
            const pan =
                -0.22 + (idx / Math.max(1, chord.notes.length - 1)) * 0.44;
            addRhodesNote(
                b0 + offset + strum,
                dur,
                midi,
                vel * (idx === 0 ? 0.9 : 1),
                pan,
            );
        });
    }

    // Upright bassline (enters cleanly on bar 4, relaxed roots & fifths)
    if (!isIntro) {
        addBassNote(b0, 1.8, chord.bass, 0.18);
        addBassNote(b0 + 2.0, 0.9, chord.bass + 7, 0.125);
        addBassNote(b0 + 3.0, 0.85, chord.bass + (bar % 2 === 0 ? 5 : 2), 0.13);
    } else {
        addBassNote(b0, 3.6, chord.bass, 0.12);
    }

    // Soft warm analog pad in Section B and Bridge
    if (isSectionB || isBridge) {
        addPadChord(
            b0,
            3.85,
            chord.notes.slice(0, 4),
            isBridge ? 0.048 : 0.036,
        );
    }

    // Gentle brushed jazz drums (enters at bar 4, softer in bridge)
    if (!isIntro) {
        const dScale = isBridge ? 0.65 : 1.0;
        addSoftKick(b0 + 0.0, 0.17 * dScale);
        addSoftKick(b0 + 2.5, 0.11 * dScale);
        addBrushSnare(b0 + 1.0, 0.085 * dScale);
        addBrushSnare(b0 + 3.0, 0.09 * dScale);
        // Subtle swung brushed eighth notes
        for (let step = 0; step < 8; step++) {
            const swing = step % 2 === 1 ? 0.08 : 0;
            const beat = b0 + step * 0.5 + swing;
            addBrushHat(
                beat,
                (step % 2 === 0 ? 0.055 : 0.035) * dScale,
                step === 7 && bar % 4 === 3,
            );
        }
    }
}

// Original lyrical melodic motifs (F Major pentatonic + jazz 9ths, leaving breathing space)
const motifA = [
    [0.5, 1.0, 72],
    [1.5, 0.5, 74],
    [2.0, 1.5, 76],
    [3.5, 0.5, 74],
    [4.0, 1.5, 72],
    [6.0, 1.5, 69],
    [8.5, 0.75, 67],
    [9.5, 0.75, 69],
    [10.5, 1.0, 72],
    [11.5, 0.5, 74],
    [12.0, 2.0, 72],
    [14.5, 1.0, 69],
];
const motifB = [
    [0.0, 1.0, 77],
    [1.0, 0.5, 76],
    [1.5, 1.0, 74],
    [2.5, 1.5, 72],
    [4.5, 0.75, 74],
    [5.5, 0.75, 76],
    [6.5, 1.25, 79],
    [8.0, 1.25, 77],
    [9.5, 0.75, 74],
    [10.5, 1.25, 72],
    [12.0, 2.0, 74],
    [14.5, 1.0, 72],
];
const motifBridge = [
    [0.5, 1.5, 74],
    [2.5, 1.0, 77],
    [4.0, 1.5, 76],
    [6.0, 1.5, 72],
    [8.5, 1.0, 74],
    [9.5, 0.5, 76],
    [10.0, 1.5, 77],
    [12.0, 2.0, 76],
    [14.5, 1.0, 72],
];

const playMotif = (startBar, notes, vel) => {
    const base = startBar * 4;
    for (const [offset, dur, midi] of notes) {
        addMelodyNote(base + offset, dur, midi, vel, 0.14);
    }
};

// Space melodies naturally across the 48 bars so the office feels calm and uncrowded
playMotif(4, motifA, 0.085);
playMotif(12, motifA.slice(0, 6), 0.075);
playMotif(16, motifB, 0.09);
playMotif(24, motifB, 0.082);
playMotif(32, motifBridge, 0.088);
playMotif(40, motifA, 0.082);

// Gentle circular stereo room ambience (delay taps wrapped cleanly across loop boundary)
const wetL = new Float32Array(totalSamples);
const wetR = new Float32Array(totalSamples);
const tap1 = Math.round(0.068 * sampleRate);
const tap2 = Math.round(0.139 * sampleRate);
const tap3 = Math.round(0.223 * sampleRate);
for (let i = 0; i < totalSamples; i++) {
    const i1 = (i - tap1 + totalSamples) % totalSamples;
    const i2 = (i - tap2 + totalSamples) % totalSamples;
    const i3 = (i - tap3 + totalSamples) % totalSamples;
    wetL[i] = left[i] + right[i1] * 0.16 + left[i2] * 0.1 + right[i3] * 0.06;
    wetR[i] = right[i] + left[i1] * 0.16 + right[i2] * 0.1 + left[i3] * 0.06;
}

// Gentle warm low-pass smoothing & soft peak limiting
let peak = 0;
let lpL = 0;
let lpR = 0;
for (let i = 0; i < totalSamples; i++) {
    lpL = lpL * 0.24 + wetL[i] * 0.76;
    lpR = lpR * 0.24 + wetR[i] * 0.76;
    wetL[i] = Math.tanh(lpL * 1.15);
    wetR[i] = Math.tanh(lpR * 1.15);
    const m = Math.max(Math.abs(wetL[i]), Math.abs(wetR[i]));
    if (m > peak) peak = m;
}
const gain = peak > 0 ? 0.72 / peak : 1;

// Write temporary 16-bit PCM WAV then encode cleanly to OGG + MP3 via ffmpeg
const wavPath = join(outDir, '_tmp-theme.wav');
const dataBytes = totalSamples * 4;
const wav = Buffer.alloc(44 + dataBytes);
wav.write('RIFF', 0);
wav.writeUInt32LE(36 + dataBytes, 4);
wav.write('WAVE', 8);
wav.write('fmt ', 12);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20); // PCM
wav.writeUInt16LE(2, 22); // stereo
wav.writeUInt32LE(sampleRate, 24);
wav.writeUInt32LE(sampleRate * 4, 28);
wav.writeUInt16LE(4, 32);
wav.writeUInt16LE(16, 34);
wav.write('data', 36);
wav.writeUInt32LE(dataBytes, 40);

for (let i = 0; i < totalSamples; i++) {
    const l = Math.max(
        -32767,
        Math.min(32767, Math.round(wetL[i] * gain * 32767)),
    );
    const r = Math.max(
        -32767,
        Math.min(32767, Math.round(wetR[i] * gain * 32767)),
    );
    wav.writeInt16LE(l, 44 + i * 4);
    wav.writeInt16LE(r, 44 + i * 4 + 2);
}
writeFileSync(wavPath, wav);

const oggPath = join(outDir, 'bizmind-office-theme.ogg');
const mp3Path = join(outDir, 'bizmind-office-theme.mp3');

for (const [out, args] of [
    [oggPath, ['-y', '-i', wavPath, '-c:a', 'libvorbis', '-q:a', '4', oggPath]],
    [
        mp3Path,
        ['-y', '-i', wavPath, '-c:a', 'libmp3lame', '-b:a', '128k', mp3Path],
    ],
]) {
    const res = spawnSync('ffmpeg', args, {
        encoding: 'utf8',
        windowsHide: true,
    });
    if (res.status !== 0) {
        throw new Error(`ffmpeg failed for ${String(out)}: ${res.stderr}`);
    }
}
rmSync(wavPath, { force: true });
console.log(
    JSON.stringify(
        {
            title: 'Daylight at Headquarters (BIZMIND Original Theme)',
            bpm,
            bars: totalBars,
            durationSeconds: Number(totalSec.toFixed(2)),
            ogg: oggPath,
            mp3: mp3Path,
        },
        null,
        2,
    ),
);

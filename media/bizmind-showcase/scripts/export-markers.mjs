/**
 * Generates MUSIC_SYNC_MARKERS.md and music-sync-markers.json directly from
 * src/config/showcase.config.ts so music sync cues always match any re-timed config.
 */
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const showcaseRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// Extract fps, playbackSpeed, and scenes array deterministically via Node's TS stripping or simple dynamic import
const mod = await import(
    new URL('../src/config/showcase.config.ts', import.meta.url)
);
const { SHOWCASE_CONFIG, computeTimeline } = mod;
const { scenes, totalFrames, totalSeconds } = computeTimeline();

const fmtTime = (sec) => {
    const mins = Math.floor(sec / 60);
    const rem = (sec % 60).toFixed(2).padStart(5, '0');
    return `${String(mins).padStart(2, '0')}:${rem}`;
};

const markers = [];
for (const entry of scenes) {
    markers.push({
        timeSec: Number(entry.startSec.toFixed(3)),
        timecode: fmtTime(entry.startSec),
        frame: entry.startFrame,
        scene: `${entry.scene.code} — ${entry.scene.title}`,
        cueType: 'scene-start',
        energy: entry.scene.energy,
        label: `Scene ${entry.scene.code} Start (${entry.scene.title})`,
    });
    for (const cue of entry.scene.accentCues) {
        const absSec =
            entry.startSec + cue.offsetSec / SHOWCASE_CONFIG.playbackSpeed;
        const absFrame = Math.round(absSec * SHOWCASE_CONFIG.fps);
        markers.push({
            timeSec: Number(absSec.toFixed(3)),
            timecode: fmtTime(absSec),
            frame: absFrame,
            scene: `${entry.scene.code} — ${entry.scene.title}`,
            cueType: cue.cueType,
            energy: entry.scene.energy,
            label: cue.label,
        });
    }
}

const jsonPayload = {
    fps: SHOWCASE_CONFIG.fps,
    playbackSpeed: SHOWCASE_CONFIG.playbackSpeed,
    totalFrames,
    totalSeconds: Number(totalSeconds.toFixed(3)),
    recommendedGenres: [
        'Cinematic orchestral',
        'Modern electronic / tech minimalism',
        'Motivational instrumental',
        'Ambient / atmospheric',
        'Phonk / high-energy percussion (drop at 00:01.55 or 00:15.55)',
        'Synthwave / lo-fi / hip-hop instrumentals',
    ],
    scenes: scenes.map((s) => ({
        code: s.scene.code,
        id: s.scene.id,
        title: s.scene.title,
        energy: s.scene.energy,
        startSec: Number(s.startSec.toFixed(3)),
        endSec: Number(s.endSec.toFixed(3)),
        durationSec: s.scene.durationSec,
        startFrame: s.startFrame,
        durationFrames: s.durationFrames,
    })),
    markers,
};

writeFileSync(
    join(showcaseRoot, 'music-sync-markers.json'),
    JSON.stringify(jsonPayload, null, 2) + '\n',
);

const lines = [
    '# BIZMIND Showcase — Music Synchronization Marker Guide',
    '',
    `Generated directly from \`src/config/showcase.config.ts\` (**${SHOWCASE_CONFIG.fps} FPS**, playback speed **${SHOWCASE_CONFIG.playbackSpeed}x**, total duration **${fmtTime(totalSeconds)}** / **${totalFrames} frames**).`,
    '',
    'Both rendered MP4 files contain **no embedded audio track** so you can pair them freely with orchestral, electronic, motivational, ambient, phonk, synthwave, lo-fi, or hip-hop instrumentals in DaVinci Resolve, Premiere Pro, CapCut, or Final Cut Pro.',
    '',
    '## Scene Timing Overview',
    '',
    '| Scene | Title | Start | End | Duration | Start Frame | Energy / Pacing |',
    '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
    ...scenes.map(
        (s) =>
            `| ${s.scene.code} | ${s.scene.title} | \`${fmtTime(s.startSec)}\` | \`${fmtTime(s.endSec)}\` | ${s.scene.durationSec.toFixed(1)}s | ${s.startFrame} | \`${s.scene.energy}\` |`,
    ),
    '',
    '## Visual Accent & Beat-Drop Cues',
    '',
    '| Timecode | Frame | Type | Scene | Visual Emphasis Cue |',
    '| :--- | :--- | :--- | :--- | :--- |',
    ...markers.map(
        (m) =>
            `| \`${m.timecode}\` | ${m.frame} | \`${m.cueType}\` | ${m.scene} | ${m.label} |`,
    ),
    '',
    '## Suggested Sync Points for Any Track',
    '',
    '- **First Beat / Hook Drop:** `00:01.55` (Frame 93) — Typography snaps into rapid 4-beat visual burst.',
    '- **Verse / Build Entry:** `00:03.80` (Frame 228) — Hard contrast cut to warm paper `IMAGINE.`',
    '- **Main Chorus / Drop:** `00:15.50` (Frame 930) — `BUILD.` cascades real BIZMIND screens into view.',
    '- **Hero Showcase Glide:** `00:22.25` (Frame 1335) — `MEET BIZMIND` live Pixel AI Headquarters sweep.',
    '- **Vision Swell:** `00:45.65` (Frame 2739) — `WHAT COULD BIZMIND BECOME?` future concept chapters.',
    '- **Bridge / Quiet Down:** `00:59.35` (Frame 3561) — `STILL BUILDING.` reflective slowdown.',
    '- **Final Impact Trio:** `01:05.30` → `01:06.40` → `01:07.50` — `IMAGINE.` · `PLAN.` · `BUILD.` solo punches into the final 2.5s brand hold.',
    '',
    '> To re-time scenes to a specific BPM or track structure, edit `SHOWCASE_CONFIG.scenes` or `playbackSpeed` in `src/config/showcase.config.ts` and run `npm.cmd run markers` followed by `npm.cmd run render:all`.',
    '',
];

writeFileSync(join(showcaseRoot, 'MUSIC_SYNC_MARKERS.md'), lines.join('\n'));
console.log(
    `Exported MUSIC_SYNC_MARKERS.md & music-sync-markers.json (${totalFrames} frames, ${totalSeconds.toFixed(2)}s).`,
);

# BIZMIND Cinematic Motion Graphics Showcase

**IMAGINE. PLAN. BUILD.**

A 100% code-driven, frame-deterministic Remotion + React + TypeScript motion graphics project showcasing **BIZMIND — AI-Powered Business Strategist with an Interactive Pixel AI Headquarters**.

This directory (`media/bizmind-showcase/`) is completely isolated from the core Laravel/React application and modifies zero application files, database schemas, or business data.

---

## Project Structure

```text
media/bizmind-showcase/
├── src/
│   ├── config/showcase.config.ts   # Central editable timings, speed, palette, typography, copy & cues
│   ├── config/sfx.config.ts        # Editable SFX cue sheet (relative offsets, gain & stereo pan)
│   ├── data/captured-metrics.json  # Deterministic HarvestMart Demo metrics extracted from Laravel
│   ├── components/                 # BrandMark, PixelAgent, ShowcaseAudio, DataViz, Typography, BrowserFrame
│   ├── scenes/                     # Modular Scene01Hook.tsx .. Scene10Ending.tsx (16:9 & 9:16 responsive)
│   ├── BizmindShowcase.tsx         # TransitionSeries + ShowcaseAudio assembling all 10 scenes
│   ├── Root.tsx                    # Landscape (1920x1080) & Vertical (1080x1920) registrations
│   └── index.ts                    # Remotion entry point & local font imports
├── scripts/
│   ├── capture-demo-seed.php       # Isolated temporary SQLite synthetic demo seeder
│   ├── capture-demo-assets.mjs     # Headless Chrome authentic UI + Pixel Office capture
│   ├── generate-sfx.mjs            # Original studio SFX synthesizer + standalone 48 kHz stem mixer
│   ├── export-markers.mjs          # Generates MUSIC_SYNC_MARKERS.md & music-sync-markers.json
│   ├── render-qa-stills.mjs        # Renders 26 QA keyframes across 16:9 and 9:16
│   └── render-video.mjs            # Renders H.264 + AAC 60 FPS MP4 videos (Landscape, Vertical, Master)
├── public/assets/                  # Brand SVGs & captured demonstration screens
├── public/audio/sfx/               # 15 original 48 kHz Stereo PCM SFX WAV clips
├── out/                            # Rendered MP4 exports (with SFX) & standalone SFX WAV stem
├── MUSIC_SYNC_MARKERS.md           # Human-readable music synchronization guide
├── music-sync-markers.json         # Machine-readable beat & visual accent markers
└── ASSETS_USED.md                  # Full manifest of reused assets & provenance
```

---

## Quick Start (Windows PowerShell)

Ensure the repository's portable Node 24 is in `PATH`:

```powershell
$env:PATH = "$PWD\.tooling\node-v24.24.0-win-x64;$PWD\.tooling\php-8.3.37;$env:PATH"
Set-Location media\bizmind-showcase
npm.cmd install
```

### 1. Live Interactive Preview (Remotion Studio)

```powershell
npm.cmd run studio
```

Open the local studio URL to scrub every frame, switch between `BizmindShowcaseLandscape` (`1920×1080`) and `BizmindShowcaseVertical` (`1080×1920`), and tweak scene timings live.

### 2. Re-Capture Authentic BIZMIND Demo Screenshots (Optional)

Creates a temporary isolated SQLite database, seeds `HarvestMart Demo` from `tests/Fixtures/HarvestMart_12_Month_Strategic_Business_Test.csv`, runs a mock 5-agent workflow (zero external AI calls), captures fresh PNGs, and deletes the temporary database automatically:

```powershell
npm.cmd run capture
```

### 3. Edit Scene Timings & Regenerate Music Sync Markers

Open `src/config/showcase.config.ts` and adjust any scene's `durationSec`, `transitionAfterSec`, `playbackSpeed`, `palette`, or `copy`. Then regenerate the sync guide:

```powershell
npm.cmd run markers
```

### 4. Regenerate Editable SFX Library & Standalone Audio Stem

Synthesizes all 15 original SFX WAV clips (`public/audio/sfx/*.wav`) and mixes the standalone editable 48 kHz Stereo PCM audio stem (`out/bizmind-showcase-sfx-track.wav`) synchronized to `src/config/showcase.config.ts` and `src/config/sfx.config.ts`:

```powershell
npm.cmd run sfx
```

### 5. Render MP4 Videos (60 FPS, H.264 + 48 kHz AAC SFX Track)

```powershell
# Primary 16:9 Landscape (1920x1080 @ 60fps, CRF 17, embedded SFX track — no music/narration)
npm.cmd run render:landscape

# Recomposed 9:16 Vertical for Reels / TikTok / Shorts (1080x1920 @ 60fps, CRF 17, embedded SFX track)
npm.cmd run render:vertical

# High-bitrate 16:9 Editing Master (1920x1080 @ 60fps, CRF 12, embedded SFX track)
npm.cmd run render:master

# Render all three exports in one run
npm.cmd run render:all
```

### 6. Typecheck & Keyframe Visual QA

```powershell
npm.cmd run typecheck
npm.cmd run qa:stills
```

---

## Sound Effects & Adding Background Music

- Both rendered MP4 files include **subtle, balanced original sound effects only** (cinematic typography impacts, smooth air whooshes, tactile digital UI clicks, warm pixel-inspired workforce chimes, future concept risers, escalating `IMAGINE. PLAN. BUILD.` hits, and a bespoke `BIZMIND` logo reveal signature) peaked cleanly around **`-5.6 dBTP`** with **zero background music and zero voice-over**.
- The full SFX mix is also preserved as a **separate editable 48 kHz Stereo PCM stem** at `out/bizmind-showcase-sfx-track.wav`, alongside all 15 individual clips in `public/audio/sfx/` and editable cue timings in `src/config/sfx.config.ts`.
- Drop any orchestral, electronic, motivational, ambient, phonk, synthwave, lo-fi, or hip-hop instrumental track underneath in DaVinci Resolve, Premiere Pro, CapCut, or Final Cut Pro using [MUSIC_SYNC_MARKERS.md](MUSIC_SYNC_MARKERS.md).

---

## Licensing & Third-Party Notice

- **First-party showcase source code, scripts, and synthesized SFX** in this directory are original BIZMIND works licensed under the **Apache License, Version 2.0** (see [../../LICENSE](../../LICENSE)).
- **Remotion (`remotion` and `@remotion/*`)** is **not** licensed under Apache 2.0. It is governed by the **Remotion License** (source-available, non-OSI — see [remotion.dev/license](https://www.remotion.dev/license)), which is free for individuals, non-profits, and for-profit organizations with **3 or fewer employees**, and requires a paid **Remotion Company License** for larger for-profit organizations installing or running Remotion to render videos.
- **Bundled fonts** (`Instrument Sans`, `JetBrains Mono`) are licensed under **SIL Open Font License 1.1 (`OFL-1.1`)**.
- The core BIZMIND web application has **zero** dependency on Remotion or this directory. For complete details, see [../../THIRD_PARTY_LICENSES.md](../../THIRD_PARTY_LICENSES.md).

# BIZMIND Showcase — Assets & Provenance Manifest

All visuals in this motion graphics showcase are **100% code-driven** or captured directly from the actual BIZMIND application running on an isolated synthetic demonstration fixture. **Zero AI video generators, zero AI-generated character illustrations, zero stock footage, and zero private business records were used.**

## 1. Reused Code & Graphical Assets from BIZMIND

| Asset / Source Module                                                                                         | Original Location in Repository                                                                                                   | Usage in Showcase                                                                                                                                                                                                                                |
| :------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Pixel Character Engine** (`drawCharacter`, `drawPortrait`, `wardrobe`, `characterWidth`, `characterHeight`) | `resources/js/features/headquarters/office-characters.ts`                                                                         | Imported directly via `@bizmind/*` alias to render Mira (`A01`), Jon (`A02`), Lina (`A03`), Amara (`A04`), and Dev (`A05`) deterministically on HTML5 `<canvas>` at crisp nearest-neighbor integer scaling across Scenes 01, 02, 03, 05, and 07. |
| **BIZMIND Brand Mark & Wordmarks**                                                                            | `public/images/brand/bizmind-mark.svg`, `bizmind-logo-horizontal.svg`, `bizmind-logo-horizontal-dark.svg`, `bizmind-mark-512.png` | Copied to `public/assets/brand/` and reconstructed faithfully as an animated SVG component (`src/components/BrandMark.tsx`) for Scenes 04 and 10.                                                                                                |
| **BIZMIND Design Palette**                                                                                    | `resources/css/app.css`                                                                                                           | Authentic Daytime Office (`#F4F1EA`, `#FFFDF8`, `#45654E`), Nighttime Office (`#1B201D`, `#2D332E`, `#A6BB98`), Forest Brand (`#15382C`, `#42B585`, `#77D9AE`), and 5-agent department accents.                                                  |
| **Synthetic Retail Test Fixture**                                                                             | `tests/Fixtures/HarvestMart_12_Month_Strategic_Business_Test.csv`                                                                 | Seeded into a temporary isolated SQLite database (deleted immediately after capture) to generate authentic demonstration UI captures and exact deterministic financial metrics (`src/data/captured-metrics.json`).                               |

## 2. Captured Authentic BIZMIND Application Screens

Generated reproducibly via `npm.cmd run capture` (`scripts/capture-demo-assets.mjs`) against an isolated synthetic `HarvestMart Demo` workspace (`PHP 713,601.55` net revenue, `PHP 150,884.55` gross profit, `21.14%` gross margin, `365/365` confirmed days, 52-week statistical forecast, and 20-section strategic plan):

| File (`public/assets/captures/`) | Screen Captured                                                                        | Scenes Featured       |
| :------------------------------- | :------------------------------------------------------------------------------------- | :-------------------- |
| `hq-office-canvas.png`           | Pure 1920×1080 Phaser.js Isometric Pixel AI Headquarters (11 rooms, all 5 specialists) | Scenes 01, 05, 07     |
| `hq-workspace-dark.png`          | Complete Single-Page AI Headquarters Workspace (Nighttime Office Theme)                | Scene 04              |
| `hq-workspace-light.png`         | Complete Single-Page AI Headquarters Workspace (Daytime Office Theme)                  | Available for editing |
| `ui-analytics.png`               | Sales Overview (`12M` Confirmed Complete Coverage, KPIs & Charts)                      | Scene 04              |
| `ui-forecast.png`                | Confirmed Weekly Statistical Forecast & Holdout Error Bounds                           | Available for editing |
| `ui-report-cover.png`            | 20-Section Strategic Consultancy Report Cover & Executive Summary                      | Scenes 01, 04         |
| `ui-report-matrix.png`           | Strategic Report Section 07 — Product & Category Opportunity Matrix                    | Scene 06              |
| `ui-import.png`                  | Mira — Data Intelligence CSV Inspection & Quality Score                                | Scene 09              |
| `ui-overview.png`                | Business Workspace Overview                                                            | Scene 09              |

## 3. Locally Bundled Fonts (Maximum Two Families)

1. **Instrument Sans** (`@fontsource-variable/instrument-sans`) — Primary editorial & UI typeface matching BIZMIND itself.
2. **JetBrains Mono** (`@fontsource/jetbrains-mono`) — Secondary technical tabular monospace for metrics, badges, and code frames.

## 4. Original Code-Synthesized Sound Effects (SFX Only)

Synthesized deterministically via `scripts/generate-sfx.mjs` (`48 kHz`, Stereo 16-bit PCM, zero background music, zero voice-over, zero fixed BPM, peaked around `-5.6 dBTP` for clean music layering):

- **Standalone Editable Master Stem:** `out/bizmind-showcase-sfx-track.wav` (`72.70s`, 57 scene-anchored cues)
- **Editable Cue Sheet:** `src/config/sfx.config.ts` & Remotion track `src/components/ShowcaseAudio.tsx`
- **Individual SFX Library (`public/audio/sfx/`):**
    - Cinematic impacts: `impact-deep.wav`, `impact-motto-1.wav`, `impact-motto-2.wav`, `impact-motto-3.wav`
    - Smooth transitions: `whoosh-transition.wav`, `whoosh-fast.wav`
    - Subtle digital UI: `ui-click.wav`, `ui-confirm.wav`
    - Warm pixel-inspired workforce tones: `pixel-blip-1.wav`, `pixel-blip-2.wav`, `pixel-blip-3.wav`, `pixel-handoff.wav`
    - Future concept risers: `riser-future.wav`, `riser-short.wav`
    - Final brand reveal signature: `bizmind-logo-signature.wav`

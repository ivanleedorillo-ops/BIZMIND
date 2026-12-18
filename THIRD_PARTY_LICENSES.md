# Third-Party Licenses & Asset Provenance

BIZMIND's original first-party source code, documentation, brand marks, code-rendered pixel-art workforce, and original synthesized audio are licensed under the **Apache License, Version 2.0** (see [LICENSE](LICENSE) and [NOTICE](NOTICE)).

**Important:** Apache License 2.0 applies **only** to BIZMIND's original code and assets. It does **not** override, replace, or relicence any third-party packages, fonts, starter scaffolding, or external services. Recipients and contributors must comply with the separate license terms of each third-party component listed below.

---

## 1. Core Application Dependencies

All third-party dependencies of the core BIZMIND Laravel + React web application are installed via Composer (`composer.lock`) and npm (`package-lock.json`) and are **not** committed in `vendor/` or `node_modules/`.

### PHP / Composer (`composer.lock` — 154 packages)

| License                                                                       | Packages / Examples                                                                                                                                                                               | Obligation Summary                                        |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| **MIT** (120 packages)                                                        | `laravel/framework`, `laravel/fortify`, `laravel/reverb`, `laravel/chisel`, `laravel/wayfinder`, `inertiajs/inertia-laravel`, `brick/math`, `larastan/larastan`, `laravel/pint`, `fakerphp/faker` | Permissive; retain copyright and MIT license notices.     |
| **BSD-3-Clause** (29 packages)                                                | `phpunit/phpunit`, `mockery/mockery`, Symfony / PHPUnit support libraries                                                                                                                         | Permissive; retain copyright, conditions, and disclaimer. |
| **BSD-2-Clause** (2 packages)                                                 | Standard PHP utility dependencies                                                                                                                                                                 | Permissive; retain copyright and conditions.              |
| **Apache-2.0** (1 package)                                                    | Standard PHP dependency                                                                                                                                                                           | Permissive; retain license and NOTICE where applicable.   |
| **Tri-licensed: `BSD-3-Clause OR GPL-2.0-only OR GPL-3.0-only`** (2 packages) | `nette/schema`, `nette/utils`                                                                                                                                                                     | BIZMIND elects the **BSD-3-Clause** option.               |

No GPL-only or AGPL packages exist in `composer.lock`.

### JavaScript / TypeScript (`package-lock.json` — 395 packages)

| License                                                                                           | Packages / Examples                                                                                                                                                               | Obligation Summary                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **MIT** (346 packages)                                                                            | `react`, `react-dom`, `@inertiajs/react`, `phaser`, `chart.js`, `tailwindcss`, `@radix-ui/*`, `sonner`, `vite-plus`, `@voidzero-dev/vite-plus-*`, `vitest`, `oxc-transform-react` | Permissive; retain copyright and MIT license notices.                                                                                                                    |
| **Apache-2.0** (16 packages)                                                                      | `typescript` and supporting build/tooling packages                                                                                                                                | Permissive; retain Apache-2.0 license notice.                                                                                                                            |
| **MPL-2.0** (14 packages)                                                                         | `lightningcss` (CSS bundler dependency) and `axe-core` / `@axe-core/react` (dev-only accessibility testing)                                                                       | File-level weak copyleft; compatible with Apache-2.0 when used as unmodified external dependencies. Modifications to MPL-2.0 files themselves must remain under MPL-2.0. |
| **ISC** (9 packages)                                                                              | `lucide-react` and standard Node utilities                                                                                                                                        | Permissive; retain copyright and ISC notice.                                                                                                                             |
| **BSD-2-Clause / BSD-3-Clause / 0BSD / BlueOak-1.0.0 / Unlicense / MIT OR CC0-1.0** (10 packages) | Standard JS tooling utilities                                                                                                                                                     | Permissive.                                                                                                                                                              |

No GPL, AGPL, or proprietary packages exist in the core application's `package-lock.json`.

---

## 2. Starter Kit Attribution

BIZMIND was initially scaffolded from the **Laravel React Starter Kit** (`laravel/react-starter-kit`), Copyright © Taylor Otwell / Laravel LLC, licensed under the **MIT License**.

- Auth/settings scaffolding, base Radix UI primitives (`resources/js/components/ui/`), and two legacy starter icon files (`public/favicon.ico` and `public/apple-touch-icon.png`) originate from the MIT-licensed starter kit. (Active `<link>` tags in `resources/views/app.blade.php` use BIZMIND's own `/favicon.svg`, `/images/app-icon.png`, and `/images/brand/bizmind-mark-192.png`.)

---

## 3. Fonts

| Font Family         | Location / Source                                                                                                                                                               | License                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| **Instrument Sans** | Core app (`@fonts` via `laravel/chisel`, compiled into `public/build/assets/instrument-sans-*.woff{,2}`) and `media/bizmind-showcase/` (`@fontsource-variable/instrument-sans`) | **SIL Open Font License 1.1 (`OFL-1.1`)** |
| **JetBrains Mono**  | Optional showcase subproject (`media/bizmind-showcase/`, `@fontsource/jetbrains-mono`)                                                                                          | **SIL Open Font License 1.1 (`OFL-1.1`)** |

Both fonts are free for open-source and commercial redistribution under the SIL Open Font License 1.1 (fonts themselves may not be sold standalone and must retain their OFL-1.1 copyright notice and reserved font names if redistributed).

---

## 4. Optional Showcase Subproject (`media/bizmind-showcase/`) — Remotion License Notice

> **Important for organizations and contributors:** The core BIZMIND web application has **zero dependency on Remotion**. Remotion is used **only** inside the optional, isolated `media/bizmind-showcase/` directory for programmatically re-rendering promotional motion-graphics videos.

| Component                                                                                         | Location                                                    | License & Terms                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **First-party showcase source & SFX** (`src/`, `scripts/`, `public/audio/sfx/`, `public/assets/`) | `media/bizmind-showcase/`                                   | **Apache-2.0** (original BIZMIND code, brand marks, synthetic UI captures, and code-synthesized WAV sound effects).                                                                                                                                                                                                                                                                                                 |
| **Remotion (`remotion`, `@remotion/*`)**                                                          | `media/bizmind-showcase/package.json` & `package-lock.json` | **Remotion License** (source-available, **not** an OSI-approved open-source license; see [remotion.dev/license](https://www.remotion.dev/license)). Free for individuals, non-profits, and for-profit organizations with **3 or fewer employees**. For-profit organizations with **4 or more employees** require a paid **Remotion Company License** before installing, running, or rendering videos with Remotion. |
| **Mediabunny (`mediabunny`, `@mediabunny/*`)**                                                    | `media/bizmind-showcase/package-lock.json`                  | **MPL-2.0**                                                                                                                                                                                                                                                                                                                                                                                                         |
| **`caniuse-lite`**                                                                                | `media/bizmind-showcase/package-lock.json`                  | **CC-BY-4.0**                                                                                                                                                                                                                                                                                                                                                                                                       |
| **`argparse`**                                                                                    | `media/bizmind-showcase/package-lock.json`                  | **Python-2.0**                                                                                                                                                                                                                                                                                                                                                                                                      |

### Pre-Rendered Showcase Videos

- `public/videos/bizmind-showcase-16x9-web.mp4`, `public/videos/bizmind-showcase-16x9-web.webm`, and `media/bizmind-showcase/out/bizmind-showcase-{16x9,9x16}.mp4` were rendered by the individual project maintainer under Remotion's Free License using BIZMIND's own code, brand marks, synthetic UI captures, OFL-1.1 fonts, and original synthesized SFX.
- Serving or viewing these pre-rendered files in the BIZMIND web application does **not** install or execute Remotion. However, if a for-profit organization with 4+ employees wishes to modify and re-render videos using `media/bizmind-showcase/`, it must comply with Remotion's licensing terms or remove `media/bizmind-showcase/`.

---

## 5. First-Party Audio, Visual & Synthetic Data Assets

Verified as **100% original BIZMIND-authored assets** (no stock audio, no stock photography, no AI-generated character artwork, and no third-party customer data):

- **Background Music:** `public/audio/bizmind-office-theme.ogg` and `public/audio/bizmind-office-theme.mp3` (_Daylight at Headquarters_), programmatically composed and synthesized via `scripts/generate-bizmind-music.mjs`.
- **Showcase SFX:** `media/bizmind-showcase/public/audio/sfx/*.wav` and `media/bizmind-showcase/out/bizmind-showcase-sfx-track.wav`, programmatically synthesized via `media/bizmind-showcase/scripts/generate-sfx.mjs`.
- **Brand Marks & Icons:** `public/images/brand/*`, `public/favicon.svg`, `public/images/app-icon.png`.
- **Pixel Workforce & Office Graphics:** Rendered deterministically in TypeScript/Canvas/Phaser (`resources/js/features/headquarters/`).
- **Screenshots & Review Media:** `public/images/office-preview.webp`, `public/images/bizmind-showcase-poster.webp`, `media/bizmind-showcase/public/assets/captures/*`, and `docs/reviews/hq-*/*`, captured directly from BIZMIND running on synthetic demo data.
- **Sample & Fixture CSVs:** `tests/Fixtures/*` and `storage/app/samples/*` (synthetic datasets only).

---

## 6. External AI Providers (Optional, Bring-Your-Own-Key)

Live AI provider integrations are disabled by default. If you configure an API key for **Google Gemini** or **OpenAI**, your use of those APIs and their outputs is governed by your separate agreement with Google or OpenAI respectively — not by BIZMIND's Apache 2.0 license.

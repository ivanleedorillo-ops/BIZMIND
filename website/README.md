# BIZMIND Public GitHub Pages Website

Static public-facing website and interactive development roadmap for **BIZMIND — AI-Powered Business Intelligence & Strategic Decision Support** (`https://ivanleedorillo-ops.github.io/BIZMIND/`).

This directory (`website/`) is isolated from the core Laravel/React application and modifies zero backend controllers, migrations, analytics services, or workflows.

## Architecture Highlights

- **Stack:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, and locally bundled `Instrument Sans` (`@fontsource-variable/instrument-sans`, SIL OFL-1.1).
- **Exact BIZMIND Visual System:** Uses the same Daytime Office (`#f4f1ea` / `#45654e`) and Nighttime Office (`#232522` / `#a6bb98`) tokens and `.pixel-*` surfaces as `resources/css/app.css`.
- **Authentic Code-Rendered Pixel Characters:** Imports `resources/js/features/headquarters/office-characters.ts` directly via the `@bizmind/*` Vite alias on lightweight HTML5 `<canvas>` without bundling Phaser.
- **Zero-Duplication Asset Sync:** `scripts/sync-assets.mjs` runs automatically before `dev` and `build`, copying only an explicit allowlist of public-safe BIZMIND brand marks and synthetic demonstration captures into gitignored `website/public/assets/` along with `.nojekyll`.
- **GitHub Pages Base Path:** Configured in `vite.config.ts` with `base: '/BIZMIND/'`.

## Local Development, Testing & Preview

Run from the `website/` directory (Node.js 24+):

```bash
cd website
npm ci

# Start local dev server (served at http://localhost:5173/BIZMIND/)
npm run dev

# Run TypeScript check, automated tests, and production build
npm run typecheck
npm test
npm run build

# Preview the production bundle locally at http://127.0.0.1:4173/BIZMIND/
npm run preview
```

## Deployment (GitHub Actions)

Deployment is defined in [`.github/workflows/pages.yml`](../.github/workflows/pages.yml) with **manual `workflow_dispatch` triggering** until automatic deployments are explicitly enabled by the maintainer.

1. Confirm **Settings → Pages → Build and deployment → Source** is set to **GitHub Actions**.
2. Open **Actions → Deploy BIZMIND Website to GitHub Pages** and click **Run workflow** on `main`.
3. Verify the deployed site at `https://ivanleedorillo-ops.github.io/BIZMIND/`.

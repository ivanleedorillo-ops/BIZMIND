# BIZMIND Public Documentation & GitHub Pages Synchronization Policy

This document defines the permanent, deterministic workflow that keeps the BIZMIND repository documentation (`README.md`, `CHANGELOG.md`, `TASKS.md`, `docs/`) and the official public GitHub Pages website (`website/` → `https://ivanleedorillo-ops.github.io/BIZMIND/`) accurately synchronized with verified application improvements.

---

## 1. Guiding Principles

1. **Deterministic & Offline-First:** Synchronization checks run locally via `npm run sync:check` (`node scripts/check-public-sync.mjs`) with zero background AI daemons, zero paid API calls, and zero automated public deployments.
2. **Verified Truth Only:** Never advertise unverified features, speculative benchmarks, or planned V2 capabilities as implemented. Clearly separate `Completed`, `In Progress`, `Planned`, and `Exploring` milestones.
3. **Preserve Visual Identity:** All GitHub Pages updates must preserve the established BIZMIND Pixel Office design system (Daytime/Nighttime Office tokens, authentic code-rendered pixel characters, responsive progressive disclosure, and the `Imagine, Plan, Build.` motto).
4. **Privacy & Security:** Never publish `.env` files, API credentials, raw tenant CSVs, private source account identifiers, or local database dumps into `website/` or public documentation.
5. **Owner-Controlled Deployment:** `.github/workflows/pages.yml` remains manual-only (`workflow_dispatch`). Pushing updated `website/` files to `main` never deploys automatically without explicit maintainer approval.

---

## 2. When Public Synchronization Is Required

| Change Category                                                                                                                    | Sync Required? | Target Surfaces                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New verified version milestone (`V1.x.y`), analytics/forecasting upgrades, report validation rules, or major UI/UX improvements    | **Yes**        | `CHANGELOG.md`, `README.md`, `docs/PROJECT_STATE.md`, `TASKS.md`, release note in `docs/`, `website/package.json`, `website/src/data/roadmap.ts`, `website/src/data/updates.ts`, `website/src/data/features.ts`, `website/src/components/HeroSection.tsx`, `website/src/components/FeaturesSection.tsx` |
| Security policy, license, or contributor workflow changes                                                                          | **Yes**        | `README.md`, relevant root policy files, `website/src/data/roadmap.ts` (if milestone-scoped)                                                                                                                                                                                                            |
| Internal refactors, test additions, typo fixes, or private/local tooling scripts with no user-visible capability or version change | **No**         | Update `docs/PROJECT_STATE.md` / `TASKS.md` only if operationally meaningful                                                                                                                                                                                                                            |

---

## 3. Standard Release Synchronization Checklist

After implementing and verifying a milestone in the Laravel + React application:

1. **Record verified engineering truth** in `CHANGELOG.md`, `docs/PROJECT_STATE.md`, `TASKS.md`, and a versioned milestone note under `docs/` (for example `docs/V1_6_3_STRATEGIC_REFINEMENT.md`).
2. **Update `README.md`** version maturity label, feature bullets, architecture pipeline counts, and documentation links to match the verified codebase.
3. **Synchronize `website/`**:
    - Bump `website/package.json` `"version"` to match `CHANGELOG.md`.
    - Update `HeroSection.tsx` version badge & validation guarantee count, `FeaturesSection.tsx` version heading, and `website/src/data/features.ts` descriptions.
    - Prepend the new release entry to `website/src/data/updates.ts` (`tag: 'Latest'`) and demote the previous top entry to `'Milestone'`.
    - Add or update the corresponding milestone in `website/src/data/roadmap.ts` (preserving `Publicly Released · GitHub Pages Live` on `v1x-oss-release` and honest `In Progress` status for pending independent live evaluations).
4. **Run deterministic verification gates:**
    ```bash
    npm run sync:check
    npm run sync:test
    cd website && npm run typecheck && npm test && npm run build
    ```
5. **Await explicit owner approval** before committing, pushing to `origin/main`, or manually dispatching the `Deploy BIZMIND Website to GitHub Pages` GitHub Actions workflow.

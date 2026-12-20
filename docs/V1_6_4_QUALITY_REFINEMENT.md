# BIZMIND V1.6.4 — Final Quality Refinement & Regression Protection

**Date:** 19 December 2026  
**Baseline Reference:** Clifton & Severn Coffee Roasters Run #115 (`bizmind_dev` workflow #115, plan #89, SHA-256 `9f9c226955b6a98912933f50fc456a5268d62aee330c3e8dba7c14f8a3667471`)  
**Status:** Implemented and verified via isolated offline SQLite, MariaDB, frontend, office, website, and A4 PDF QA (no commits, pushes, live API calls, or GitHub Pages deployments performed automatically).

---

## 1. Root-Cause Findings & Implemented Fixes

1. **Professional A4 PDF Output (`report-print.css`, `report-sections.tsx`, `report.tsx`):**
    - **Root causes:** (a) Large multi-table containers (Channel & Category Trajectories, Fulfillment Risk Hotspots, Credit-Note Exposure) carried `data-print-avoid`, forcing half-page blank voids whenever a 2-table block exceeded remaining height; (b) generic `[data-print-financial] th:last-child { width: 26% }` allocated a quarter of the A4 width to narrow final columns (`After-ship %`, `Years`) and cramped numeric columns; (c) `h4`, `SectionHeader`, and table sub-headings lacked `break-after: avoid-page`; (d) Section 20's Evidence Ledger rendered as a single-column list spanning 3+ pages; and (e) pages lacked running page numbers.
    - **Fixes:** Added `@page` running headers/footers (`Page X of Y`), removed oversized wrapper `data-print-avoid` attributes while preserving `break-inside: avoid-page` on rows and compact cards, attached `data-print-section-header` and `data-print-keep-next` (`break-after: avoid-page`) to all headings and table captions, added proportional print table rules (`[data-print-financial]`, `[data-print-action-table]`, `[data-print-risk-table]`, `[data-kpi-table]`), added a compact 2-column print grid for Section 20's Evidence Ledger, and tightened print spacing without omitting any evidence, financial values, recommendations, or uncertainty disclosures.
2. **Filtered & Partial-Period CSV Export Clarity (`CustomerIntelligence.php`, `customer-intelligence.tsx`, `analytics.tsx`):**
    - **Root causes:** `Export periods` always used a static filename (`bizmind-period-profitability.csv`) and plain `Period` identifiers (`2025`, `2025-12`) without calendar period bounds or selected-vs-calendar day counts, making partial filtered exports easy to mistake for full periods in spreadsheets. `Trend` CSV exports similarly lacked `Selected filter range`, `Period completeness`, and `Currency` columns.
    - **Fixes:** Added additive `calendar_start`, `calendar_end`, `selected_days`, and `calendar_days` fields in `CustomerIntelligence.php` (zero calculation changes). Built `buildPeriodProfitabilityExport()` in `customer-intelligence.tsx` to generate range- and partial-aware filenames (`bizmind-period-profitability-<grain>-<from>-to-<to>[-partial].csv`), explicit `Period display` labels (e.g. `2025-12 (Partial month: 2025-12-02 to 2025-12-31, 30 of 31 days)` vs `2025 (Full calendar year)`), full calendar bounds, and inline `Partial:` table badges. Enriched `Trend` CSV exports in `analytics.tsx` with `Selected filter range`, `Period completeness`, `Days in bucket`, and `Currency`.
3. **Report Wording, Chronology, KPI Precision & Non-Causal Protection (`WorkflowPlan.php`, `StrategicReportValidator.php`, `report.tsx`):**
    - **Root causes found in Run #115:** (a) Deferring the 5th Phase-1 item (`review_cost_coverage`) to `Days 31–60` updated `start` to `Day 31 (after urgent diagnostics)` without updating `target` (`Day 30 review` — target preceded start!); (b) Executive Overview appended `.` after `measurable_objectives[0]` (producing `..` when the objective already ended with `.`); (c) `Annual weighted unit cost (Decaf House 1kg)` KPI rounded `10.9986` to `GBP 11.00`, disagreeing with Section 05's 4-decimal table; (d) unrelated company-wide KPIs fell back to `track_sales` despite having different owners; and (e) `"day 7"` vs `"Day 7"` capitalization varied in `review_major_account`.
    - **Fixes:** Updated deferred roadmap targets to `Day 60 review` and enforced `targetDay >= startDay` in `StrategicReportValidator::verifyReviewScheduleConsistency()`; stripped trailing `.` before appending `.` in Executive Overview; preserved 4-decimal precision (`fmtUnit()`) for `/ unit` KPIs (`GBP 10.9986`); attributed unowned company-wide KPIs cleanly to `'company_baseline'`; standardized `Day 7` capitalization; cleaned stray whitespace-before-punctuation; and added the 21st deterministic base check (`non_causal_language_guard`) preventing unverified causal claims from sales records alone.

---

## 2. Verification Results

All checks executed serially without paid AI API calls, commits, pushes, or GitHub Pages deployment:

| Check                                            | Scope                                                                          | Verified Result                                                                                                        |
| ------------------------------------------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| PHP formatting (`pint`)                          | All 6 modified PHP files                                                       | Passed (`0` issues)                                                                                                    |
| Public sync (`npm run sync:check`)               | Backend / `README.md` / `CHANGELOG.md` / `website/` / manual Pages workflow    | **18 / 18 passed** (`V1.6.4`, `VERSION = 11`, `21` checks)                                                             |
| TypeScript (`tsc --noEmit`)                      | Main Laravel + Inertia React app                                               | Passed (`0` errors)                                                                                                    |
| Frontend lint & format (`vp check`)              | 290 formatted files / 212 linted files                                         | Passed (`0` warnings, `0` errors)                                                                                      |
| Frontend unit tests (`vitest run`)               | 4 test files (including partial/full period CSV export coverage)               | **50 / 50 passed**                                                                                                     |
| Pixel Office simulation (`office-life.test.mjs`) | Pathfinding, depth, furniture, and 15-min stress suite                         | **29 / 29 passed**                                                                                                     |
| Production app build (`vp build`)                | Vite + Wayfinder + React compiler bundle                                       | Passed (`3.88s`)                                                                                                       |
| Website (`website/`)                             | `typecheck`, `vitest run`, `sync-assets`, `vite build`                         | Passed (**7 / 7** tests, `2.55s` build)                                                                                |
| Backend SQLite suite (`php artisan test`)        | Full Laravel feature & unit test suite                                         | **231 / 231 passed** (`4,992` assertions, `85.5s`)                                                                     |
| Isolated MariaDB suite (`phpunit.mariadb.xml`)   | Dedicated `bizmind_test` schema (`10.11.16-MariaDB`)                           | **12 / 12 passed** (`243` assertions, `3.9s`)                                                                          |
| Isolated Headless Chrome + A4 PDF QA             | Report Light/Dark, 3 A4 PDFs, 30D analytics, forecasts, Website Desktop/Mobile | **22 / 22 passed** (`0` console/page/HTTP errors, `0px` overflow)                                                      |
| Database & CSV integrity                         | Read-only check on `bizmind_dev` + Run #115 + Clifton CSV                      | **100% preserved** (counts `3/25/27/13440/2639/25/25`, Run #115 plan SHA-256 `9f9c2269...`, CSV SHA-256 `a4eda8a6...`) |

### Before-and-After A4 PDF Page Counts (Isolated Clifton Benchmark)

- **Executive Overview:** `3 pages (119 KB)` → **`2 pages (114 KB)`** (`-33%` pages; zero split decision items, zero `..`, running `Page X of 2` footer).
- **Comprehensive Strategic Report:** `45 pages (1,697 KB)` → **`40 pages (1,667 KB)`** (`-5` pages / `-11%`; uncrushed multi-column financial tables, 2-column Evidence Ledger, running `Page X of 40` footer).
- **Action Plan:** `10 pages (295 KB)` → **`6 pages (285 KB)`** (`-4` pages / `-40%`; proportional 44/26/30 action table with phase themes and notes, running `Page X of 6` footer).

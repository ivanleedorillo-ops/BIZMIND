# BIZMIND tasks

## V1.6.4 final quality refinement and regression protection (19 December 2026)

- [x] Audit Clifton Run #115 (`bizmind_dev` workflow #115, plan #89) and capture read-only preservation baseline (`bizmind_dev` counts, plan SHA-256, Clifton CSV SHA-256).
- [x] Overhaul A4 print CSS and report pagination (`report-print.css`, `report-sections.tsx`, `report.tsx`) with `@page` running footers (`Page X of Y`), uncrushed financial/action/risk/KPI column widths, `break-after: avoid-page` heading retention, unsplit Executive Summary decision cards, and 2-column Evidence Ledger (`3 → 2`, `45 → 40`, and `10 → 6` A4 pages).
- [x] Clarify filtered and partial-period CSV exports (`CustomerIntelligence.php`, `customer-intelligence.tsx`, `analytics.tsx`) with range- and partial-aware filenames, explicit `Period display` labels, calendar vs. selected day counts, inline `Partial:` table badges, and enriched `Trend` CSV metadata with zero financial calculation changes.
- [x] Resolve Run #115 chronology, precision, attribution, and wording defects (`WorkflowPlan.php`, `StrategicReportValidator.php`, `report.tsx`): fix deferred `Day 31 → Day 60` timeline and enforce `targetDay >= startDay`, fix Executive Overview `..`, preserve 4-decimal `/ unit` KPI precision (`GBP 10.9986`), attribute unowned company KPIs to `company_baseline`, standardize `Day 7`, and add 21st base check (`non_causal_language_guard`).
- [x] Synchronize `README.md`, `CHANGELOG.md`, `docs/V1_6_4_QUALITY_REFINEMENT.md`, `docs/PROJECT_STATE.md`, and `website/` (`V1.6.4`) while preserving manual-only `.github/workflows/pages.yml`.
- [x] Pass Pint (6 modified PHP files), `npm run sync:check` (18/18), `tsc --noEmit`, `vp check` (0 warnings), 50/50 Vitest tests, 29/29 office tests, `vp build`, `website/` typecheck/tests(7/7)/build, 231/231 SQLite tests (4,992 assertions), 12/12 isolated MariaDB tests (243 assertions on `bizmind_test`), 22/22 isolated Headless Chrome + A4 PDF QA checks, and read-only `bizmind_dev` / Clifton CSV integrity confirmation.
- [ ] Owner reviews V1.6.4 changes, approves Git commit/push and manual GitHub Pages deploy, and optionally runs a fresh independent live Gemini evaluation.

## V1.6.3 strategic intelligence refinement, forecast disclosures, and public sync workflow (19 December 2026)

- [x] Fix Channel & Category Annual Trajectory `GM %` and `After-ship %` rendering (`report-types.ts`, `report-sections.tsx`), add explicit unavailability reasons (`CustomerIntelligence.php`), and enforce margin reconciliation in `StrategicReportValidator`.
- [x] Standardize multi-year unit-cost intelligence (`TradingIntelligence.php`) on annual quantity-weighted unit cost (`Total Eligible COGS ÷ Total Eligible Positive Quantity`) with separate `endpoint_regime` metadata, explicit modeled estimated cost impact, evidence-based financial materiality ranking, and category rollups.
- [x] Rebalance the 30-60-90 Day Implementation Roadmap (`WorkflowPlan.php`) across Days 1–30 (Diagnose & Stabilize), Days 31–60 (Implement & Measure), and Days 61–90 (Evaluate, Scale, or Adjust) with justification and decision rules.
- [x] Eliminate cross-section contradictions via one authoritative review schedule (`WorkflowPlan::reviewCheckpoint()`), disambiguate company-wide vs. category credit-note evidence labels, fix company vs. account KPI attribution, expand Risk Register coverage, sanitize accidental duplicate punctuation, and expand `StrategicReportValidator` to 20 deterministic checks.
- [x] Preserve exact V1.6.2 financial ledgers and causal weekly forecast metrics while adding elevated-MAPE uncertainty disclosures, seasonal annualization warnings, 4-way analytical boundary legends, and default-collapsed historical context on short (`<= 45` days) reporting windows.
- [x] Establish permanent offline GitHub Pages & README synchronization workflow (`scripts/check-public-sync.mjs`, `npm run sync:check`, `docs/PUBLIC_SYNC_POLICY.md`, `AGENTS.md`) and synchronize `README.md`, `CHANGELOG.md`, and `website/` for V1.6.3 while preserving manual-only `.github/workflows/pages.yml`.
- [x] Pass `npm run sync:check` (18/18), Pint (10 modified PHP files), 231/231 SQLite tests (4,967 assertions), 12/12 isolated MariaDB integration tests (243 assertions on `bizmind_test`, `bizmind_dev` verified untouched), `tsc --noEmit`, `vp check`, 49/49 Vitest tests, 29/29 office tests, `vp build`, `website/` typecheck/tests(7/7)/build, and 18/18 isolated Headless Chrome + A4 PDF QA checks.
- [ ] Start local Laravel server and `workflows` queue worker (no stale worker currently running), review changes before committing/pushing, optionally run a fresh live Clifton Gemini evaluation, and manually trigger GitHub Pages deployment when ready.

## V1.6.2 advanced strategic intelligence, historical context, forecast reliability, and enterprise report refinement (18 December 2026)

- [x] Fix leap-year provisional coverage discrepancy across `full_window` and `12m` horizons, establish canonical 7-scope reporting separation, separate within-window half-split momentum from YoY growth, and correct multi-year seasonality wording (`SalesAnalytics::VERSION = 11`).
- [x] Add strictly cutoff-capped (`<= $to`) multi-year unit-cost and margin compression intelligence in `TradingIntelligence` with non-overlapping date and BigDecimal reconciliation.
- [x] Add annual channel/category trajectories (with `newly_observed` zero-baseline handling), regional/channel shipping risk hotspots (non-carrier-data caveat), and explicit-denominator credit-note intelligence with peak-year tracking and non-causal disclaimer in `CustomerIntelligence`.
- [x] Surface separately labeled `historicalCustomerContext` on selected-period Sales Overview (`SalesAnalyticsController` + `analytics.tsx`) while preserving primary KPIs and account privacy.
- [x] Upgrade weekly rolling-origin forecast engine with 3 strictly causal zero-leakage candidates (`recent_moving_average`, `damped_trend`, `regime_aware_ses`), causal structural-change detection, and separated conditional operating scenarios (`weekly-net-revenue-v2` / `weekly-recorded-sales-v2`).
- [x] Expose 5 compact validated scalar evidence items to the existing 5-agent workflow, remove legacy `"gross profit dollars"` / `"margin dollars"` wording, align fulfillment and revenue KPI units, and strengthen `StrategicReportValidator` to 17 deterministic checks.
- [x] Add partial-period metadata columns to `bizmind-period-profitability.csv` and render new V1.6.2 tables/callouts cleanly across Light/Dark UI and A4 print modes.
- [x] Pass Pint (19 changed PHP files), 231 SQLite tests (4,892 assertions), 12 MariaDB tests (243 assertions), 47 Vitest tests, 29 office tests, `tsc --noEmit`, `vp check`, `vp build`, and isolated Headless Chrome QA + A4 PDF verification (21/21 checks, 0 errors/overflow).
- [ ] Owner reviews V1.6.2 changes, restarts local queue worker if active, and performs independent strategic quality re-evaluation (live AI provider usage subject to owner approval).

## V1.6.1 analysis management UI/UX redesign and safe permanent deletion (18 December 2026)

- [x] Redesign Analysis Details (`workflows/show.tsx`) into a compact commercial BI layout with 5-metric summary strip, unified status/action panel, 5-agent workforce progress (`PixelAgentPortrait`), chronological activity timeline, and collapsible Advanced Technical Details.
- [x] Replace native `window.confirm` prompts and permanent restart walls with reusable Radix modals (`DeleteWorkflowDialog`, `RestartWorkflowDialog`, `ConfirmWorkflowActionDialog`).
- [x] Implement owner-only safe permanent deletion (`DELETE /businesses/{business}/workflows/{workflow}`) for settled failed/cancelled runs (including archived) with additive usage rollup retention (`2026_12_18_000200`) and durable `workflow.deleted` audit logs.
- [x] Redesign Analysis Runs History (`workflows/index.tsx` standalone and embedded in AI Headquarters) with Active/Archived counts, search, status filter, and contextual row actions menus.
- [x] Pass 228 SQLite tests, 12 MariaDB tests, 46 Vitest tests, 29 office tests, Pint on changed PHP files, `vp check`, `tsc --noEmit`, `vp build`, and multi-viewport Light/Dark headless Chrome QA with before/after screenshots.
- [ ] Owner retests redesigned Analysis Details, Analysis Runs filters/menu, and permanent deletion locally.

## V1.6.1 analysis run lifecycle (18 December 2026)

- [x] Reproduce selected cancelled row navigation in Chrome and inspect the actual lifecycle and queue contracts.
- [x] Open universal details from history, record pending cancellation, settle usage and fence outdated queue deliveries.
- [x] Extend compatible failed-stage recovery to cancelled runs and preserve validated output and single-report publication.
- [x] Add explicitly confirmed, idempotent restart and reversible archived history with owner authorization, usage and audit retention.
- [x] Synchronize Headquarters lifecycle events and run selection. Verify stale jobs, owner checks, legacy metadata, interruption recovery and financial integrity.
- [x] Pass 224 SQLite, 11 MariaDB, 43 Vitest and 29 office tests, changed PHP style, TypeScript, frontend checks and production build.
- [x] Pass Chrome cancellation/continuation, archive/restore and incompatible/restart journeys, and reverify report modes, JSON and PDFs. Apply the additive migration and restart the workflow worker and schedule recovery.
- [ ] Owner retests the lifecycle locally. Live AI verification remains subject to owner approval.

## V1.6 final strategic intelligence and report quality (18 December 2026)

- [x] Inspect saved Clifton Runs #99 and #100, reconcile unchanged file totals, and identify the immaterial GBP 0.57 cost recommendation.
- [x] Preserve selected periods, independent historical comparisons and forecast training cutoff. Extend account and annual dimension profitability with canonical capabilities.
- [x] Restrict private source identifier resolution to authorized owners, pinned report sources and verified original uploads. Test privacy-safe reports and provider input.
- [x] Apply scale-aware materiality, recent scenario baselines and identical rolling-origin weekly training comparisons. Improve business-specific playbooks, roadmap phases and actual KPI coverage validation.
- [x] Pass 219 SQLite, 10 MariaDB, 41 Vitest and 29 office tests, TypeScript, frontend lint, changed PHP style checks and the production build.
- [x] Verify isolated Clifton full/restricted reports, private lookup, exports and three A4 PDFs in Chrome. Reopen available local historical reports and confirm unchanged Clifton content hashes. Restart the local workflow worker.
- [ ] Owner retests the V1.6 mock workflow and obtains a new independent evaluation. Live inference remains subject to owner approval.

## V1.5 workflow reliability and failure recovery

- [x] Inspect Run #96 and distinguish response validation failure from historical provider HTTP errors.
- [x] Harden Gemini review responses, classify provider errors and queue bounded retries with provider delays.
- [x] Add failed-run navigation and safe failure details, and preserve compatible completed stages on owner resume.
- [x] Verify Run #96's failure details and complete an isolated mock resume in Chrome.
- [x] Pass 219 Laravel tests, 10 MariaDB tests, 40 frontend tests, 29 office tests and the production build.
- [ ] Owner retests the configured live provider if desired.

## V1.5 historical report warning

- [x] Trace Clifton Run #93 from the version 9 request fingerprint to the version 8 analytics and forecast snapshots written by the older queue worker.
- [x] Pin the calculation version, verify saved snapshot versions before provider work and reuse, and restart the local workflow worker.
- [x] Verify version and dataset warnings independently in regression tests. Verify Runs #92, #93 and new mock Run #94 in Chrome and confirm Run #93's saved evidence hash.

## V1.5 customer intelligence and context-aware strategy (17 December 2026)

- [x] Trace the Clifton customer column, legacy strategy assumptions and forecast freshness discrepancy.
- [x] Add optional scoped customer mapping, privacy safeguards, account insights, revenue drivers and period profitability.
- [x] Generate channel-aware priorities, operating scenarios, report evidence checks and actionable roadmaps.
- [x] Add calendar freshness and compare weekly trend and seasonal candidates on identical rolling horizons.
- [x] Enrich Clifton import #90 from the unchanged private original and verify financial and saved-report integrity.
- [x] Pass 210 SQLite tests, 10 MariaDB tests, 40 Vitest tests, 29 office tests, and a final 50-test forecast and strategy run. Verify local saved plans, the new mock analysis, CSV and JSON exports, and all three A4 PDF modes in Chrome.
- [ ] Obtain independent owner acceptance before release.

## Code-driven cinematic motion graphics showcase (17 December 2026)

- [x] Audit repository assets, branding, pixel-art character renderer (`office-characters.ts`), and local rendering toolchain (Node 24, Chrome, FFmpeg 9.1).
- [x] Capture 9 authentic BIZMIND UI and Phaser Pixel AI Headquarters screenshots plus exact deterministic metrics from an isolated temporary SQLite fixture (`HarvestMart Demo`, zero changes to `bizmind_dev`).
- [x] Build standalone Remotion + React + TypeScript project in `media/bizmind-showcase/` with central editable timing/palette/copy configuration (`showcase.config.ts`) and auto-generated music sync guides (`MUSIC_SYNC_MARKERS.md`, `music-sync-markers.json`).
- [x] Implement all 10 scenes (`Scene01Hook` through `Scene10Ending`) for both `16:9` Landscape (`1920×1080`) and recomposed `9:16` Vertical (`1080×1920`) with crisp nearest-neighbor pixel art and honest `FUTURE CONCEPT` labeling.
- [x] Inspect 26 QA keyframes across both aspect ratios, apply 5 visual polish refinements, render both 60 FPS H.264 MP4s (`bizmind-showcase-16x9.mp4`, `bizmind-showcase-9x16.mp4`), and verify with `ffprobe` + full `ffmpeg` bitstream decode checks.
- [x] Synthesize 15 original 48 kHz Stereo SFX WAV clips and standalone editable master stem (`out/bizmind-showcase-sfx-track.wav`, `-5.6 dBTP`, no music/narration), wire `ShowcaseAudio` into Remotion, and embed AAC 48 kHz SFX into showcase studio MP4s.
- [x] Integrate silent web-optimized showcase video (`public/videos/bizmind-showcase-16x9-web.mp4` + `.webm`, zero audio track) and custom branded poster (`public/images/bizmind-showcase-poster.webp`) into `landing.tsx` below Hero and above How It Works via deferred-loading accessible `ShowcaseVideoPlayer`, verified with Vitest and multi-viewport Light/Dark Headless Chrome QA.

## Detailed invoices and credit notes (17 December 2026)

- [x] Reproduce the Clifton classification, invalid sign and summary deduplication failures.
- [x] Prioritize exact invoice dates and document IDs, preserve fiscal metadata, and reconcile signed credit notes in the transaction ledger.
- [x] Verify the unchanged fixture and its signed totals, purchase counts, shipping, regional evidence and mock report.
- [x] Pass backend, MariaDB, frontend and office regression suites and verify Chrome, exports and all three PDFs.
- [ ] Owner retests the file in the current Clifton workspace.

## V1.4 financial integrity recovery (16 December 2026)

- [x] Reproduce the incorrect Copperline mapping and trace the saved report back to source.
- [x] Preserve declared financial fields and dimensions, reconcile expenses and contribution, and version the repair without changing saved reports.
- [x] Guard reporting grain, compare monthly models across historical cutoffs, and use recent closed data for scenario planning.
- [x] Verify the unchanged Copperline CSV, the mock workflow, all three PDFs, and the downloaded fixture results.
- [x] Verify the backend, MariaDB, frontend and office suites and reopen both historical HarvestMart runs in Chrome.
- [x] Carry the simulated-data declaration through import, exports, analytics, forecasts and report print views.
- [ ] Obtain owner approval and repeat independent business acceptance before release.

## Summary Sales Records and Catalog compatibility (16 December 2026)

- [x] Trace Copperline import #84, the summary-only ledger, and saved Run #85. Verify the raw file totals and original field mapping.
- [x] Render current summary sales and category-level records, preserve receipt details and manual catalog entries, and add authorized summary filtering, pagination and CSV export.
- [x] Enforce currency, distinct reported orders, financial reconciliation and incomplete-month handling. Preserve historical evidence and correct the current ledger in revision 3.
- [x] Add feature checks for summary-only, detailed-only, mixed sources, currency mismatches and versioned import correction.
- [x] Validate the unchanged file in a complete mock analysis and verify the live local Copperline and HarvestMart screens in Chrome.
- [x] Pass 201 SQLite, 10 MariaDB, 38 Vitest and 29 office tests, PHP and frontend checks, and the production build.
- [ ] Owner approval for a new live analysis or a release commit.

## V1 final release validation (16 December 2026)

- [x] Record the owner's external HarvestMart rating of 90/100 and preserve the V1 analytical benchmark.
- [x] Validate the repository matrix and all 20 numbered downloaded fixtures using isolated business records. Reconcile the recorded totals independently.
- [x] Correct CafeLuna encoding detection and BayanMart discount mapping. Protect identical files from adding new sales when reinterpreted under the same source.
- [x] Verify HarvestMart totals, growth comparability, chart grouping, coverage confirmation, source isolation and the Analytics CSV export.
- [x] Clarify forecast dates and period status. Harden provider failure logging and test with invalid mocked credentials.
- [x] Verify the existing saved report schemas, all three report views, and the A4 print layout. Record the tested limitations in the [release validation](docs/V1_RELEASE_VALIDATION.md).
- [ ] Owner approval for the release commit and deployment.

## V1.3 release stabilization (16 December 2026)

- [x] Reproduce HarvestMart's cached `+686.76%` YTD growth and the incorrectly labeled margin-gap currency amount in Chrome. See the project state for the saved IDs and reproduction steps.
- [x] Share date and coverage policy across Analytics, Headquarters and new workflow runs. Version analytics snapshots and workflow reuse, preserve historical records, and verify the annual totals against the source fixture.
- [x] Add deterministic dated cost movement, line losses, receipt and basket comparisons, multi-horizon health, and related business actions in the existing five-agent pipeline.
- [x] Add forecast period status, a dated review calendar, separate historical and recent scenarios, and an owner-entered what-if baseline.
- [x] Verify historical reports, current report rendering with the isolated Mock workflow, all three PDFs, and monthly and undated summary report routes. Exercise the CSV regression suite, including separate detailed and summarized sources.
- [x] Block financial, historical cost, loss and forecast-timing contradictions before report publication. Show warnings for duplicate recommendation titles and missing actions on material evidence.
- [x] Complete the final serial PHP and MariaDB suites, rebuild the frontend, and verify the restarted local workflow worker.
- [ ] Review the comprehensive print edition with the owner. It remains longer than the suggested range. Retain traceability and financial disclosures during further compression.
- [ ] Have the owner independently review the corrected report. A new report in the original HarvestMart workspace needs owner approval. Independent scoring, live-provider revalidation, commit and push remain pending.

## V1.3 critical strategic report rendering regression (16 December 2026)

- [x] Inspect HarvestMart Runs #72 and #71 and reproduce the blank view in Chrome with the original formatter on the saved Run #72 payload.
- [x] Support textual diagnostics and unavailable numeric values in the saved report renderer, and isolate rendering failures without remounting a healthy Headquarters.
- [x] Add automated coverage for the freshness evidence, missing and malformed metrics, recorded zero, and recovery during navigation.
- [x] Verify both saved reports, all three view modes, six A4 PDFs, Inertia navigation, the office canvas, and preservation of the saved reports and sales. Run the production build, TypeScript, frontend lint, Vitest, office simulation and Laravel tests.
- [ ] Owner approval for the fix before committing or pushing. Milestone development is paused.

## Advanced strategic & multi-horizon business intelligence - V1.3 (16 December 2026)

### Milestone 1 - Selectable analysis periods & growth comparability (complete)

- [x] Confirm the 30-day strategic scope root cause: `AnalyticsSnapshots::defaultWindow()` returned a 30-day window whenever a run was not pinned to an import, and `WorkflowEvidence::prepare()` used it directly.
- [x] Add `AnalysisScope` resolver with `auto`, `7d`, `30d`, `90d`, `6m`, `12m`, `ytd`, `all`, and `custom` presets, deterministic date anchoring to the latest committed date, monthly-summary handling, ten-year caps, grouping, range warnings, and empty-period validation.
- [x] Add additive migration `2026_12_16_001600_add_analysis_scope_to_workflows` (`analysis_preset`, `analysis_label`, `analysis_from`, `analysis_to`, `analysis_group`, `analysis_days`) and persist the resolved scope immutably on each workflow.
- [x] Include the persisted scope in the workflow fingerprint so different periods create distinct runs, while identical completed scopes are reused. Import-pinned runs and diagnostics remain unscoped.
- [x] Make `WorkflowEvidence` rebuild the snapshot from the stored scope and expose `analysis_scope` plus `growth_detail`/`growth_coverage` in evidence, report cover, and report context.
- [x] Add strict growth comparability states (`incomparable`, `insufficient`) and coverage metrics. Growth is withheld when recorded coverage differs by more than 20 percentage points or either window is less than 50% recorded.
- [x] Add the analysis period selector and custom date fields to the workflows page, show the selected period in run history, and label withheld growth in analytics and reports.
- [x] Add the `Growth comparability safeguard` executive finding and a report-level growth disclosure.
- [x] Add `tests/Feature/AnalysisScopeTest.php` (4 tests) and the 960-row HarvestMart acceptance fixture under `tests/Fixtures/`; update the one affected `SalesAnalyticsTest` expectation.
- [x] Verify with Pint, 184 Laravel tests (3,341 assertions), `tsc --noEmit`, `vp check`, 30 Vitest tests, and a successful local migration. Read-only resolver verification against the dev HarvestMart business (56) matched the test expectations; no live AI call was made.

### Milestone 2 - Multi-horizon intelligence, driver decomposition & reporting hardening (implementation complete; independent acceptance pending)

- [x] Add centralized deterministic `app/Services/Analytics/StrategicDiagnostics.php` (`strategic-diagnostics-v1`) for the selected window, 7D, 30D, 90D, 6M, 12M, latest-complete-month vs. preceding-month, and second-half vs. first-half horizons, with equal-length windows, recorded/confirmed coverage, partial-period flags, and withheld `incomparable`/`insufficient`/`unavailable`/`no_change`/`new_revenue` states.
- [x] Extend `BusinessIntelligenceEngine::collectGranularData()` to load the prior equal window and track previous quantity, gross sales, discounts, product/category totals, and exact recorded/confirmed date sets; map diagnostics horizons into the stable legacy comparison keys (`recent_30d`, `recent_7d`, `recent_90d`, `six_month`, `twelve_month`, `half_comparison`).
- [x] Add revenue-driver decomposition (volume effect at prior average net price, price/mix effect at current units, exact rounding residual) and within-window product momentum.
- [x] Add historical discount and profit-leakage analysis (discount cost/rate, top discounted products and categories, margin-gap and negative-margin products, uncosted revenue share) with explicitly hypothetical, volume-held-constant recovery ceilings.
- [x] Harden partial-period behavior: month-over-month uses only complete calendar months, partial first/final months are labeled, short horizons are never annualized, and monthly-summary datasets expose only selected-window/monthly/half-window comparisons.
- [x] Add forecast freshness (generated date, cutoff, cutoff lag vs. expected 7/31-day lag, `fresh`/`aging`/`stale`, refresh guidance) without treating freshness as forecast accuracy.
- [x] Embed diagnostics into `WorkflowPlan` (`sales_intelligence.horizons`/`partial_period`, `financial_analysis.revenue_drivers`/`profit_leakage`, `forecast_outlook.freshness`), add diagnostics-aware financial interpretations, and add 30-day growth, discount leakage, and forecast-freshness KPIs linked to recommendations.
- [x] Extend `StrategicReportValidator` from five to ten deterministic checks: horizon comparability, forecast-freshness disclosure, recommendation roadmap coverage, recommendation KPI coverage, and profit-leakage terminology, plus deterministic guarantee-phrase rewriting, withheld-growth clearing, unsupported-driver removal, hypothetical-recovery disclosure, and automatic roadmap/KPI gap closure.
- [x] Extend `report-types.ts` and `report-sections.tsx` to render horizons with recorded coverage and partial-period callouts, revenue drivers and product momentum, discount/margin leakage and recovery ceilings, forecast freshness, and recommendation-coverage audit details while keeping historical reports backward compatible.
- [x] Add `tests/Feature/StrategicDiagnosticsTest.php` covering report embedding and exact 130.00% horizon growth, volume/price reconciliation (9,300.00 + 2,700.00 = 12,000.00), discount leakage, partial-period and unequal-coverage withholding, stale forecast disclosure, validator guarantee rewriting/coverage closure, and the real 960-row HarvestMart YTD fixture.
- [x] Verify with Pint, 188 Laravel tests (3,459 assertions), `tsc --noEmit`, `vp check` (197 files correctly formatted, 0 warnings/errors across 146 files), and 30 Vitest tests.
- [ ] Independent HarvestMart acceptance review (target ≥90/100). Report evidence is ready, but the score remains unassessed and must not be self-awarded.
- [x] Update `docs/PROJECT_STATE.md` and `docs/STRATEGIC_REPORTS.md` with Milestone 2 results, limitations, and the continuation point.

**Continuation point:** Milestone 2 is implemented and verified locally. Next is the owner's independent HarvestMart acceptance review using the 960-row fixture and a fresh report; no V2 work, commit, or push starts without explicit approval. Keep the mock provider in automated tests and do not rewrite historical reports.

## Product summary intelligence & universal CSV compatibility bug fix - V1.2 (15 December 2026)

- [x] Audit and confirm all 5 root causes of the UrbanWear `10_UrbanWear_Product_Summary.csv` failure (`DatasetClassifier`, `MiraSemanticMapper`, `SummaryDatasetImporter`, `sales_summaries` schema, `SalesImports`, `DataQualityAssessor`, `SalesAnalytics`, `RevenueForecasts`, `BusinessIntelligenceEngine`, `WorkflowPlan`, and `imports/show.tsx`).
- [x] Apply non-destructive additive migration `2026_12_15_001500_support_undated_product_summaries` (nullable `period_start`/`period_end`, `reporting_period_status`, `currency_code`, `gross_profit`, `gross_margin_pct`, `avg_unit_revenue`, `avg_unit_cost`) and update `SalesSummary` model casts.
- [x] Fix deterministic row-count-independent Type E classification, separate aggregate `total_cost` (COGS) from per-unit `unit_cost` with conflict detection, enforce dataset-specific validation rules (daily/monthly vs. undated Type E), add order-independent deduplication & overlap warnings, recover stale `lines_no_id` profiles, and refresh `ingestion_metadata['semantic']` on manual dataset switches (`ImportOptions`, `DatasetClassifier`, `MiraSemanticMapper`, `SummaryDatasetImporter`, `ImportReview`, `DataQualityAssessor`, `SalesImports`, `SalesImportController`).
- [x] Integrate undated Type E product summaries into `DataCoverageIntelligence`, `SalesAnalytics` (`VERSION = 3`, strictly isolated from dated windows to prevent double-counting), `RevenueForecasts` (`undated-product-summary-v1`), `BusinessIntelligenceEngine`, `WorkflowEvidence`, `WorkflowOutput`, and `WorkflowPlan` (20-section consultancy report `v3.0` with zero fabricated dates, transactions, or monthly/quarterly extrapolations).
- [x] Update frontend UI across `imports/show.tsx`, `analytics.tsx`, `forecasts.tsx`, and `components/reports/{report-types,report-sections,report-scenarios}.tsx` for undated product summary badges, field guidance, optional reporting-period notes, and aggregate scenario labels.
- [x] Add 9 regression tests in `tests/Feature/ProductSummaryIntelligenceTest.php` (using a labeled replacement UrbanWear fixture matching confirmed figures) and verify with Pint, 180 Laravel tests (3,239 assertions), `vp check`, `tsc --noEmit`, 30 Vitest tests, 29 `office-life` tests, `vp build`, and Headless Chrome visual/E2E QA (`0` console errors, `0` exceptions, `0` failed requests, `0px` overflow); restart local `workflows` queue worker and update docs.

## Professional strategic business intelligence, consultancy reporting & actionable growth planning — V1.2 final enhancement (15 December 2026)

- [x] Audit `Workflows`, `WorkflowEvidence`, `WorkflowOutput`, `WorkflowPlan`, `WorkflowController`, AI providers, and `report.tsx` to pinpoint report depth, summarization, and presentation gaps while preserving V1.2 boundaries and legacy `strategic-plan-v2` compatibility.
- [x] Build deterministic `BusinessIntelligenceEngine` (`BigDecimal` financial breakdown, multi-horizon comparable growth without fake YoY, weekday/weekend demand patterns, Product & Category Opportunity Matrix with documented median thresholds, plain-English forecast interpretation, Mira's 10-item Evidence Capability Matrix, 6-dimension Business Health Assessment, and deterministic Conservative/Baseline/Growth scenarios).
- [x] Upgrade 5-subagent evidence, option sets (up to 10 distinct recommendations), and Gemini/OpenAI/Mock schemas (`WorkflowEvidence`, `WorkflowOutput`, `MockWorkflowProvider`, `GeminiWorkflowProvider`, `OpenAiWorkflowProvider`) with zero PII leakage and zero extra AI API calls, plus add summary-CSV `Cost of Goods`/`Period Start` header & date support (`MiraSemanticMapper`, `ValueNormalizer`).
- [x] Build deterministic post-assembly auditor `StrategicReportValidator` and upgrade `WorkflowPlan::assemble()` to generate all 20 consultancy sections (`report_version: 3.0`) alongside 100% backward-compatible `strategic-plan-v2` fields and forecast history props (`WorkflowController`).
- [x] Redesign Strategic Report UI (`resources/js/components/reports/{report-types,report-charts,report-scenarios,report-sections}.tsx`, `resources/js/pages/businesses/workflows/report.tsx`, `report-print.css`) with 3 view modes (Executive Overview, Comprehensive 20-Section Report with sticky TOC, Action Plan & Roadmap), 6 deterministic Chart.js charts, interactive client-side What-If & Break-Even Calculator, authentic pixel portraits in AI Team Summary, legacy `v2` fallback, and A4 portrait **Print / Save as PDF** styling.
- [x] Fix HQ office `Choose CSV` / drag-and-drop upload (`workspace.tsx`, `SalesImportController.php`, `Workflows.php`) and Gemini `503` transient retries (`GeminiWorkflowProvider.php`, `headquarters.tsx`).
- [x] Add `tests/Feature/StrategicBusinessIntelligenceTest.php` (25 tests covering financial integrity, `StrategicReportValidator`, DailyMart provisional & confirmed regression, industry adaptation, legacy `v2` compatibility, and a 20-CSV Real-World Compatibility Matrix).
- [x] Verify with Pint, 171 Laravel tests (3,009 assertions), `vp check`, `tsc --noEmit`, 30 Vitest tests, 29 `office-life` tests, `vp build`, and Headless Chrome E2E + A4 Print PDF QA (`0` console errors, `0` exceptions, `0` failed requests, `0px` overflow); restart local server/worker cleanly and update documentation.

## Data coverage intelligence, revenue growth correction & adaptive sales analytics — V1.2 (15 December 2026)

- [x] Trace and document the DailyMart 1-year Smart Auto Import root cause (`coverage_start`/`coverage_end` null on smart commit, missing recorded vs. confirmed tracking, no provisional growth mode, and `sales_summaries` disconnected from analytics/forecasting/workflows).
- [x] Add additive, backward-compatible migration `2026_12_15_001400_add_coverage_intelligence_to_data_imports` and build centralized `DataCoverageIntelligence` service with reporting frequency detection, multi-state coverage assessment (recorded, confirmed, confirmed zero-sales, inferred, missing, partial, conflicting), and auditable retroactive confirmation (`businesses.imports.coverage`) with `data_revision` increment.
- [x] Upgrade `SalesAnalytics` (`VERSION = 2`), `SalesTotals`, `SalesCoverage`, `SalesWindow` (`quarter`), `AnalyticsSnapshots`, `DatasetClassifier`, and `SalesAnalyticsController` for unified detailed + summary (`sales_summaries`) analytics with anti-double-counting overlap detection and deterministic `BigDecimal` revenue growth (`confirmed`, `provisional`, `new_revenue`, `no_change`, `unavailable`).
- [x] Add adaptive monthly summary forecasting (`monthly-summary-v1`, 4 models including linear trend, 6+ months required, 3-month horizon) and daily-summary recorded forecasting in `RevenueForecasts`, `ForecastController`, and `forecasts.tsx` while preserving weekly 3-model forecasts.
- [x] Synchronize coverage intelligence, provisional growth, dataset type/frequency, and summary-dataset support across all 5 subagents (`Workflows`, `WorkflowEvidence`, `WorkflowPlan`, `WorkflowController`, `report.tsx`, `workspace.tsx`, `headquarters.tsx`).
- [x] Upgrade Sales Overview (`analytics.tsx`) with dual Recorded/Confirmed coverage bars, inline retroactive completeness confirmation, Provisional/Confirmed growth badges, Quick range presets (`7D`–`All data`), and `Quarter` grouping, plus Mira's Reporting completeness confirmation card in `imports/show.tsx`.
- [x] Verify with Pint, 145 Laravel tests (2,638 assertions including `DataCoverageAndAnalyticsTest`), `vp check`, `tsc --noEmit`, 30 Vitest tests, 29 `office-life` tests, `vp build`, and Headless Chrome E2E QA (`0` console errors, `0` exceptions, `0` failed requests).

## Headquarters display and lounge overlap fixes (15 December 2026)

- [x] Move the Business Planning Display to `[6,8..9]`, align its footprint and interaction points, and clear the conference door swing. Move the affected conversation pair one row south.
- [x] Align the lounge sofa seat anchors and sit/stand offsets to the cushion geometry. Sort each cushion base and backrest section independently.
- [x] Pass all 29 office tests, including the doorway regression and 15-minute collision simulation. Verify display selection and activity overlays in all three wall modes and both lounge seats through sit/stand in headless Chrome.
- [x] Pass TypeScript, targeted frontend checks and the production build.
- No remaining issues found in the targeted checks.

## Intelligent universal CSV ingestion & automated AI data processing

- [x] Add non-destructive additive migration `2026_12_15_001300_add_intelligent_csv_ingestion_tables` (`import_profiles`, `product_name_aliases`, `sales_summaries`, and `data_imports` ingestion columns) plus models (`ImportProfile`, `SalesSummary`, `ProductNameAlias`) and `BusinessLifecycle` tenant purge coverage.
- [x] Enhance `CsvFile` for preamble detection, multi-line delimiter detection, trailing delimiters, empty rows, repeated headers, and summary/total row detection; create `ValueNormalizer`, `CsvFileInspector`, and `DatasetClassifier` (Types A–G).
- [x] Build `MiraSemanticMapper` hybrid engine (reusable tenant-scoped `ImportProfile` lookup → deterministic English/Filipino + type-profile mapping with anti-confusion guards → optional sanitized Gemini/OpenAI semantic fallback with strict validation and graceful 429/401/malformed degradation).
- [x] Build `IdentifierResolver` (deterministic `SYN-...` Sale IDs, sequential `L1/L2` Line IDs, consistent `BIZ-SKU-...` internal SKUs preserving distinct product variants), `DataQualityAssessor` (deterministic 0–100 score + capabilities/limitations), and `SummaryDatasetImporter` (Types C–F into `sales_summaries` with overlap warnings).
- [x] Upgrade `ImportOptions`, `ImportReview`, `SalesImports`, `SalesImportController`, and `routes/businesses.php` for Smart Auto Import, auto-analysis trigger, formula-injection-safe rejected-rows CSV downloads, and 100% preserved manual import compatibility.
- [x] Redesign `imports/index.tsx` & `imports/show.tsx` (Smart Auto Import, Mira summary card, inline clarifications, audit table, Advanced Manual Mapping) and wire living HQ floor-drop Smart Auto Import & Mira live status sync (`workspace.tsx`, `headquarters.tsx`, `WorkflowController.php`).
- [x] Verify with Pint, 138 Laravel tests (`2,317` assertions including `IntelligentCsvIngestionTest`), `vp check`, `tsc --noEmit`, 30 Vitest tests, 28 `office-life` tests, `vp build`, and Headless Chrome Smart CSV E2E QA.

## Collision detection, character avoidance, and isometric depth overhaul

- [x] Audit and fix multi-tile isometric depth traps (`coffee` per-tile `[18..19, 6]`, `garden` per-tile `drawGardenBedPart` `[1..3, 15]`, `pool`/`opsMonitor`/`screen` center-plane `1.85`, and rogue high-depth shadows removed from multi-part fixtures in `office-art.ts` and `office-interior-art.ts`).
- [x] Re-align Reception and Employee Lounge 3-seater sofa cushion anchors (`office-map.ts`), split `bench` into `'base'`/`'back'` layers, refine sofa base/back planes (`-0.25`/`+0.26`), and add smooth seated depth transitions for sofas and benches (`office-scene.ts`).
- [x] Add rear-facing `behind` prop depth awareness in `propGrip()` (`office-characters.ts`, `office-scene.ts`) so held cups, plates, and books render between the character and kitchen counters/desks instead of on top of their back.
- [x] Upgrade `OfficeLife` (`office-life.ts`, `office-map.ts`) with strict `canStepBetween` + anti-overlap step guards, general `yieldToPeer` doorway/aisle local avoidance, bounded retry path recovery (`blockedCount`), clean `immediate` resets, and `debugState()` telemetry.
- [x] Extend `validateOffice()` (`office-validation.ts`) with anchor/obstacle/wall/multi-tile depth rules and enhance dev-only `OfficeDebug` (`office-debug.ts`) with live agent footprints, depth readouts, seat posture, and blocked counters.
- [x] Verify with `vp check`, `tsc --noEmit`, 30 Vitest tests, 28 `office-life` tests (including isometric depth invariants and a 15-minute / 9,000-tick accelerated simulation), `vp build`, Pint, 129 Laravel SQLite tests, refreshed `public/images/office-preview.webp`, and Headless Chrome visual QA across Kitchen, Lounge, Garden, Recreation, and full HQ.

## Advanced character arm animations, background music, and Conference Room redesign

- [x] Reconstruct 5-agent arm & hand animations with articulated 2-segment shoulder → elbow → wrist kinematics, far/near torso layering, smooth transition poses (`raise-start`, `sit-raise-start`, `sit-present`, `sit-point`, `sit-wave`), seated conference presentation, and accurate prop grips (`office-characters.ts`, `office-actions.ts`, `office-animation.ts`).
- [x] Compose original seamless-looping BIZMIND background music (`scripts/generate-bizmind-music.mjs` → `public/audio/bizmind-office-theme.ogg` + `.mp3`), replace legacy procedural SFX/ambient audio with singleton `OfficeMusic` (`office-audio.ts`), and simplify Office Settings to Environmental effects, Day and night cycle, and Background Music enable + volume (`office.tsx`, `office-scene.ts`).
- [x] Remove the 4 Conference Room north-wall blue glass panels (`glassEdges`) and render 4 walnut-framed pixel-art wall paintings (`Calm Mountain Dawn`, `Botanical Forest Diptych`, `Minimalist Mid-Century Abstract`) aligned to isometric wall perspective and Cutaway/Auto/Full wall modes (`office-map.ts`, `office-walls.ts`).
- [x] Merge the separate Conference Room planning board and presentation screen into one unified 2-tile **Business Planning Display** at `[5, 7..8]` (analytics chart + 3-column strategic planning board) with preserved `meeting` and `board` interactions and refreshed `public/images/office-preview.webp` (`office-map.ts`, `office-displays.ts`, `office-interior-art.ts`, `office-responses.ts`, `office-scene.ts`).
- [x] Verify with `vp check`, `tsc --noEmit`, 30 Vitest tests, 26 `office-life` tests, `vp build`, Pint, 129 Laravel SQLite tests (2,185 assertions), HTTP 200 audio asset checks, and headless Chrome visual/functional QA across Cutaway/Full walls, Office Settings persistence, and 5-agent Conference Room interactions.

## Office-themed UI/UX redesign, code-rendered pixel workforce, actual HQ preview, and sofa reconstruction

- [x] Export shared Canvas 2D character renderer (`drawCharacter`, `drawPortrait`, `wardrobe`) from `office-characters.ts` and build reusable `PixelWorkforceGroup` and `PixelAgentPortrait` components (`pixel-workforce.tsx`) with crisp integer pixel scaling and optional subtle idle blinking/breathing (disabled on auth pages and reduced motion).
- [x] Remove all AI-generated character portraits and fictional 3-room office banner files (`public/images/bizmind-workforce-portrait.*`, `bizmind-overview-banner.*`, `agents/*`) and replace Landing, Login, and Register visuals with the code-rendered pixel workforce.
- [x] Reconstruct all 3-seater sofas (`drawSofa`) and matching modern club armchairs (`drawChair`, `kind === 'lounge'`) with unified walnut-plinth construction, 3 equal inset seat/back cushions, full-height armrests, room-specific palettes (terracotta, sage green, warm camel), and corrected seated cushion anchors (`office-interior-art.ts`, `office-art.ts`, `office-map.ts`).
- [x] Create reproducible real-office preview generator (`scripts/capture-office-preview.mjs`), capture `public/images/office-preview.webp` directly from the updated Phaser HQ scene, and integrate into `businesses/show.tsx`.
- [x] Replace cyber-green dark mode and technical grid backgrounds with warm Daytime Office (`#f4f1ea`) and Nighttime Office (`#232522`) design tokens across `app.css`, `app.blade.php`, navigation, HQ toolbar/overlays, charts, landing, auth, and overview while preserving two-mode Light/Dark switching and Export dropdown fixes.
- [x] Verify with `vp check`, `tsc --noEmit`, 30 Vitest tests, 26 `office-life` tests, `vp build`, Pint, 129 Laravel SQLite tests, and headless Chrome visual/functional/responsive QA across `1280×720`–`2560×1440` + `390×844` mobile in Daytime & Nighttime modes.

## Brand identity, landing & overview redesign, office rendering fixes, and UI bug fixes

- [x] Create original BIZMIND connected-grid "B" monogram brand suite (`public/favicon.svg`, `public/images/app-icon.png`, `public/images/brand/*`) and integrate across nav, landing, auth, report print header, and favicon (`app-logo-icon.tsx`, `app-logo.tsx`, `app.blade.php`, `auth-simple-layout.tsx`, `workflows/report.tsx`).
- [x] Generate original 5-agent 2D pixel-art group portrait (`bizmind-workforce-portrait.webp`) and 5 matching individual portraits (`public/images/agents/*.webp`); replace old landing office screenshot and redesign `landing.tsx`.
- [x] Generate separate isometric working-environment banner (`bizmind-overview-banner.webp`) and replace oversized decorative `BIZMIND` text on `businesses/show.tsx` (plus responsive mobile header polish in `show.tsx` and `app-top-nav.tsx`).
- [x] Redesign Employee Lounge 3-seater sofa, matching lounge armchairs, and room orientation facing coffee table & TV (`office-interior-art.ts`, `office-art.ts`, `office-map.ts`, `office-life.ts`).
- [x] Fix Conference table (`2.25`) and Kitchen dining table (`1.85`) depth sorting, add split `'base'`/`'back'` multilayer near-facing chairs across the office, and eliminate floating/moving ambient pixels near TV stand, arcade floor, and Dev's office (`office-art.ts`, `office-interior-art.ts`, `office-map.ts`, `office-scene.ts`).
- [x] Rebuild `TableExport` and `ColumnVisibility` (`table-export.tsx`) with Radix UI `<DropdownMenu modal={false}>` so Export stays strictly closed on load/hover and opens/closes reliably on click, Escape, outside click, and CSV/JSON export.
- [x] Remove `System` theme option and Monitor theme icon across backend and frontend (`HandleAppearance.php`, `app.blade.php`, `use-appearance.tsx`, `theme-toggle.tsx`, `appearance-tabs.tsx`, `app-top-nav.tsx`), safely migrating legacy `'system'` values to `'light'`.
- [x] Verify with `vp check`, `tsc --noEmit`, 29 Vitest tests, 26 `office-life` tests, `vp build`, Pint, 129 Laravel SQLite tests, and headless Chrome visual/functional/responsive QA across Light/Dark and mobile/desktop viewports.

## Live Start → Mid → End office workflow & replay removal

- [x] Build rich Start → Mid → End live choreography (`workflow-stage.ts`, `office-life.ts`, `office-actions.ts`, `office-scene.ts`) with dataset handoffs, multi-turn Conference Room reviews with animated across-table `document` transfers (`sit-offer`/`sit-receive`) and active presenter animations, revision walk-backs, and a 5-agent All-Hands Executive Briefing celebration around the Conference table.
- [x] Enforce strict physical-location gating in Phaser and React (`office-scene.ts`, `office.tsx`, `office-bubbles.ts`, `headquarters.tsx`) so agents never say they are analyzing/reviewing or display work bubbles while walking outside their office or Conference chair (`Heading to office` / `On the way` / `Joining meeting` until physically seated).
- [x] Completely remove the Replay UI, controls, and state (`headquarters.tsx`, `office-life.ts`, `office-scene.ts`, `office-work-notes.ts`, `use-activity.ts`, `landing.tsx`) to focus purely on live execution.
- [x] Update Gemini Free Tier default to Google's active `gemini-3.5-flash-lite` model, configure Windows PHP CA bundle, and verify live Google Gemini run (`#23`, 4 real Google request IDs, `$0.00`).
- [x] Verify with `vp check`, `tsc --noEmit`, 27 Vitest tests, 25 `office-life` tests, `vp build`, and strict Chrome Start → Mid → End QA (`prematureViolationsCount: 0`, `replayCompletelyRemoved: true`, `maxOverflowPx: 0`, 0 console errors).

## Google Gemini Free Tier provider

- [x] Add `GeminiModels` (Free tier `gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-flash-lite-latest`, `gemini-flash-latest`) and `GeminiWorkflowProvider` (`v1beta` `generateContent` with structured JSON `responseSchema`, `thinkingConfig`, `x-goog-api-key` header, and `429` retry / error mapping).
- [x] Wire Gemini into `ProviderConfiguration`, `ProviderSettings`, `ProviderGateway`, `WorkflowBudget` (zero-cost free-tier settlement), `AiProviderController` (`?provider=gemini`), and `WorkflowController`.
- [x] Update Admin AI configuration, Analysis runs, Strategic reports, and AI Headquarters UI for Gemini (`Gemini · Live AI`), OpenAI, and Mock.
- [x] Verify with `GeminiProviderTest`, full SQLite & MariaDB suites, Pint, `vp check`, `tsc`, Vitest, `office-life`, and `vp build`.

## Recreation room correction & live AI execution observability

- [x] Audit Recreation Room clutter, unwanted console-side chairs, all 11 HQ rooms, and the verified root cause of the 1.19 s `Mock analysis #17` run.
- [x] Redesign Recreation Room into clear Arcade, Bookshelf/Plant, standing Console + TV, Billiards, and Chess zones; remove console-side chairs and preserve opposite chess chairs.
- [x] Support real uploaded business CSVs in `ProviderConfiguration` when live mode is unrestricted (`BIZMIND_OPENAI_SYNTHETIC_BUSINESS_ID=0`) while preserving synthetic-scope tests and failing explicitly without silent mock fallback.
- [x] Separate execution mode (`OpenAI · Live AI` vs `Mock · Test mode`) from transport status (`Sync: Live / Polling`), add truthful dependency waiting labels, queue worker banner, safe event descriptions, and interruptible mid-walk Phaser transitions.
- [x] Verify with frontend lint/typecheck/Vitest/office-life/build, Pint, SQLite & MariaDB test suites, Chrome visual/realtime-sync QA, and E2E journeys; restart local `workflows` queue worker.

## GitHub source handoff

- [x] Review the first commit for local credentials, private data, and generated files.
- [x] Configure the GitHub test runner to use SQLite and Node.js 24.
- [ ] Resolve the existing PHPStan findings and verify the full GitHub Actions suite passes.

## Headquarters room follow-up

- [x] Review the owner screenshots and audit room layouts, fixture approaches and seat facing.
- [x] Rebuild conference and lounge furnishings from the Data Engineering art standard, align the garden bench, and correct the west landing projection.
- [x] Verify all rooms and the reported interactions in Chrome and rerun business regression checks.

## Headquarters V1.1.4

- [x] Research references, audit all rooms and doors, reproduce the three reported areas in Chrome, and checkpoint V1.1.3.
- [x] Draw the baseline and proposed plans and verify proposed access from the west arrival landing.
- [x] Owner approved the proposed layout and significant door changes.
- [x] Implement the approved walls, entrances, Operations attachments and garden planting.
- [x] Verify structured environmental validation and integrate the development overlay.
- [x] Verify rendered layout, door traversal, idle interactions and business workflow regression locally.
- [ ] Owner reviews the completed V1.1.4 office on local Artisan.

## Headquarters V1.1.3

- [x] Research the artistic and technical references, inspect the running office, and checkpoint the V1.1.2 baseline.
- [x] Replace tile-framed walls, integrate glazing and hinge the door leaves.
- [x] Verify the furnished room, isolated asset gallery, placements and browser workflow.
- [x] Owner approved the sample, gallery and complete floor plan.
- [x] Roll out the furniture library and verify the revised layouts against the placement and navigation tests.
- [x] Verify the full office and task-driven animations in Chrome, then record the release checks.
- [ ] Owner reviews the completed V1.1.3 rollout on local Artisan.

## Headquarters V1.1.2 premium interior

- [x] Audit Data Engineering, capture the baseline and document the proposed floor plan.
- [x] Build Mira's sample room and inspect the workstation, bookshelf and assignment transition in Chrome.
- [x] Owner approved the sample and floor plan in the V1.1.3 review.
- [x] Remaining furniture and room revisions delivered in V1.1.3.

## Headquarters architectural and action rework

- [x] Audit the rendered office and make an isolated Git checkpoint.
- [x] Reorganize circulation and walls, validate the layout, and preserve all room destinations.
- [x] Refine materials, furniture, seat anchors and depth sorting. Add a development-only layout overlay.
- [x] Add staged actions, timed seating and attached props. Verify work priority and zero-cost idle behavior.
- [x] Inspect all room captures and record representative actions in Chrome.
- [ ] Owner review on the local installation.

## Headquarters dialogue and expressive animation

- [x] Add viewport-aware bubble placement, typography, tails, queueing and animation settings.
- [x] Add contextual conversations, relationships, concurrent groups, directional reactions and prop handoffs.
- [x] Connect responsive furniture, activity suggestions, conversation history and saved workflow cues.
- [x] Verify conversations, handoffs and recorded review in Chrome. Save screenshots and an office clip.

## Headquarters V1.1

- [x] Audit the existing Headquarters, capture the browser baseline and save a pre-change checkpoint.
- [x] Add furnished departments, operational doors, collision boundaries and selectable wall visibility.
- [x] Add character art, directional poses, object interactions, shared activities and seven local needs.
- [x] Show actual task states and recorded reviews through the existing workflow feed.
- [x] Add camera navigation, fullscreen and browser-local environmental and sound options.
- [x] Pass the local browser walkthroughs, frontend and backend regression suites, and review the captured office and replay.
- [ ] Owner review on the local installation.

## Phase 00

- [x] Inspect workspace and available tools.
- [x] Review feasibility, requirements, compatibility and technical risks.
- [x] Design architecture, main flow, tenant schema and five-agent collaboration.
- [x] Design initial provider routing, security boundaries and cost controls.
- [x] Propose MVP scope, advanced release scope and milestone acceptance criteria.
- [x] Outline research, evaluation and tests.
- [x] Prepare Phase 01 plan and native Codex specialist proposal.
- [x] Record project owner approval of the plan and Phase 01 start.

## Phase 01 queue

- [x] Verify authorized Composer and Node.js installation path and patched runtimes.
- [x] Establish public-directory protection and local Git.
- [x] Scaffold and build Laravel 13 with React, Inertia and Tailwind.
- [x] Provision dedicated MariaDB development and test schemas and verify migrations.
- [x] Exercise authentication and verification flows.
- [x] Implement business models, membership policies, business switching and audit coverage.
- [x] Run foundation acceptance checks and assess the Phase 02 gate.
- [x] Record project owner approval before starting Phase 02.

## Phase 02

- [x] Migrate the tenant catalog, imports, quality reports, sales and line items in development and test.
- [x] Add catalog management and saved sales views with source provenance.
- [x] Implement private CSV uploads, mapping, validation previews and transactional commit.
- [x] Verify duplicates, stale previews, rollback, access policies and concurrent confirmation.
- [x] Verify the three synthetic industry fixtures and the Chrome import journey.
- [x] Fix the Windows Artisan upload failure, verify browser imports and document the sample walkthrough.
- [x] Record project owner approval before starting Phase 03.

## Phase 03

- [x] Add tenant-scoped analytics snapshots in development and test.
- [x] Calculate sales, revenue, average transaction, growth, costs and catalog rankings with exact decimal arithmetic.
- [x] Distinguish confirmed zero-sales dates from incomplete coverage and preserve source provenance.
- [x] Deliver day, week, month and year charts with date and source filters and accessible data tables.
- [x] Verify hand-calculated fixture totals, tenant access, snapshots and the Chrome dashboard journey.
- [x] Record project owner approval before starting Phase 04.

## Phase 04

- [x] Implement deterministic weekly baselines, a chronological holdout and data sufficiency.
- [x] Connect the business forecast dashboard and saved results to revision-pinned analytics.
- [x] Verify the forecast engine, tenant isolation, browser and MariaDB migration.
- [x] Record owner approval before starting Phase 05.

## Phase 05

- [x] Persist tenant-scoped workflows, task claims, events, usage and strategic plans.
- [x] Connect five runtime roles through the mock provider, evidence validation and bounded review.
- [x] Add owner controls, progress replay, queue recovery and saved plan viewing.
- [x] Verify mock workflows, limits, tenant isolation and recovery in automated tests and Chrome.
- [x] Record owner approval before starting Phase 06.

## Phase 06A

- [x] Add platform-only Mode A settings and encrypted credential lifecycle.
- [x] Add the OpenAI adapter, bounded usage and a synthetic diagnostic.
- [x] Verify the configuration and adapter path with simulated provider responses.
- [ ] Complete the separately authorized synthetic live smoke test.

## Phase 07A

- [x] Add tenant-authorized Reverb notifications and durable event replay.
- [x] Build the optional Phaser office with five original agent sprites and accessible inspection.
- [x] Verify live updates, reconnect, replay, tenant authorization and operation with HQ disabled.
- [x] Record approval before starting Phase 08A.

## Phase 08A

- [x] Add owner-managed staff and viewer invitations with verified-email acceptance.
- [x] Deliver report history, pinned supporting evidence and a print layout.
- [x] Verify the synthetic import-to-report journey and invited member access.
- [ ] Complete the separately authorized live OpenAI MVP acceptance check.
- [x] Record owner approval for Phase 09 on 12 December 2026.

## Phase 09

- [x] Run full Laravel and MariaDB coverage, including import-to-report results for all three target business types.
- [x] Measure the maximum-row CSV and Headquarters replay, then verify the optimized query counts and behavior.
- [x] Recheck local security boundaries, dependency audits and Chrome walkthroughs.
- [x] Document the benchmark, forecast scores and owner walkthrough.
- [ ] Obtain consent and recruitment approval for formal participant evaluation.
- [x] Record owner approval for Phase 10 on 12 December 2026.

## Phase 10

- [x] Document repeatable local setup, deployment prerequisites, and backup and recovery.
- [x] Verify a database and private-file restore using a separate synthetic installation.
- [x] Finalize technical diagrams, research evidence and limitations.
- [x] Prepare the defense presentation, sample datasets and final walkthrough, then rehearse the demo.
- [ ] Obtain hosting authorization and verify the selected public environment.

## Phase 11

- [x] Record owner approval for the HQ expansion after core local verification.
- [x] Expand the Phaser floor with kitchen, dining, lounge, recreation, bookshelves, garden and interaction points.
- [x] Add five local personalities, configurable simulated needs, scheduled breaks and conversations.
- [x] Keep business task priority, replay and tenant authorization when opening the office before or during a run.
- [x] Verify the expanded floor in Chrome, rerun the core workflows and record results.

## Business lifecycle

- [x] Add owner-only archival, restoration and reauthenticated permanent deletion to business management.
- [x] Protect running analysis, keep shared budgets intact and retry private-file cleanup after commit.
- [x] Verify tenant isolation, database constraints, storage failures and the browser lifecycle.

## Headquarters business workspace

- [x] Bring CSV staging, mapping, preview, commit, sales records and catalog into Headquarters.
- [x] Show saved sales analytics, forecasts, pinned analysis runs and strategic plans in Headquarters.
- [x] Support common CSV separators and suggest forecast dates from the selected sales source.
- [x] Pin source scope for mock runs and verify the local DailyMart Retail forecast.
- [x] Verify the same-page upload, forecast, real queue processing, replay and report in Chrome.

## Project interface refresh

- [x] Review the public, account, business, Headquarters, reporting, and administrative interfaces.
- [x] Apply the shared pixel theme, light and dark palettes, and responsive navigation.
- [x] Add direct Headquarters entry and guide the CSV flow from mapping to review and commit.
- [x] Verify the refreshed theme and the upload, forecast, plan, print, and invitation workflows.

## Business banner and flexible CSV import

- [x] Replace the business overview office illustration with the BIZMIND wordmark and clarify the Headquarters action.
- [x] Detect common delimited exports and provide layout, encoding, date and number controls.
- [x] Stream uploads and validate ledger rows in tenant-scoped batches with configurable request limits.
- [x] Pin an uploaded file to the Data Engineer and verify the queued workflow and source-scoped results.
- [x] Verify large uploads, localized exports, authorization and transactional rollback.

## Automatic forecast history

- [x] Select the latest usable completed week from available history.
- [x] Add a labeled, revision-pinned recorded-sales estimate for an unconfirmed source.
- [x] Verify the actual DailyMart export and preserve the confirmed coverage rule for business workflows.

## Living Pixel Office Redesign, Character Art & Real-Time Sync

- [x] Audit tile map, furniture, sprites/portraits, local DB workflow timings, Reverb/polling transport, and provider routing.
- [x] Redesign the 22 × 17 isometric master floor plan (5 back offices, Main Corridor, Operations with live telemetry console, Central Conference Room, Kitchen & Dining, Lower Corridor, Garden, Lounge, Recreation) with 0 validation issues across 11 rooms and 303 reachable tiles.
- [x] Upgrade all five subagents to 1:1 crisp `36×52` directional sprites and dedicated `48×48` front-facing executive pixel portraits with distinct faces, hairstyles, accessories, and professional attire.
- [x] Fix hardcoded HQ mock override in `WorkflowController`, add additive millisecond timing migration (`2026_12_14_001200_add_workflow_timing_precision`), expand zero-payload `HqActivityAvailable` notifications, implement 450 ms adaptive active polling and latency measurement in `useActivity`, and keep Phaser mounted across workflow transitions.
- [x] Add fast-run replay controls (`0.25×`/`0.5×`/`1×`/`2×`, pause/resume, step, separate actual duration readout, and live-run interruption notice).
- [x] Verify lint, TypeScript, 27 Vitest tests, build, 22 office tests, Pint, 126 SQLite tests, 10 MariaDB tests, live sync timing QA, multi-viewport QA, and Chrome E2E (`pixel-theme`, `hq-workspace`, `hq`, `workflow`, `forecast`).
- [ ] Owner reviews the redesigned pixel office, portraits, and real-time workflow sync on local Artisan (and optionally starts Reverb via `php artisan reverb:start` for sub-100 ms WebSocket push).

## Unified AI Headquarters and top-navigation redesign

- [x] Audit pre-redesign shell, Phaser scaling, duplicate status cards, viewport overflow and existing WIP artifacts.
- [x] Replace permanent vertical sidebar with compact 48 px horizontal top bar (`AppTopNav`), tenant-scoped `navBusinesses` switcher, `Ctrl+K` command palette and mobile sheet across all authenticated routes.
- [x] Rebuild AI Headquarters into a single-viewport (`100dvh`) desktop workspace with safe `ResizeObserver` + `setParentSize` Phaser scaling, seamless `#222b37` backdrop and consolidated toolbar.
- [x] Consolidate duplicate status panels into a 5-agent horizontal workforce bar and a collapsible 4-tab contextual inspector (`Agent`, `Activity`, `Rooms`, `Workflow`) with `Conference`/`Operations` quick jumps.
- [x] Replace stacked lower sections with a bottom Business Workspace Dock and expandable overlay drawer preserving mounted Phaser state, CSV floor drop, analytics, forecasts and printable strategic plans.
- [x] Verify lint, TypeScript, 27 Vitest tests, production build, 22 office simulation tests, Pint, 125 Laravel SQLite tests, 10 MariaDB tests, multi-viewport/cross-page/print Chrome QA and Chrome E2E journeys (`pixel-theme`, `hq-workspace`, `hq`, `workflow`, `forecast`).
- [ ] Owner reviews the unified AI Headquarters redesign on local Artisan and decides whether to update legacy `phase02-browser.mjs mvp` print selector (`[data-slot="sidebar-wrapper"]`).

## System-wide UI and UX pass

- [x] Review every page, layout and Headquarters component.
- [x] Add shared status badges, callouts, skeletons, theme toggle and workspace sidebar navigation.
- [x] Improve the landing, business, member, import, analytics, forecast, workflow, report and Headquarters screens.
- [x] Verify lint, types, build, 125 Laravel tests, 22 office tests, and the Chrome `pixel-theme` and `hq-workspace` journeys.
- [ ] Owner reviews the refreshed interface on local Artisan.

## Actionable strategic plans and workspace guidance

- [x] Review account roles, import, forecast, agent workflow, report publication and provider boundaries.
- [x] Guide owners, staff and viewers to their next available Headquarters action.
- [x] Add data readiness, measured baselines, suggested owners, timelines, checks and decision rules to reviewed recommendations.
- [x] Keep older reports readable and publish an updated local mock plan from the verified DailyMart export.
- [x] Verify the complete browser flow, printed reports, tenant roles, and automated regression suites.

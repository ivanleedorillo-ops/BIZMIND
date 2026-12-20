# BIZMIND V1.6.3 — Strategic Intelligence Refinement, Forecast Disclosures & Public Sync Workflow

**Date:** 19 December 2026  
**Status:** Implemented and verified via automated offline/Mock/MariaDB/frontend/website QA (independent live-provider evaluation and deployment remain pending owner approval).

---

## 1. Root Causes Resolved from Run #113 Evaluation

1. **Blank Channel & Category Trajectory Margins (`GM %` & `After-ship %`):**
    - **Root cause:** `CustomerIntelligence::dimensionTrajectories()` emitted `current_gross_margin_pct` and `current_after_shipping_margin_pct`, whereas `resources/js/components/reports/report-types.ts` and `report-sections.tsx` read `current_gross_margin` and `current_after_shipping_margin` without `_pct`.
    - **Fix:** Updated frontend bindings (preserving backward-compatible fallback for older saved reports), added explicit `gross_margin_unavailable_reason` and `after_shipping_margin_unavailable_reason` metadata in `CustomerIntelligence.php`, added clear table formula footnotes, and added `trajectory_margin_reconciliation` verification in `StrategicReportValidator`.
2. **Mixed Multi-Year Unit-Cost Methodology & Financial Materiality Ranking:**
    - **Root cause:** `TradingIntelligence::historicalCostChange()` previously preferred `exact_cost_regime` and fell back to `weighted_annual_unit_cost`, resulting in incomparable unit-cost bases and denominators across SKUs in the same table.
    - **Fix:** Standardized the primary multi-year comparison across every eligible SKU on **Annual Quantity-Weighted Unit Cost (`Total Eligible COGS ÷ Total Eligible Positive Quantity`)** across non-overlapping earliest and latest eligible calendar years capped at the analysis cutoff (`<= $to`), preserving exact endpoint cost regimes separately under `endpoint_regime`. Added explicit `estimated_cost_impact = comparable_units × observed_unit_cost_change` (labeled explicitly as a modeled estimate, never a realized accounting loss or proven supplier inflation), ranked by evidence-based financial materiality, and added category-level materiality rollups (`historical_cost_pressure_by_category`).
3. **Imbalanced 30-60-90 Day Strategic Roadmap (7 / 1 / 0):**
    - **Root cause:** `WorkflowPlan::buildRoadmap()` placed all `investigate_*` and most channel recommendations into `First 30 Days`, leaving Days 61–90 empty.
    - **Fix:** Sequenced urgent diagnostics into **First 30 Days (Diagnose & Stabilize)** (capped cleanly at `<= 4` focused actions), operational and commercial pilots into **Days 31–60 (Implement & Measure)**, and evidence-grounded evaluation/scaling governance checkpoints derived from approved initiatives into **Days 61–90 (Evaluate, Scale, or Adjust)** with justification, KPI references, and explicit Go/Adjust/Stop decision rules.
4. **Cross-Section Contradictions & Quality Gaps:**
    - **Single Authoritative Review Schedule:** Introduced `WorkflowPlan::reviewCheckpoint()` used across Recommendations, Roadmap, KPI Framework, and Risk Register (eliminating the Cold Brew Day 7 vs. Day 14 mismatch permanently) and enforced it via `review_schedule_consistency` in `StrategicReportValidator`.
    - **Credit-Note Disambiguation:** Distinguished `Company-wide credit notes (selected period)`, `Company-wide credit notes (multi-year history)`, and `Category credit-note ratio: <Category> (<credits> credits / <purchases> purchases)` with explicit scope and denominators.
    - **KPI Attribution:** Prevented generic company-wide KPIs from defaulting to `review_major_account`, assigning them to `'company_baseline'` or genuine company-level recommendations while adding dedicated account-level KPIs for `review_major_account`.
    - **Risk Register Completeness:** Added deterministic risk entries for fulfillment/shipping hotspots, category credit-note concentration, and multi-year unit-cost margin compression.
    - **Formatting Hygiene:** Added `ensurePeriod()` in `report-sections.tsx` and `formatting_and_unit_hygiene` in `StrategicReportValidator` to eliminate accidental double periods (`..`) and irregular spacing.
5. **Forecast Reliability Disclosures & Short-Window Usability:**
    - Preserved the exact V1.6.2 8-model causal forecast engine (`weekly-net-revenue-v2`) and Clifton MAE (`GBP 2,393.41`) / MAPE (`45.75%`).
    - Added prominent `uncertainty_disclosure` for elevated MAPE (`>= 25%`), explicit `seasonal_warning` on the `Recent operating regime holds` 12-week annualization scenario, a 4-way `analytical_boundaries` strip separating Confirmed Actuals, Statistical Point Forecast, Historical Error Range, and Conditional Scenarios, and default-collapsed (one-click expandable, print-visible) historical multi-year context on short reporting windows (`<= 45` days).

---

## 2. Permanent Public Documentation & GitHub Pages Synchronization Workflow

- Added offline deterministic audit script [scripts/check-public-sync.mjs](../scripts/check-public-sync.mjs) (`npm run sync:check`), policy guide [docs/PUBLIC_SYNC_POLICY.md](PUBLIC_SYNC_POLICY.md), and a permanent governance rule in [AGENTS.md](../AGENTS.md).
- Synchronized `README.md`, `CHANGELOG.md`, `website/package.json`, `website/src/components/HeroSection.tsx`, `website/src/components/FeaturesSection.tsx`, `website/src/data/features.ts`, `website/src/data/updates.ts`, and `website/src/data/roadmap.ts` for V1.6.3 while preserving the BIZMIND Pixel Office identity, `Imagine, Plan, Build.` motto, and manual-only `.github/workflows/pages.yml` trigger.

---

## 3. Verification Summary

- **Public Sync Audit:** `node scripts/check-public-sync.mjs` (`npm run sync:check`) — **18/18 checks passed** (version alignment, `SalesAnalytics::VERSION = 11`, `20` deterministic validator checks, `25` repository doc links verified, `Imagine, Plan, Build.` motto preserved, manual-only `.github/workflows/pages.yml` confirmed, zero private/sensitive files in `website/`).
- **Backend Code Style:** `php vendor/bin/pint --test` — **passed** on all 10 modified PHP files.
- **Backend SQLite Suite:** `php artisan test` — **231/231 tests passed** (`4,967` assertions, `0` failures, `0` errors), including expanded V1.6.3 Clifton regression assertions in `tests/Feature/AdvancedStrategicIntelligenceTest.php`.
- **Backend MariaDB Integration Suite (`phpunit.mariadb.xml`):** `php vendor/bin/phpunit -c phpunit.mariadb.xml` against isolated `bizmind_test` (`10.11.16-MariaDB`, `37` tables, `31` migrations, hard DB-user isolation from `bizmind_dev`) — **12/12 tests passed** (`243` assertions, `4.69s`, `0` failures, `0` errors). Read-only before/after checks confirmed `bizmind_dev` row counts remained completely unchanged (`users: 3`, `businesses: 25`, `data_imports: 27`, `transaction_items: 13,440`, `sales_summaries: 2,639`, `ai_workflows: 25`, `strategic_plans: 25`). Schema and migrations are unchanged from V1.6.2 (`0` new migrations).
- **Frontend & Office Verification:** `tsc --noEmit` (**0 errors**), `vp check` (**0 warnings / 0 errors** across 212 files, 289 formatted files), Vitest (**49/49 tests passed** across 4 test files, including new V1.6.3 rendering tests in `report-rendering.test.tsx`), `node --test tests/Frontend/office-life.test.mjs` (**29/29 passed**), and `vp build` (**passed**).
- **Official GitHub Pages Website (`website/`):** `npm run typecheck` (**0 errors**), `npm test` (**7/7 Vitest tests passed**), `npm run build` (**passed**, 15 public-safe assets synced).
- **Isolated Headless Chrome & A4 PDF QA:** Seeded an isolated temporary SQLite workspace from the unchanged Clifton CSV (`SHA-256: a4eda8a67cc99ee45abbe567a97e6dbbab076c540fcbdb40d0cbddcfcee611b8`), executed a Mock V1.6.3 workflow, and passed **18/18 live browser checks**: `0px` horizontal overflow in Light and Dark modes, `9/9` populated Channel & Category trajectory margin rows (`0` blank cells), standardized weighted annual unit-cost materiality table and `House Blend Wholesale` rollup (`GBP 25,426.93`), balanced 30-60-90 Roadmap, expanded Risk Register, elevated MAPE uncertainty disclosure (`45.75%`), 4-way analytical boundaries, seasonal annualization warning, zero accidental double periods (`.. `), default-collapsed historical context on 30D Sales Overview, A4 PDF generation across Executive Overview (`3` pages), Comprehensive Report (`45` pages), and Action Plan (`10` pages), Desktop (`1440×900`) and Mobile (`393×852`) GitHub Pages Light/Dark `0px` overflow, and `0` console errors, `0` page exceptions, and `0` failed HTTP requests.
- **Preservation & Scope:** Zero live Gemini/OpenAI API calls, zero database migrations, zero modifications to `tests/Fixtures/Sales/clifton_severn_sales_2021_2025.csv`, zero commits/pushes, and `.github/workflows/pages.yml` remains manual-only (`workflow_dispatch`).

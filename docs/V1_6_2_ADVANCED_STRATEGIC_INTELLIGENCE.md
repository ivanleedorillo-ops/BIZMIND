# BIZMIND V1.6.2 — Advanced Strategic Intelligence, Historical Context, Forecast Reliability & Enterprise Report Refinement

**Date:** 18 December 2026  
**Baseline:** Preceding V1.6.1 checkpoint (`2b03e4d`, 228 SQLite tests / 12 MariaDB tests / 46 Vitest / 29 office tests; independent Clifton Gemini Run #104 baseline: 99/100 Sales Overview, 83/100 Strategic Plan, 91/100 combined)  
**Calculation versions:** `SalesAnalytics::VERSION = 11`, `RevenueForecasts` weekly specs `weekly-net-revenue-v2` / `weekly-recorded-sales-v2` (with backward-compatible `isRecorded()` helper for legacy `v1` records)  
**Schema migrations added:** None (zero destructive database changes; all prior saved reports, snapshots, imports, and usage logs remain immutable).

---

## 1. Confirmed Root Causes Investigated Before Editing

1. **Leap-year provisional horizon discrepancy:** `BusinessIntelligenceEngine::collectGranularData()` built its coverage lookup window with `new SalesWindow($from, $to, ...)` without passing `$preset`, so `previousFirstDay` defaulted to 365 days before `$from` (`2024-01-02`) instead of the calendar-year start (`2024-01-01`) during leap years. `confirmedDates` dropped `2024-01-01`, causing `StrategicDiagnostics`'s `12m` horizon to show `365/366` confirmed days (`provisional`) while `full_window` showed `confirmed`.
2. **Misleading seasonality wording under restricted modes:** `BusinessIntelligenceEngine` evaluated `seasonality_eligible` only against selected window days (`$metrics['days'] >= 730`), causing `WorkflowPlan` to emit `"This dataset spans less than two full years (365 days)"` even when 5 full calendar years of committed history existed.
3. **Primary-window-only unit-cost blind spot:** `TradingIntelligence::analyze()` queried only `[$from, $to]`, missing multi-year unit-cost inflation and margin compression under Automatic 12-month analysis mode.
4. **Missing structured regional/channel shipping hotspots, credit-note intelligence, and channel/category annual trajectories:** Dimensional shipping rates, credit-note-to-purchase ratios (with peak-year tracking and explicit denominators), and year-over-year channel/category mix shifts were not exposed as deterministic intelligence sections or compact validated evidence items.
5. **Limited weekly rolling-origin forecast candidate pool and missing structural-change notice:** Weekly rolling-origin evaluation tested only 5 candidates (`naive`, `moving_average`, `exponential_smoothing`, `trend_drift`, `seasonal_naive`), yielding MAE GBP `2,528.81` on Clifton's 49 rolling origins without causal regime-shift detection or separated conditional operating scenarios.
6. **Legacy currency wording and KPI unit alignment:** `WorkflowPlan.php` contained 12 occurrences of `"gross profit dollars"` / `"margin dollars"` (and 1 in `BusinessIntelligenceEngine.php`) that appeared on non-USD (`GBP`, `PHP`, `JPY`) reports; `review_fulfillment_cost` paired total mapped shipping with a `"Shipping per shipment"` target even when shipment counts were absent; `Net revenue (periodic)` paired a monthly average baseline with `Weekly & Monthly` frequency.
7. **Partial-period CSV export metadata gap:** `bizmind-period-profitability.csv` in `customer-intelligence.tsx` exported period labels and financial columns without actual start/end dates, aggregation level, full/partial indicator, or coverage status.
8. **Selected-period Sales Overview historical account context:** Viewing a single calendar year (e.g., 2025) on Sales Overview hid multi-year annual account comparison because `SalesAnalyticsController::data()` only sent the selected-window `customer_intelligence`.

---

## 2. Implemented Upgrades

### Phase 1 & 8 — Unified Reporting Scope & Leap-Year Coverage Consistency

- **`app/Services/Analytics/BusinessIntelligenceEngine.php`**: Fixed `collectGranularData()` to span `$coverageStart = min($previousFrom, $from)` through `$to` (including `confirmed_zero_dates`). Established canonical 7-scope `comparison_scopes` (`primary`, `previous`, `history`, `forecast_training`, `forecast_validation`, `forecast_projection`, `latest_actuals`) and separated `selected_seasonality_eligible` from `seasonality_eligible` (`max($days, $historyDays) >= 730`).
- **`app/Services/Analytics/GrowthComparison.php` & `SalesAnalytics.php` (`VERSION = 11`)**: Added `equal_calendar_length` and `calendar_day_difference` metadata with explicit leap-year disclosure (`365 days vs 366 days`) while keeping confirmed full calendar-year comparisons `confirmed`.
- **`app/Services/Analytics/StrategicDiagnostics.php`**: Enriched horizons with `comparison_method`, `current_from/to`, `previous_from/to`, `calendar_length_note`, `previous_window_days`, and `equal_calendar_length`. Explicitly tagged within-window half-split product momentum as `comparison_method: 'within_window_half_split'` with exact half dates so it is never conflated with annual YoY growth.

### Phase 2 — Multi-Year Unit-Cost & Profitability Intelligence

- **`app/Services/Analytics/TradingIntelligence.php`**: Added optional `?string $historyFrom = null` capped strictly at `<= $to` (zero future leakage). Computes `historical_cost_changes` using hybrid exact-regime and quantity-weighted calendar-year unit costs (`COGS / quantity`, positive quantities only, `>= 2` lines per side, both increases and decreases, margin shift in pp, and realized price shift) while maintaining non-overlapping dates (`before.to < after.from`) and exact BigDecimal reconciliation (`after - before === change`).

### Phase 3, 4 & 5 — Channel/Category Trajectories, Fulfillment Hotspots, Credit Intelligence & Historical Dashboard Context

- **`app/Services/Analytics/CustomerIntelligence.php`**:
    - Added per-period export metadata (`actual_start`, `actual_end`, `aggregation_level`, `period_completeness`, `coverage_status`) to `years`, `quarters`, and `months`.
    - Added `comparison.trajectories` (`channel`, `category`, `region`) with `prior_revenue`, `current_revenue`, `change`, `growth_pct`, honest `growth_status` (`newly_observed` when prior = 0 without divide-by-zero), mix-share shift, gross margin change, and after-shipping margin.
    - Added `shipping_risks` (`by_region`, `by_channel`, `hotspots` for `>= 8%` shipping rate and `>= 5%` revenue share, prior-year shipping rate change, and explicit non-carrier-data caveat).
    - Added `credit_intelligence` (overall totals, explicit `denominators`, breakdowns by category/product/channel/region/year, per-category `peak_year` and `latest_year`, `top_exposure`, and explicit non-causal disclaimer).
- **`app/Http/Controllers/SalesAnalyticsController.php` & `resources/js/pages/businesses/analytics.tsx`**: Surfaces separately labeled `historicalCustomerContext` (strictly `<= $snapshot->date_to`) when viewing a selected single-year period on multi-year data, keeping primary KPI cards untouched and preserving source-scoped account privacy.

### Phase 6, 7 & 9 — Rolling-Origin Forecast Candidates, Evidence Validation & Report Consistency

- **`app/Services/Forecasting/RevenueForecastEngine.php` & `RevenueForecasts.php`**:
    - Added 3 strictly causal, zero-leakage rolling-origin weekly candidates evaluated on identical origins and 4-week horizons:
        1. `recent_moving_average` (_Twelve-week moving average_)
        2. `damped_trend` (_Damped Holt trend_, α=0.25, β=0.10, φ=0.80, non-negative floor when history is non-negative)
        3. `regime_aware_ses` (_Regime-aware exponential smoothing_, causal trailing 12w vs prior 40w shift ≥20% strictly `< origin`)
    - Added strictly causal `detectStructuralChange()` evaluating trailing `12w vs 40w`, `26w vs 52w`, and season-aligned `52w vs 52w` shifts (strictly inside the training series) and surfaced `structural_change` in forecast payloads and report interpretation.
    - Added conditional operating scenario (`Recent operating regime holds`) clearly separated from statistical point forecasts.
- **`app/Services/Workflows/WorkflowEvidence.php` & `WorkflowOutput.php`**: Exposed 5 compact validated scalar evidence items (`trading.historical_unit_cost_change`, `sales.shipping_hotspot_region`, `sales.shipping_hotspot_channel`, `sales.credit_exposure_category`, `sales.category_annual_gain`) to the existing 5-agent workflow without adding agents, extra API calls, or raw customer identifiers.
- **`app/Services/Workflows/WorkflowPlan.php`**:
    - Updated Executive Summary to surface high-magnitude material findings (annual contraction, major account decline, multi-year unit-cost pressure, fulfillment hotspots, credit concentration, profitable channel growth) cleanly.
    - Fixed seasonality note wording to separate primary window span from multi-year historical span.
    - Eliminated all legacy `"gross profit dollars"` / `"margin dollars"` wording.
    - Aligned `review_fulfillment_cost` KPI to measured `Shipping share of net revenue (%)` + mapped shipping total (noting shipment counts must be collected first before tracking per-shipment cost), aligned `Monthly average net revenue` to `{currency} / month`, and added `investigate_credit_exposure` and multi-year `investigate_unit_cost` playbooks.
- **`app/Services/Workflows/StrategicReportValidator.php`**: Expanded deterministic validation from 14 to **17 checks**, adding `semantic_evidence_alignment` (strips null-value citations and mismatched negative annual citations on positive gain findings), `currency_terminology_hygiene`, `kpi_unit_alignment`, and BigDecimal non-overlapping date reconciliation across `historical_cost_changes`.

### Phase 10 — Partial-Period CSV Exports & Presentation / PDF QA

- **`resources/js/components/customer-intelligence.tsx`**: Extended `bizmind-period-profitability.csv` with `Actual start`, `Actual end`, `Aggregation level`, `Period completeness`, and `Coverage status` while keeping all numeric columns intact; clearly labels partial period spans in the UI.
- **`resources/js/components/reports/report-types.ts`, `report-sections.tsx`, & `resources/js/pages/businesses/workflows/report.tsx`**: Added A4 print-safe, Light & Dark mode tables/callouts for Canonical 7-Scope Analysis Periods, Within-Window Half-Split Momentum labeling, Multi-Year Observed Unit-Cost Changes, Channel & Category Annual Trajectories, Regional & Channel Fulfillment Risk Hotspots, Credit-Note & Returns Exposure, and Causal Structural-Change Notices.

---

## 3. Verified Clifton Regression Benchmark (Unchanged CSV Fixture)

Fixture `tests/Fixtures/Sales/clifton_severn_sales_2021_2025.csv` (SHA-256 `a4eda8a67cc99ee45abbe567a97e6dbbab076c540fcbdb40d0cbddcfcee611b8` unchanged):

| Metric / Capability                                        | Verified V1.6.2 Result                                                                                                                                                                              |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Primary 2025 Net Revenue (Automatic mode)                  | **GBP 347,356.70** (Gross profit GBP 140,552.33, Gross margin 40.46%)                                                                                                                               |
| Leap-year 2024 vs 2025 coverage (`full_window` & `12m`)    | **Confirmed** on both horizons (`365/365` vs `366/366` confirmed days, `equal_calendar_length: false`)                                                                                              |
| Seasonality disclosure                                     | Distinguishes 365-day primary window from **5 calendar years** (`2021-01-01` to `2025-12-31`, `1,826` days)                                                                                         |
| Multi-year unit-cost pressure (`2021 → 2025`)              | `Decaf House 1kg`: GBP `8.2600 → 11.0400` (**+33.66%**); `Clifton Espresso 1kg`: **+28.33%**; `Severn Filter 1kg`: **+26.86%**                                                                      |
| Fulfillment hotspots (2025)                                | `London & South East`: **10.12%** (GBP `11,988.83`); `Online DTC`: **11.44%** (GBP `2,501.72`)                                                                                                      |
| Credit-note intelligence (`2021–2025`)                     | `46` credit notes / `4,478` completed purchases (`1.03%`); `Cold Brew & RTD`: `16 / 339` (**4.72%**, peak `2023` at **9.41%**, `2025` at `1.44%`)                                                   |
| Annual channel & category trajectories (`2024 → 2025`)     | `Hospitality & Hotels` `+GBP 18,420.70`, `Online DTC` `+GBP 6,803.08`, `Equipment Service & Parts` `+GBP 11,432.34`, `Wholesale Cafes` `-GBP 144,922.77`, `House Blend Wholesale` `-GBP 159,702.77` |
| Rolling-origin weekly forecast (49 origins, 156w lookback) | Winner: **Twelve-week moving average**, MAE **GBP 2,393.41** (improved from legacy SES GBP `2,528.81`, `-5.4%`), WAPE `36.07%`, MAPE `45.75%`, plus causal structural-change notice                 |
| Privacy & Currency Hygiene                                 | `0` raw customer IDs (`CUST-014` absent); `0` `"gross profit dollars"` / `"margin dollars"` in GBP report; `17/17` validator checks passed with `0` review warnings                                 |

---

## 4. Verification Executed

All checks were executed serially after the final code edit (zero live AI provider calls):

- **PHP formatting (Pint):** Passed on all 19 changed PHP files.
- **SQLite automated test suite (`php artisan test`):** **231/231 passed** (`4,892` assertions), including new `tests/Feature/AdvancedStrategicIntelligenceTest.php` (Clifton Automatic 2025 benchmark, zero-leakage custom 2024 JPY cutoff + `newly_observed` category + absent customer/shipping/credit graceful handling, and strictly causal rolling-origin regime-shift test).
- **MariaDB integration test suite (`phpunit -c phpunit.mariadb.xml`):** **12/12 passed** (`243` assertions).
- **Vitest frontend suite (`npx vitest run`):** **47/47 passed** across 4 test files (including new V1.6.2 rendering test in `report-rendering.test.tsx`).
- **Office simulation tests (`node --test tests/Frontend/office-life.test.mjs`):** **29/29 passed**.
- **TypeScript (`npx tsc --noEmit`):** Passed with `0` errors.
- **Frontend lint & format (`npx vp check`):** Passed (`250` formatted files, `0` warnings/errors across `185` files).
- **Production bundle (`npx vp build`):** Built cleanly in `5.15s`.
- **Isolated Headless Chrome QA & A4 PDF verification:** Executed against an isolated temporary SQLite database seeded with the unchanged Clifton CSV (Mock provider only; zero writes to `bizmind_dev`):
    - **21/21 checks passed** (`0` console errors, `0` page errors, `0` failed requests, `0px` horizontal overflow in Light & Dark modes).
    - Verified Sales Overview 2025 + separate Historical Customer Context, partial 30-day window (`2025-12-02` to `2025-12-31`), Forecast page, Automatic 2025 report across all 3 modes, All-data report, Restricted 2024 report, and V1.6.1 Analysis Details preservation.
    - Generated and verified A4 PDFs via Chrome CDP `Page.printToPDF`:
        - Executive Overview: **2 pages** (`112,851` bytes)
        - Comprehensive Strategic Report: **39 pages** (`1,631,340` bytes)
        - Action Plan & Roadmap: **6 pages** (`245,365` bytes)

---

## 5. Known Limitations & Pending Owner Actions

- **Independent evaluation & live-provider verification:** No live Gemini/OpenAI API calls were executed during this milestone. Independent re-evaluation of the V1.6.2 Strategic Plan quality (against the 90+/100 target) and live-provider testing remain pending owner execution and approval.
- **Comprehensive PDF page count:** The full 20-section comprehensive print edition currently spans 39 A4 pages due to the added multi-year unit-cost, trajectory, shipping, and credit tables alongside full appendices; Executive Overview (2 pages) and Action Plan (6 pages) remain compact for executive handouts.
- **Local worker restart:** Restart the local queue worker (`php artisan queue:restart` / worker restart) if a long-running local queue worker is running so it picks up `SalesAnalytics::VERSION = 11` and `weekly-net-revenue-v2` before running any new local workflows.
- **Git checkpoint:** No commit, push, or deployment has been performed; changes await owner review.

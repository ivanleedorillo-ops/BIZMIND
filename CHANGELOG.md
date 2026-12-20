# Changelog

All notable changes to BIZMIND are documented in this file based on verified repository history and release records.

## Unreleased · V1.6.4 final quality refinement, A4 PDF layout polish, partial-period CSV clarity, and regression protection (2026-12-19)

- Refined A4 PDF output across Executive Overview, 20-Section Comprehensive Report, and Action Plan (`report-print.css`, `report-sections.tsx`, `report.tsx`): added `@page` running footers (`Page X of Y`), removed oversized multi-table `data-print-avoid` wrappers causing large blank gaps, enforced heading-keep-with-content on `h1`–`h4` and section headers, fixed proportional column widths on 7–8 column financial tables, Action Plan, Risk Register, and KPI tables, and formatted Section 20's Evidence Ledger as a compact 2-column print grid.
- Hardened filtered and partial-period CSV export clarity (`CustomerIntelligence.php`, `customer-intelligence.tsx`, `analytics.tsx`): added `calendar_start`, `calendar_end`, `selected_days`, and `calendar_days` metadata without changing any calculations, updated `Export periods` CSV filenames and `Period display` labels to explicitly flag partial windows (`-partial.csv`, `Selected days in period` vs. `Calendar days in period`), added inline `Partial:` table badges, and added `Selected filter range`, `Period completeness`, `Days in bucket`, and `Currency` columns to `Trend` CSV exports.
- Fixed Run #115 report consistency issues (`WorkflowPlan.php`, `StrategicReportValidator.php`, `report.tsx`): prevented deferred roadmap actions from having target days earlier than start days (fixing `Day 31 → Day 30 review` on `review_cost_coverage`), preserved 4-decimal precision on `/ unit` KPI baselines (`GBP 10.9986`), prevented unowned company-wide KPIs from attaching to unrelated initiatives, removed trailing double-period risk in Executive Overview, standardized `Day 7` casing, and expanded `StrategicReportValidator` to **21 deterministic base checks** (`non_causal_language_guard` + roadmap chronology check).
- Synchronized `README.md`, `CHANGELOG.md`, `docs/V1_6_4_QUALITY_REFINEMENT.md`, and the official GitHub Pages website (`website/`) for V1.6.4 while keeping `.github/workflows/pages.yml` manual-only.

## 2026-12-19 · V1.6.3 strategic intelligence refinement, forecast disclosures, and public sync workflow

- Fixed blank `GM %` and `After-ship %` columns in Channel & Category Annual Trajectories by aligning frontend field bindings (`current_gross_margin_pct` / `current_after_shipping_margin_pct`), adding explicit unavailability reasons, and enforcing deterministic margin reconciliation in `StrategicReportValidator`.
- Standardized multi-year unit-cost intelligence (`TradingIntelligence`) on one comparable methodology across all eligible products — **Annual Quantity-Weighted Unit Cost (`Total Eligible COGS ÷ Total Eligible Positive Quantity`)** — preserving exact endpoint cost regimes as separate optional metadata, computing explicitly labeled estimated annual cost impacts, ranking by evidence-based financial materiality, and adding category-level materiality rollups.
- Rebalanced the 30-60-90 Day Implementation Roadmap (`WorkflowPlan::buildRoadmap()`) across **First 30 Days (Diagnose & Stabilize)**, **Days 31–60 (Implement & Measure)**, and **Days 61–90 (Evaluate, Scale, or Adjust)** with justification, KPI links, and explicit Go/Adjust/Stop decision criteria.
- Established a single authoritative review checkpoint schedule (`WorkflowPlan::reviewCheckpoint()`) eliminating cross-section review-date contradictions (e.g., Cold Brew Day 14 consistently across Recommendation, Roadmap, KPI Framework, and Risk Register), disambiguated company-wide vs. category credit-note evidence labels, prevented company-wide KPIs from misattributing to account-specific initiatives, expanded Risk Register coverage (fulfillment hotspots, credit concentration, unit-cost compression), and sanitized duplicate punctuation.
- Preserved exact V1.6.2 financial ledgers and causal 8-model weekly forecasting (`weekly-net-revenue-v2`), while strengthening elevated-MAPE uncertainty disclosures, seasonal annualization warnings on trailing 12-week scenarios, 4-way analytical boundary legends, and default-collapsed historical context on short (`<= 45` days) reporting windows.
- Expanded `StrategicReportValidator` from 17 to 20 deterministic checks (`trajectory_margin_reconciliation`, `review_schedule_consistency`, `formatting_and_unit_hygiene`).
- Added an offline, zero-API Public Documentation & GitHub Pages Synchronization checker (`scripts/check-public-sync.mjs`, `npm run sync:check`, `docs/PUBLIC_SYNC_POLICY.md`) and synchronized `README.md`, `CHANGELOG.md`, and `website/` for V1.6.3 while keeping `.github/workflows/pages.yml` manual-only.

## 2026-12-18 · V1.6.2 advanced strategic intelligence, historical context, and forecast reliability

- Upgraded deterministic analytics to `SalesAnalytics::VERSION = 11` and fixed leap-year confirmed coverage comparisons so 2025 vs. leap-year 2024 comparisons report `confirmed` across both `full_window` and `12m` horizons with explicit unequal calendar-length disclosure.
- Established canonical 7-scope reporting separation (`primary`, `previous`, `history`, `forecast_training`, `forecast_validation`, `forecast_projection`, `latest_actuals`), separated within-window half-split product momentum from annual YoY drivers, and updated seasonality disclosures to distinguish primary window days from multi-year committed history.
- Added strictly cutoff-capped (`<= $to`) multi-year observed unit-cost pressure analysis (`TradingIntelligence`), annual channel/category trajectories with honest `newly_observed` zero-baseline handling, regional/channel shipping hotspots with non-carrier-data caveats, and explicit-denominator credit-note exposure with peak-year tracking and non-causal disclaimers (`CustomerIntelligence`).
- Upgraded weekly rolling-origin forecasting (`weekly-net-revenue-v2` / `weekly-recorded-sales-v2`) with three strictly causal candidates (`recent_moving_average`, `damped_trend`, `regime_aware_ses`), causal structural-change detection, and separated conditional operating scenarios.
- Expanded `StrategicReportValidator` to 17 deterministic checks, removed currency-specific `"dollars"` wording on non-USD reports, aligned fulfillment and revenue KPI units, added partial-period metadata columns to `bizmind-period-profitability.csv`, and surfaced separately labeled historical account context on selected-period Sales Overview.
- Prepared BIZMIND for public open-source release under Apache License 2.0 (`LICENSE`, `NOTICE`, `THIRD_PARTY_LICENSES.md`, updated `composer.json` and `package.json` metadata), rebuilt `README.md`, added `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, root `SECURITY.md`, and `.github/` templates, removed legacy `docs/defense/` presentation binaries, renamed `docs/DEFENSE_DIAGRAMS.md` to `docs/SYSTEM_DIAGRAMS.md`, and relocated `BIZMIND_PIXEL_OFFICE_REALTIME_MASTER_PROMPT.md` to `docs/development/`.

## 2026-12-18 · V1.6.1 analysis run lifecycle, management UI redesign, and safe deletion

- Added full analysis run lifecycle management: pending cancellation with lease/usage settlement, execution-generation fencing for stale queue deliveries, single compatible stage continuation, confirmed idempotent restarts, and reversible archival/restoration.
- Redesigned Analysis Details (`workflows/show.tsx`) and Analysis Runs History (`workflows/index.tsx`) into a compact commercial BI layout with authentic pixel portraits, structured chronological timelines, collapsible technical details, and Radix confirmation dialogs.
- Added owner-only safe permanent deletion (`DELETE /businesses/{business}/workflows/{workflow}`) for settled failed or cancelled runs while preserving platform/tenant spend rollups and audit entries (`2026_12_18_000200_add_workflow_deletion_usage_retention`).

## 2026-12-18 · V1.6 strategic intelligence and report quality

- Preserved selected primary reporting periods while separately pinning multi-year historical context through the selected end date (`SalesAnalytics::VERSION = 10`).
- Added scale-aware cost and campaign materiality, owner-only private source-identifier resolution, recent scenario baselines, paired weekly rolling-origin training window comparisons, evidence-driven channel playbooks, and full roadmap/KPI coverage validation.

## 2026-12-17 · V1.5 customer intelligence, workflow failure recovery, and credit-note support

- Added detailed invoice and signed credit-note ledger support (`2026_12_17_002000_support_signed_sales_documents`), reconciling signed returns separately from completed purchase counts.
- Added optional source-scoped, privacy-safe customer intelligence (`2026_12_17_002100_add_scoped_customer_intelligence`), annual revenue drivers, operating-model verification, and source-aware forecast freshness.
- Pinned calculation versions independently of dataset revisions (`2026_12_17_002200_pin_workflow_calculation_version`) and added bounded provider retry classification and compatible failed-stage resume (`2026_12_17_002300_add_workflow_recovery_metadata`).
- Added the code-driven Remotion motion graphics showcase (`media/bizmind-showcase/`) and integrated a deferred-loading silent web video player (`ShowcaseVideoPlayer`) into the public landing page.

## 2026-12-16 · V1.3–V1.4 multi-horizon diagnostics, summary records, and V1 stabilization

- Added selectable analysis period presets (`auto`, `7d`, `30d`, `90d`, `6m`, `12m`, `ytd`, `all`, `custom`) with immutable workflow scope persistence (`2026_12_16_001600_add_analysis_scope_to_workflows`) and strict coverage-comparability growth guards.
- Added centralized `StrategicDiagnostics` (multi-horizon comparisons, volume vs. price/mix driver decomposition, discount/margin leakage with hypothetical recovery ceilings, partial-period safeguards, and forecast freshness).
- Expanded Sales Records, Product Catalog, and monthly forecasting to support summarized sales datasets, declared shipping/marketing/contribution fields, versioned import corrections, and simulated-data provenance declarations.
- Hardened report rendering with textual evidence support and isolated React error boundaries, and improved encoding/discount normalization across CSV fixtures.

## 2026-12-15 · V1.2 universal CSV ingestion, coverage intelligence, and consultancy reports

- Upgraded Mira into an adaptive Universal CSV Ingestion pipeline (`CsvFileInspector`, `DatasetClassifier`, `MiraSemanticMapper`, `ValueNormalizer`, `DataQualityAssessor`, `SummaryDatasetImporter`) supporting detailed transactions, auto-ID sales lines, daily/monthly/product/wide summaries, and saved format profiles.
- Added `DataCoverageIntelligence` with retroactive completeness confirmation, recorded vs. confirmed coverage separation, and provisional growth/forecasting.
- Added the 20-section strategic consultancy report (`WorkflowPlan` v3.0) with Executive Overview, Comprehensive Report, and Action Plan & Roadmap viewing and A4 print modes, plus Google Gemini live provider integration (`GeminiWorkflowProvider`) and original BIZMIND brand identity and office UI polish.

## 2026-12-14 · Headquarters V1.1.4 single-page workspace and real-time synchronization

- Transformed AI Headquarters into a unified single-page desktop workspace with compact horizontal navigation, authentic code-rendered pixel-art characters (`office-characters.ts`), original background music, collision/depth-sorting overhaul, and real-time workflow choreography.

## 2026-12-13 · Headquarters V1.1.3 architecture and sample

- Replaced wall panels with painted walls, grouped rear windows and hinged oak doors. Corrected foreground wall depth in Full mode.
- Refined Mira's workstation, typing and mouse poses, lighting, shelving, flooring and planter. Added measured placement bounds, facing arrows and a native-scale asset gallery.

## 2026-12-12 · Headquarters V1.1.2 approval sample

- Added a premium Data Engineering sample with an oriented dual-monitor workstation, mesh chair, accessible technical bookshelf, file cabinet and server rack.
- Shared fixture, seat and attachment positions between office navigation and rendering. Captured the sample and proposed floor plan for owner review.

## 2026-12-12 · Headquarters architectural and action rework

- Reworked the entrance, circulation, solid walls, glazing, flooring and furniture. Cutaway is the default view.
- Added placement validation, seat and sprite ground anchors, and development-only layout diagnostics.
- Added staged character actions, timed seating, handheld props and appliance feedback tied to the current activity.

## 2026-12-12 · Headquarters dialogue and expressive animation

- Added a cream pixel-art speech system with camera-aware placement, thought and task styles, readable timing and local controls.
- Added connected conversations, concurrent groups, dialogue history, role-specific reactions and coordinated prop exchanges.
- Added responsive furniture, adjustable social activity and local suggestions for free agents. Saved workflow updates take precedence over office play.

## 2026-12-12 · Headquarters V1.1

- Added 11 furnished rooms with door-aware navigation, shared interaction reservations and three wall visibility settings.
- Added an original five-character pixel-art atlas, seven adjustable needs, shared games and a simulated project gathering.
- Added camera controls, room and furniture inspection, fullscreen, optional lighting and opt-in local sound.
- Expanded the workflow inspector and gave persisted review meetings a visible hold in recorded playback.

## 2026-12-12 · Business lifecycle

- Added owner-only business archival, restoration and reauthenticated permanent deletion.
- Guarded active analysis, preserved shared usage limits, and added retriable cleanup for deleted workspaces' private uploads.

## 2026-12-12 · Phase 11 autonomous office life

- Expanded AI Headquarters with simulated personalities, adjustable needs, activities, conversations and new interactive rooms.
- Added a business-level office entry point. Real task states interrupt simulation while observed workflow replay retains its own playback mode.

## 2026-12-12 · Phase 10 documentation and deployment package

- Added the deployment and recovery runbooks and verified an isolated database, private-file and encrypted-credential restore with synthetic records.
- Added system architecture/data-flow diagrams and the local demonstration guide (early academic slide/video artifacts were later removed during open-source repository cleanup).

## 2026-12-12 · Phase 09 verification and optimization

- Batched CSV line inserts and combined Headquarters usage queries. Recorded performance results and verified import-to-report behavior for retail, restaurant and e-commerce.

## 2026-12-12 · Phase 08A strategic reports and invitations

- Added report history, pinned sales and forecast evidence, and a print layout for saved plans.
- Added expiring staff and viewer invitations with verified-email acceptance and owner revocation.

## 2026-12-12 · Phase 07A AI Headquarters

- Added the optional five-agent Phaser office, room inspectors, and recorded activity playback.
- Added private Reverb notifications with authorized replay, reconnection and HTTP fallback.

## 2026-12-12 · Phase 06A provider configuration

- Added platform administration for Mode A, supported OpenAI model settings and encrypted credentials with masked metadata.
- Added a bounded OpenAI Responses adapter, synthetic connection diagnostics and estimated live usage accounting. The local mock remains available.

## 2026-12-12 · Phase 05 mock analysis workflows

- Added five queued runtime roles, structured evidence checks, bounded review and saved strategic plans.
- Added tenant-scoped progress and event replay, owner cancellation, duplicate-run reuse and task recovery.
- Added mock usage reservations and cost accounting with run, business and platform caps.

## 2026-12-12 · Phase 04 weekly revenue forecasts

- Added four-week net revenue forecasts with three deterministic baselines, chronological model comparison and historical error ranges when supported.
- Added filtered charts, exact values, coverage status and saved forecasts linked to their source analytics.
- Added a labeled forecasting fixture and verified the forecast flow in Laravel, MariaDB and Chrome.

## 2026-12-12 · Phase 03 historical sales analytics

- Added sales summaries, product and category performance, temporal grouping, a weekday profile and coverage-aware revenue comparisons.
- Added charts, data tables, date/source filters and direct links from each saved snapshot to its original sales and import records.
- Verified deterministic rounding, tenant isolation, coverage boundaries and snapshot reproducibility with automated and Chrome checks.

## 2026-12-12 · Phase 02 sales data

- Added a tenant-scoped product catalog, categories and sales records with original file and row provenance.
- Added private CSV upload, column mapping, validation reports, duplicate detection and atomic commit with revision tracking.
- Added labeled synthetic fixtures for retail, restaurants and e-commerce, automated import checks and a verified Chrome import journey.

## 2026-12-11 · Phase 01 foundation

- Added Laravel authentication, a branded React interface, business registration and switching, and role-based membership management.
- Added tenant policies, last-owner protection, audit records, database migrations and isolated MariaDB development and test schemas.
- Initialized Git, locked PHP and frontend dependencies, and blocked private project paths through the existing Apache hosts.
- Verified the browser entry points, production build, dependency audits, automated suites and concurrent owner protection.

## 2026-12-11 · Phase 00 planning

- Added the project assessment, feasibility analysis, architecture diagrams and proposed relational schema.
- Added the runtime agent workflow, provider and cost assumptions, and security and evaluation plans.
- Recorded the verified development environment, unresolved prerequisites, owner decisions and Phase 01 acceptance criteria.
- Added project memory files and eight proposed development specialist profiles.

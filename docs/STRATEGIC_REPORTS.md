# Strategic reports and team access

Open a business and select **Strategic reports** to browse published plans. Use the provider filter to find mock, OpenAI, or Gemini reports. Each entry shows its publication date, dataset revision and workflow.

## Comprehensive 20-section consultancy report (V1.2)

Every published workflow plan preserves its backward-compatible `strategic-plan-v2` structure while attaching a deterministic, validated `consultancy` (`report_version: 3.0`) dossier assembled by `BusinessIntelligenceEngine`, `WorkflowEvidence`, `WorkflowPlan`, and `StrategicReportValidator`.

Each report adapts to the business industry (`retail`, `restaurant`, `e-commerce`, or general), dataset structure (detailed transactions, dated daily/monthly/wide summaries, or undated Type E product sales summaries), coverage completeness (`confirmed`, `provisional`, or `undated`), and cost availability. For undated product sales summaries, the report presents verified product revenue, units sold, COGS, gross profit, gross margin, product concentration, SWOT, marketing playbooks, recommendations, roadmap, KPI baselines, and aggregate-only sensitivity scenarios while explicitly marking chronological trends, revenue growth, weekday patterns, and time-series forecasting as unavailable rather than fabricating dates or period extrapolations. Supported sections include:

1. **Report Cover & Business Profile** — BIZMIND branding, reference ID, dataset revision, run ID, sales source, currency, timezone, and completeness status.
2. **Executive Summary** — high-level financial headline, key findings linked to source evidence, top priority decisions, and readiness checks.
3. **Business Health Assessment** — transparent six-dimension diagnostic (`Sales Growth & Momentum`, `Revenue Stability`, `Gross Profitability`, `Product Diversification`, `Forecast Reliability`, `Reporting Completeness & Data Quality`) without opaque black-box scoring.
4. **Data Quality, Coverage & Analytical Capability Matrix** — Mira's verified recorded vs. confirmed coverage, unit cost coverage, synthetic receipt-ID disclosures, and 10-item capability matrix (`supported`, `provisional`, `unsupported`).
5. **Financial Performance Analysis** — exact `BigDecimal` breakdown (gross sales, discounts, net revenue, COGS, gross profit, gross margin, volatility CV) with plain-English owner interpretations and strict terminology safeguards (gross profit is never labeled net profit).
6. **Sales Intelligence, Growth Horizons & Demand Cadence** — monthly/weekly revenue trend chart, multi-horizon comparable growth (full window, recent 30d vs. 30d, MoM, second-half vs. first-half without fabricating annual YoY), weekday vs. weekend chart, and seasonality guardrails.
7. **Product & Category Opportunity Matrix** — Top 1/3/5 concentration, transparent internal median thresholds, `Star` / `Revenue Driver` / `Profit Opportunity` / `Requires Review` quadrants, and revenue vs. gross profit charts (explicitly marked unavailable for revenue-only summaries).
8. **Marketing & Promotional Campaign Playbooks** — Lina's industry-adapted, gross-profit-positive experiments grounded in internal sales data with customer audiences explicitly labeled as hypotheses.
9. **Evidence-Based SWOT Analysis** — observed internal strengths/weaknesses separated from hypothetical operational threats.
10. **Revenue Forecast & Forward Outlook** — statistical baseline chart (actuals + projection + historical error range), holdout MAE/RMSE/MAPE, plain-English interpretation, and limitations.
11. **Scenario Planning & Promotional Break-Even Calculator** — deterministic Conservative / Baseline / Growth planning scenarios plus an interactive client-side What-If & Break-Even Calculator (`Budget ÷ Gross Margin`) with zero extra AI calls.
12. **Qualitative Risk Register** — identified risks with severity, qualitative likelihood, mitigation, owners, and early-warning indicators (no invented numerical probabilities).
13. **Prioritized Strategic Recommendations** — up to 10 distinct evidence-backed 21-field execution playbooks with category filters, steps, owners, budgets, risks, KPIs, and decision rules.
14. **30-60-90 Day Implementation Roadmap** — sequenced execution phases (`First 30 Days`, `Days 31–60`, `Days 61–90`) linked directly to approved recommendations.
15. **KPI Monitoring Framework** — measured historical baselines strictly separated from owner-defined targets.
16. **Budget & Resource Planning** — owner-controlled resource guidance and contribution-margin break-even reference without fabricated cash budgets.
17. **Management Decision Framework** — If/Then operating rules for scaling, pausing, or recalibrating initiatives.
18. **BIZMIND AI Workforce Intelligence Summary** — structured contributions and boundaries for Mira, Jon, Lina, Amara, and Dev accompanied by their authentic code-rendered pixel portraits.
19. **Executive Conclusion & Next Review Cycle** — synthesized immediate actions, medium-term focus, and data-improvement checklist.
20. **Appendices: Source Evidence Ledger & Validation Audit** — complete `#evidence-*` table, source CSV import links, cross-agent review disposition, and `StrategicReportValidator` audit checks.

### View modes, navigation, and A4 Print / Save as PDF

From the single stored report (with zero extra AI API calls), users can switch between **Executive Overview**, **Comprehensive Report (20 Sections)** (with sticky desktop Table of Contents and compact section jump), and **Action Plan & Roadmap**. Historical `strategic-plan-v2` reports saved prior to V1.2 continue rendering cleanly without errors.

Select **Print / Save as PDF** to open the browser print dialog formatted for **A4 portrait** paper (`@page { size: A4; margin: 14mm 12mm; }`) with navigation, pixel office, and interactive controls hidden and a clean temporary filename (`<BusinessName>_<ReportMode>_<YYYY-MM-DD>`). Server-generated PDF attachments and scheduled delivery remain post-V1 scope.

## Turn a plan into a decision

Headquarters displays a next step based on the user's workspace role, latest import, run status and the dataset revision. A pending import points back to validation. A completed analysis opens its published plan. An older report shows its pinned revision alongside the current revision. This gives owners, staff and viewers a route that matches the permissions available to them. [GOV.UK task status guidance](https://design-system.service.gov.uk/components/task-list/)

New plans lead with data readiness and the first reviewed action. Each action includes a suggested owner, time frame, measured baseline, concrete steps, outcome measure and decision rule. Product experiments use the leading item in the selected evidence and adapt the test to a physical store, restaurant menu or online storefront. The plan asks for a comparable baseline and a comparison item before interpreting a change. [FDIC Money Smart for Small Business action planning](https://www.fdic.gov/consumer-resource-center/mssb-m2-ig.pdf)

Sales coverage, dated unit costs and model accuracy affect when advice is ready to use. Incomplete coverage puts sales reconciliation before product and margin decisions. Missing unit costs put a check in front of pricing and promotion decisions. Recommendations use IDs approved by the existing agent review. The report saves evidence and rationale at publication, and previous reports remain readable.

The current workflow produces plans locally with the mock provider. A future Gemini integration can use structured output with the same evidence and recommendation validation. A live test would use a synthetic business and an approved budget. [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) [Gemini API key guidance](https://ai.google.dev/gemini-api/docs/api-key)

## Invite a staff member or viewer

1. As the business owner, open **Manage members** and enter the recipient's email and role.
2. Select **Create invitation**, then copy and share the link privately. The link contains a single-use token and expires in seven days. The business owner chooses where to share it.
3. The recipient opens the link and signs in or registers with the invited address. After email verification, they select **Accept invitation**. Keep the invitation tab open during verification, or reopen the original link afterward.

Staff can stage and import sales. Viewers can read business analytics, forecasts, workflow activity and published reports. Owners manage membership, confirm source coverage and start analysis. Only the verified invited email can redeem the link. Changing a pending role means reissuing the invitation, which invalidates the old link. Use **Revoke** to cancel a pending invitation and **Remove** on the member row to withdraw access after acceptance.

Invitation tokens are hashed in the database and delivered in the link fragment. The token is sent in the acceptance request body. Copy or save it during creation if you need to share it later. [Laravel email verification](https://laravel.com/docs/13.x/verification)

## Synthetic MVP walkthrough

Use the [weekly forecast fixture](../tests/Fixtures/Sales/synthetic-weekly-forecast.csv) in an SGD demo business and confirm coverage from **8 December 2025** through **6 December 2026**. Open **Revenue forecast** through **6 December 2026** to check the four-week projection and holdout accuracy. Start a **mock** analysis, open Headquarters to follow the queued activity, then open and print the saved plan. Invite a separate verified viewer to confirm they can reopen the report with read-only access. A later cutoff can yield an explicit insufficient-history result when coverage does not reach that week.

The synthetic mock walkthrough passed. The separately authorized live OpenAI smoke test remains open for MVP acceptance. [Live acceptance requirements](AI_CONFIGURATION.md#live-smoke-test)

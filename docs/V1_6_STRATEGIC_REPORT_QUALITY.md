# V1.6 strategic intelligence and report quality

## Investigation

Clifton Runs #99 and #100 used the same committed dataset revision and weekly forecast. Run #99 selected calendar 2025 through Automatic analysis. Its primary scope never contained two complete years, so the analytical report had no comparable annual account decline. Run #100 selected January 2021 through December 2025 and found the major account loss. Its detailed-sales scenario still averaged all covered months, including stronger preceding years. The existing product cost logic could promote a percentage change with a negligible value at the observed units. The report validator also declared full KPI coverage using the number of recommendations as its count.

Run #99 selected Emergency Boiler Repair & Parts (SV-CAL-EMG) for a 0.48% unit-cost increase. Its observed impact was GBP 0.57. This was immaterial alongside the annual company revenue decline and fulfillment costs. The new materiality rules assess repeated observations, margin change and financial effect relative to company and product revenue.

V1.6 preserves the selected reporting totals, names the previous comparison window, records historical context independently and caps forecast training at the selected period end. Historical actuals used to review an old projection remain separate from training. Customer profitability uses the same signed transaction ledger. The validator verifies publication coverage against the roadmap actions and complete KPI rows actually saved.

### Unchanged Clifton CSV benchmarks

| Measure                                               | 2024 major account | 2025 major account |
| ----------------------------------------------------- | -----------------: | -----------------: |
| Gross sales                                           |     GBP 271,083.30 |      GBP 51,718.70 |
| Discounts                                             |      GBP 59,638.33 |      GBP 11,895.30 |
| Discounts as a share of gross sales                   |             22.00% |             23.00% |
| Net revenue                                           |     GBP 211,444.97 |      GBP 39,823.40 |
| COGS                                                  |     GBP 153,398.20 |      GBP 28,892.20 |
| Gross profit                                          |      GBP 58,046.77 |      GBP 10,931.20 |
| Shipping and fulfillment                              |      GBP 26,397.72 |       GBP 5,096.04 |
| Gross profit after shipping                           |      GBP 31,649.05 |       GBP 5,835.16 |
| Gross profit after shipping as a share of net revenue |             14.97% |             14.65% |
| Completed purchases                                   |                 96 |                 18 |

An independent decimal tally of the source CSV matched these figures. The account declined by GBP 171,621.57. Remaining sales increased by GBP 57,630.28. The annual company decline was GBP 113,991.29. Automatic analysis still reports GBP 347,356.70 in 2025. The full dataset still reconciles to GBP 1,954,774.77 net revenue. The 2025 scenario monthly equivalent is GBP 28,946.39. The separate five-year observed monthly average is GBP 32,579.58.

## Account identification and strategic evidence

The report uses scoped aliases. The owner can reveal an account ID privately from a saved report. The endpoint checks business membership and owner role, the report's eligible aliases, the sales source, the pinned data revision and the original upload hash. It returns an uncached response. The audit record stores the report and import references. PDF and JSON exports contain aliases. AI requests carry selected aggregate metrics.

The latest annual comparison supplies account, channel, segment, category, product and regional changes. The report labels observed inactivity, repeat purchase patterns and credits. Demographics, contract status and reasons for credit or inactivity require separate evidence. Deducting mapped fulfillment from gross profit gives a partial operating view. Account recovery decisions use an after-shipping margin floor, a discount ceiling and an account concentration limit. The B2B diversification playbook includes qualification and margin reviews. The online pilot uses listings observed in the online channel when available.

Unit-cost pressure requires repeated observations, margin deterioration and a meaningful estimated effect relative to both product and company revenue. Day-specific campaign prompts require meaningful differences on confirmed coverage. A short gain cannot establish a long-term SWOT strength. Every applicable priority receives a roadmap action and monitorable KPI. The phase headings cover days 1–30, 31–60 and 61–90. An empty phase states that no actions are scheduled.

## Forecast audit

V1.5's Clifton forecast used up to 156 weeks. The V1.6 audit compares that window with up to 260 usable weeks on the same 49 rolling cutoffs and four-week test horizons. Each test trains strictly on earlier observations. The tested model results agree to the displayed GBP precision. Simple exponential smoothing remains the lowest-error model. Its MAE of GBP 2,528.81 is below the naive GBP 3,326.26. MAPE of 47.54% and WAPE of 38.11% still indicate high error. The report retains the stale-source and elapsed-period warnings. [Forecasting: Principles and Practice, time series cross-validation](https://otexts.com/fpp3/toolbox.html#time-series-cross-validation)

| Candidate                    | MAE on 156-week window | MAE with up to 260 weeks |
| ---------------------------- | ---------------------: | -----------------------: |
| Last observation             |           GBP 3,326.26 |             GBP 3,326.26 |
| Four-week moving average     |           GBP 2,610.54 |             GBP 2,610.54 |
| Simple exponential smoothing |           GBP 2,528.81 |             GBP 2,528.81 |
| Recent trend with drift      |           GBP 3,713.56 |             GBP 3,713.56 |
| Seasonal naive               |           GBP 4,096.86 |             GBP 4,096.86 |

## Manual acceptance

In Clifton AI Headquarters, select the same sales source and run **Mock · test mode** with **Automatic**, which resolves to the latest 12 months for this dataset. Open the new strategic plan and compare the primary reporting dates with the historical context. Repeat with **All available data**. In Comprehensive Report, expand the account list and use **Reveal source account ID** while signed in as the owner. Open Executive Overview and Action Plan, then choose **Print / Save as PDF**. Review the older plans separately. They display the evidence originally saved with them.

## Verification (18 December 2026)

- Production build, TypeScript, frontend lint and formatting passed. SQLite passed 219 tests and 4,503 assertions, including unchanged Clifton, Copperline and HarvestMart fixtures, restricted and custom periods, authorization, provider failures and recovery. MariaDB passed 10 tests and 218 assertions. Vitest passed 41 tests and the office simulation passed 29 tests. Pint passed on all changed and newly added PHP files. The repository-wide Pint check additionally flagged an existing showcase seed script outside the milestone.
- Chrome opened two new isolated Clifton mock reports (full history and Automatic), verified the restricted primary totals, historical account evidence, 9/9 validated priorities and rendered KPI rows, private owner lookup and privacy-safe JSON export. All three PDF exports were inspected at A4 size. Comprehensive was 39 pages, Executive was 3, and Action Plan was 6. The PDFs contained the expected figures, including both scenario baselines, and omitted the revealed raw account ID. No blank pages or text outside the page bounds were detected. Chrome recorded no uncaught exceptions, console errors or failed requests during the successful checks.
- The local saved Clifton Runs #99 and #100, HarvestMart Runs #79 and #80 (business #61), and Copperline Runs #87 and #88 (business #65) opened in all three modes without errors. The original HarvestMart Runs #71 and #72 were absent from the current local database, so the unchanged fixture's automated regression and the currently available reports were used for verification. The saved Clifton reports #79 and #80 retained their original SHA-256 content hashes.
- The local Laravel server, MariaDB and workflow worker were started, with a queue restart signal after the backend implementation. The local queue contained zero active runs or queued workflow jobs at verification. No live inference was requested.

## Main implementation files

- Analytics and forecasts: `CustomerIntelligence.php`, `SalesAnalytics.php`, `BusinessIntelligenceEngine.php`, `RevenueForecasts.php` and `RevenueForecastEngine.php`.
- Report generation and privacy: `WorkflowEvidence.php`, `WorkflowOutput.php`, `WorkflowPlan.php`, `StrategicReportValidator.php`, `WorkflowController.php`, `SalesImports.php` and `routes/businesses.php`.
- Report display: `customer-intelligence.tsx`, `report-types.ts`, `report-sections.tsx`, `report-scenarios.tsx` and `pages/businesses/workflows/report.tsx`.
- Regression coverage: `CreditNoteImportTest.php` and `report-rendering.test.tsx`.

Current limitations include the age and high measured error of the Clifton forecast, the lack of verified reasons for inactivity or returns, and the availability of an original private upload for account resolution. Financial figures remain as recorded and estimates retain their limitations. The next independent evaluation and any live Gemini retest require owner participation. No new evaluation score has been assigned.

# V1.5 customer intelligence and strategic reasoning

## Root causes

V1.4 imported Clifton’s balanced invoices and credits. It had no customer mapping fields and its reports treated customer identity as unavailable. The advice mostly followed the industry label. That could introduce storefront tactics into a wholesale and online operation. A separate forecast issue allowed an old file with a recently generated forecast to show a fresh status when its model cutoff was close to the file’s latest sale.

## Local validation data

The Clifton test used the original 4,524-document CSV and verified its SHA-256 hash. The file includes 4,478 sales and 46 credit notes. A separate browser workspace used the same file and a mock workflow.

| Measure                                             |           Verified result |
| --------------------------------------------------- | ------------------------: |
| 2021 net revenue                                    |            GBP 225,099.29 |
| 2022 net revenue                                    |            GBP 391,647.32 |
| 2023 net revenue                                    |            GBP 529,323.47 |
| 2024 net revenue                                    |            GBP 461,347.99 |
| 2025 net revenue                                    |            GBP 347,356.70 |
| Five-year net revenue                               |          GBP 1,954,774.77 |
| Five-year gross profit                              |            GBP 797,258.73 |
| Shipping and fulfillment                            |            GBP 167,932.98 |
| Gross profit after shipping                         |            GBP 629,325.75 |
| London & South East shipping                        |            GBP 101,138.82 |
| Wholesale Cafes margin after shipping               |                    29.15% |
| Observed source-scoped accounts                     |                       393 |
| Largest declining account, five-year net sales      |            GBP 616,580.12 |
| Largest declining account, 2024 net sales and share | GBP 211,444.97 and 45.83% |
| Largest declining account, 2025 net sales           |             GBP 39,823.40 |
| Largest declining account, 2025 change              |           GBP −171,621.57 |
| Largest declining account, last observed activity   |            March 29, 2025 |
| Other sales change                                  |            GBP +57,630.28 |
| Reconciled company change                           |           GBP −113,991.29 |

The original file contains 45 CUST-prefixed and 348 DTC-prefixed identifiers. Those prefixes and raw IDs stay in the private source data. Concentration, order cadence, first and last purchase, segment trends and account-level margins use recorded transactions. A buyer first recorded in 2025 could have purchased before the selected history. An inactive account could have switched channels, bought outside the file or changed its purchasing schedule.

Local Clifton business #67 already had import #90 and two saved reports. The metadata enrichment matched all 4,524 source documents and set data revision 3. The financial metrics and saved report hashes matched before and after enrichment. The owner can open Sales Overview with the full history selected immediately. A newly run analysis uses the new evidence. Existing plans display their original evidence.

## Import, access and historical records

- Map recognized customer or account identifiers and optional segment labels locally. Multiple candidate columns require local selection for customer analysis. Financial import can proceed with the customer field empty.
- Customer IDs use a keyed hash with business and source scope. This prevents automatic linking across different businesses or independent sales sources. Account labels in analytics and reports are pseudonymous. Preserve the application key to keep identifiers stable across imports.
- The private original stays in the existing storage. Workflow providers receive bounded aggregate evidence and fixed capability keys. The semantic mapping request uses filtered headers and column statistics without sample cell values. Contributor, provider and historical report permissions remain in effect.
- The owner-authorized enrichment command can add metadata from an eligible, hash-checked original detailed import. It matches stored source rows by original document ID and business date, refuses explicitly excluded or ambiguous mappings, and checks for active runs. A new revision exposes enriched fields while historical reports retain the evidence already saved.

```powershell
php artisan sales-imports:enrich-customers BUSINESS_ID IMPORT_ID OWNER_USER_ID
```

## Recommendations and profitability

Sales Overview shows annual, quarterly and monthly profitability and supports exporting the selected period table. Annual driver views rank gains and losses by account, segment, channel, product category, product and region. Each view reconciles to the same annual change. Frequency, purchase value and signed credit effects form a separate reconciliation. A month with recorded transactions can still have missing sales days. Two closed years with 12 recorded months are labeled provisional until source completeness is confirmed.

The executive report leads with the largest material issue. The comprehensive report includes the evidence and hypothetical scenarios. The action plan provides an owner, baseline, target, timeline, review rule and limitation. Clifton is classified as hybrid based on wholesale, hospitality and online sales. The mock workflow prioritizes an account review and shipping profitability. Retail signage requires evidence or an explicitly configured storefront. Warehouse, service and online playbooks use sales channels the owner configures or the source supports.

Gross profit after shipping deducts mapped fulfillment from gross profit. It retains signed reversals and positive return shipping charges. Other costs may be absent. Mixed summaries remain separate from detailed-invoice customer views. Scenario effects are hypothetical and use the latest comparable recorded year or an explicitly labeled selected span. They do not establish future revenue, contract value or profitability.

## Forecast review

The dashboard and newly generated report disclose the generation date, latest recorded sale, latest confirmed date, cutoff, dataset age, cutoff alignment and elapsed versus upcoming projections. Weekly source history more than two weeks old is aging and more than six weeks old is stale. Monthly thresholds use two and six 31-day periods. A newly generated forecast can still be stale. Expired periods are eligible for an actual-versus-forecast review when confirmed actuals exist.

For 112 or more consecutive usable weeks, BIZMIND compares naive, moving average, exponential smoothing, recent trend with drift and 52-week seasonal naive forecasts at the same four-week rolling origins. Every training set ends before its test horizon. The lowest exact mean absolute error determines the refitted model. Ranges describe historical errors and are not calibrated prediction intervals. Synthetic tests check both a seasonal winner and a trend winner. [Forecasting: Principles and Practice, time series cross-validation](https://otexts.com/fpp3/tscv.html)

Clifton supplied 156 usable weeks. Exponential smoothing had the lowest MAE across 49 four-week cutoffs. The model cutoff was December 28, 2025, the latest confirmed date was December 31, 2025 and the source was 351 days old on December 17, 2026. The review showed stale freshness and four elapsed periods.

## Regression results and release status

| Verification                        | Result                                                                                                                                                                                                                                  |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Laravel on SQLite                   | 210 tests and 4,263 assertions passed                                                                                                                                                                                                   |
| MariaDB on dedicated `bizmind_test` | 10 tests and 218 assertions passed                                                                                                                                                                                                      |
| Final forecast and strategy tests   | 50 tests and 1,233 assertions passed                                                                                                                                                                                                    |
| Vitest and office tests             | 40 frontend and 29 office tests passed                                                                                                                                                                                                  |
| Style, TypeScript and build         | Pint, frontend format and lint, TypeScript, and production build passed                                                                                                                                                                 |
| Chrome                              | Local Clifton Sales Overview and historical Runs #89 and #90 opened. Isolated Chrome verified the new mock report, quarter selection, CSV and JSON exports, forecast freshness and the HQ office with zero uncaught browser exceptions. |
| A4 PDFs                             | Executive Overview (3 pages), Action Plan (6 pages) and Comprehensive Report (32 pages) passed text and page-size checks. Local artifacts are in `.tooling/harvestmart-report-6WtVyc/`.                                                 |

The original HarvestMart, Copperline and CSV format regressions remain in the test suite. The compatibility migration adds fields without rebuilding the ledger. The local build, tests and mock acceptance made no live provider requests. Release approval and owner-authorized live-provider acceptance remain pending.

## Historical report warning follow-up

Clifton business #69, Gemini Run #93, was requested at dataset revision 2 with a version 9 fingerprint. The long-running local worker saved analytics snapshot #383 and the input snapshot #384 for forecast #148 with calculation version 8. The published report #75 has no V1.5 account evidence. Coverage was already confirmed for January 1, 2021 through December 31, 2025. Local route and configuration caches were disabled. The version 8 snapshots make the historical notice accurate for the saved run.

The local workflow worker was restarted after migration `2026_12_17_002200` was applied to development and test MariaDB. New runs pin the requested calculation version, record both actual snapshot versions in the saved evidence, and check the evidence before provider work. Completed runs can only be reused if their actual analytics and forecast calculation versions match the current engine. The report renders the calculation notice from both saved snapshots and the dataset notice from the workflow's dataset revision.

Chrome started mock Run #94 from AI Headquarters with the Clifton sales source and **All available data**. Both snapshots used calculation version 9 on dataset revision 2. The report showed 393 observed accounts, prioritized the largest declining account and displayed neither warning. Run #93 retained its notice and its saved report hash. Run #92 still displayed the newer-dataset warning for revision 1. The follow-up passed 212 SQLite tests with 4,343 assertions, 10 MariaDB tests, 40 Vitest tests, TypeScript and the production build. Browser verification made no live provider requests.

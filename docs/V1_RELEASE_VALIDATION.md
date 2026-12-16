# BIZMIND V1 release validation

Validation performed on 16 December 2026. The owner supplied the independent HarvestMart acceptance rating of **90/100**. This record covers the local release candidate on Windows and the dedicated MariaDB test schema. Use the [deployment runbook](DEPLOYMENT.md) for a fresh installation and the [testing guide](TESTING.md) for repeatable verification.

## Issues and fixes

| Issue                                                | Confirmed cause                                                                                                                                                                         | Correction                                                                                                                                                                                                                                                      |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CafeLuna Windows-1252 export failed as unreadable    | BOM-less uploads defaulted to UTF-8 even when Windows-1252 text was present in data rows.                                                                                               | Detect supported text encodings across the upload. Explicit format choices and BOMs take precedence. Mixed or invalid bytes can still require an encoding choice or a clean export.                                                                             |
| BayanMart revenue was overstated by PHP 7,945.50     | `Diskwento` was recognized as a monetary header and skipped on seeing a percent sign, but its Filipino alias was omitted from percentage mapping. The failed mapping dropped discounts. | Map the same recognized header to the rate field when its values are percentages. Mixed marked and unmarked values require review. Reinspect stale mappings and block an identical file from adding duplicate sales to the same source under a changed mapping. |
| Forecast age looked equivalent to freshness          | Strategic diagnostics compared the forecast cutoff with the selected report-window end. The forecast view lacked the latest recorded date and its actual calendar age.                  | Use source-scoped, revision-aware recorded sales dates. Show dataset age, dataset-relative cutoff lag, forecast creation, historical error, period status and confirmed actuals separately.                                                                     |
| Printed reports could lose findings or split figures | A category filter unmounted some recommendations, the financial table dropped overlapping margin evidence, and narrow print columns broke percentages across lines.                     | Preserve the evidence and recommendations in print and keep complete growth figures together. Display a comparison period without data as unavailable.                                                                                                          |
| Provider errors could expose credentials             | Gemini logged remote error text and accepted any suitably formatted request ID, including a credential echoed by the provider. Mira also logged raw exception text.                     | Log stable failure codes and safe context, and discard request identifiers containing the active key. The mocked invalid-key test verifies the warning and usage record.                                                                                        |

The historical YTD, percentage-point and blank-report fixes are recorded in [Project state](PROJECT_STATE.md). The validation did not rewrite previously committed BayanMart records. If an earlier import omitted discounts, reconcile it against the source before correcting the affected business. Uploading the same bytes under a changed mapping is blocked for the same source.

## Downloaded CSV fixtures

All 20 numbered fixtures were exercised through smart import in isolated SQLite business records. The additional CafeLuna UTF-8 copy was checked against the Windows-1252 original. PHP amounts below are net revenue. The expected totals come from an independent decimal calculation of the source records. Generated IDs on line-only files identify sales lines, so the table calls them records. Clarification and unsupported outcomes require zero committed sales.

| Fixture                                   | Expected                                                                  | Actual                                                                             | Result |
| ----------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------ |
| 01 DailyMart standard                     | 730 receipts, 249,071.75                                                  | Committed 730 receipts, 249,071.75                                                 | Pass   |
| 02 SarapKitchen semicolon and missing IDs | 730 records, 292,120.25                                                   | Committed 730 records, 292,120.25                                                  | Pass   |
| 03 BayanMart Filipino                     | 730 records, 255,449.50                                                   | Committed 730 records, 255,449.50                                                  | Pass   |
| 04 StyleHub tab-separated                 | 730 receipts, 950,811.55                                                  | Committed 730 receipts, 950,811.55                                                 | Pass   |
| 05 CafeLuna Windows-1252 pipe file        | 730 receipts, 274,248.75                                                  | Committed 730 receipts, 274,248.75. The UTF-8 copy matched.                        | Pass   |
| 06 CarePlus UTF-16                        | 730 receipts, 208,075.75                                                  | Committed 730 receipts, 208,075.75                                                 | Pass   |
| 07 BulkDepot preamble and totals          | 730 receipts, 3,606,646.50                                                | Committed 730 receipts, 3,606,646.50. Header repetitions and totals were excluded. | Pass   |
| 08 RiceBowl daily summary                 | 365 daily totals, 289,938.75                                              | Committed 365 totals, 289,938.75, zero generated receipts                          | Pass   |
| 09 FreshBasket monthly summary            | 12 monthly totals, 392,327.00                                             | Committed 12 totals, 392,327.00                                                    | Pass   |
| 10 UrbanWear undated product summary      | 4 product totals, 978,965.00                                              | Committed 4 totals, 978,965.00. Dates stayed unavailable.                          | Pass   |
| 11 QuickShop wide monthly                 | 60 monthly product totals, 454,240.00                                     | Committed 60 totals, 454,240.00                                                    | Pass   |
| 12 HealthCorner missing costs             | 730 receipts, 200,987.00, gross profit unavailable                        | Matched all three                                                                  | Pass   |
| 13 OnlineCart derive unit price           | 730 records, 249,275.25                                                   | Committed 730 records, 249,275.25                                                  | Pass   |
| 14 MealStop missing dates                 | 608 receipts, 243,320.50, gaps left unconfirmed                           | Matched. Absent days remained unconfirmed.                                         | Pass   |
| 15 NeighborhoodMart explicit zero sales   | 365 daily totals including 13 zero values, 231,136.50                     | Committed the daily totals, 231,136.50                                             | Pass   |
| 16 FamilyMart multi-line receipts         | 365 receipts from 730 lines, 260,298.00                                   | Committed 365 receipts from 730 lines, 260,298.00                                  | Pass   |
| 17 DailyMart overlapping summary          | Ledger remains at 249,071.75 after importing the overlapping daily totals | Committed 365 summary rows. Analytics stayed at 249,071.75                         | Pass   |
| 18 NoodleHouse ambiguous dates            | Ask which date convention applies                                         | Paused for clarification. Zero committed sales                                     | Pass   |
| 19 ValueHub duplicate lines               | 730 receipts after skipping 10 repeats, 253,317.25                        | Committed 730 receipts, 253,317.25                                                 | Pass   |
| 20 StockRoom inventory                    | Unsupported input rejected                                                | Marked unsupported. Zero committed sales                                           | Pass   |

## Repository CSV regression matrix

All 20 cases passed with 262 assertions. These are the repeatable fixtures in `StrategicBusinessIntelligenceTest::twentyCsvFormats`. The first 18 also pass through a completed five-role Mock report and reconcile the stated net revenue.

| Fixture                             | Expected                                                 | Actual                             | Result |
| ----------------------------------- | -------------------------------------------------------- | ---------------------------------- | ------ |
| 01 English POS                      | Commit, 1,080.00                                         | Committed, 1,080.00                | Pass   |
| 02 Tagalog headers                  | Commit, 890.00                                           | Committed, 890.00                  | Pass   |
| 03 Semicolon                        | Commit, 2,040.00                                         | Committed, 2,040.00                | Pass   |
| 04 Tab                              | Commit, 955.00                                           | Committed, 955.00                  | Pass   |
| 05 Pipe                             | Commit, 1,550.00                                         | Committed, 1,550.00                | Pass   |
| 06 UTF-8 BOM, quotes and CRLF       | Commit, 1,340.00                                         | Committed, 1,340.00                | Pass   |
| 07 Currency symbols and percentages | Commit, 3,105.00                                         | Committed, 3,105.00                | Pass   |
| 08 Missing sale and line IDs        | Commit as generated records, 735.00                      | Committed, 735.00                  | Pass   |
| 09 Missing SKU                      | Map catalog products, 1,390.00                           | Committed, 1,390.00                | Pass   |
| 10 Missing costs                    | Commit, 1,693.00 with gross profit unavailable           | Matched                            | Pass   |
| 11 Preamble and footer              | Commit, 4,500.00 without counting footer                 | Committed, 4,500.00                | Pass   |
| 12 Daily summary                    | Commit, 38,400.00                                        | Committed, 38,400.00               | Pass   |
| 13 Monthly summary                  | Commit, 275,500.00                                       | Committed, 275,500.00              | Pass   |
| 14 Dated product summary            | Commit, 52,650.00                                        | Committed, 52,650.00               | Pass   |
| 15 Wide monthly summary             | Commit, 105,800.00                                       | Committed, 105,800.00              | Pass   |
| 16 Unconfirmed partial period       | Commit, 1,000.00 with unconfirmed coverage               | Matched                            | Pass   |
| 17 Confirmed zero-sales day         | Commit, 1,650.00 with a zero day in the coverage fixture | Matched                            | Pass   |
| 18 Re-upload                        | Keep 1,500.00                                            | Still 1,500.00 after second upload | Pass   |
| 19 Ambiguous dates                  | Hold for clarification                                   | Remained uncommitted               | Pass   |
| 20 Payroll                          | Unsupported                                              | Marked unsupported and uncommitted | Pass   |

## Financial acceptance

| HarvestMart metric                        | Expected and observed                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| Net revenue, receipts and average receipt | PHP 713,601.55, 876, PHP 814.61                                                             |
| Gross profit and margin                   | PHP 150,884.55, 21.14%                                                                      |
| 7-day, 30-day and 90-day growth           | −5.16%, −0.51%, −35.92%                                                                     |
| Six-month growth                          | −16.87%                                                                                     |
| Twelve-month growth                       | Unavailable because the prior year is absent                                                |
| YTD growth                                | Withheld as **Not comparable** because the equivalent prior-year period has no covered days |

The automated acceptance checks reconcile analytics, workflow evidence, and saved report figures. Day, week, month, quarter and year chart groupings retain the same annual totals. Confirming completeness changes the coverage status and snapshot revision while preserving the imported financial values.

## Verification and release decision

| Check                              | Result                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Laravel feature and unit suite     | 195 passed, 3,834 assertions                                                                                                                                                                                                                                                                                                                                                           |
| Dedicated MariaDB integration      | 10 passed, 218 assertions on `bizmind_test`                                                                                                                                                                                                                                                                                                                                            |
| Frontend and office                | 38 Vitest tests and 29 office simulation tests passed. TypeScript, lint, formatting, and the production build passed.                                                                                                                                                                                                                                                                  |
| Dependency and installation checks | Composer platform requirements passed. Composer and npm production dependency audits returned no advisories. Existing local migrations are applied.                                                                                                                                                                                                                                    |
| Browser analytics                  | Chrome verified seven quick ranges, custom dates, all five chart groupings, YTD withholding and the saved forecast. The annual trend CSV reconciled to 713,601.55 and 876 receipts.                                                                                                                                                                                                    |
| Browser Headquarters               | An isolated Chrome run dropped a CSV of more than 2 MiB with 1,202 records, observed the queue, ran the workflow on a Laravel worker, opened the plan, confirmed coverage and opened a historical forecast. Saved HarvestMart Runs #75 and #76 and isolated transaction, monthly and undated reports also opened.                                                                      |
| PDF validation                     | Chrome exported nine A4 PDFs from two saved reports and an isolated Mock report. The Executive Overview used two pages, the Action Plan used six, and the Comprehensive Report used 29–30. All nine numeric benchmark figures appear intact in Run #76. The missing prior-year amount displays as unavailable. The final exports had no blank pages or text outside the page boundary. |
| Security and resiliency            | Tests covered roles, cross-business access, stale snapshots, duplicate imports, invalid keys, bounded retries, legacy plans, and React recovery. Gemini tests use stubbed HTTP responses. Report reopening and PDF checks produced no uncaught Chrome exceptions.                                                                                                                      |

**Verdict.** The local V1 candidate meets the functional release criteria and is recommended for owner acceptance and private staging. The comprehensive report remains longer than the earlier 12–20-page guideline. The staging host still needs deployment and network verification. The local workflow worker was restarted while the queue was idle, and the web app returned HTTP 200 at `/up`.

### Files changed in this validation pass

- Import handling in `CsvFile.php`, `CsvFileInspector.php`, `MiraSemanticMapper.php` and `SalesImports.php`.
- Analytics and forecast data in `SalesAnalytics.php`, `StrategicDiagnostics.php` and `ForecastReviewCalendar.php`.
- Provider logging in `GeminiWorkflowProvider.php` and the CSV semantic mapper.
- Presentation in `report-sections.tsx`, `report-types.ts`, `analytics.tsx`, `forecasts.tsx` and `report-print.css`.
- Regression coverage in `GeminiProviderTest.php`, `IntelligentCsvIngestionTest.php`, `RevenueForecastTest.php`, `SalesImportTest.php`, `StrategicBusinessIntelligenceTest.php` and `StrategicDiagnosticsTest.php`.
- Release notes and operational references in `TASKS.md`, `PROJECT_STATE.md`, `SALES_IMPORTS.md`, `SALES_FORECASTS.md`, `TESTING.md`, `DEPLOYMENT.md` and this record.

Suggested commit message `fix: stabilize V1 imports, forecast disclosures, and report exports`

## Known V1 boundaries

- Dated transactions support any of the documented reporting windows. CSV summaries are supported for daily and monthly data, wide monthly files, and product summaries with usable dates or an explicitly undated basis. Weekly, quarterly, and annual rollups from dated source records are available in Analytics. Standalone period-only summary shapes may require normalization before import.
- Import preview and column selection are available when encoding, dates, money, IDs or file structure are ambiguous. Split large uploads between complete receipts within the deployment's configured limits. Private files from this validation are outside source control.
- Historical statistical errors reflect past holdout performance. Recorded dates, confirmed actuals, and future projections have separate meanings. A source with incomplete coverage can still have unavailable forecasts or profitability metrics. Historical reports remain pinned to their original evidence.
- Local verification covers the Windows loopback app and isolated QA data. The local MariaDB listener binds to all interfaces. External reachability was outside the test. Verify database network restrictions at staging along with HTTPS, SMTP and Linux worker supervision. Live AI provider calls were outside this run.

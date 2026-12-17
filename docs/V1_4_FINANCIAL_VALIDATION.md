# BIZMIND V1.4 financial validation

## Root causes

The independent acceptance result for Copperline was 31/100. Run #85 and import #84 were inspected against the original CSV in private storage and its unchanged downloaded copy. The CSV SHA-256 is `93491385961b1deae681d105009b14bab5dab17c4b2a96f00aa9a908be5be944`.

- The original semantic mapper let a generic revenue match take the gross column, despite a separate explicit net column. Its numeric validation accepted the mapped values. Because the original mapping omitted explicit COGS and refunds, the importer derived a misleading COGS figure from mislabeled net sales and supplied gross profit. Both the original amounts and the original report remain available by revision.
- The catalog label survived summary ingestion, but the catalog and Sales Records initially queried only their receipt and product tables. The first compatibility patch fixed those views and mapped channels and reported order quantities. It did not retain fulfillment, marketing, contribution or the two reported average-price columns. Run #85 could not derive unique receipts or basket data because the CSV has no receipt IDs.
- Dated summary rows used a month-boundary date as an internal aggregation key. The former weekday and weekly-series logic treated that key as a daily observation. Neither the arithmetic checks nor the strategy selections excluded that metric when it was present.
- Monthly model selection previously used one two-month holdout and omitted seasonal comparators. Scenario planning defaulted to an average over the entire selected history. Those decisions did not follow from data coverage or more recent business performance.

## Compatibility and operations

The migrations `2026_12_16_001800_add_reported_summary_financials` and `2026_12_16_001900_index_summary_reporting_grain` are additive and have run on local development and test MariaDB. The first compatibility migration `001700` remains required for installations that have not applied it. Ledger entries retain nullable declared metrics and store the mapped CSV columns, mapper confidence and quality report with the import. Analytics calculation version 6 and monthly forecast specification v2 generate new snapshots while earlier revisions remain readable.

Copperline's import #85 was verified with `summary-imports:repair 64 85 1` and replaced by import #86 at revision 4 using the original private file. Original import #84, intermediate import #85, and saved Gemini Run #85 are retained. The saved report content hash before and after repair is `d5cda029fc9d678786a3472b1fde66060e1fa3b14d388bb30c372922b83786f1`. Mock Run #86, report #69, demonstrates the corrected workflow without calling Gemini. The command writes only after an authorized dry run and matching row counts. A repeated application against an already superseded import is rejected.

Exact financial headers take precedence. Monetary and percentage discounts are reconciled when both are supplied. Summary rows use deterministic decimals, retain explicit net and COGS, and check comparable gross, net, profit and contribution identities. Optional expenses remain unavailable where source coverage is missing. Category, channel, product, branch and region can be reported independently. The importer rejects conflicting rows at the same reporting grain and detects overlapping rollups within a file. Weekly, monthly, quarterly and annual reporting labels retain period bounds. The forecast requires a compatible history and does not generate weekly points from quarterly or annual totals.

## Reconciled results

| Metric                    |                       Saved Run #85 basis | Corrected full file |
| ------------------------- | ----------------------------------------: | ------------------: |
| Gross revenue             |                       Used as net revenue |    USD 7,553,248.66 |
| Discounts                 |                   USD 429,708.96 recorded |      USD 429,708.96 |
| Returns and refunds       |                               Unavailable |       USD 87,919.47 |
| Net revenue               |                          USD 7,553,248.66 |    USD 7,035,620.23 |
| COGS                      |                  USD 3,716,522.42 derived |    USD 3,198,893.99 |
| Gross profit              |                          USD 3,836,726.24 |    USD 3,836,726.24 |
| Gross margin              |                                    50.80% |              54.53% |
| Discount rate             | Unavailable as a valid gross-revenue rate |               5.69% |
| Fulfillment and shipping  |                               Unavailable |      USD 463,597.77 |
| Marketing                 |                               Unavailable |      USD 535,466.03 |
| Contribution profit       |                               Unavailable |    USD 2,837,662.44 |
| Aggregate reported orders |                               Unavailable |             277,889 |
| Units sold                |                              Source units |             538,164 |

Across 734 rows, the file covers 60 months, 3 channels and 5 categories. November yielded USD 158,873.02. The synthetic December rows report USD 164,725.56. Their arithmetic difference is 3.68%, but December was open when imported, so official month-over-month comparison is withheld. Confirmation and forecast training end November 30, 2026. Reported order counts may overlap across category groups. The derived ratio of revenue to those counts does not establish independent receipt-level average order value.

## Observed business patterns

- E-commerce contribution moved from USD 56,654.32 in 2024 to a USD 18,133.81 loss in 2025 while net revenue rose from USD 380,451.51 to USD 474,054.43. Discounts rose from USD 31,443.75 to USD 97,098.15, shipping from USD 72,659.14 to USD 100,514.88 and marketing from USD 65,977.20 to USD 128,983.43. The supplied 2026 rows report USD 94,982.01 in contribution, including incomplete December. Independently verify invoices and campaign accounting before assigning cause.
- Annual gross margin was 57.55%, 56.01%, 53.40%, 50.62% and 55.83% across 2022–2026. The latest percentage is based on reported amounts including December.
- Full-file 2026 channel net revenue is USD 707,454.14 Retail Café, USD 548,833.68 E-commerce and USD 517,190.47 Wholesale B2B. Their contribution profit figures are USD 469,137.28, USD 94,982.01 and USD 164,804.21 respectively.
- Wholesale units fell from 8,812 in 2023 to 8,544 in 2024 and 8,197 in 2025. The supplied 2026 file reports 10,475. Cold Brew RTD refunds were 6.22% of gross revenue in 2023, followed by 3.53%, 2.60% and 2.78%. Retail Café revenue fell from USD 41,074.95 to USD 17,826.65 in February 2023 and from USD 43,839.43 to USD 29,859.87 in March 2023 versus those same months in 2022. These observations do not establish customer loss, renovations, spoilage, attribution or ROI.

## Forecast and planning

Seven monthly candidates were compared using three-month rolling forecasts at 33 historical cutoffs. Each model used observations before its cutoff. The winner was selected by the lowest MAE and refit through November 30. These scores evaluate model selection and are not an independent future validation. [Forecasting: Principles and Practice, time-series cross-validation](https://otexts.com/fpp3/tscv.html)

| Candidate                        | MAE (USD) |   WAPE | Signed bias |
| -------------------------------- | --------: | -----: | ----------: |
| Naive                            |  9,735.44 |  7.57% |      −1.94% |
| Moving average                   |  9,947.88 |  7.74% |      −2.85% |
| Exponential smoothing            |  9,714.37 |  7.55% |      −3.27% |
| Linear trend                     |  9,062.00 |  7.05% |      −0.32% |
| Holt trend                       | 10,229.12 |  7.95% |      −0.26% |
| Seasonal naive                   | 14,845.17 | 11.54% |     −11.07% |
| Seasonal naive with annual drift | 11,728.01 |  9.12% |      −1.09% |

The December through February point forecasts are USD 151,238.31, USD 152,397.73 and USD 153,557.15. December remains in progress. The error bands reflect previously observed residuals rather than calibrated probabilities. Seasonal candidates did not beat the chosen trend on the shared evidence. The scenario baseline is USD 156,583.60 per month and a 55.46% gross margin from September–November 2026. The calculator evaluates recent one-, three-, six- and twelve-month results when consecutive closed data is available. It also records comparable prior-year months and the forecast average when available. The USD 147,789.86 average of the 2026 file includes incomplete December and was not used as the scenario baseline.

## Files and verification

The main implementation is in `app/Services/DataImport`, `app/Services/Analytics`, `app/Services/Forecasting/RevenueForecasts.php`, `app/Services/Workflows`, the tenant controllers, and the React Sales Records, Analytics, forecast and report pages. The unchanged synthetic fixture is `tests/Fixtures/Sales/copperline_coffee_sales_2022_2026.csv`. `MonthlyFinancialIntegrityTest.php` checks the original totals, reporting grain, forecasts, strategic evidence and report export authorization.

The 20 repository CSV fixtures run within the backend suite. The independent downloaded matrix retained the same import decisions, net amounts and gross profits as the prior release. Ambiguous dates still require review and the inventory fixture remains unsupported. Chrome opened Copperline report #68 with its correction notice and verified fresh local Mock Run #86, the three report modes, correct summary CSV and saved JSON, forecast cutoff, and five catalog categories. All three PDFs opened as A4 and contained the checked contribution total. The PDFs are local verification artifacts under `.tooling/harvestmart-report-49QiGX`.

Automated verification passed 203 SQLite tests, 10 MariaDB integration tests, 38 Vitest tests and 29 office simulation tests. Pint, TypeScript, frontend format and lint checks, and the production build passed. HarvestMart Chrome verification checked seven date presets, custom dates, grouping-invariant CSV totals, saved forecast history, and all three print modes for Runs #79 and #80.

The 17 December provenance follow-up passed 204 SQLite tests and reran MariaDB, frontend, office, lint, types and the production build. On a separate SQLite fixture, Chrome verified the simulated declaration in import history, automatically selected sample, Sales Records export, Analytics, Forecasts, the HQ report and the JSON export. The three local print artifacts are in `.tooling/harvestmart-report-c0rNxe`.

On 17 December the active Copperline workspace was business #65. Import #87 matches the same CSV hash and its Run #88 / report #71 contains the reconciled totals. The business #64 references above describe the earlier local verification. New browser checks used #65 and read its saved results.

## Remaining release limits

The app can reconcile contribution when the visible cost definition matches the file. Fixed costs, operating profit, net profit, receipt-level counts, customer retention, CAC and promotion attribution require separate evidence. The uploader can identify simulated data explicitly and the built-in sample is labeled automatically. Analytics calculation version 7 records the declaration with new snapshots. The contents of earlier saved reports remain pinned. Cross-file detection catches shared source and exact dimensional grain where indexed. Different aliases, independently named sources and legacy exports may still require owner review for overlaps. Unsupported forecast grains remain browseable as reported records.

Recommended commit message `fix: reconcile summary financials and validate adaptive monthly forecasts`. Release remains pending owner approval and a new independent acceptance pass.

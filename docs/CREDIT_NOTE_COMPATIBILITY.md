# Detailed invoice and credit-note acceptance

## Reproduced failure

The two saved previews for Clifton & Severn business #66, imports #88 and #89, both mapped Invoice ID and Invoice Date correctly. They also mapped Fiscal Quarter as a reporting period. The previous classifier evaluated product summaries before detailed invoices. It chose Product Sales Summary and interpreted the fiscal quarter as the date grain.

The source file contains 4,524 unique document IDs and zero identical rows. The summary validator rejected the 46 negative return quantities, then applied a fingerprint and a reporting-grain check that omit invoice identity. It skipped 66 fingerprints, rejected 2,841 additional records sharing a summary grain, and counted 1,571 summary rows. Together with the 46 invalid return quantities, that explains all 2,887 issues. Its preview revenue of GBP 1,980,587.28 matched the completed sales before credit notes.

## Implementation

The classifier evaluates invoice and receipt evidence ahead of reporting-period metadata. Signed credits require an explicit recognized return or credit status, a supplied document ID, negative quantity and matching financial signs. Discounts and COGS can reverse while the per-unit price and shipping expense remain non-negative. The importer validates gross, net and gross profit with decimal arithmetic and retains supplied COGS at the line level.

Invoice IDs are scoped to the business and source. Explicit line IDs distinguish separate lines, including identical items on different lines. For status-bearing documents without source line IDs, stable normalized line fingerprints allow exact duplicates to be skipped even when the file is reordered. Different documents with matching figures remain independent. Conflicts on the same document or line are reported. Original invoice references are stored only when supplied.

The additive migration adds document status, type, fiscal period, channel, region and optional invoice reference, plus reported gross, COGS and shipping on lines. Analytics calculation version 8 uses signed amounts for revenue, costs, gross profit and forecasts. It counts completed sales and credits separately. Purchase counts and average sale values exclude credits. Invoice exports without source line IDs do not establish complete purchase baskets. Recorded financial performance can be filtered by channel and compared by channel and region. Shipping stays outside gross profit. The Sales Records CSV and strategic report JSON retain signed values.

The current Clifton workspace on the local server is business #67. The earlier #66 workspace is absent from the current database. The supplied unchanged file is available for owner retesting. For a previously uploaded uncommitted file, the owner can refresh the preview using the existing private upload with `php artisan sales-imports:refresh-document-preview <business> <import> <owner>`. This command validates and updates the preview and never commits ledger entries.

## Expected and verified

The unchanged fixture is `tests/Fixtures/Sales/clifton_severn_sales_2021_2025.csv`. SHA-256 `a4eda8a67cc99ee45abbe567a97e6dbbab076c540fcbdb40d0cbddcfcee611b8` matches the downloaded original.

| Metric                            |           Expected |           Verified |
| --------------------------------- | -----------------: | -----------------: |
| Documents / sales / credits       | 4,524 / 4,478 / 46 | 4,524 / 4,478 / 46 |
| Exact duplicate source rows       |                  0 |                  0 |
| Products / categories / channels  |         14 / 5 / 4 |         14 / 5 / 4 |
| Completed sales net revenue (GBP) |       1,980,587.28 |       1,980,587.28 |
| Signed credits, net (GBP)         |         −25,812.51 |         −25,812.51 |
| Final net revenue (GBP)           |       1,954,774.77 |       1,954,774.77 |
| Gross sales after reversals (GBP) |       2,181,791.06 |       2,181,791.06 |
| Discounts after reversals (GBP)   |         227,016.29 |         227,016.29 |
| Net COGS (GBP)                    |       1,157,516.04 |       1,157,516.04 |
| Gross profit (GBP)                |         797,258.73 |         797,258.73 |
| Gross margin                      |             40.79% |             40.79% |
| Net units                         |            108,818 |            108,818 |
| Shipping and fulfillment (GBP)    |         167,932.98 |         167,932.98 |

The importer expects gross, discount and net in signed ledger convention. Returns with an unsigned amount, missing status or conflicting totals require source clarification. For multi-line invoices, map explicit source line IDs when identical lines are distinct. Shipping mapped at line grain must represent each line’s expense. Customer identifiers stay in the private source file and are excluded from business performance claims. No change to source CSVs was required.

## Verification

The full backend suite passed 206 SQLite tests and 4,141 assertions, including the previous Copperline, HarvestMart and CSV compatibility checks. MariaDB passed 10 tests. Vitest passed 38 tests and the office simulation passed 29. PHP formatting, frontend lint, TypeScript and the production build passed.

An isolated Chrome session verified the committed preview, the credit-note filter and 46-row signed export, exact dates and fiscal metadata, the sales overview with channel and region values, the catalog, the forecast view, and the mock report JSON. All three A4 PDFs include 46 credit notes and the GBP 25,812.51 reversal. The browser used a private fixture copy and did not write sales into the owner's workspace.

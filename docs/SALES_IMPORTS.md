# Sales data and CSV imports

From a business overview, open **Product catalog**, **Sales records**, or **CSV imports**. Owners and staff can add catalog entries and import sales. Viewers can read the catalog, sales and committed import reports. Owners confirm complete source coverage when they know an export contains every sale in a date range.

## Import a file

1. Open **CSV imports** and download the template, or drop your export on the Headquarters office. Supported delimiters are comma, semicolon, tab and pipe. Supported encodings are UTF-8 with or without a BOM, UTF-16LE/BE and Windows-1252. Choose the encoding explicitly in **File format** if detection is uncertain. The displayed limit is the lower of the application limit and PHP's effective request limit. Imports accept up to 256 columns and 1 MiB per record, including quoted multiline cells.
2. Enter a stable **Source system** such as `register-1` or `online-store`. Map the required columns. **Sale ID**, **Line ID** and **Product SKU** use 1–64 letters, digits or `. _ : -` with a letter or digit first. They are normalized to uppercase. The source system uses the same identifier format and is normalized to lowercase. **Sale date** uses `YYYY-MM-DD` in the business calendar.
3. Select **Create missing products** if the CSV declares new SKUs. Map **Product name** and optionally **Category**. Add a name for each new SKU. Existing SKUs use the saved catalog. Owners can also enter a confirmed coverage range when they know the export is complete.
4. Run **Validation preview**. Check counts, row numbers and a sample of the new lines. Fix the CSV and upload the correction, or adjust the mapping and preview again if the report has errors. Re-run the preview when business data has changed.
5. Click **Commit import**. Open a saved sale from **Sales records** and follow its source import to see the filename, revision and original CSV row numbers.

Smart Import commits supported files with validated, unambiguous mappings. It can identify English and Filipino headings, detailed and line-only transactions, daily and calendar-period summaries, wide monthly sales, and date-aware or undated product summaries. Calendar periods can use `YYYY-Www`, `YYYY-MM`, `YYYY-Qn`, or `YYYY`. Use the review screen when the sale date, money, discounts or column meanings are unclear. Confirm full coverage only when the source includes every sale and any zero-sales day in the range. See the [tested examples](V1_RELEASE_VALIDATION.md#downloaded-csv-fixtures).

Select **Simulated or sample data** in **CSV imports** for training or test files. **Use sample CSV** selects it automatically. The declaration follows the import into sales records, analytics, forecasts and new reports. Use a separate source for test data to keep it out of operational totals. Earlier imports retain the origin recorded at upload. The app cannot determine origin from the numbers alone.

## Values and duplicates

For detailed invoice files, map **Sale ID**, **Sale date**, **Document type / order status**, and supported financial fields. A fiscal period is optional metadata. Signed credit notes need their own supplied IDs and a supported credit or return status. Use negative quantities and signed gross, discount, net and COGS amounts. Unit price and shipping expense remain non-negative. Credit note reversals already belong to net sales. Keep a refund represented by a credit note out of any separate receipt refund deduction. If the file contains genuine identical lines within a document, map their source line IDs. See [credit-note acceptance](CREDIT_NOTE_COMPATIBILITY.md).

For summary imports, map explicit net revenue, gross revenue, discounts, returns and refunds, and COGS to their own fields. A supplied net amount is stored directly. To derive net from an explicit gross column, supply both discounts and returns/refunds, with zero only where the source reports zero. When the source supplies both deductions and gross and net revenue, the import checks that the amounts reconcile. Mapped monetary headers such as `Net_Revenue_USD` declare their currency. Resolve a mismatch by choosing a business with the matching currency or by supplying an explicitly converted export. Once a business has committed receipts or summaries, its currency and timezone are locked.

**Sales records** shows summary data separately from individual receipts. You can filter and export by source, channel, category and overlapping dates. An export contains the whole matching summary rows and carries each row's original period, currency and CSV row number. Reported orders are source totals, and availability of verified receipts is shown separately. A monthly period that was still open at import keeps its reported sales. Coverage confirmation and completed-month forecast training exclude it. **Product catalog** shows category data by sales source. Categories from a CSV do not create individual products or catalog SKUs.

For the verified legacy monthly case that mapped gross revenue as net, an operator can run `php artisan summary-imports:repair <business> <import> <owner>` to preview the corrected row count and financial totals. Add `--apply` to commit a new authorized revision after checking the preview. The command uses the original private file, refuses unrelated mappings or active analyses, and keeps the earlier import and saved report history.

| Field         | Meaning                                                                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quantity      | Positive on sales and negative on explicit credit notes, up to six whole digits and three decimal places.                                                             |
| Unit price    | Non-negative, up to five whole digits and four decimal places.                                                                                                        |
| Line discount | Signed amount on the line, up to eleven whole digits and four decimal places. A blank discount means zero. Its magnitude cannot exceed the line's gross amount.       |
| Unit cost     | Optional, up to five whole digits and four decimal places. A blank cost is stored as unknown.                                                                         |
| Currency      | The business uses one base currency. If mapped, each row must match the base currency. Unmapped files are interpreted in the base currency shown on the preview page. |

Enter plain decimals with a period, without symbols or grouping separators. Each sale should include all of its lines and a single sale date. The business and source system scope each sale ID. An exact repeat of a sale or a repeated identical line within the file is counted as skipped. A changed or partial copy of an existing sale, or conflicting lines with the same ID, stops the whole import. Row errors retain their original 1-based file line numbers, including the header and intervening blank lines.

Files are kept on a private disk without a download route. Each preview records the file hash, mapping, validation results and business revision. A commit checks the preview token, file hash and revision again. It writes catalog additions, new sales, source row references and the audit entry in one database transaction. If all sales are repeats, the import stays in history without advancing the revision unless it adds a new confirmed coverage range. Currency, timezone and referenced catalog labels are protected once sales establish their history. Phase 03 will use these records for deterministic analytics.

## Synthetic examples

Follow the [CSV import demo](CSV_IMPORT_DEMO.md) to select the in-app sample, validate 52 weeks of synthetic sales in the current business currency, and check the forecast. The app uses the same preview and commit steps as an uploaded file.

Use a test business with base currency SGD and label the source system `synthetic-retail`, `synthetic-restaurant` or `synthetic-ecommerce`. These fixtures are examples with known expected results. Each contains two sales and three sale lines.

- [Retail CSV](../tests/Fixtures/Sales/synthetic-retail.csv) includes weighted quantity and an unknown unit cost.
- [Restaurant CSV](../tests/Fixtures/Sales/synthetic-restaurant.csv) includes a product name with a quoted comma.
- [E-commerce CSV](../tests/Fixtures/Sales/synthetic-ecommerce.csv) includes a zero-priced bundle item and a line discount.

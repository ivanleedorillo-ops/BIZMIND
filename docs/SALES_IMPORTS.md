# Sales data and CSV imports

From a business overview, open **Product catalog**, **Sales records**, or **CSV imports**. Owners and staff can add catalog entries and import sales. Viewers can read the catalog, sales and committed import reports. Owners confirm complete source coverage when they know an export contains every sale in a date range.

## Import a file

1. Open **CSV imports** and download the template, or drop your export on the Headquarters office. Supported delimiters are comma, semicolon, tab and pipe. Supported encodings are UTF-8 with or without a BOM, UTF-16LE/BE and Windows-1252. Choose the encoding explicitly in **File format** if detection is uncertain. The displayed limit is the lower of the application limit and PHP's effective request limit. Imports accept up to 256 columns and 1 MiB per record, including quoted multiline cells.
2. Enter a stable **Source system** such as `register-1` or `online-store`. Map the required columns. **Sale ID**, **Line ID** and **Product SKU** use 1–64 letters, digits or `. _ : -` with a letter or digit first. They are normalized to uppercase. The source system uses the same identifier format and is normalized to lowercase. **Sale date** uses `YYYY-MM-DD` in the business calendar.
3. Select **Create missing products** if the CSV declares new SKUs. Map **Product name** and optionally **Category**. Add a name for each new SKU. Existing SKUs use the saved catalog. Owners can also enter a confirmed coverage range when they know the export is complete.
4. Run **Validation preview**. Check counts, row numbers and a sample of the new lines. Fix the CSV and upload the correction, or adjust the mapping and preview again if the report has errors. Re-run the preview when business data has changed.
5. Click **Commit import**. Open a saved sale from **Sales records** and follow its source import to see the filename, revision and original CSV row numbers.

Smart Import commits supported files with validated, unambiguous mappings. It can identify English and Filipino headings, detailed and line-only transactions, daily and monthly summaries, wide monthly sales, and date-aware or undated product summaries. Use the review screen when the sale date, money, discounts or column meanings are unclear. Confirm full coverage only when the source includes every sale and any zero-sales day in the range. Weekly, quarterly and annual grouping works on dated records. Standalone files containing only a week, quarter or year label may need to be reshaped to supported dates or periods. See the [tested examples](V1_RELEASE_VALIDATION.md#downloaded-csv-fixtures).

## Values and duplicates

| Field         | Meaning                                                                                                                                                               |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Quantity      | Greater than zero, up to six whole digits and three decimal places.                                                                                                   |
| Unit price    | Non-negative, up to five whole digits and four decimal places.                                                                                                        |
| Line discount | Total discount on the line, up to eleven whole digits and four decimal places. A blank discount means zero. The discount is bounded by quantity × unit price.         |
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

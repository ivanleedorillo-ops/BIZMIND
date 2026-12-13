# BIZMIND CSV import demo

Use a fresh demo business so its sales and forecasts are easy to check. The sample contains 52 synthetic weekly sales in the business’s currency.

1. Open [BIZMIND](http://127.0.0.1:8000) and sign in if prompted. Under **Businesses**, open a demo business or click **New business** and create one named **CSV Import Demo**. Open its **AI Headquarters** page and select **Sales data** below the office.
2. Click **Use sample CSV**. Wait for the message confirming the sample was selected, then click **Upload for preview**. The **Map CSV columns** screen should open with the sample headers already mapped.
3. Enter `synthetic-weekly` under **Sales source name**. Check **Create missing products and their categories**. Under **Dates covered by this export**, check **I confirm this export covers every day in the selected range**. Set **First covered day** to **8 December 2025** and **Last covered day** to **6 December 2026**.
4. Click **Run validation preview**. The **Data quality report** should show **52 New sales** and **0 Issues** on the first run. You can stop here to verify the upload and preview.
5. Click **Commit import** to save the sample sales to the demo business. Look for **Import committed from synthetic-weekly**. Open **View sales records** to see the saved sales.
6. To see the forecast, click **View forecast** on the committed import. Set **Through Sunday** to **6 December 2026**, select `synthetic-weekly` as **Sales source**, and click **Run forecast**. The chart should show 52 confirmed weeks and a four-week projection.

## Recover missing sample coverage

If the sample sales were already committed without coverage, upload the same sample with the same source name and confirm the full date range in step 3. The preview should show **0 New sales** and **0 Issues**. Click **Commit import** to record coverage for the existing sales. Then click **View forecast** and use the settings in step 6.

## Upload your own sales export

1. Open **AI Headquarters** and drop the file on the office floor or select **Choose CSV**. Use **Sales data > File format** before uploading if the file uses an older encoding, has no header, or has extra records above the column names.
2. Check the suggested mapping for Sale ID, Line ID, Sale date, Product SKU, Quantity, and Unit price. Use **Dates, numbers, and line IDs** for local date or decimal formats. Select the one-row option only if the export has one line per sale. Map Product name to create new products.
3. Keep the same source name for exports from the same system. Confirm a date range only if the export contains every sale in that range. Click **Run validation preview**, then **Commit import** after validation passes.
4. Click **Analyze this file** as a business owner. The Data Engineer inspector shows the pinned file and validated row count when evidence is ready. Sales and forecasting use the file's sales source. Follow the queued run, or replay it after completion.

### Supported exports and limits

- CSV, TSV, PSV, and delimited TXT. The importer detects comma, semicolon, tab and pipe separators. It supports quoted fields with line breaks and Excel separator declarations.
- UTF-8 and BOM-marked UTF-16 are detected. Use **File format** to select Windows-1252 or the byte order for UTF-16 without a BOM.
- The local installation accepts **64 MiB per upload**. The import reads records in a stream and reviews them in database batches without a total row cap. An individual logical record is limited to 1 MiB and an individual sale to 20,000 input lines. Split larger files between complete sales and import them under the same source name.
- Export spreadsheet workbooks as delimited sales text. The system needs mappable sales information such as dates, quantities, and prices. Sales coverage for forecasting still needs explicit confirmation.

The parser handles quoted multiline fields and exposes controls for delimiter, encoding, skipped records and column headers. The upload form shows the active server size limit and reports progress. [RFC 4180 CSV format](https://www.rfc-editor.org/info/rfc4180/) [W3C CSV dialects](https://www.w3.org/TR/tabular-metadata/#dialect-descriptions) [GOV.UK file upload](https://design-system.service.gov.uk/components/file-upload/)

## Forecast from a sales export

Choose **Forecast** and select one sales source. Leave **History to use** on **Automatic** to use the latest usable cutoff. When confirmed coverage is unavailable, the page can show a **Recorded-sales estimate** using 16 or more consecutive completed calendar weeks with transactions. This estimate projects the recorded sales totals from the file. Weeks without sales records remain unavailable.

To use confirmed coverage, obtain a complete export for at least 16 consecutive weeks and confirm the range during validation. **Sales overview** shows the recorded totals for the chosen dates. [Forecast methods and limitations](SALES_FORECASTS.md)

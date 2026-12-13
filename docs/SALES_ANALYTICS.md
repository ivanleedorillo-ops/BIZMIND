# Phase 03 historical sales analytics

Open a business and select **Sales analytics**. The default view covers 30 calendar days ending on the latest committed sale or confirmed coverage date in scope. Set a date range, a daily, weekly, monthly or yearly grouping, and optionally a source system. A week starts on Monday. The first and last chart buckets respect the dates selected. Day grouping supports up to 366 days. Longer ranges of up to 3,660 days use another grouping.

## How the figures are calculated

| Figure                               | Calculation rule                                                                                                                                                                                                                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Net revenue                          | For each saved sale line, multiply quantity by unit price and subtract its total line discount. Round each line half up to the currency’s minor units before adding it. JPY and VND use whole units. The other currently supported currencies use two decimal places.          |
| Transactions and average transaction | Count each distinct sale header once. Divide net revenue by the transaction count when the period contains sales.                                                                                                                                                              |
| Gross profit and margin              | Round each known line’s quantity × unit cost to the currency precision. Subtract total costs from recorded net revenue when every recorded line has a cost. Margin divides gross profit by positive net revenue. Costs and margins with missing inputs display as unavailable. |
| Revenue growth                       | Compare net revenue for the selected dates with the immediately preceding period containing the same number of calendar days. Both periods must have complete coverage, and previous revenue must be positive.                                                                 |
| Product and category performance     | Rank the top ten rows in the current period by net revenue, with quantities, revenue and available gross profit. Products without a category are grouped as Uncategorized.                                                                                                     |
| Weekday sales profile                | Average net revenue for each weekday using confirmed days in the selected window. Four confirmed occurrences are required for the weekday’s value to appear.                                                                                                                   |

The published amounts and tables use exact decimal arithmetic. The charts plot those amounts and provide the exact values on hover. The trend data table provides the same values for keyboard and screen-reader users.

## Coverage, zero values and provenance

The report considers a day confirmed when every selected source has a committed coverage range that includes it. Coverage ranges for one source can overlap or touch. The **All sources** option includes each committed source at the selected dataset revision. If an inactive source lacks coverage for a period, choosing a specific source can produce a narrower comparison.

Confirmed days with no recorded sales contribute zero. Unconfirmed days with no recorded sales remain unavailable. Recorded sales from incomplete periods still appear as observed totals. Coverage counts and chart colors show which periods are complete.

Each saved snapshot records a dataset revision, exact date range, grouping, source selection, business timezone, currency and calculation version. The same inputs at the same revision reuse the snapshot. When imports advance the revision, the newest view uses the new data and the earlier snapshot remains available. Open **Dataset revision** to save its permalink. **View source sales** applies the snapshot’s dates, source and revision to the sales records. From a saved sale, open its private import report to review the original file name and row numbers.

## Verify with synthetic data

The [sales import guide](SALES_IMPORTS.md) contains three labeled example CSVs. In a test business with SGD as its base currency, the retail example produces **SGD 39.69** net revenue across **2** sales and an average of **SGD 19.85**. Gross profit for the whole example is unavailable because one line has an unknown unit cost. The restaurant example produces **SGD 17.70** net revenue and **SGD 10.35** gross profit. The e-commerce example produces **SGD 125.00** net revenue. Forecasting is the next milestone.

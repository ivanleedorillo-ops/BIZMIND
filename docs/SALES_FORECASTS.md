# Weekly revenue forecasts

Open **Forecast** in AI Headquarters to see four projected weeks, recorded amounts, model accuracy and saved source evidence.

The forecast shows when it was generated and the latest recorded sales date for the selected source. **Cutoff relative to sales** measures the cutoff's lag within that dataset. **Calendar days old** measures the dataset's age as of today in the business timezone. For example, a June cutoff can align with a June dataset while the sales themselves are several months old. A saved strategic report shows these figures as of publication when available. Reopening a saved forecast can show updated calendar status and confirmed actuals while retaining its originally projected values.

The projection table and CSV export label ended, in-progress and upcoming periods. An ended period shows confirmed actuals only when the matching period has confirmed sales coverage. Historical holdout error describes observed past performance and cannot guarantee future accuracy.

## History and provenance

- Weeks run Monday through Sunday in the business timezone. **Automatic** looks for the latest usable cutoff within the available history. Set **Through Sunday** to search up to an earlier date. A historical projection starts on the Monday after its chosen cutoff.
- **Confirmed coverage** requires at least 16 consecutive weeks with all seven days confirmed for every selected source. A fully covered week with no sales counts as zero. This is the basis for forecasts used by analysis workflows.
- When confirmed history is insufficient, **Automatic** can show a **Recorded-sales estimate** for one source. It uses at least 16 consecutive complete calendar weeks containing recorded transactions, inside the source's observed date range. A week with no records remains unavailable and breaks the streak. Missing transactions can affect both the projections and their error measures.
- Both modes look back up to 104 weeks. Saved confirmed forecasts and recorded-sales estimates use separate forecast specifications on revision-pinned snapshots.
- The forecast links to its analytics snapshot and source manifest. The snapshot records the date window, source selection, business currency and timezone, import fingerprints and dataset revision. **Saved forecast** reopens the same result even after new imports change the current revision.

## Model selection and accuracy

The last four consecutive weeks form a common holdout. Each model produces the entire holdout forecast from the preceding training weeks. The three baselines produce a flat projection:

| Model                        | Calculation                                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Naive                        | Use the last training week's net revenue.                                                                              |
| Four-week moving average     | Average the last four training weeks.                                                                                  |
| Simple exponential smoothing | Start at the first training value and update the level with 30% of the new observation and 70% of the preceding level. |

Predictions use the business currency's minor units. The lowest holdout MAE wins using the absolute error before the reported MAE is rounded. Ties prefer naive, then moving average, then exponential smoothing. The winning model is refit on all eligible history to forecast the four weeks after the cutoff. The dashboard shows MAE and RMSE in the business currency and MAPE as a percentage. MAPE is unavailable if any holdout actual is zero. The same holdout supports model selection and the displayed comparison. Independent research evaluation requires additional forecast origins. [Evaluating point forecast accuracy](https://otexts.com/fpp3/toolbox.html#evaluating-point-forecast-accuracy) · [Time-series cross-validation](https://otexts.com/fpp3/toolbox.html#time-series-cross-validation)

Historical error ranges appear after at least eight earlier, non-overlapping four-week tests from expanding training windows of at least 12 weeks. These windows end before the model-selection holdout. For each step, add the observed minimum and maximum signed errors to the new prediction, including the prediction itself and flooring the lower bound at zero. The range describes past errors and carries no calibrated coverage probability. The baseline models have no trend, seasonality, promotions or product-demand effects.

## Labeled synthetic walkthrough

In a separate SGD demo business, upload the [synthetic 52-week CSV](../tests/Fixtures/Sales/synthetic-weekly-forecast.csv) from **CSV imports**. Use a unique source name, enable product creation, and confirm coverage from **8 December 2025** through **6 December 2026** before preview and commit. Set **Through Sunday** to **6 December 2026** and select that source. The result uses 48 training weeks and four holdout weeks, and shows projections for 7 December 2026 through 3 January 2027 with historical error ranges from nine earlier tests.

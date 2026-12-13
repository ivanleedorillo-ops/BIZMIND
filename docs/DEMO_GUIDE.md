# BIZMIND capstone demo

## Before presenting

Open the local app and verify that the Laravel server, database and workflow worker are running. Start Reverb for live updates if configured. Sign in as a verified owner and prepare a fresh synthetic demo business. Keep an existing mock report open in a separate tab as a fallback. [Local services](DEPLOYMENT.md#windows-loopback-setup)

- Defense presentation [PowerPoint](defense/BIZMIND-Capstone-Defense.pptx) · [PDF](defense/BIZMIND-Capstone-Defense.pdf)
- [Recorded AI Office replay](defense/AI-Office-Replay.mp4)
- [Step-by-step CSV import](CSV_IMPORT_DEMO.md)

## Run the demo in seven minutes

| Time      | Presenter action                                                                                                                                                                                                                                                        | Show the audience                                                                                                                               |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:00–0:45 | Introduce the problem and open the synthetic demo business.                                                                                                                                                                                                             | Sales exports can inform planning when the business can trace every conclusion to the underlying data.                                          |
| 0:45–2:30 | Open **CSV imports** → **Use sample CSV** → **Upload for preview**. Use `synthetic-weekly`. Check **Create missing products and their categories**. Confirm **8 December 2025** through **6 December 2026** under **Source coverage**, then run the preview and commit. | **52 New sales**, **0 Issues**, then **Import committed from synthetic-weekly**. Open the **Sales records** link if asked to show a source row. |
| 2:30–3:45 | Open **Revenue forecast**. Set **Through Sunday** to **6 December 2026**, select `synthetic-weekly` as **Sales source**, and click **Run forecast**.                                                                                                                    | 52 confirmed weeks, four holdout weeks, a four-week projection and a source analytics link.                                                     |
| 3:45–5:15 | Open **Analysis workflows** → **Start mock analysis** → **Open AI Headquarters**. Click **Replay activity** when the run has completed. Select a workstation and the conference room.                                                                                   | Five runtime roles, recorded task states and review activity. The mock run uses simulated responses and incurs no provider charges.             |
| 5:15–7:00 | Click **Open plan** or open it from **Strategic reports**. Follow one evidence link and select **Print plan**.                                                                                                                                                          | A saved recommendation, its source evidence and dataset revision. Explain that report outputs support the owner’s decision.                     |

Use a fresh demo business for each full import. If the preview flags missing SKUs, enable product creation and rerun the preview. If a prepared business already has the sample, open its existing report and play the saved review. A completed workflow can be reused for the same dataset and settings.

## Demonstration datasets

All four CSVs contain synthetic data. The fixture files use SGD. The built-in **Use sample CSV** option serves the weekly fixture in the business’s base currency. Use a separate demo business per fixture for the listed expected results.

| Dataset                                                                  | Expected result                                                                                                                                              |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Weekly forecast](../tests/Fixtures/Sales/synthetic-weekly-forecast.csv) | 52 sales, 52 weeks of confirmed coverage when the listed dates are entered, a four-week holdout and a four-week projection. Use this file for the main demo. |
| [Retail](../tests/Fixtures/Sales/synthetic-retail.csv)                   | Two sales, three lines and SGD 39.69 net revenue. Weighted quantity and an unknown unit cost.                                                                |
| [Restaurant](../tests/Fixtures/Sales/synthetic-restaurant.csv)           | Two sales, three lines, SGD 17.70 net revenue and SGD 10.35 gross profit. Includes a quoted comma in a product name.                                         |
| [E-commerce](../tests/Fixtures/Sales/synthetic-ecommerce.csv)            | Two sales, three lines and SGD 125.00 net revenue. Includes a zero-priced bundle item and a line discount.                                                   |

The short fixtures are also useful for showing the explicit insufficient-history forecast. The replay video came from a separate synthetic run and is suitable for a demo when a live office tab is unavailable. [Measured results and limitations](TESTING.md#phase-09-verification)

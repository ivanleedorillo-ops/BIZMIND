# Testing and evaluation strategy

## V1 release checks

Run the build before HTTP tests, and run the database suites serially. The Laravel suite uses in-memory SQLite. The MariaDB suite requires the dedicated `.env.testing` schema and its migrations. Verify that schema name before applying migrations. Chrome QA uses local or isolated installations, and provider errors are simulated. Detailed fixtures, observed results, private staging requirements and known limits are in the [V1 release validation](V1_RELEASE_VALIDATION.md).

```powershell
npm.cmd run build
php artisan test --filter=test_twenty_real_world_csv_formats_matrix
php artisan test --compact
php vendor/bin/phpunit -c phpunit.mariadb.xml
npm.cmd run types:check
npm.cmd run check
npm.cmd test
node --test tests/Frontend/office-life.test.mjs
```

## Verification by milestone

| Layer                      | Cases and acceptance evidence                                                                                                                                                                                                                                                                                                                                   |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Foundation                 | Register, sign in/out, verify, request/reset password, create and switch businesses. Test each role, ownership atomicity, last-owner concurrency and policy coverage in MariaDB integration tests. Check CSRF enforcement through the served application where real middleware runs. Verify private project paths and the built UI through the browser or HTTP. |
| Import                     | Use labeled retail, restaurant and e-commerce CSVs and hand-labeled expected outcomes. Cover invalid encoding, mappings, conflicting and duplicate transactions, stale previews, limits, concurrent confirm, rollback and row-level provenance.                                                                                                                 |
| Analytics                  | Compare hand-derived results for periods, discounts, decimal rounding, product/category totals, cost coverage and zero versus unavailable data. Check consistent snapshot results when imports commit concurrently.                                                                                                                                             |
| Forecast                   | Known series, missing periods, confirmed zeros, short histories, holdout boundaries, model choice and reproducible MAE/RMSE. Confirm holdout values are used only for scoring and model selection before final refit. Confirm no future observations enter the folds used for research comparisons.                                                             |
| Provider and orchestration | Mock outputs cover malformed schema, unknown or mismatched evidence, refusal, timeout, throttling, unresolved disagreements, the two-round cap, duplicate jobs, budget concurrency, cancellation and terminal recovery. Verify usage reconciliation and platform/tenant budget isolation. Live synthetic check runs only after owner approval.                  |
| HQ, report and scheduler   | Reconstruct status after browser refresh, socket disconnect, authorization changes and replay duplicates. Verify keyboard-accessible status panels, stable persisted reports and simulator-disabled operation. Later test monthly/weekly slots, missed runs, overlap prevention and duplicate triggers.                                                         |
| System and deployment      | Browser tests on agreed devices, documented workloads, restore verification, audit data review, dependency advisories and owner-approved UAT. Capture environment, dataset size, iterations, percentiles, failed runs and limitations.                                                                                                                          |

Use unit tests for data types, math and pure state rules, Laravel feature tests for HTTP and policies, MariaDB integration tests for database constraints and concurrent writes, provider fakes for repeatable AI cases, and a focused browser tool for end-to-end and accessibility checks. Keep test data isolated and synthetic. Protect any later consented business datasets under the approved evidence policy.

## Evaluation measures

| Measure                          | Proposed method                                                                                                                                                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Data processing and completeness | Import precision and recall against a labeled fixture, no silent row loss, and trace all committed details to source rows.                                                                                                                                               |
| Numerical correctness            | Exact match for expected monetary amounts under the documented rounding rule. Use specified numeric tolerances for forecast calculations.                                                                                                                                |
| Forecast performance             | Report MAE and RMSE relative to naive on identical chronological folds and horizons. Report fraction of ineligible series and reasons separately.                                                                                                                        |
| Recommendation quality           | Blind rubric for relevance, actionability, evidence support, consistency and appropriate handling of uncertainty. Score each criterion from 0 to 3 with agreed examples. Report reviewer agreement and unsupported-claim rate.                                           |
| Reliability and security         | Track completion, failed and cancelled runs, duplicate publications and successful recovery on specified faults. Require zero cross-tenant grants and zero unauthorized live calls in the acceptance suite.                                                              |
| Cost, latency and usability      | Record per-run elapsed time, median and p95 under a declared workload, dispatch and replay times, tokens, provider charges and user task completion. Capture task time, errors and qualitative feedback in UAT. Set thresholds with the owner before running evaluation. |

The [research design](RESEARCH_NOTES.md) defines paired evaluation and evidence handling. Phase 08A verified 109 Laravel tests and seven MariaDB integration tests. Invitation checks cover owner authorization, recipient email and verification, role limits, expiry, revocation and single-use acceptance. Report checks confirm that later imports leave the saved report's evidence pinned. The MariaDB suite checks its dedicated schema before opening a transaction. See the [development log](DEVELOPMENT_LOG.md) for results.

## MVP acceptance

| Check                                  | Result                                                                                                                                   |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Labeled import, analytics and forecast | Chrome verified the synthetic weekly CSV import, coverage, 52 confirmed weeks, a four-week projection and chronological holdout.         |
| Queue, Headquarters and publication    | Chrome observed the mock run through the database queue and a private Reverb notification, then opened the published plan.               |
| Report history, evidence and print     | Chrome reopened the plan from history, opened its pinned analytics and verified the browser print output.                                |
| Invited member access                  | A separate verified viewer accepted the invitation and reopened the plan. The owner-only Members page returned HTTP 403 for that viewer. |
| Live OpenAI acceptance                 | Pending separate authorization for a synthetic business, credential and spending limit.                                                  |

## Phase 09 verification

The MariaDB integration suite ran the three short synthetic fixtures from upload through saved strategic report. Each had two sales and three lines. Each report showed insufficient forecast history and preserved the known or unavailable cost results.

| Fixture    | Net revenue (SGD) | Gross profit (SGD) |
| ---------- | ----------------: | -----------------: |
| Retail     |             39.69 |        Unavailable |
| Restaurant |             17.70 |              10.35 |
| E-commerce |            125.00 |        Unavailable |

On the separate 52-week synthetic series, the engine fit 48 weeks and compared all three baselines on the final four. Last-week naive had the lowest holdout MAE and was selected. These were measurements on synthetic history.

| Forecast baseline            | MAE (SGD) | RMSE (SGD) |
| ---------------------------- | --------: | ---------: |
| Last-week naive              |     12.50 |      13.30 |
| Four-week moving average     |     14.88 |      17.36 |
| Simple exponential smoothing |     14.09 |      16.38 |

### Performance

The local benchmark uses a synthetic 1,000-row CSV with one sale per row and 52 weeks of confirmed coverage. It runs against the dedicated `bizmind_test` MariaDB schema and rolls back each iteration. On Windows 11 with Ryzen 5 5600G, PHP 8.3.37 and MariaDB 10.11.16, each pass used one warm-up and ten measured iterations. Latencies are wall-clock milliseconds and p95 uses the nearest rank. Query counts came from Laravel’s query log. The workflow measurement drives seven mock tasks directly. The Chrome walkthrough exercises a separate queue worker.

| Operation                                | Median before → after (ms) | p95 before → after (ms) | Queries before → after |
| ---------------------------------------- | -------------------------: | ----------------------: | ---------------------: |
| Stage CSV                                |                9.60 → 9.42 |           13.79 → 12.45 |                  3 → 3 |
| Preview CSV                              |              29.51 → 29.92 |           54.15 → 64.21 |                12 → 12 |
| Commit CSV                               |            556.07 → 358.20 |         923.80 → 382.32 |          2,016 → 1,030 |
| Build analytics                          |              51.04 → 51.04 |           60.96 → 90.07 |                  8 → 8 |
| Build forecast                           |              67.05 → 67.39 |          76.54 → 121.42 |                10 → 10 |
| Run mock workflow                        |            176.46 → 177.14 |         304.52 → 273.91 |              251 → 251 |
| Refresh Headquarters at the latest event |                6.52 → 5.68 |            19.32 → 9.03 |                 11 → 8 |

Another optimized pass while the browser and static checks were running returned the same query counts. Its commit median was 539.11 ms and p95 was 1,147.53 ms. This is a local benchmark with a small sample. Production throughput, concurrent tenant load and live provider timing remain unmeasured.

Run the benchmark from the project root with the project PHP executable and a configured `bizmind_test` schema.

```powershell
php vendor/bin/phpunit -c phpunit.mariadb.xml tests/Performance/Phase09Benchmark.php
```

### Security and owner walkthrough

- Laravel and MariaDB checks covered authorization across businesses, report and event replay access, channel revocation, credential masking, usage reservations, and rejection of invalid provider output. Loopback HTTP checks passed for private paths, guest redirects and CSRF protection. The locked Composer and NPM dependency audits reported no advisories.
- The owner completed the PHP sample import, generated a mock plan and viewed Headquarters. The walkthrough revealed that **Commit import** only appears after a passing preview, and the mock run can finish before the office opens. The [CSV guide](CSV_IMPORT_DEMO.md) and [Headquarters guide](AI_HEADQUARTERS.md#watch-a-mock-run) describe the validation and replay controls.
- A formal participant study still needs an approved consent and recruitment procedure. The planned session covers sample import, dashboard interpretation, forecast sufficiency, Headquarters activity and tracing a report finding to its source. Record completion, elapsed time, errors and feedback under anonymized IDs. [Research design](RESEARCH_NOTES.md)

## Headquarters workspace verification

Run the custom CSV journey on the local test installation after building assets.

```powershell
npm.cmd run build
node .tooling/phase02-browser.mjs hq-workspace
```

The Chrome fixture uses an isolated SQLite database and a mock provider. It drops a semicolon-delimited CSV on the Phaser floor, confirms the coverage dates, commits the preview, checks the historical forecast, starts a source-specific workflow using a real local queue worker, and opens its plan and pinned source results in Headquarters. The forecast, recovery, and MVP browser modes also passed. Regression coverage includes a historical source cutoff, source isolation in workflow evidence, and cross-business report access.

## Flexible CSV verification

The Headquarters browser case uploads a semicolon export above 2 MiB with 1,202 records, maps its POS aliases, confirms its coverage and commits it. It verifies the historical forecast, queues **Analyze this file**, checks the Data Engineer's persisted file and record count, and opens the published plan. The theme browser case checks the BIZMIND wordmark in the business banner. The PHP sample browser case still exercises the oversize error with a smaller test limit.

Feature checks cover a UTF-16 export with an Excel separator declaration, a quoted multiline name, localized prices, and a headerless Windows-1252 export. They verify rejecting cross-business file pins and rolling back both ledger and scratch rows after a late write failure. MariaDB runs with the normal application grants.

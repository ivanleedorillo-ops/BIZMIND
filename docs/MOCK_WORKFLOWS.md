# Mock analysis workflows

In BIZMIND, select a business, open **Analysis workflows**, then choose **Start mock analysis**. A business needs at least one committed sale. Owners can start and cancel runs. Business members can read activity and open the saved strategic plan. For a trial, use a separate demo business and import a labeled fixture from the [sales import guide](SALES_IMPORTS.md) or [forecast walkthrough](SALES_FORECASTS.md).

## Workflow and evidence

1. The Data Engineer prepares deterministic sales analytics and a forecast using the pinned business dataset revision and forecast cutoff. Insufficient coverage is carried into the plan.
2. The Sales and Financial Analyst and Marketing and Growth Analyst each receive a limited set of aggregate values and canonical evidence IDs. The mock adapter returns structured finding IDs.
3. The Chief Analyst accounts for each finding and may request a focused revision. The mock normally requests a product-visibility revision when a leading product is available. The engine allows up to two revision rounds and excludes unresolved findings from the final evidence set.
4. The Executive Business Strategist prioritizes accepted findings. A server-side catalog supplies each action's objective, timeline, effort, steps, KPI, risk, assumptions and outcome hypothesis. The saved plan displays numeric business values from its pinned evidence only.

An active workflow is reused for the same business and matching inputs. A completed run is reused when its fingerprint matches and both saved snapshots were built with the current calculation version. New analyses pin the calculation version independently of the dataset revision. The worker validates that version before running analysis tasks and checks prepared snapshots before reserving provider usage. Failed and cancelled runs allow a fresh attempt. Plans, source snapshots, task outputs and ordered events are retained.

## Queue operation

Run the app alongside a database queue worker and a scheduler:

```powershell
php artisan queue:work database --queue=workflows --sleep=1 --tries=1 --timeout=45
php artisan schedule:work
```

On Windows, start the worker in a separate PowerShell tab when you run the web server with `php artisan serve`. A reachable website can accept an analysis while the `workflows` worker is stopped. Starting the worker picks up the existing queued run. Use **Replay activity** in AI Headquarters to watch the recorded handoff after a fast mock run finishes.

After updating application code, run `php artisan queue:restart` to let existing workers finish their current jobs and exit. Start the workflow worker again with the command above if your local setup has no process manager. Reloading the browser leaves the worker process running. [Laravel queue worker deployment](https://laravel.com/docs/13.x/queues#queue-workers-and-deployment)

The scheduler runs `php artisan workflows:recover` every minute. The same command can be run manually to reconcile expired task claims and redispatch due jobs whose previous dispatch was missed. A task lease lasts 60 seconds. The application databases use 90-second queue retry visibility. Phase 05 verifies logical lease recovery. Hard process timeouts require a worker with PCNTL and remain unverified on Linux. [Laravel queue configuration and transaction behavior](https://laravel.com/docs/13.x/queues#jobs-and-database-transactions)

Claim, settlement, output and next-stage transitions are guarded by database locks and a lease token. A duplicate queue delivery cannot repeat an already claimed or completed task. Transient failures use bounded exponential backoff with jitter and honor provider retry instructions. Cancellation prevents new work and publication while allowing in-flight usage to settle. Failed runs link directly to their failure details. Owners can resume a compatible run once when its completed tasks can safely be reused. [Workflow failure and recovery](V1_5_WORKFLOW_RECOVERY.md)

## Mock usage and budgets

Each model attempt reserves 900 simulated micro-USD before the mock adapter runs, based on caps of 4,000 input tokens and 1,000 output tokens. The fixed simulation charges one micro-USD per ten input tokens and five micro-USD per ten output tokens, rounded up on the combined cost. The ledger records measured mock token counts, the pricing version, reservation and outcome. Uncertain usage keeps its reservation and stops the task. Data Engineer tasks bypass provider usage.

The limits in `config/workflows.php` cover the run and UTC daily and monthly windows for the business and the platform. A mock workflow can use up to 20 attempts across its model tasks, including retries. Mock runs incur zero provider charges. The usage display reports simulated amounts separately from actual charges.

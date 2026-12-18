# V1.6.1 analysis run lifecycle

## Investigation

The reported Gemini Run #102 was absent from the current local database. An isolated Clifton workspace reproduced the problem with cancelled mock Run #5. Chrome showed that its history title and arrow pointed to `/businesses/2/headquarters?panel=runs&run=5`. Clicking the already selected row left the browser at the same URL. The direct `/businesses/2/workflows/5` route displayed the cancelled details successfully, with no browser exceptions or failed requests. The history component used `details_url` only for failed runs, and the Headquarters `runs` panel contained the history list. Every history row now uses the existing details route.

The earlier cancellation implementation immediately made a workflow terminal, even when a task still held a running lease and a reserved provider attempt. Queued tasks were cancelled, and late results were discarded, but users had no explicit settlement status. Failed-run recovery only accepted failed stages, and dispatched queue payloads contained the task ID alone. Reopening that same task for continuation would have allowed outdated jobs to claim the new execution. The lifecycle adds a generation and expected attempt to queue delivery, keeps the task lease token for settlement, and stores explicit cancellation and archival metadata.

## Workflow transitions

| State                                 | Owner actions and transitions                                                                                                                             |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Queued, running, waiting or reviewing | Open details or request cancellation. A normal run proceeds through its existing dependency and review logic.                                             |
| Cancelling                            | Wait for existing running tasks and reservations to settle. New task claims and provider sends are blocked.                                               |
| Cancelled                             | View details. Continue once if compatible, restart with explicit configuration confirmation, or archive after settlement.                                 |
| Failed                                | View failure details. The existing eligible failed-stage recovery remains available. Restart or archive after settlement.                                 |
| Completed                             | View details and open the saved strategic plan.                                                                                                           |
| Archived                              | The original failed or cancelled status is retained. An owner can restore the run. The default history and latest-run selection exclude archived entries. |

Cancellation is idempotent. The request is recorded, unclaimed tasks stop, and the workflow remains `cancelling` until all running tasks and reserved usage settle. A request that was already authorized for dispatch may have reached the provider. Its result cannot complete a cancelled stage, schedule downstream work or publish a report. The attempt ledger retains known charges and token usage. An expired live lease retains uncertain usage, and a late response can reconcile that exact old attempt without changing the current stage. The scheduler recovers interrupted leases even when nobody is viewing Headquarters.

The office reflects completed stages, interrupted agents and unfinished tasks from the saved state. Activity snapshots carry a monotonic event sequence and execution generation. The browser ignores responses from an earlier selected run or older snapshot, and a continued run displays the actual current work without replaying previously validated stages as live execution.

## Continuation and restart

Continuation uses the existing failed-run architecture. It requeues the earliest unfinished cancelled stage and its cancelled peers in the same revision round. It retains already validated outputs, snapshots, prior attempts and events. Eligibility checks the owner, unsettled work, dataset revision, currency, timezone, pinned analytics and forecast metadata, selected reporting dates, calculation and report/workflow versions, original provider configuration and credential, retry cooldowns, attempt budget and the single manual recovery allowance. Older cancellations lacking lifecycle compatibility metadata need a fresh analysis. Paid attempts with unresolved usage require review. The original business source and provider remain pinned.

Restart has a new workflow identity. The detail view shows the original configuration and proposed current source, revision, period, dates, model, billing and calculation version. A changed configuration is identified and must be explicitly confirmed. The server validates a digest of the exact configuration at start, and the business-scoped restart key ensures duplicate submissions return the same new run. Restart bypasses cached completed-run reuse. The existing report, task, and usage uniqueness constraints remain effective. Live provider availability and approved budgets continue to gate execution.

## History, archival, and safe permanent deletion

Archival is reversible and only available for settled failed or cancelled analyses. Its confirmation explains that the workflow, tasks, usage, events, evidence, imports, sales, catalog, and other reports are retained. Restoration returns the run to its original status.

Owners may also permanently delete settled `failed` or `cancelled` runs (including archived runs) via `DELETE /businesses/{business}/workflows/{workflow}` with explicit modal confirmation (`confirmed: accepted`). Deletion is strictly blocked for `queued`, `running`, `waiting`, `reviewing`, `cancelling`, `completed` (or any run linked to `strategic_plans`), runs with outstanding `running` tasks or `reserved` usage, and paid live runs with unresolved `unknown` usage (which may be archived instead). Inside a locked transaction (`Business::lockForUpdate()`, `WorkflowBudget::lock()`, `AiWorkflow::lockForUpdate()`), `WorkflowBudget::preserveWorkflowUsage()` rolls up the run's `api_usage_logs` into `platform_usage_rollups` (retaining `business_id`, `ai_workflow_id`, `model`, `attempts`, `accounted_microusd`, `input_tokens`, and `output_tokens` via additive migration `2026_12_18_000200_add_workflow_deletion_usage_retention.php`), ensuring both platform and tenant daily/monthly spend caps continue counting deleted run spend. Restrictive workflow rows (`api_usage_logs`, `ai_workflow_events`, `ai_tasks`, `ai_workflows`) are then removed in FK dependency order and a durable `workflow.deleted` entry is written to `audit_logs`. Uploaded CSVs, sales records, catalog, categories, dataset revisions, and unrelated strategic plans are never touched. Subsequent full business deletion (`BusinessLifecycle::deletePermanently()`) anonymizes `business_id` and `ai_workflow_id` on retained workflow rollups before rolling up remaining logs.

All lifecycle mutations (`cancel`, `resume`, `restart`, `archive`, `restore`, `delete`) are scoped to business membership and owner authorization inside locked transactions. Existing business deletion policies still block active or unsettled work.

The additive migration `2026_12_18_000100_add_analysis_run_lifecycle.php` stores cancellation and archive timestamps, a generation, plan version, restart origin and a business-scoped unique restart key. Historical reports and original upload hashes are preserved. Legacy serialized jobs can deliver the first attempt of generation one. Expired legacy deliveries are redispatched by recovery with the current identifiers.

## Verification

Chrome reproduced the original issue before the change. In the isolated Clifton mock workspace, Journey A started Run #6, cancelled while a deliberately held mock provider request was in flight, displayed pending cancellation, opened the terminal details through history, continued the same run and published report #5. Mira's completed task still had one attempt. Journey B cancelled Run #7, archived it, verified removal after refresh, opened archived history and restored it. Journey C cancelled Run #8, advanced the isolated dataset revision, displayed the continuation incompatibility, explicitly confirmed the proposed restart and completed new Run #9. The successful browser checks recorded no uncaught exceptions, console errors or failed requests. The original saved report content hashes remained identical. The isolated original CSV SHA-256 remained `a4eda8a67cc99ee45abbe567a97e6dbbab076c540fcbdb40d0cbddcfcee611b8` and sales remained 4,524 documents (4,478 completed purchases and 46 credits), with 14 products and five categories. Full-history revenue remained GBP 1,954,774.77, gross profit GBP 797,258.73, net COGS GBP 1,157,516.04 and shipping GBP 167,932.98. The existing Clifton regression checks 393 observed accounts, GBP 347,356.70 in 2025, the GBP 113,991.29 annual decline, GBP 171,621.57 account decline and GBP 57,630.28 growth elsewhere. The unchanged Copperline and HarvestMart fixtures remain in the regression suite.

After the final build, all three journeys passed again on a fresh isolated Clifton business #3. Run #12 continued and published report #9, Run #13 was archived and restored, and incompatible Run #14 restarted as completed Run #15. Chrome also reopened the old full and restricted strategic reports, verified the owner-only account lookup and privacy-safe JSON, and produced all three PDF modes (39-page Comprehensive, 3-page Executive and 6-page Action Plan). The PDFs had A4 pages, nonempty page content and no raw customer identifier.

- Laravel SQLite: 224 tests and 4,646 assertions passed.
- MariaDB: 11 tests and 229 assertions passed, including the new generation-fenced continuation and archival audit test.
- Vitest: 43 passed. Office simulation: 29 passed. TypeScript, changed PHP Pint style checks, frontend formatting and lint, and the production build passed.
- The repository-wide Pint check still reports the pre-existing `media/bizmind-showcase/scripts/capture-demo-seed.php` import-order and fully qualified type style issues. The showcase script is outside this milestone.
- The additive migration was applied to `bizmind_dev` and `bizmind_test`. The local Laravel server returned HTTP 200. The workflow worker was restarted with current code and the scheduler is running. No active workflows or queued jobs were present at restart.

## Main modified files

- Lifecycle, queue and accounting: `Workflows.php`, `AiWorkflow.php`, `RunWorkflowTask.php`, `WorkflowBudget.php`, `ProviderGateway.php`, `HqActivity.php`, and the additive migration.
- HTTP and navigation: `WorkflowController.php`, `routes/businesses.php`, workflow `index.tsx`, `show.tsx`, `headquarters.tsx`, `workflow-display.ts` and `status-badge.tsx`.
- Headquarters: `activity.ts`, `use-activity.ts` and `workspace.tsx`.
- Regression coverage: `WorkflowTest.php`, `GeminiProviderTest.php`, `AiProviderConfigurationTest.php`, `BusinessLifecycleTest.php`, `BusinessMariaDbTest.php` and `workflow-lifecycle.test.tsx`. Retry helpers now deliver the newly dispatched attempt identities, with explicit obsolete-job assertions.

## Owner retest

1. Open a business with committed sales in AI Headquarters and choose **Run analysis**. Select the desired source, period and **Mock · test mode**.
2. Click **Start mock analysis** and use **Cancel run** in Headquarters, or open the run and select **Cancel analysis**. If a mock or provider call is executing, wait for **Cancelling** to become **Cancelled**.
3. From **Analysis runs**, select the cancelled row or **View details**. Review the reporting scope, dates, agent tasks, usage, activity and recovery eligibility.
4. Choose **Continue cancelled analysis** when available, read the usage notice and confirm. The same run ID resumes from unfinished work. Open the completed plan when available.
5. Cancel another analysis, open its details and choose **Archive analysis**. Use **Archived analyses** in the history panel to find and **Restore analysis**.
6. For a failed or cancelled run, review **Restart analysis** and confirm its displayed configuration. This opens a new run ID. If prior work is incompatible, the continuation reason explains why.

Mock runs can finish very quickly. Cancel while queued, or use a live provider only at owner discretion. A provider request already sent cannot be guaranteed to stop remotely. Unknown live usage remains recorded, and older cancellations without compatibility metadata require restart. Local operation requires both the `workflows` queue worker and Laravel scheduler for automatic expired-lease recovery. No live inference was used during development and testing.

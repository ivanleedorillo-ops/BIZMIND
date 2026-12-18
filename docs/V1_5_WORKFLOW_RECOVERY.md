# V1.5 workflow failure and recovery

## Run #96

Clifton business #71 used its unchanged committed import #94, containing 4,524 documents at revision 1. The run used analytics calculation version 9 and the configured Gemini 3.5 Flash Lite provider. Mira validated the data. Jon and Lina completed both their initial and revised analyses. Amara completed the first review and failed on her first attempt at the second review, task #513. Dev was never scheduled and no report was published.

The six provider-attempt rows document five successes and one settled `invalid_output` failure. The final attempt recorded 764 input tokens, 60 output tokens and a provider request reference. The previous implementation used the same failure code for unsuccessful JSON decoding, schema validation and invalid evidence. It did not retain the rejected payload, finish reason or HTTP status. The saved evidence confirms a response validation failure and does not establish which rule failed. Historical 503 and 404 entries were unrelated to the recorded failure. The observed response size was below the 2,048-token cap. The stored run and task events show the expected queue handoffs through Amara's second review.

## Changes

- Gemini reviews use one required decision per finding. An instruction to revise applies only to the analyst associated with the rejected finding. BIZMIND converts a validated response to its existing review format and still checks every finding, revision and evidence reference.
- The queue records each Gemini HTTP attempt before making a request. Transient failures use exponential backoff and jitter. The delay honors HTTP `Retry-After` and structured Gemini retry advice. Long delays stop automatic retries. Daily quota exhaustion and configuration or authentication failures stop the run. Paid attempts with uncertain usage keep their reservation and need a billing check before further work. Sessions and report access expose only safe failure codes, HTTP status, approved finish reasons and attempt counts. [Gemini API troubleshooting](https://ai.google.dev/gemini-api/docs/troubleshooting)
- The owner can resume a compatible run once from its failed stage. The existing attempt ledger and validated preceding outputs remain attached. The app checks dataset revision, current calculation and snapshots, provider model, settings and credential, cooldown and outstanding tasks. The same task and report uniqueness constraints apply. Resuming can consume provider quota or create charges under the enabled provider settings.
- Run #96 predates environment credential tracking. Its original key cannot be verified from stored metadata, so the app requires a new analysis. Its failure record and original CSV remain intact.

## Modified files

| Area                                 | Files                                                                                                                                                                         |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Provider response and retry handling | `GeminiWorkflowProvider.php`, `OpenAiWorkflowProvider.php`, `ProviderRetryAdvice.php`, `ProviderGateway.php`, `ProviderConfiguration.php`                                     |
| Workflow coordination and accounting | `Workflows.php`, `WorkflowOutput.php`, `WorkflowBudget.php`, `WorkflowProviderResult.php`, `AiWorkflow.php`, migration `2026_12_17_002300_add_workflow_recovery_metadata.php` |
| Failed-run views and owner action    | `WorkflowController.php`, `routes/businesses.php`, workflow `index.tsx` and `show.tsx`, `workflow-display.ts`                                                                 |
| Regression coverage                  | `GeminiProviderTest.php`, `AiProviderConfigurationTest.php`, `WorkflowTest.php`                                                                                               |

## Verification

- 219 Laravel tests with 4,469 assertions, 10 MariaDB tests with 218 assertions, 40 Vitest tests and 29 office simulation tests passed. Pint, TypeScript, frontend lint and the production build passed.
- Gemini and OpenAI tests used HTTP fakes. They covered transient 503 and 429 responses, 404, quota exhaustion, timeouts, invalid JSON and evidence, truncation, exhausted retries and retry delays. Workflow tests checked owner permissions, changed data, calculation and credential compatibility, duplicate delivery and one published report.
- Chrome opened the failure details from Clifton Run #96's history row. In an isolated fixture, Chrome resumed a failed mock review through the database queue. Mira still had one attempt, the failing review had two attempts, and the run published one plan.
- The local workflow worker was restarted. Clifton business #71 still has all 4,524 documents, the original import hash and Run #96's failed history. Verification made no live inference requests.

## Owner retest

1. In business #71, open **AI Headquarters → Run analysis** and choose **View failure details** for Run #96. Confirm **Amara**, **Response validation**, **one attempt at this stage** and **Provider HTTP status unavailable**.
2. Open **Run analysis** again. Select `clifton_severn_sales_2021_2025` and **All available data**. Choose **Mock · test mode** for a no-charge walkthrough. For live acceptance, select the configured **Gemini 3.5 Flash Lite** provider and click **Start Gemini analysis** when ready.
3. Verify that Amara's review completes and Dev publishes the plan. If a compatible new run fails, open its failure details and use **Resume failed stage** when the control is available. If the screen calls for a cooldown or a new analysis, follow the displayed reason.

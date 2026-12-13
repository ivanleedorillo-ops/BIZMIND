# Strategic reports and team access

Open a business and select **Strategic reports** to browse published plans. Use the provider filter to find mock or OpenAI reports. Each entry shows its publication date, dataset revision and workflow.

A plan includes its executive summary, sales and financial performance, leading products, forecast results or coverage limitations, prioritized actions and review outcome. Action links open the exact evidence behind the recommendation. The original analytics, forecast and committed source imports stay linked after a later import changes the current revision. Select **Print plan** to open the browser print dialog with the report formatted for paper. The approved roadmap puts an application-generated PDF export and scheduled delivery after MVP acceptance.

## Turn a plan into a decision

Headquarters displays a next step based on the user's workspace role, latest import, run status and the dataset revision. A pending import points back to validation. A completed analysis opens its published plan. An older report shows its pinned revision alongside the current revision. This gives owners, staff and viewers a route that matches the permissions available to them. [GOV.UK task status guidance](https://design-system.service.gov.uk/components/task-list/)

New plans lead with data readiness and the first reviewed action. Each action includes a suggested owner, time frame, measured baseline, concrete steps, outcome measure and decision rule. Product experiments use the leading item in the selected evidence and adapt the test to a physical store, restaurant menu or online storefront. The plan asks for a comparable baseline and a comparison item before interpreting a change. [FDIC Money Smart for Small Business action planning](https://www.fdic.gov/consumer-resource-center/mssb-m2-ig.pdf)

Sales coverage, dated unit costs and model accuracy affect when advice is ready to use. Incomplete coverage puts sales reconciliation before product and margin decisions. Missing unit costs put a check in front of pricing and promotion decisions. Recommendations use IDs approved by the existing agent review. The report saves evidence and rationale at publication, and previous reports remain readable.

The current workflow produces plans locally with the mock provider. A future Gemini integration can use structured output with the same evidence and recommendation validation. A live test would use a synthetic business and an approved budget. [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) [Gemini API key guidance](https://ai.google.dev/gemini-api/docs/api-key)

## Invite a staff member or viewer

1. As the business owner, open **Manage members** and enter the recipient's email and role.
2. Select **Create invitation**, then copy and share the link privately. The link contains a single-use token and expires in seven days. The business owner chooses where to share it.
3. The recipient opens the link and signs in or registers with the invited address. After email verification, they select **Accept invitation**. Keep the invitation tab open during verification, or reopen the original link afterward.

Staff can stage and import sales. Viewers can read business analytics, forecasts, workflow activity and published reports. Owners manage membership, confirm source coverage and start analysis. Only the verified invited email can redeem the link. Changing a pending role means reissuing the invitation, which invalidates the old link. Use **Revoke** to cancel a pending invitation and **Remove** on the member row to withdraw access after acceptance.

Invitation tokens are hashed in the database and delivered in the link fragment. The token is sent in the acceptance request body. Copy or save it during creation if you need to share it later. [Laravel email verification](https://laravel.com/docs/13.x/verification)

## Synthetic MVP walkthrough

Use the [weekly forecast fixture](../tests/Fixtures/Sales/synthetic-weekly-forecast.csv) in an SGD demo business and confirm coverage from **8 December 2025** through **6 December 2026**. Open **Revenue forecast** through **6 December 2026** to check the four-week projection and holdout accuracy. Start a **mock** analysis, open Headquarters to follow the queued activity, then open and print the saved plan. Invite a separate verified viewer to confirm they can reopen the report with read-only access. A later cutoff can yield an explicit insufficient-history result when coverage does not reach that week.

The synthetic mock walkthrough passed. The separately authorized live OpenAI smoke test remains open for MVP acceptance. [Live acceptance requirements](AI_CONFIGURATION.md#live-smoke-test)

# Five runtime agents

The Laravel orchestrator owns ordering, shared evidence, retries and publication. Each agent receives a versioned task, a limited input contract and the authorized evidence for its role.

| ID and office identity                                                      | Task                                                                                                                     | Persisted output                                                                                        |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| A01 Data Engineer, blue, Data Intelligence                                  | Run deterministic data validation, coverage checks and preparation, and invoke the calculation services.                 | Data quality summary, approved snapshot IDs and forecast status. The MVP uses zero provider calls here. |
| A02 Sales and Financial Analyst, green, Sales Intelligence                  | Interpret approved figures, product performance and available forecast outputs.                                          | Findings and suggestions linked to metric, quality or forecast IDs. Unavailable costs remain explicit.  |
| A03 Marketing and Growth Analyst, purple, Marketing Intelligence            | Propose supported growth experiments from product or permitted aggregate customer signals.                               | Findings, hypotheses and potential experiments with evidence, evaluation KPIs and assumptions.          |
| A04 Chief Analyst and Consensus Coordinator, orange, Strategic Intelligence | Review both reports, flag contradictions and unsupported claims, request focused revisions and record unresolved issues. | Structured disposition with accepted claims, rejected claims, disagreements and revision instructions.  |
| A05 Executive Business Strategist, gold, Executive Management               | Prioritize validated findings, compose the implementation plan and communicate limitations.                              | Executive summary, time-bound recommendations, KPI proposals, risks, assumptions and evidence IDs.      |

## Collaboration workflow

```mermaid
flowchart TD
    Start["Admission pins revision, provider and workflow versions"] --> Data["A01 validates the committed dataset"]
    Data --> Quality{"Safe and sufficiently valid for analysis?"}
    Quality -->|No| Fail["Persist safe failure and release workflow lock"]
    Quality -->|Yes| Compute["Calculate historical metrics"]
    Compute --> Forecast{"Enough verified historical coverage?"}
    Forecast -->|Yes| Predict["Calculate and evaluate forecasts"]
    Forecast -->|No| Note["Record insufficiency and keep supported metrics"]
    Predict --> Sales["A02 sales report"]
    Predict --> Marketing["A03 marketing report"]
    Note --> Sales
    Note --> Marketing
    Sales --> Review["A04 reviews both validated reports"]
    Marketing --> Review
    Review --> Revise{"Revision needed and round available?"}
    Revise -->|Yes| Round["Queue only the reports requiring revision"]
    Round --> Review
    Revise -->|No| Verdict["Keep supported findings and record disagreements"]
    Verdict --> Strategy["A05 drafts strategic plan"]
    Strategy --> Output{"Schema and evidence checks pass?"}
    Output -->|Yes| Store["Publish summary, plan and history"]
    Output -->|No| Fail
```

## Execution rules

- Start with one active workflow per business. Admission acquires a business row lock, verifies limits and membership and records `pending` with the pinned configuration. Use `queued` once work is eligible, `running` for an executing stage, `waiting` for a dependency or scheduled retry, and `reviewing` for the review/revision stage. Terminal statuses are `completed`, `failed` and `cancelled`. Worker and coordinator transitions compare expected status and lease ownership. A bounded technical failure can go to `waiting`, then back to `queued`. Never reopen a terminal workflow.
- The first reports may run concurrently when worker capacity and budget permits. Queue delivery is at least once. Claim a logical task atomically and track attempts separately. Write the state change, next ready tasks and a safe event in one transaction. Dispatch ready work after commit. Periodic reconciliation re-enqueues durable queued work missed between commit and dispatch and reconciles expired leases. Linux worker timeouts must be shorter than queue retry visibility, with explicit lower connect/total HTTP limits. Validate those semantics on the actual worker platform.
- Default review limit is two rounds after the original A04 review. Each round invalidates only the selected analyst reports. Wait for required revisions and carry the latest accepted unmodified analyst report forward. A04 retains unresolved disagreements and excludes unsupported claims from the executive evidence set. The owner can see which findings were removed or limited. Four original model task calls and up to six revision/review calls fit the nominal cycle. Two transport attempts per model task give an absolute ceiling of 20 outbound attempts per run. Deterministic work has separate, bounded job recovery.
- Owner cancellation stops new tasks and marks the workflow terminal under a lock. In-flight responses may settle usage, but the final status check prevents their results from publishing. Do not assume an HTTP timeout voids a provider charge. Persist safe failure codes, bounded waits and a reconciliation status.
- A05 references only validated evidence from the pinned snapshot. Reports render numeric business values from those IDs. Server checks enforce tenant scope, schema, allowed IDs and metric units/periods. Qualitative support and missing nuance require evidence review and independent quality scoring. Report sections cover business context, data quality, sales and optional financial, product and customer insights, forecast results and limits, risks, growth proposals, disagreements and supporting evidence. Every recommendation carries a proposed action, objective, evidence, priority, effort, implementation steps and timeline, KPI, risks, assumptions and an estimated outcome or hypothesis. Owner decisions remain manual.
- Persist the workflow/event IDs, optional task and role, status, event time, sequence, safe description and measured progress when available. Emit `workflow_started`, `task_assigned`, `task_started`, `analysis_started`, `report_created`, `report_sent`, `meeting_started`, `revision_requested`, `task_completed`, `task_failed`, `workflow_completed` and `workflow_cancelled` where each has a real lifecycle transition. Reserve `workflow_failed` for terminal workflow failure. The HQ renders those events independently of worker execution.

The [provider design](API_DOCUMENTATION.md) defines the adapter route, error behavior and cost arithmetic. The [database plan](DATABASE_SCHEMA.md) defines the keys behind the concurrency controls.

Phase 05 implements these roles with the mock adapter and stable finding/action identifiers. The report renderer uses a server-owned action catalog and the approved evidence map. The [workflow guide](MOCK_WORKFLOWS.md) describes the implemented mock scope and queue operation.

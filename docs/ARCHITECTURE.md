# BIZMIND system architecture

## Design

Use a modular Laravel application with React/Inertia pages, MariaDB, private file storage, database queues and a separate Reverb process. Laravel owns tenancy, authorization, import processing, calculations, orchestration and persistence. The browser renders views, charts and an optional Phaser scene. Start with one database and a shared schema with explicit `business_id` ownership. Keep providers behind an application contract. Introduce Redis or split services only after measurement identifies a need.

| Boundary                  | Responsibilities                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Tenant and identity       | Sessions, account lifecycle, membership policies, active business access and separate platform administration |
| Data intelligence         | Private staging, mappings, validation, deduplication, committed provenance and dataset revisions              |
| Analytics and forecasting | Deterministic aggregations, baseline prediction, numerical evidence and reproducibility                       |
| Workflow and reporting    | Queue coordination, agent tasks, evidence review, strategic plans, durable history and usage limits           |
| Provider gateway          | Redaction, budget reservation, allowlisted transport, adapter validation and usage reconciliation             |
| Presentation              | Inertia pages, accessible charts and office events, report inspection and navigation                          |

## Overall system architecture diagram

```mermaid
flowchart LR
    Owner["Business users"] --> UI["React / Inertia dashboard"]
    Admin["Platform administrator"] --> UI
    UI -->|Same-origin session and CSRF| Web["Laravel HTTP and policies"]
    UI --> HQ["Phaser office and activity list"]
    Web --> DB[("MariaDB · tenant records, queue, audit and events")]
    Web --> Files[("Private import storage")]
    DB --> Worker["Laravel queue workers"]
    Scheduler["Laravel Scheduler · lease recovery"] --> DB
    Admission["Shared workflow admission"]
    Web --> Admission
    Admission --> DB
    Web --> Calc["Analytics and forecast services"]
    Worker --> Calc
    Worker --> Flow["Five-role orchestrator and report assembly"]
    Calc --> DB
    Flow --> DB
    Flow --> Gate["Provider gateway · budget, redaction and validation"]
    Gate --> Mock["Deterministic mock adapter"]
    Gate -->|Authorized minimized payload| AI["Approved external AI provider"]
    Flow -->|After commit| Dispatcher["Committed event dispatcher"]
    Dispatcher --> Reverb["Laravel Reverb · private channels"]
    Reverb -->|Private activity notice| HQ
    HQ -->|Resume via authorized replay| Web
```

## Main system flowchart

```mermaid
flowchart TD
    SignIn["Sign in and select business"] --> Allowed{"Active membership and action allowed?"}
    Allowed -->|No| Reject["Deny access"]
    Allowed -->|Yes| View["View stored analytics or reports"]
    View -->|Import| Upload["Upload CSV, map columns and validate"]
    Upload --> Preview["Preview quality findings and duplicate counts"]
    Preview -->|Invalid or stale| Upload
    Preview -->|Confirm valid preview| Commit["Commit import and increment dataset revision"]
    Commit --> Draft["Owner requests analysis"]
    View -->|Run analysis| Draft
    Draft --> Ready{"Valid committed data, configuration and quota?"}
    Ready -->|No| Limits["Show reason and preserve previous reports"]
    Ready -->|Yes| Existing{"Equivalent analysis available or active?"}
    Existing -->|Yes| Reuse["Open matching report or active workflow"]
    Existing -->|No| Process["Queue validation, metrics and optional forecast"]
    Process --> Agents["Run sales, marketing, review and strategy"]
    Agents --> Outcome{"Workflow outcome"}
    Outcome -->|Completed| Report["Read stored plan and supporting evidence"]
    Outcome -->|Failed or cancelled| History["View safe status and recovery options"]
```

## Data integrity and analytics

- CSV starts with a UTF-8 template and accepts explicit mappings for source system, sale ID, line ID, date, product code, quantity, unit price, discount and optional unit cost. Match product codes within the business catalog or require explicit creation using a product name and optional category. Validate the entire file within documented size and row ceilings, normalize only supported fields, and preview exact duplicates separately from conflicting rows. A validation failure blocks commit until corrected. Provenance records the source fingerprint, mapping, import ID and original row numbers.
- Group rows into complete transactions. Require a fingerprint and stable source IDs, and detect duplicate or conflicting transactions across files. A retry or concurrent confirmation must converge on the same import state. Confirm against the staged file fingerprint and current business revision. If the preview is stale, revalidate. Commit selected new transactions and the import status atomically. Initial imports are append-only. Versioned changes and corrections require their own write design before exposure.
- Start with one base currency per business. Require a source date in `YYYY-MM-DD` in the business's calendar. Store audit and workflow timestamps in UTC. Use decimal math and a documented line-level rounding policy. Revenue is the sum of quantities times prices less line discounts, with tax and shipping outside the MVP schema. ATV is net sales divided by the count of distinct sale headers. Report growth only against a positive prior baseline of known coverage. Calculate aggregate profit and margin only where cost coverage supports that scope and margin has a nonzero denominator. Expose the coverage counts and any unavailable metrics.
- Pin each analysis to an immutable metric snapshot of one dataset revision, stable under concurrent imports. Produce it from a consistent read, with source manifest, coverage, calculation version and business timezone. Number references and evidence IDs stay stable for that report. Snapshot identity includes revision, window, parameters and calculation version. A cached workflow result also requires matching workflow, prompts, provider mode and model configuration.
- Start with weekly revenue forecasts. Use at least 16 contiguous complete weeks, reserving the final four for a common four-week holdout. Fit naive, fixed-window moving average and simple exponential smoothing on the preceding weeks. Choose by a predefined MAE rule with deterministic ties favoring naive, report RMSE and baseline error, and refit on all eligible history for the four-week projection. Label model selection on the holdout and use a separate rolling-origin evaluation for research claims about comparative performance. Show MAPE only when applicable and uncertainty only where the evaluation supports an interval. Explicitly distinguish missing coverage from confirmed zero-sales periods. When short or unverified, persist an insufficiency reason and continue the workflow. [Forecast evaluation](https://otexts.com/fpp3/accuracy.html) · [Time-series cross-validation](https://otexts.com/fpp3/tscv.html)

## AI Headquarters and real-time activity

Use a feature-flagged Phaser 3 scene with a 64×32 tile grid. Convert grid coordinates to screen coordinates with `x = (column - row) × 32` and `y = (column + row) × 16` before scene offsets and camera transforms. Use tile occupancy and A* paths with deterministic tie-breaking, depth based on projected foot position, and nearest-neighbor rendering. MVP states map real events to idle, walking, working, reviewing, complete or error. Additional directional poses, animation states and interactive document inspection follow the validated MVP. Expose the same status and history through keyboard-accessible HTML outside Canvas. The design uses five color-coded workstations, a conference area and an operations panel driven by persisted event and usage records.

Subscribe to an authorized business/workflow channel, buffer live notifications while replaying the authorized ordered event endpoint, and deduplicate by workflow sequence. Reconcile gaps on reconnect or refresh using a server snapshot and subsequent events. Periodic authorization/session refresh and membership invalidation protect already-connected clients. Use safe event text, minimal identifiers and status. Report panels fetch authorized records separately. [Laravel private broadcasting](https://laravel.com/php/docs/13.x/broadcasting) · [Laravel Reverb](https://laravel.com/php/docs/13.x/reverb)

Phase 07A uses empty Reverb notifications after commit and retrieves the ordered payload through the existing authorized HTTP replay endpoint. The private channel includes a server-authenticated fingerprint of the current membership. The browser rechecks its authorization during periodic replay and can recover activity when Reverb is unavailable. [Headquarters guide](AI_HEADQUARTERS.md)

Phase 11 adds a display-only simulation to the Phaser scene. Personality preferences, needs, available objects and recent activities select an agenda. A* and reserved tiles coordinate movement. The scene reads existing authorized task states to interrupt breaks and preserve workflow replay. Needs, casual dialogue and simulation actions stay in the browser and are independent of analysis and recommendation inputs. The business office can open before a workflow and discovers the latest authorized analysis as it starts. [Office life guide](AI_HEADQUARTERS.md#simulated-office-life)

## Repository structure

```text
app/
  Enums/                          Five runtime role identifiers and states
  Events/  Http/  Jobs/  Models/  Policies/
  Services/{Analytics,DataImport,Forecasting,Providers,Workflows}/
bootstrap/  config/  routes/
database/{migrations,factories,seeders}/
resources/js/{components,layouts,pages,types}/
resources/js/features/headquarters/  Scene, original pixel art, replay and connection
storage/app/sales-imports/        Private staged and committed CSVs
tests/{Unit,Feature,Integration,Performance,Recovery}/
docs/                             Design, research and operational records
README.md  AGENTS.md  TASKS.md  CHANGELOG.md
```

Phaser loads on demand. The [database schema](DATABASE_SCHEMA.md), [runtime agent workflow](AGENT_SPECIFICATIONS.md), [API documentation](API_DOCUMENTATION.md) and [defense diagrams](DEFENSE_DIAGRAMS.md) define the application boundaries in detail.

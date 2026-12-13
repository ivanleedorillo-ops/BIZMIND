# BIZMIND relational schema

These diagrams show the implemented domain tables and selected columns. The modules share `BUSINESSES` and `USERS`. Business-owned references also match `business_id`. For complete column definitions and foreign keys, see the [migration files](../database/migrations).

## Foundation and source data ERD

```mermaid
erDiagram
    direction LR
    USERS ||..o{ BUSINESS_MEMBERS : belongs_through
    BUSINESSES ||..|{ BUSINESS_MEMBERS : has
    BUSINESS_TYPES ||..o{ BUSINESSES : classifies
    BUSINESSES ||..o{ CATEGORIES : owns
    BUSINESSES ||..o{ PRODUCTS : owns
    CATEGORIES o|..o{ PRODUCTS : groups
    BUSINESSES ||..o{ DATA_IMPORTS : owns
    USERS o|..o{ DATA_IMPORTS : submits
    BUSINESSES ||..o{ BUSINESS_INVITATIONS : issues
    DATA_IMPORTS ||..o| DATA_QUALITY_REPORTS : produces
    BUSINESSES ||..o{ TRANSACTIONS : records
    DATA_IMPORTS ||..o{ TRANSACTIONS : supplies
    TRANSACTIONS ||..|{ TRANSACTION_ITEMS : contains
    PRODUCTS ||..o{ TRANSACTION_ITEMS : identifies

    USERS {
        bigint id PK
        string email UK
        boolean is_platform_admin
    }
    BUSINESS_TYPES {
        bigint id PK
        string code UK
    }
    BUSINESSES {
        bigint id PK
        bigint business_type_id FK
        string name
        string currency_code
        string timezone
        bigint data_revision
    }
    BUSINESS_MEMBERS {
        bigint id PK
        bigint business_id FK
        bigint user_id FK
        string role
    }
    BUSINESS_INVITATIONS {
        bigint id PK
        bigint business_id FK
        uuid public_id UK
        string email
        string token_hash UK
        string role
        datetime expires_at
    }
    CATEGORIES {
        bigint id PK
        bigint business_id FK
        string name
    }
    PRODUCTS {
        bigint id PK
        bigint business_id FK
        bigint category_id FK "optional"
        string sku
        string name
    }
    DATA_IMPORTS {
        bigint id PK
        bigint business_id FK
        bigint uploaded_by FK
        string source_system
        string file_hash
        string private_storage_key
        string status
        bigint committed_revision "optional"
        json column_mapping "optional"
        date coverage_start "optional"
        date coverage_end "optional"
    }
    DATA_QUALITY_REPORTS {
        bigint id PK
        bigint business_id FK
        bigint data_import_id FK
        json validation_summary
    }
    TRANSACTIONS {
        bigint id PK
        bigint business_id FK
        bigint data_import_id FK
        string source_system
        string external_id
        string source_fingerprint
        date business_date
    }
    TRANSACTION_ITEMS {
        bigint id PK
        bigint business_id FK
        bigint transaction_id FK
        bigint product_id FK
        string external_line_id
        int source_row_number
        decimal quantity
        decimal unit_price
        decimal line_discount
        decimal unit_cost "optional"
    }
```

## Analysis and operations ERD

```mermaid
erDiagram
    BUSINESSES ||..o{ ANALYTICS_RESULTS : owns
    ANALYTICS_RESULTS ||..o{ FORECASTS : supplies
    ANALYTICS_RESULTS o|..o{ AI_WORKFLOWS : supports
    AI_PROVIDERS ||..o{ AI_CREDENTIALS : secures
    AI_PROVIDERS o|..o{ AI_WORKFLOWS : configures
    AI_CREDENTIALS o|..o{ AI_WORKFLOWS : pins
    FORECASTS o|..o{ AI_WORKFLOWS : supports
    BUSINESSES ||..o{ AI_WORKFLOWS : owns
    USERS o|..o{ AI_WORKFLOWS : requests
    AI_WORKFLOWS ||..o{ AI_TASKS : queues
    AI_WORKFLOWS ||..o{ AI_WORKFLOW_EVENTS : records
    AI_TASKS o|..o{ AI_WORKFLOW_EVENTS : emits
    AI_WORKFLOWS ||..o| STRATEGIC_PLANS : publishes
    AI_TASKS ||..o{ API_USAGE_LOGS : incurs
    BUSINESSES o|..o{ AUDIT_LOGS : scopes
    USERS o|..o{ AUDIT_LOGS : acts

    BUSINESSES {
        bigint id PK
    }
    USERS {
        bigint id PK
    }
    ANALYTICS_RESULTS {
        bigint id PK
        bigint business_id FK
        bigint data_revision
        string snapshot_key
        json metrics_and_provenance
    }
    FORECASTS {
        bigint id PK
        bigint business_id FK
        bigint analytics_result_id FK
        string forecast_spec_key
        string status
        int horizon_weeks
        date cutoff_date
        json forecast_and_evaluation
    }
    AI_PROVIDERS {
        bigint id PK
        string adapter_key UK
        boolean enabled
        string model
        json budget "optional"
    }
    AI_CREDENTIALS {
        bigint id PK
        bigint ai_provider_id FK
        text secret "encrypted, optional after revocation"
        string last_four
        datetime revoked_at "optional"
    }
    AI_WORKFLOWS {
        bigint id PK
        bigint business_id FK
        bigint requested_by FK
        bigint ai_provider_id FK "optional for mock runs"
        bigint ai_credential_id FK "optional for mock runs"
        bigint analytics_result_id FK "optional until prepared"
        bigint forecast_id FK "optional until prepared"
        bigint data_revision
        string fingerprint
        string status
        json provider_settings "optional"
    }
    AI_TASKS {
        bigint id PK
        bigint business_id FK
        bigint ai_workflow_id FK
        string role_code
        int revision_number
        string status
        int attempts
        datetime lease_until "optional"
        json output "optional"
    }
    AI_WORKFLOW_EVENTS {
        bigint id PK
        bigint business_id FK
        bigint ai_workflow_id FK
        bigint ai_task_id FK "optional"
        bigint sequence_no
        string type
        string status
        string code "optional"
        datetime created_at
    }
    STRATEGIC_PLANS {
        bigint id PK
        bigint business_id FK
        bigint ai_workflow_id FK
        json content
    }
    API_USAGE_LOGS {
        bigint id PK
        bigint business_id FK
        bigint ai_task_id FK
        int attempt_no
        string provider
        string model
        string status
        bigint reserved_microusd
        bigint accounted_microusd
        int input_tokens "optional"
        int output_tokens "optional"
        string price_version
    }
    AUDIT_LOGS {
        bigint id PK
        bigint business_id FK "optional for platform events"
        bigint actor_user_id FK "optional for system events"
        string action
        datetime occurred_at
        json safe_metadata
    }
```

## Integrity, indexes and migration sequence

| Area                          | Constraints and indexes                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tenancy                       | Standard single-column primary keys for Eloquent. Give a tenant parent a unique `(business_id, id)` key when referenced by children. Build composite `(business_id, parent_id)` foreign keys on child records in addition to direct business ownership. Use tenant-first indexes and delete workspace dependencies explicitly in foreign-key order inside the deletion transaction.                                                             |
| Memberships and authorization | Unique `(business_id, user_id)`, index `(user_id, business_id)` and constrain roles to owner, staff or viewer. Atomically create a business and its first owner. Serialize owner removal and demotion against a business row lock. Enforce active membership on every request with a tenant scope and resource policy.                                                                                                                          |
| Catalog and import            | Unique `(business_id, sku)` and transaction key `(business_id, source_system, external_id)`. Unique `(business_id, transaction_id, external_line_id)`. Index `(business_id, business_date, id)` and `(business_id, status, id)` for imports. Transaction source fingerprints distinguish exact duplicates from conflicting records. A committed import has a unique `(business_id, committed_revision)` and at most one current quality report. |
| Decimal values                | Use `DECIMAL(18,4)` for unit values, `DECIMAL(14,3)` for quantity and matching or wider decimal precision for monetary calculations and stored totals. Round line amounts to the approved currency minor-unit precision and keep price precision until multiplication. Define accepted CSV input bounds and aggregate overflow tests before import. Use integer micro-USD and round reservation estimates up for budget control.                |
| Snapshots and workflows       | Unique `(business_id, snapshot_key)` and `(business_id, analytics_result_id, forecast_spec_key)`. Index workflows by `(business_id, status, id)` and `(business_id, fingerprint, status)`. Serialize admission on the business row, then atomically check for an active workflow or reusable result. A new run may reuse a fingerprint after a failed or cancelled attempt.                                                                     |
| Source revision               | Import commits allocate a monotonic revision under a business row lock. The first analytics implementation can filter append-only transactions by `committed_revision <= pinned_revision`. Freeze or version catalog and coverage attributes used by analytical results before allowing mutations. Include corresponding source references in snapshots.                                                                                        |
| Tasks and events              | Unique `(business_id, ai_workflow_id, role_code, revision_number)` and `(business_id, ai_workflow_id, sequence_no)`. Persist task dependency state with the fixed, versioned workflow rules and completed task rows. Use composite `(business_id, ai_workflow_id, ai_task_id)` references where events link to a task so events cannot cross workflows in the same business.                                                                    |
| Reports and publication       | Validated task outputs stay on `ai_tasks`. Each workflow publishes at most one strategic plan. A schema version accompanies the saved content assembled from accepted A05 output and deterministic evidence.                                                                                                                                                                                                                                    |
| Provider and usage            | Mode A pins the provider, model, settings and credential at admission. Secrets stay in `ai_credentials`. Ledger entries are unique by `(business_id, ai_workflow_id, ai_task_id, attempt_no)`. A dedicated platform budget row serializes reservations and settlement. Ledger indexes support lookups by provider, business and time.                                                                                                           |

Phase 01 adds `users`, `business_types`, `businesses`, `business_members` and framework support tables. Seed the three initial business types. Add factories for multiple tenants and role combinations. Phase 02 adds source and catalog tables, Phase 03 adds metric snapshots, and Phase 04 adds forecasts. Phase 05 adds workflow, event, report and cost ledger tables with mock configuration. Phase 06 adds live credential handling and the platform configuration interface. Ship the owner-facing strategic plan by the Phase 08A MVP gate.

The Phase 02 migration adds the six source tables in the foundation diagram. Categories use a case-normalized name key within the business. Imports store a private storage key, original filename, hash, source system, mapping, currency, preview version and optional committed revision. Use only committed imports with an assigned revision when interpreting coverage. Sale headers carry a normalized source fingerprint. Line items carry exact decimal values and original CSV row numbers. Products, sales and reports reference their parent records through composite tenant keys. See the [sales import guide](SALES_IMPORTS.md) for the implemented bounds and workflow.

Phase 03 implements `analytics_results`. Its tenant-scoped snapshot key represents the data revision, date range, grouping, optional source, currency, business timezone and calculation version. It stores exact calculated values as decimal strings in the metrics and provenance payload. Source entries carry the import ID, file hash and committed revision. The dashboard links back to the same filtered sales and original line records. See the [analytics guide](SALES_ANALYTICS.md) for the calculation and coverage rules.

Phase 04 implements `forecasts` with a composite foreign key to the business and analytics snapshot pair. Each saved result is unique by business, input snapshot and forecast specification. It stores its cutoff date, horizon, status and a payload with exact decimal strings, coverage, evaluation scores and projected values. Insufficient history is persisted with its reason and no model or projections. See the [forecast guide](SALES_FORECASTS.md).

Phase 05 implements `ai_workflows`, `ai_tasks`, `ai_workflow_events`, `strategic_plans` and `api_usage_logs`. Task outputs are stored on their immutable completed task rows in Phase 05. Plans have one row per workflow. Composite foreign keys pin workflows to tenant analytics and forecast rows, and pin task events and usage to the same workflow and tenant as their task. The `ai_budget_lock` singleton serializes reservations and settlement across tenants. Phase 05 stores the pinned mock provider and model directly on the workflow. Separate provider configuration and credential tables belong to Phase 06.

Phase 06A implements `ai_providers` and `ai_credentials`. Credentials store encrypted text and masked metadata. Rotation revokes the previous row and clears its encrypted value while preserving the reference from existing workflows. Live workflow rows reference the provider and credential pair by composite foreign key and pin model, settings, budget and rate version. The ledger records safe provider request IDs, normalized error codes and the pinned model. [AI configuration guide](AI_CONFIGURATION.md)

Phase 08A adds `business_invitations`. Each row belongs to a business and records a public UUID, the token digest, normalized invitee email, staff or viewer role, expiry and acceptance or revocation. The business row lock serializes issuing, revoking and accepting an invitation with membership changes. Acceptance writes the membership, invitation state and audit event together. The strategic plan history index orders published plans by business, publication time and ID. Report evidence comes from the workflow's stored analytics and forecast references. [Strategic reports and invitations](STRATEGIC_REPORTS.md)

Avoid creating speculative tables for customers, inventory, expenses, marketing campaigns, schedules or hybrid settings until the relevant scope is approved. The fixed runtime role catalog lives in code initially. Forecast evaluation stays with its forecast while retrieval needs are simple. Scheduled runs will support a database-backed business/time slot key before automatic scheduling. Critical security actions get safe audit records as those actions are introduced, starting with foundation membership changes.

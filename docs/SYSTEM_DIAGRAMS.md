# BIZMIND system diagrams

These diagrams describe the implemented system architecture and data flows. The [architecture](ARCHITECTURE.md#overall-system-architecture-diagram) shows the Laravel, MariaDB and Reverb boundaries. The [schema](DATABASE_SCHEMA.md) includes detailed entity relationships and tenant keys.

## Use cases

```mermaid
flowchart LR
    Owner([Business owner])
    Staff([Staff member])
    Viewer([Viewer])
    Admin([Platform administrator])
    subgraph App[BIZMIND]
        Import[Stage, preview and commit sales]
        Coverage[Confirm source coverage]
        Read[Read analytics, forecasts and saved plans]
        Run[Start or cancel analysis]
        Office[Inspect or replay Headquarters activity]
        Team[Manage business members and invitations]
        Provider[Manage provider settings and credentials]
    end
    Owner --> Import & Coverage & Read & Run & Office & Team
    Staff --> Import & Read & Office
    Viewer --> Read & Office
    Admin --> Provider
```

Platform administration is independent of business membership. A platform administrator needs business membership to read tenant records.

## Context data flow

```mermaid
flowchart LR
    User[Business users] -->|Sales files, mappings and requests| App[BIZMIND]
    App -->|Previews, analytics, forecasts, activity and plans| User
    Admin[Platform administrator] -->|Configuration and credential updates| App
    App -->|Masked settings and usage| Admin
    App -->|Approved aggregate evidence| AI[External provider in authorized mode]
    AI -->|Structured result and usage| App
```

## Level 1 data flow

```mermaid
flowchart LR
    Owner[Business user]
    Admin[Platform administrator]
    Import[Validate and stage CSV]
    Commit[Commit valid preview]
    Evidence[Calculate analytics and forecast]
    Workflow[Coordinate five runtime roles]
    Read[Authorize and display results]
    Configure[Manage provider configuration]
    Files[(Private CSV files)]
    Sales[(Tenant sales, catalog and revisions)]
    Plans[(Snapshots, workflow activity and plans)]
    Usage[(Usage ledger and encrypted credentials)]
    Provider[Mock adapter or authorized OpenAI]
    Owner -->|CSV and mappings| Import
    Import -->|Original bytes and hash| Files
    Import -->|Quality preview| Owner
    Owner -->|Preview token| Commit
    Files -->|Revalidated CSV| Commit
    Commit -->|Sales, source rows and revision| Sales
    Sales -->|Committed revision and coverage| Evidence
    Evidence -->|Pinned metrics and forecast| Plans
    Owner -->|Analysis request| Workflow
    Plans -->|Allowed evidence| Workflow
    Workflow -->|Validated minimum aggregates| Provider
    Provider -->|Structured output and usage| Workflow
    Workflow -->|Review, events and strategic plan| Plans
    Workflow -->|Reservations and settlements| Usage
    Admin -->|Approved settings| Configure
    Configure --> Usage
    Plans -->|Authorized report and ordered activity| Read
    Read --> Owner
```

## Import and analysis activity

```mermaid
flowchart TD
    Start([Verified business user]) --> Upload[Upload CSV and map columns]
    Upload --> Validate[Run validation preview]
    Validate --> Clean{Validation passed?}
    Clean -->|No| Fix[Review row errors or mapping]
    Fix --> Upload
    Clean -->|Yes| Confirm[Commit import]
    Confirm --> Current{Preview still current?}
    Current -->|No| Validate
    Current -->|Yes| Saved[Save sales and advance revision when data changed]
    Saved --> Request[Owner starts mock analysis]
    Request --> Reuse{Matching run available?}
    Reuse -->|Yes| Inspect[Open its workflow or saved plan]
    Reuse -->|No| Process[Prepare analytics and forecast evidence]
    Process --> Review[Run analysts and bounded review]
    Review --> Outcome{Workflow completed?}
    Outcome -->|Yes| Publish[Publish plan with pinned evidence]
    Publish --> Inspect
    Outcome -->|No| History[Retain failure or cancellation history]
```

## Queued workflow and Headquarters sequence

```mermaid
sequenceDiagram
    actor Owner
    participant App as Laravel app
    participant Store as MariaDB
    participant Worker as Workflow worker
    participant Adapter as Mock adapter
    participant Reverb
    Owner->>App: Start mock analysis for a business
    App->>Store: Check owner role, pin revision and enqueue
    App-->>Owner: Open workflow and Headquarters
    Owner->>App: Authorize private channel
    App-->>Owner: Return subscription authorization
    Owner->>Reverb: Subscribe
    Worker->>Store: Claim task and persist state
    Worker->>Store: Calculate deterministic evidence for Data Engineer
    loop Analyst, review and strategy tasks
        Worker->>Adapter: Send allowed evidence and task schema
        Adapter-->>Worker: Return structured simulated result
        Worker->>Store: Validate evidence, settle usage and persist activity
        Worker-->>Reverb: Notify after transaction commits
        Reverb-->>Owner: Activity available notification
        Owner->>App: Fetch authorized events after last sequence
        App->>Store: Load ordered activity and latest status
        App-->>Owner: Refresh workstations and history
    end
    Worker->>Store: Publish one revision-pinned strategic report
    Owner->>App: Open plan and supporting evidence
```

The database holds the authoritative events. Headquarters can recover the same ordered activity through HTTP after a reload or socket interruption. [Workflow controls](MOCK_WORKFLOWS.md) · [Headquarters](AI_HEADQUARTERS.md)

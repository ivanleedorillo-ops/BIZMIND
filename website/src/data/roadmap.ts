export type RoadmapTrackId = 'v1' | 'v1x' | 'v2' | 'exploring';

export type RoadmapStatus =
    | 'Completed'
    | 'In Progress'
    | 'Planned'
    | 'Exploring';

export type ValidationLevel =
    | 'Implemented & Tested'
    | 'Implemented · Independent Evaluation Pending'
    | 'Publicly Released · GitHub Pages Live'
    | 'Optional / Experimental'
    | 'Directional Proposal'
    | 'Exploratory Concept';

export type RoadmapMilestone = {
    id: string;
    track: RoadmapTrackId;
    versionTag: string;
    title: string;
    status: RoadmapStatus;
    validationLevel: ValidationLevel;
    summary: string;
    details: readonly string[];
    evidenceLinks: readonly { label: string; path: string }[];
};

export const ROADMAP_TRACKS: readonly {
    id: RoadmapTrackId;
    label: string;
    shortLabel: string;
    description: string;
    caveat?: string;
}[] = [
    {
        id: 'v1',
        label: 'V1 — Business Sales Intelligence',
        shortLabel: 'V1 Core',
        description:
            'Core self-hosted sales intelligence foundation: universal CSV ingestion, exact decimal analytics, coverage validation, statistical forecasting, five-agent workflows, and the living Pixel AI Headquarters.',
    },
    {
        id: 'v1x',
        label: 'V1.x — Optimization & Refinement',
        shortLabel: 'V1.x Refinement',
        description:
            'Analytical accuracy, causal forecasting upgrades, lifecycle controls, provider resilience, independent quality evaluations, and open-source release hardening within the V1 sales-intelligence boundary.',
    },
    {
        id: 'v2',
        label: 'V2 — Business Operations Intelligence',
        shortLabel: 'V2 Planned',
        description:
            'Proposed next-generation expansion beyond single-currency sales CSVs into broader file formats, operational ledgers, financial/risk diagnostics, additional provider adapters, and scheduled analyses.',
        caveat: 'Planned V2 items represent future development directions documented in README.md and docs/MASTER_PLAN.md, not committed release dates or guaranteed deliverables.',
    },
    {
        id: 'exploring',
        label: 'Long-Term Exploration',
        shortLabel: 'Exploring',
        description:
            'Early conceptual directions under consideration after V2 operational foundations mature, including external market context and specialized multi-team agent coordination.',
        caveat: 'Exploratory items are speculative research concepts and are not scheduled for implementation.',
    },
];

export const ROADMAP_MILESTONES: readonly RoadmapMilestone[] = [
    // V1 — Business Sales Intelligence
    {
        id: 'v1-foundation-security',
        track: 'v1',
        versionTag: 'V1.0',
        title: 'Multi-Tenant Foundation, Authentication & Access Policies',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Laravel + React/Inertia tenant workspaces with verified accounts, two-factor authentication, passkeys, owner/staff/viewer roles, expiring invitations, and isolated platform administration.',
        details: [
            'Explicit business_id tenant scoping across controllers, policies, queues, and broadcast channels.',
            'Private upload storage outside public/ and encrypted platform AI credential storage.',
        ],
        evidenceLinks: [
            { label: 'CHANGELOG.md', path: 'CHANGELOG.md' },
            { label: 'docs/SECURITY.md', path: 'docs/SECURITY.md' },
        ],
    },
    {
        id: 'v1-universal-csv',
        track: 'v1',
        versionTag: 'V1.0 – V1.2',
        title: 'Intelligent Universal CSV Ingestion & Normalization',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Smart Auto Import with semantic column mapping, dataset classification, saved format profiles, deduplication, quality scoring, and versioned dataset revisions.',
        details: [
            'Handles detailed receipts/invoices, auto-generated line IDs, signed credit notes/returns, and daily, monthly, product, or wide sales summaries.',
            'Preserves immutable SHA-256 source provenance and atomic transaction commits.',
        ],
        evidenceLinks: [
            { label: 'docs/SALES_IMPORTS.md', path: 'docs/SALES_IMPORTS.md' },
            {
                label: 'docs/CSV_IMPORT_DEMO.md',
                path: 'docs/CSV_IMPORT_DEMO.md',
            },
        ],
    },
    {
        id: 'v1-sales-analytics-coverage',
        track: 'v1',
        versionTag: 'V1.0 – V1.5',
        title: 'Deterministic Sales Analytics, Coverage & Signed Credit Notes',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Exact BigDecimal financial metrics distinguishing recorded activity from confirmed complete reporting coverage, with multi-horizon comparisons and signed credit-note reconciliation.',
        details: [
            'Tracks gross sales, line discounts, net revenue, COGS, gross profit/margin, shipping, and after-shipping profitability.',
            'Strict coverage comparability guards prevent unverified or partial spans from reporting misleading growth rates.',
        ],
        evidenceLinks: [
            {
                label: 'docs/SALES_ANALYTICS.md',
                path: 'docs/SALES_ANALYTICS.md',
            },
            {
                label: 'docs/CREDIT_NOTE_COMPATIBILITY.md',
                path: 'docs/CREDIT_NOTE_COMPATIBILITY.md',
            },
        ],
    },
    {
        id: 'v1-customer-intelligence',
        track: 'v1',
        versionTag: 'V1.5',
        title: 'Privacy-Safe Source-Scoped Customer & Account Intelligence',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Optional account concentration, repeat-purchase tracking, and annual customer revenue drivers using pseudonymous source-scoped keys.',
        details: [
            'Owners can inspect private source identifiers locally while external AI providers never receive raw customer IDs.',
            'Gracefully reports absence when uploaded sales files omit customer identifiers.',
        ],
        evidenceLinks: [
            {
                label: 'docs/V1_5_CUSTOMER_INTELLIGENCE.md',
                path: 'docs/V1_5_CUSTOMER_INTELLIGENCE.md',
            },
        ],
    },
    {
        id: 'v1-forecasting',
        track: 'v1',
        versionTag: 'V1.0 – V1.4',
        title: 'Statistical Weekly & Monthly Revenue Forecasting',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Chronological holdout and rolling-origin forecasting for weekly detailed series and monthly summary ledgers with explicit data-sufficiency checks.',
        details: [
            'Reports MAE, RMSE, MAPE, WAPE, and bias alongside baseline comparisons.',
            'Persists explicit insufficiency reasons instead of fabricating predictions on short or unconfirmed histories.',
        ],
        evidenceLinks: [
            {
                label: 'docs/SALES_FORECASTS.md',
                path: 'docs/SALES_FORECASTS.md',
            },
        ],
    },
    {
        id: 'v1-multi-agent-reports',
        track: 'v1',
        versionTag: 'V1.0 – V1.2',
        title: 'Five-Agent Workflows & Multi-Mode Strategic Reports',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Queued collaboration across Mira, Jon, Lina, Amara, and Dev with Mock, Google Gemini, and OpenAI adapters producing Executive, 20-Section Comprehensive, and Action Plan reports.',
        details: [
            'Includes atomic budget reservations, bounded review rounds, JSON/CSV exports, and A4 browser print/PDF layout.',
        ],
        evidenceLinks: [
            {
                label: 'docs/AGENT_SPECIFICATIONS.md',
                path: 'docs/AGENT_SPECIFICATIONS.md',
            },
            {
                label: 'docs/STRATEGIC_REPORTS.md',
                path: 'docs/STRATEGIC_REPORTS.md',
            },
        ],
    },
    {
        id: 'v1-pixel-office',
        track: 'v1',
        versionTag: 'V1.1 – V1.2',
        title: 'Living Pixel AI Headquarters & Unified Single-Page Workspace',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Interactive 11-room Phaser 3 isometric virtual office with code-rendered pixel-art employees, real-time workflow choreography, collapsible inspector, and embedded workspace dock.',
        details: [
            'Uses authentic Canvas 2D character sprites, Daytime/Nighttime Office themes, and zero-overlap room pathfinding.',
            'Visualizes persisted backend workflow transitions independently of financial computation.',
        ],
        evidenceLinks: [
            {
                label: 'docs/AI_HEADQUARTERS.md',
                path: 'docs/AI_HEADQUARTERS.md',
            },
            { label: 'docs/UI_THEME.md', path: 'docs/UI_THEME.md' },
        ],
    },

    // V1.x — Optimization & Refinement
    {
        id: 'v1x-lifecycle-ui',
        track: 'v1x',
        versionTag: 'V1.6.1',
        title: 'Analysis Run Lifecycle Controls, Recovery & Commercial UI Redesign',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Compact commercial analysis management UI with cancellation, execution-generation fencing, single-stage continuation, confirmed idempotent restarts, archival, and owner-only safe deletion.',
        details: [
            'Preserves audit logs and provider spend rollups when settled failed or cancelled runs are permanently deleted.',
            'Replaces legacy stacked debug containers with a single-screen management layout and Radix confirmation dialogs.',
        ],
        evidenceLinks: [
            {
                label: 'docs/V1_6_1_ANALYSIS_RUN_LIFECYCLE.md',
                path: 'docs/V1_6_1_ANALYSIS_RUN_LIFECYCLE.md',
            },
        ],
    },
    {
        id: 'v1x-advanced-intelligence',
        track: 'v1x',
        versionTag: 'V1.6.2',
        title: 'Multi-Year Cost, Shipping, Credit Intelligence & Causal Forecast v2',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Upgraded SalesAnalytics to v11 (leap-year coverage consistency, 7-scope reporting, cutoff-capped unit-cost shifts, shipping hotspots, credit exposure), added 3 causal forecast candidates (weekly-net-revenue-v2), and expanded report validation to 17 checks.',
        details: [
            'Verified across 231 SQLite tests, 12 MariaDB tests, 47 Vitest tests, 29 Pixel Office tests, and isolated headless Chrome QA + A4 PDF verification.',
            'Zero destructive database migrations; backward-compatible with prior saved reports and snapshots.',
        ],
        evidenceLinks: [
            {
                label: 'docs/V1_6_2_ADVANCED_STRATEGIC_INTELLIGENCE.md',
                path: 'docs/V1_6_2_ADVANCED_STRATEGIC_INTELLIGENCE.md',
            },
        ],
    },
    {
        id: 'v1x-strategic-refinement',
        track: 'v1x',
        versionTag: 'V1.6.3',
        title: 'Strategic Report Consistency, Materiality Ranking & Public Sync Workflow',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Fixed trajectory margin column mapping, standardized multi-year unit-cost intelligence on annual weighted COGS/unit with financial materiality ranking and category rollups, rebalanced 30-60-90 roadmaps, enforced 20 deterministic validation checks, strengthened forecast uncertainty/seasonal disclosures, and added offline GitHub Pages sync verification.',
        details: [
            'Preserves exact V1.6.2 financial ledgers and causal weekly forecast metrics while eliminating cross-section review-date contradictions and misattributed KPIs.',
            'Introduces docs/PUBLIC_SYNC_POLICY.md and scripts/check-public-sync.mjs to keep README, CHANGELOG, and GitHub Pages aligned without auto-deploying.',
        ],
        evidenceLinks: [
            {
                label: 'docs/V1_6_3_STRATEGIC_REFINEMENT.md',
                path: 'docs/V1_6_3_STRATEGIC_REFINEMENT.md',
            },
            {
                label: 'docs/PUBLIC_SYNC_POLICY.md',
                path: 'docs/PUBLIC_SYNC_POLICY.md',
            },
        ],
    },
    {
        id: 'v1x-quality-refinement',
        track: 'v1x',
        versionTag: 'V1.6.4',
        title: 'Professional A4 PDF Pagination, Partial-Period CSV Clarity & 21-Check Validation',
        status: 'Completed',
        validationLevel: 'Implemented & Tested',
        summary:
            'Refined A4 PDF print pagination and table layouts across all three report modes, strengthened filtered/partial-period CSV export disclosures, fixed deferred roadmap chronology and per-unit KPI precision, and expanded StrategicReportValidator to 21 deterministic checks with non-causal language guards.',
        details: [
            'Preserves exact Run #115 financial ledgers, causal weekly forecasts, and existing development database records while eliminating print layout splits and wording edge cases.',
            'Verified across isolated SQLite, MariaDB, Vitest, office simulation, website, public sync, and Headless Chrome A4 PDF checks.',
        ],
        evidenceLinks: [
            {
                label: 'docs/V1_6_4_QUALITY_REFINEMENT.md',
                path: 'docs/V1_6_4_QUALITY_REFINEMENT.md',
            },
        ],
    },
    {
        id: 'v1x-live-quality-eval',
        track: 'v1x',
        versionTag: 'V1.6.4',
        title: 'Independent Live-Provider Strategic Plan Quality Evaluation',
        status: 'In Progress',
        validationLevel: 'Implemented · Independent Evaluation Pending',
        summary:
            'Owner-initiated live Gemini/OpenAI evaluation of V1.6.4 strategic plans against the benchmark rubric (preceding V1.6 baseline scored 99/100 Sales Overview and 83/100 Strategic Plan).',
        details: [
            'V1.6.4 engineering work and automated Mock/fixture verification are complete; live paid/free-tier API evaluation requires explicit owner execution.',
            'Tracked transparently so implemented code is never conflated with independent live-provider scoring.',
        ],
        evidenceLinks: [
            {
                label: 'docs/V1_6_4_QUALITY_REFINEMENT.md',
                path: 'docs/V1_6_4_QUALITY_REFINEMENT.md',
            },
            { label: 'TASKS.md', path: 'TASKS.md' },
        ],
    },
    {
        id: 'v1x-oss-release',
        track: 'v1x',
        versionTag: 'V1.6.2',
        title: 'Public Open-Source Release & GitHub Pages Launch',
        status: 'Completed',
        validationLevel: 'Publicly Released · GitHub Pages Live',
        summary:
            'BIZMIND is publicly released on GitHub under Apache License 2.0 with full third-party license disclosures, contributor and security policies, modernized documentation, and the live GitHub Pages project website.',
        details: [
            'The official GitHub repository (github.com/ivanleedorillo-ops/BIZMIND) is public with LICENSE, NOTICE, THIRD_PARTY_LICENSES.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md, SECURITY.md, and GitHub issue/PR templates on main.',
            'The official public website and interactive development roadmap are live at ivanleedorillo-ops.github.io/BIZMIND/ via GitHub Actions Pages deployment.',
        ],
        evidenceLinks: [
            { label: 'LICENSE', path: 'LICENSE' },
            {
                label: 'THIRD_PARTY_LICENSES.md',
                path: 'THIRD_PARTY_LICENSES.md',
            },
        ],
    },
    {
        id: 'v1x-realtime-provider-resilience',
        track: 'v1x',
        versionTag: 'V1.x',
        title: 'Optional Reverb WebSocket Sync & Free-Tier Provider Resilience',
        status: 'In Progress',
        validationLevel: 'Optional / Experimental',
        summary:
            'Continued hardening of optional Laravel Reverb live notifications (HTTP polling remains default) alongside bounded backoff and clear user diagnostics for Gemini free-tier rate limits.',
        details: [
            'Laravel Reverb (`BIZMIND_HQ_REALTIME=true`) is currently an opt-in local/staging capability; Headquarters degrades gracefully to authenticated polling.',
            'Ongoing improvements to error clarity, model availability updates, and quota transparency.',
        ],
        evidenceLinks: [
            {
                label: 'docs/AI_CONFIGURATION.md',
                path: 'docs/AI_CONFIGURATION.md',
            },
            {
                label: 'docs/AI_HEADQUARTERS.md',
                path: 'docs/AI_HEADQUARTERS.md',
            },
        ],
    },

    // V2 — Business Operations Intelligence
    {
        id: 'v2-file-formats',
        track: 'v2',
        versionTag: 'V2.0',
        title: 'Expanded File Formats (Native Excel .xlsx & Multi-Table Exports)',
        status: 'Planned',
        validationLevel: 'Directional Proposal',
        summary:
            'Extend Mira’s adaptive ingestion pipeline beyond delimited CSV/TSV files to inspect and normalize native Excel workbooks and multi-sheet business exports.',
        details: [
            'Preserves strict preview validation, provenance hashing, and tenant isolation before committing records.',
            'Proposed V2 capability — not yet implemented in V1.6.4.',
        ],
        evidenceLinks: [
            { label: 'README.md', path: 'README.md' },
            { label: 'docs/MASTER_PLAN.md', path: 'docs/MASTER_PLAN.md' },
        ],
    },
    {
        id: 'v2-operations-ledgers',
        track: 'v2',
        versionTag: 'V2.0 – V2.1',
        title: 'Operations, Operating Expense, Inventory & Cash-Flow Intelligence',
        status: 'Planned',
        validationLevel: 'Directional Proposal',
        summary:
            'Incorporate operating expenses, inventory stock levels, and cash-flow ledgers alongside sales records to move from gross-margin diagnostics toward full operational and net profitability.',
        details: [
            'Enables cross-data diagnostics connecting sales velocity, stockouts, overhead, and cash conversion.',
            'Eliminates V1’s single-ledger sales boundary while keeping deterministic BigDecimal reconciliation mandatory.',
        ],
        evidenceLinks: [
            { label: 'README.md', path: 'README.md' },
            { label: 'docs/MASTER_PLAN.md', path: 'docs/MASTER_PLAN.md' },
        ],
    },
    {
        id: 'v2-retention-risk',
        track: 'v2',
        versionTag: 'V2.1',
        title: 'Expanded Customer Retention & Operational Risk Management',
        status: 'Planned',
        validationLevel: 'Directional Proposal',
        summary:
            'Deeper cohort retention diagnostics, campaign effectiveness evaluation where lawful data exists, and structured operational risk registers tied to multi-ledger evidence.',
        details: [
            'Builds on V1.5’s privacy-safe source-scoped account layer without relaxing raw-identifier egress blocks.',
        ],
        evidenceLinks: [
            { label: 'docs/MASTER_PLAN.md', path: 'docs/MASTER_PLAN.md' },
        ],
    },
    {
        id: 'v2-providers-scheduling',
        track: 'v2',
        versionTag: 'V2.1',
        title: 'Broader AI Provider Adapters, Per-Agent Routing & Scheduled Runs',
        status: 'Planned',
        validationLevel: 'Directional Proposal',
        summary:
            'Support additional AI provider adapters, optional per-role model assignments with explicit approval gates, and scheduled recurring weekly or monthly analyses.',
        details: [
            'Maintains bring-your-own-key security, atomic budget reservations, and offline Mock parity.',
            'Paired with Linux production worker templates and staging deployment guides.',
        ],
        evidenceLinks: [
            { label: 'README.md', path: 'README.md' },
            { label: 'docs/DEPLOYMENT.md', path: 'docs/DEPLOYMENT.md' },
        ],
    },

    // Long-Term Exploration
    {
        id: 'exp-market-trends',
        track: 'exploring',
        versionTag: 'V2.2+',
        title: 'External Market Trend Intelligence',
        status: 'Exploring',
        validationLevel: 'Exploratory Concept',
        summary:
            'Researching safe, citation-backed ways to pair internal deterministic sales evidence with optional external industry benchmarks and market signals.',
        details: [
            'Requires strict provenance separation between internal business facts and external context.',
            'Exploratory research area — not currently under active development.',
        ],
        evidenceLinks: [{ label: 'README.md', path: 'README.md' }],
    },
    {
        id: 'exp-multi-team-agents',
        track: 'exploring',
        versionTag: 'V3.0+',
        title: 'Multi-Team AI Agent Collaboration & Adaptive BI',
        status: 'Exploring',
        validationLevel: 'Exploratory Concept',
        summary:
            'Exploring specialized domain agent teams (operations, finance, inventory, growth) coordinating across multi-ledger workspaces and additional business data connectors.',
        details: [
            'Long-horizon architectural vision contingent on validating V2 operational data schemas and cost/latency tradeoffs.',
            'Explicitly speculative and not a committed feature.',
        ],
        evidenceLinks: [
            { label: 'docs/MASTER_PLAN.md', path: 'docs/MASTER_PLAN.md' },
        ],
    },
];

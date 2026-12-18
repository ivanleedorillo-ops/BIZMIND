export type FeatureStatus = 'Implemented' | 'Optional / Experimental';

export type FeatureItem = {
    id: string;
    title: string;
    status: FeatureStatus;
    icon:
        | 'FileSpreadsheet'
        | 'Calculator'
        | 'CalendarCheck2'
        | 'UserCheck'
        | 'TrendingUp'
        | 'Users'
        | 'FileText'
        | 'Monitor'
        | 'Cpu'
        | 'ShieldCheck';
    summary: string;
    highlights: readonly string[];
    docPath: string;
    docLabel: string;
};

export const VERIFIED_FEATURES: readonly FeatureItem[] = [
    {
        id: 'csv-ingestion',
        title: 'Intelligent CSV Import & Normalization',
        status: 'Implemented',
        icon: 'FileSpreadsheet',
        summary:
            'Smart Auto Import inspects arbitrary sales CSV, TSV, and delimited exports, maps columns semantically, normalizes dates and currencies, and commits atomically with SHA-256 provenance.',
        highlights: [
            'Supports detailed receipts/invoices, auto-ID lines, signed credit notes, and daily, monthly, product, or wide summaries',
            'Saved format profiles, duplicate/conflict detection, data quality scoring, and versioned dataset revisions',
        ],
        docPath: 'docs/SALES_IMPORTS.md',
        docLabel: 'Sales Imports spec',
    },
    {
        id: 'financial-analytics',
        title: 'Sales & Financial Analytics',
        status: 'Implemented',
        icon: 'Calculator',
        summary:
            'Deterministic arbitrary-precision financial ledger (brick/math BigDecimal, Calculation v11) reconciling gross-to-net revenue, COGS, shipping, and multi-year unit-cost shifts.',
        highlights: [
            'Canonical 7-scope reporting separation, multi-horizon comparisons (7d through all-data & custom), and driver decomposition',
            'Cutoff-capped multi-year unit-cost compression, annual channel/category trajectories, shipping hotspots, and credit exposure',
        ],
        docPath: 'docs/SALES_ANALYTICS.md',
        docLabel: 'Sales Analytics spec',
    },
    {
        id: 'coverage-intelligence',
        title: 'Data Coverage Intelligence',
        status: 'Implemented',
        icon: 'CalendarCheck2',
        summary:
            'Distinguishes recorded transaction days from owner-confirmed complete coverage so missing records are never silently treated as zero sales.',
        highlights: [
            'Explicit confirmed zero-sales closures, provisional vs. confirmed growth guards, and leap-year calendar disclosures',
            'Blocks misleading period-over-period claims when prior coverage is incomplete or incomparable',
        ],
        docPath: 'docs/V1_6_2_ADVANCED_STRATEGIC_INTELLIGENCE.md',
        docLabel: 'V1.6.2 Coverage notes',
    },
    {
        id: 'customer-intelligence',
        title: 'Customer & Account Intelligence',
        status: 'Implemented',
        icon: 'UserCheck',
        summary:
            'Optional source-scoped, pseudonymous account concentration, repeat-purchase behavior, and historical inactivity tracking with strict privacy boundaries.',
        highlights: [
            'Owner-only private source-identifier resolution inside the local application UI',
            'Raw customer identifiers are excluded from external AI provider payloads and strategic reports',
        ],
        docPath: 'docs/V1_5_CUSTOMER_INTELLIGENCE.md',
        docLabel: 'Customer Intelligence spec',
    },
    {
        id: 'revenue-forecasting',
        title: 'Statistical Revenue Forecasting',
        status: 'Implemented',
        icon: 'TrendingUp',
        summary:
            'Strictly causal rolling-origin weekly (weekly-net-revenue-v2) and monthly (monthly-summary-v2) forecasting with honest holdout accuracy and insufficiency reporting.',
        highlights: [
            'Compares causal candidates (12-week moving average, damped Holt trend, regime-aware SES, naive, drift, seasonal naive)',
            'Reports MAE, RMSE, MAPE, WAPE, bias, freshness, causal structural-change notices, and separated conditional operating scenarios',
        ],
        docPath: 'docs/SALES_FORECASTS.md',
        docLabel: 'Forecasting spec',
    },
    {
        id: 'multi-agent-workflows',
        title: 'Five-Agent AI Collaboration',
        status: 'Implemented',
        icon: 'Users',
        summary:
            'Database-queued orchestration of Mira, Jon, Lina, Amara, and Dev with bounded review rounds, lease recovery, and full run lifecycle management.',
        highlights: [
            'Supports cancellation, single compatible stage resume, idempotent restarts, archival, and owner-only safe deletion',
            'Every external task operates strictly on validated aggregate evidence IDs — never raw CSV rows',
        ],
        docPath: 'docs/AGENT_SPECIFICATIONS.md',
        docLabel: 'Agent Specifications',
    },
    {
        id: 'strategic-reports',
        title: 'Strategic Reports & Exports',
        status: 'Implemented',
        icon: 'FileText',
        summary:
            'Revision-pinned consultancy reports validated by 17 deterministic consistency checks before publication, viewable in three tailored reading modes.',
        highlights: [
            'Executive Overview, 20-Section Comprehensive Report, and Action Plan & Roadmap with Light/Dark and A4 print/PDF styling',
            'Structured JSON export and partial-period-aware CSV profitability exports',
        ],
        docPath: 'docs/STRATEGIC_REPORTS.md',
        docLabel: 'Strategic Reports spec',
    },
    {
        id: 'pixel-headquarters',
        title: 'Living Pixel AI Headquarters',
        status: 'Implemented',
        icon: 'Monitor',
        summary:
            'Full-viewport Phaser 3 isometric virtual office with 11 furnished rooms, authentic code-rendered pixel specialists, and an embedded multi-panel workspace dock.',
        highlights: [
            'Synchronizes live agent choreography to persisted backend workflow task transitions (HTTP polling by default)',
            'Display-only simulated office life during idle periods, clearly labeled and isolated from business calculations',
        ],
        docPath: 'docs/AI_HEADQUARTERS.md',
        docLabel: 'AI Headquarters guide',
    },
    {
        id: 'ai-providers',
        title: 'Flexible AI Provider Configuration',
        status: 'Implemented',
        icon: 'Cpu',
        summary:
            'Built-in Deterministic Mock Mode runs offline at zero cost by default; live Google Gemini and OpenAI APIs are opt-in using your own encrypted API keys.',
        highlights: [
            'Supported providers verified in code: Mock (mock-deterministic-v1), Google Gemini, and OpenAI Responses API',
            'Atomic per-run, daily, and monthly micro-USD spend reservations plus bounded rate-limit retry handling',
        ],
        docPath: 'docs/AI_CONFIGURATION.md',
        docLabel: 'AI Configuration guide',
    },
    {
        id: 'security-realtime',
        title: 'Multi-Tenant Security & Optional Realtime Sync',
        status: 'Optional / Experimental',
        icon: 'ShieldCheck',
        summary:
            'Tenant-scoped business memberships, 2FA, passkeys, encrypted provider secrets, and isolated platform administration — plus optional Laravel Reverb WebSockets.',
        highlights: [
            'Implemented: Owner/Staff/Viewer policies, expiring invitations, private CSV storage outside public/, and Apache-2.0 transparency',
            'Optional / Experimental: Real-time WebSocket notifications via Laravel Reverb (BIZMIND_HQ_REALTIME=true); HTTP polling is default',
        ],
        docPath: 'docs/SECURITY.md',
        docLabel: 'Security Architecture',
    },
];

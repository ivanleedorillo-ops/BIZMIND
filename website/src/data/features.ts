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
        title: 'Intelligent CSV Import',
        status: 'Implemented',
        icon: 'FileSpreadsheet',
        summary:
            'Smart Auto Import maps columns, cleans dates and currencies, and commits validated sales revisions.',
        highlights: [
            'Supports detailed receipts/invoices, auto-ID lines, signed credit notes, and daily, monthly, product, or wide summaries.',
            'Saves reusable format profiles, detects duplicates, scores data quality, and pins SHA-256 provenance.',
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
            'Exact BigDecimal calculations for revenue bridges, COGS, margins, shipping, and multi-year unit costs.',
        highlights: [
            'Canonical 7-scope reporting separation, multi-horizon comparisons (7d through all-data & custom), and driver decomposition.',
            'Standardized annual weighted multi-year unit-cost materiality ranking, populated channel/category margin trajectories, shipping hotspots, and explicit-denominator credit exposure.',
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
            'Separates recorded sales days from owner-confirmed completeness so missing data never looks like zero sales.',
        highlights: [
            'Supports confirmed zero-sales closures, provisional vs. confirmed growth guards, and leap-year calendar disclosures.',
            'Prevents misleading period-over-period claims whenever prior coverage is incomplete.',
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
            'Optional pseudonymous account concentration and repeat-purchase insights with strict privacy boundaries.',
        highlights: [
            'Owner-only private source-identifier lookup inside the local application UI.',
            'Raw customer identifiers are excluded from external AI provider payloads and strategic reports.',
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
            'Causal rolling-origin weekly and monthly forecasts with measured holdout accuracy and clear insufficiency notices.',
        highlights: [
            'Evaluates causal models (12-week moving average, damped Holt trend, regime-aware SES, naive, drift, seasonal naive).',
            'Reports MAE, RMSE, MAPE, WAPE, bias, freshness, high-error disclosures, seasonal annualization warnings, and 4-way analytical boundaries.',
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
            'Queued collaboration across Mira, Jon, Lina, Amara, and Dev with bounded reviews and full run lifecycle controls.',
        highlights: [
            'Supports cancellation, compatible single-stage resume, confirmed restarts, archival, and owner-only safe deletion.',
            'External AI stages receive only validated aggregate evidence IDs — never raw CSV rows.',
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
            'Revision-pinned reports checked by 21 deterministic rules, viewable in Executive, Comprehensive, and Action Plan modes.',
        highlights: [
            'Includes chronologically verified 30-60-90 day roadmaps, non-causal language guards, Light/Dark layouts, and paginated A4 browser print/PDF output.',
            'Exports structured JSON and explicit full-vs-partial calendar CSV profitability tables.',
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
            'Interactive 11-room Phaser 3 isometric office visualizing persisted agent tasks alongside a docked workspace.',
        highlights: [
            'Synchronizes agent choreography to real backend workflow events using authenticated HTTP polling by default.',
            'Display-only simulated office life during idle periods stays isolated from business calculations.',
        ],
        docPath: 'docs/AI_HEADQUARTERS.md',
        docLabel: 'AI Headquarters guide',
    },
    {
        id: 'ai-providers',
        title: 'Flexible AI Providers',
        status: 'Implemented',
        icon: 'Cpu',
        summary:
            'Runs offline in Deterministic Mock Mode by default, with opt-in Google Gemini and OpenAI bring-your-own-key support.',
        highlights: [
            'Verified providers in code: Mock (mock-deterministic-v1), Google Gemini, and OpenAI Responses API.',
            'Includes encrypted credential storage, atomic micro-USD spend caps, and bounded rate-limit retries.',
        ],
        docPath: 'docs/AI_CONFIGURATION.md',
        docLabel: 'AI Configuration guide',
    },
    {
        id: 'security-realtime',
        title: 'Tenant Security & Optional Realtime',
        status: 'Optional / Experimental',
        icon: 'ShieldCheck',
        summary:
            'Multi-tenant role policies, 2FA, passkeys, and isolated admin controls — plus opt-in Laravel Reverb WebSockets.',
        highlights: [
            'Implemented: Owner/Staff/Viewer memberships, expiring invitations, and private CSV storage outside public/.',
            'Optional / Experimental: Real-time WebSocket updates via Laravel Reverb (BIZMIND_HQ_REALTIME=true); HTTP polling is default.',
        ],
        docPath: 'docs/SECURITY.md',
        docLabel: 'Security Architecture',
    },
];

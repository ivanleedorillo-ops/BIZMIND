export type DevelopmentUpdate = {
    version: string;
    date: string;
    title: string;
    tag: 'Latest' | 'Milestone' | 'Foundation';
    highlights: readonly string[];
    docPath: string;
    docLabel: string;
};

export const DEVELOPMENT_UPDATES: readonly DevelopmentUpdate[] = [
    {
        version: 'V1.6.2',
        date: '2026-12-18',
        title: 'Advanced Strategic Intelligence, Causal Forecast v2 & Open-Source Prep',
        tag: 'Latest',
        highlights: [
            'Upgraded SalesAnalytics to v11 with leap-year confirmed coverage fixes, canonical 7-scope reporting separation, cutoff-capped multi-year unit-cost pressure, channel/category trajectories, shipping hotspots, and explicit-denominator credit intelligence.',
            'Added three strictly causal weekly rolling-origin forecast candidates (weekly-net-revenue-v2), causal structural-change notices, and separated conditional operating scenarios.',
            'Expanded StrategicReportValidator to 17 deterministic checks and prepared Apache License 2.0, NOTICE, THIRD_PARTY_LICENSES.md, and public contributor documentation.',
        ],
        docPath: 'docs/V1_6_2_ADVANCED_STRATEGIC_INTELLIGENCE.md',
        docLabel: 'V1.6.2 Release Notes',
    },
    {
        version: 'V1.6.1',
        date: '2026-12-18',
        title: 'Analysis Run Lifecycle Management, UI Redesign & Safe Deletion',
        tag: 'Milestone',
        highlights: [
            'Added pending cancellation with lease settlement, execution-generation fencing, single compatible stage continuation, confirmed restarts, and reversible archival.',
            'Redesigned Analysis Details and History into a compact commercial BI layout with authentic pixel portraits and owner-only safe deletion preserving spend rollups.',
        ],
        docPath: 'docs/V1_6_1_ANALYSIS_RUN_LIFECYCLE.md',
        docLabel: 'V1.6.1 Lifecycle Notes',
    },
    {
        version: 'V1.6',
        date: '2026-12-18',
        title: 'Multi-Year Historical Context & Report Quality Hardening',
        tag: 'Milestone',
        highlights: [
            'Pinned multi-year historical context through selected reporting end dates without overriding primary period KPIs.',
            'Added scale-aware materiality, owner-only private customer lookup, paired weekly training window comparisons, and evidence-driven channel playbooks.',
        ],
        docPath: 'docs/V1_6_STRATEGIC_REPORT_QUALITY.md',
        docLabel: 'V1.6 Report Notes',
    },
    {
        version: 'V1.5',
        date: '2026-12-17',
        title: 'Signed Credit Notes, Customer Intelligence & Workflow Recovery',
        tag: 'Milestone',
        highlights: [
            'Added signed credit-note ledger reconciliation, privacy-safe source-scoped customer intelligence, independent calculation-version pinning, and bounded provider retry recovery.',
        ],
        docPath: 'docs/V1_5_CUSTOMER_INTELLIGENCE.md',
        docLabel: 'V1.5 Intelligence Notes',
    },
    {
        version: 'V1.2 – V1.4',
        date: '2026-12-15 – 2026-12-16',
        title: 'Universal CSV Ingestion, Coverage Intelligence & Google Gemini Integration',
        tag: 'Milestone',
        highlights: [
            'Delivered Mira’s adaptive Smart Auto Import, Data Coverage Intelligence, multi-horizon StrategicDiagnostics, and live Google Gemini Free Tier provider support.',
            'Upgraded AI Headquarters to a unified single-viewport workspace with authentic code-rendered pixel characters and live Start → Mid → End choreography.',
        ],
        docPath: 'CHANGELOG.md',
        docLabel: 'Full Changelog',
    },
    {
        version: 'V1.0 – V1.1.4',
        date: '2026-12-13 – 2026-12-14',
        title: 'Core Sales Platform, 5-Agent Engine & Isometric Pixel Office',
        tag: 'Foundation',
        highlights: [
            'Established multi-tenant Laravel + React/Inertia foundation, atomic CSV commits, BigDecimal analytics, weekly holdout forecasting, 5-agent Mock & OpenAI workflows, and the 11-room Phaser 3 office.',
        ],
        docPath: 'docs/PROJECT_STATE.md',
        docLabel: 'Project State History',
    },
];

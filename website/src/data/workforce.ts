import type { RoleCode } from '@bizmind/features/headquarters/activity';
import { wardrobe } from '@bizmind/features/headquarters/office-characters';

export type WorkforceAgent = {
    role: RoleCode;
    name: string;
    department: string;
    title: string;
    accent: string;
    blazer: string;
    stageLabel: string;
    executionMode: 'Deterministic (Zero AI Calls)' | 'Evidence-Constrained AI';
    summary: string;
    responsibilities: readonly string[];
    persistedOutput: string;
};

export const WORKFORCE_AGENTS: readonly WorkforceAgent[] = [
    {
        role: 'A01',
        name: 'Mira',
        department: 'Data Intelligence',
        title: 'Data Engineer',
        accent: '#5b82a8',
        blazer: wardrobe.A01.blazer,
        stageLabel: 'Stage 1 · Preparation',
        executionMode: 'Deterministic (Zero AI Calls)',
        summary:
            'Validates committed CSV datasets, reporting coverage, exact decimal ledgers, and triggers statistical forecast baselines before any analyst runs.',
        responsibilities: [
            'Runs deterministic data validation and pins the active dataset revision and calculation version.',
            'Invokes BigDecimal analytics (SalesAnalytics v11) and rolling-origin forecasting (weekly v2 / monthly v2).',
            'Produces the approved aggregate evidence package with zero external AI provider calls.',
        ],
        persistedOutput:
            'Data quality summary, pinned analytics snapshot ID, and forecast status or insufficiency reason.',
    },
    {
        role: 'A02',
        name: 'Jon',
        department: 'Sales Intelligence',
        title: 'Sales and Financial Analyst',
        accent: '#598268',
        blazer: wardrobe.A02.blazer,
        stageLabel: 'Stage 2 · Parallel Analysis',
        executionMode: 'Evidence-Constrained AI',
        summary:
            'Interprets verified revenue totals, product and category performance, multi-year unit-cost pressure, fulfillment hotspots, and forecast bounds.',
        responsibilities: [
            'Runs in parallel with Lina once Mira persists the approved evidence snapshot.',
            'Cites only validated metric, quality, and forecast IDs — never invents missing cost data.',
            'Highlights margin compression, credit-note exposure, and comparable period drivers.',
        ],
        persistedOutput:
            'Structured sales and financial findings linked directly to verified evidence IDs.',
    },
    {
        role: 'A03',
        name: 'Lina',
        department: 'Marketing Intelligence',
        title: 'Marketing and Growth Analyst',
        accent: '#8a6b8c',
        blazer: wardrobe.A03.blazer,
        stageLabel: 'Stage 2 · Parallel Analysis',
        executionMode: 'Evidence-Constrained AI',
        summary:
            'Proposes evidence-backed growth hypotheses and channel playbooks grounded in catalog performance and privacy-safe aggregate customer signals.',
        responsibilities: [
            'Evaluates catalog concentration, channel trajectories, and pseudonymous repeat-purchase signals.',
            'Separates verified sales facts from untested campaign assumptions and marketing hypotheses.',
            'Never receives raw CSV files or raw customer identifiers from source uploads.',
        ],
        persistedOutput:
            'Supported growth hypotheses, evaluation KPIs, and explicit marketing assumptions.',
    },
    {
        role: 'A04',
        name: 'Amara',
        department: 'Strategic Intelligence',
        title: 'Chief Analyst & Consensus Coordinator',
        accent: '#b07b57',
        blazer: wardrobe.A04.blazer,
        stageLabel: 'Stage 3 · Conference Review',
        executionMode: 'Evidence-Constrained AI',
        summary:
            'Chairs the Conference Room review to audit Jon and Lina’s drafts, reject unsupported claims, and request bounded revisions before strategy synthesis.',
        responsibilities: [
            'Triggers automatically once both parallel analyst reports finish (`meeting_started`).',
            'Flags contradictions, unsupported claims, or weak assumptions across analyst outputs.',
            'Can queue up to two targeted revision rounds and records unresolved disagreements transparently.',
        ],
        persistedOutput:
            'Structured review disposition listing accepted claims, rejected claims, and revision notes.',
    },
    {
        role: 'A05',
        name: 'Dev',
        department: 'Executive Office',
        title: 'Executive Business Strategist',
        accent: '#c29b50',
        blazer: wardrobe.A05.blazer,
        stageLabel: 'Stage 4 · Executive Plan',
        executionMode: 'Evidence-Constrained AI',
        summary:
            'Synthesizes Amara’s approved findings into prioritized, time-bound strategic recommendations with owners, KPIs, risks, and decision rules.',
        responsibilities: [
            'Prioritizes validated findings into Executive Overview, 20-section Comprehensive Report, and Action Plan views.',
            'Renders numerical values exclusively from pinned server-computed evidence IDs.',
            'Passes through 17 deterministic validation checks (`StrategicReportValidator`) before atomic publication.',
        ],
        persistedOutput:
            'Revision-pinned strategic report with priorities, timelines, KPIs, assumptions, and audit evidence.',
    },
];

export const COLLABORATION_STAGES = [
    {
        step: '01',
        title: 'Data Preparation',
        actors: ['A01'] as RoleCode[],
        label: 'Mira · Deterministic (0 AI calls)',
        detail: 'Validates committed sales, computes BigDecimal analytics & rolling-origin forecasts, and locks the evidence contract.',
    },
    {
        step: '02',
        title: 'Parallel Specialist Analysis',
        actors: ['A02', 'A03'] as RoleCode[],
        label: 'Jon + Lina · Concurrent Tasks',
        detail: 'Jon analyzes financial, cost, and forecast drivers while Lina evaluates product and growth opportunities on identical evidence.',
    },
    {
        step: '03',
        title: 'Strategic Review',
        actors: ['A04'] as RoleCode[],
        label: 'Amara · Bounded Review (≤ 2 rounds)',
        detail: 'Cross-checks both reports in the Conference Room, removes unsupported claims, and requests focused revisions when needed.',
    },
    {
        step: '04',
        title: 'Final Strategic Planning',
        actors: ['A05'] as RoleCode[],
        label: 'Dev · 17-Check Validated Publication',
        detail: 'Composes prioritized action plans, KPIs, and decision rules verified deterministically before publishing one immutable report.',
    },
] as const;

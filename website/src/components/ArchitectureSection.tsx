import {
    Bot,
    Calculator,
    ChevronDown,
    ChevronUp,
    ExternalLink,
    FileCheck2,
    FileSpreadsheet,
    FileUp,
    Monitor,
    TrendingUp,
} from 'lucide-react';
import { useState } from 'react';
import { repoBlob } from '@/lib/assets';

const PIPELINE_STEPS = [
    {
        step: '01',
        layer: 'Deterministic',
        icon: FileUp,
        title: 'Business Data',
        summary: 'Private CSV uploads with SHA-256 provenance.',
        detail: 'CSV, TSV, and delimited exports are stored outside public/ with explicit tenant business_id ownership.',
    },
    {
        step: '02',
        layer: 'Deterministic',
        icon: FileSpreadsheet,
        title: 'Validation',
        summary: 'Semantic mapping, cleaning, and deduplication.',
        detail: 'Mira inspects headers, normalizes dates and currencies, flags conflicts, and commits immutable dataset revisions.',
    },
    {
        step: '03',
        layer: 'Deterministic',
        icon: Calculator,
        title: 'Analytics',
        summary: 'Exact BigDecimal ledgers and coverage guards.',
        detail: 'SalesAnalytics v11 calculates gross-to-net bridges, margins, multi-year unit costs, shipping hotspots, credits, and pseudonymous account metrics.',
    },
    {
        step: '04',
        layer: 'Deterministic',
        icon: TrendingUp,
        title: 'Forecasting',
        summary: 'Causal rolling-origin projections and holdout error.',
        detail: 'Weekly (v2) and monthly (v2) engines compare causal candidates by MAE/WAPE and report insufficiency when history is short.',
    },
    {
        step: '05',
        layer: 'Evidence-Constrained AI',
        icon: Bot,
        title: 'AI Collaboration',
        summary: 'Five specialists reasoning over aggregate evidence IDs.',
        detail: 'Queued agents run on Mock, Gemini, or OpenAI using approved aggregate metrics only — never raw CSV files or customer identifiers.',
    },
    {
        step: '06',
        layer: 'Validated Output',
        icon: FileCheck2,
        title: 'Strategic Reports',
        summary: '17-check validated plans in 3 reading & export modes.',
        detail: 'StrategicReportValidator enforces schema, currency hygiene, and evidence alignment before publishing Executive, Comprehensive, and Action Plan reports.',
    },
] as const;

export function ArchitectureSection() {
    const [detailsOpen, setDetailsOpen] = useState(false);

    return (
        <section
            id="architecture"
            aria-labelledby="architecture-heading"
            className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:px-10 md:py-14"
        >
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div className="max-w-2xl">
                    <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                        System Architecture
                    </p>
                    <h2
                        id="architecture-heading"
                        className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl md:text-3xl"
                    >
                        Deterministic math first, AI strategy second
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                        Laravel computes and pins every financial number and
                        forecast deterministically before any AI agent
                        interprets the evidence.
                    </p>
                </div>

                <div className="flex flex-wrap gap-2 text-xs">
                    <button
                        type="button"
                        aria-expanded={detailsOpen}
                        aria-controls="architecture-details"
                        onClick={() => setDetailsOpen((open) => !open)}
                        className="pixel-btn-outline h-9 cursor-pointer px-3"
                    >
                        <span>
                            {detailsOpen
                                ? 'Hide technical notes'
                                : 'Expand technical notes'}
                        </span>
                        {detailsOpen ? (
                            <ChevronUp
                                aria-hidden="true"
                                className="size-3.5"
                            />
                        ) : (
                            <ChevronDown
                                aria-hidden="true"
                                className="size-3.5"
                            />
                        )}
                    </button>
                    <a
                        href={repoBlob('docs/ARCHITECTURE.md')}
                        target="_blank"
                        rel="noreferrer"
                        className="pixel-btn-outline h-9 px-3"
                    >
                        <span>Full Spec</span>
                        <ExternalLink aria-hidden="true" className="size-3.5" />
                    </a>
                </div>
            </div>

            <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {PIPELINE_STEPS.map((stage) => {
                    const Icon = stage.icon;
                    const isDeterministic = stage.layer === 'Deterministic';
                    return (
                        <li
                            key={stage.step}
                            className="pixel-panel flex min-w-0 flex-col gap-2 p-4"
                        >
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                    <span className="pixel-icon-tile">
                                        <Icon
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                    </span>
                                    <div>
                                        <span className="block text-[10px] font-semibold text-muted-foreground uppercase tabular-nums">
                                            Step {stage.step}
                                        </span>
                                        <h3 className="text-sm font-semibold">
                                            {stage.title}
                                        </h3>
                                    </div>
                                </div>
                                <span
                                    className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold ${
                                        isDeterministic
                                            ? 'bg-primary text-primary-foreground'
                                            : 'border border-primary/35 bg-accent text-accent-foreground'
                                    }`}
                                >
                                    {stage.layer}
                                </span>
                            </div>
                            <p className="text-xs leading-relaxed text-muted-foreground">
                                {stage.summary}
                            </p>
                            {detailsOpen && (
                                <p className="border-t pt-2 text-xs leading-relaxed text-muted-foreground">
                                    {stage.detail}
                                </p>
                            )}
                        </li>
                    );
                })}
            </ol>

            {detailsOpen && (
                <div
                    id="architecture-details"
                    className="pixel-panel mt-4 flex flex-wrap items-center justify-between gap-3 bg-muted/35 p-4 text-xs"
                >
                    <p className="max-w-3xl leading-relaxed text-muted-foreground">
                        <strong className="font-semibold text-foreground">
                            Zero-Leakage Trust Boundary:
                        </strong>{' '}
                        All analytics and rolling-origin forecasts are strictly
                        cutoff-capped at the selected reporting end date.
                        External AI adapters operate under encrypted keys and
                        atomic micro-USD spend caps.
                    </p>
                    <a
                        href={repoBlob('docs/SYSTEM_DIAGRAMS.md')}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                    >
                        <span>Mermaid System Diagrams</span>
                        <ExternalLink aria-hidden="true" className="size-3" />
                    </a>
                </div>
            )}

            <div className="pixel-callout pixel-callout-info mt-4 flex items-start gap-3 text-xs leading-relaxed text-muted-foreground">
                <Monitor
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-primary"
                />
                <p>
                    <strong className="font-semibold text-foreground">
                        Pixel Office Visualization Boundary:
                    </strong>{' '}
                    AI Headquarters renders persisted backend workflow events
                    (HTTP polling by default, or optional Laravel Reverb) so
                    users can observe progress — it never performs calculations
                    or AI decisions inside the canvas.
                </p>
            </div>
        </section>
    );
}

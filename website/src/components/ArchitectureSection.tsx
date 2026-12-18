import {
    ArrowRight,
    Bot,
    Calculator,
    Database,
    ExternalLink,
    FileCheck2,
    FileSpreadsheet,
    FileUp,
    Monitor,
    TrendingUp,
} from 'lucide-react';
import { repoBlob } from '@/lib/assets';

const DETERMINISTIC_STAGES = [
    {
        step: '01',
        icon: FileUp,
        title: 'Business Data Upload',
        detail: 'CSV, TSV, or delimited exports are staged in private storage outside public/ with SHA-256 content hashes and tenant business_id ownership.',
    },
    {
        step: '02',
        icon: FileSpreadsheet,
        title: 'Validation & Normalization',
        detail: 'Mira inspects headers, classifies dataset structure, normalizes dates/decimals, detects duplicates, and commits an immutable dataset revision.',
    },
    {
        step: '03',
        icon: Calculator,
        title: 'Deterministic Analytics (v11)',
        detail: 'Exact BigDecimal arithmetic computes revenue bridges, coverage completeness, multi-year unit costs, shipping hotspots, credits, and pseudonymous account metrics.',
    },
    {
        step: '04',
        icon: TrendingUp,
        title: 'Statistical Forecasting (v2)',
        detail: 'Strictly causal rolling-origin models compare MAE, RMSE, MAPE, and WAPE on confirmed weeks or months — reporting insufficiency honestly when history is short.',
    },
] as const;

const STRATEGY_STAGES = [
    {
        step: '05',
        icon: Bot,
        title: 'Evidence-Constrained AI Reasoning',
        detail: 'Jon, Lina, Amara, and Dev run over Laravel’s workflows queue receiving only approved aggregate evidence scalars and option IDs — never raw CSV rows or raw customer IDs.',
    },
    {
        step: '06',
        icon: FileCheck2,
        title: '17-Check Report Validation',
        detail: 'StrategicReportValidator enforces schema, currency hygiene, KPI unit alignment, semantic evidence citations, and BigDecimal reconciliations before publication.',
    },
    {
        step: '07',
        icon: Database,
        title: 'Pinned Strategic Reports & Exports',
        detail: 'One immutable strategic report publishes per run in Executive, 20-Section Comprehensive, and Action Plan views with JSON, CSV, and A4 print/PDF exports.',
    },
] as const;

export function ArchitectureSection() {
    return (
        <section
            id="architecture"
            aria-labelledby="architecture-heading"
            className="mx-auto max-w-7xl px-5 py-12 md:px-10 md:py-16"
        >
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-3xl">
                    <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                        System Architecture &amp; Trust Boundary
                    </p>
                    <h2
                        id="architecture-heading"
                        className="mt-1.5 text-2xl font-semibold tracking-tight md:text-3xl"
                    >
                        Strict separation between deterministic math and AI
                        strategy
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
                        In BIZMIND, language models never calculate revenue,
                        gross margin, unit costs, or forecasts. Laravel’s
                        deterministic services compute and pin every number
                        first; the AI workforce interprets only verified
                        aggregate evidence.
                    </p>
                </div>
                <div className="flex flex-wrap gap-3 text-xs">
                    <a
                        href={repoBlob('docs/ARCHITECTURE.md')}
                        target="_blank"
                        rel="noreferrer"
                        className="pixel-btn-outline h-8 px-3"
                    >
                        <span>Architecture Doc</span>
                        <ExternalLink aria-hidden="true" className="size-3.5" />
                    </a>
                    <a
                        href={repoBlob('docs/SYSTEM_DIAGRAMS.md')}
                        target="_blank"
                        rel="noreferrer"
                        className="pixel-btn-outline h-8 px-3"
                    >
                        <span>Mermaid System Diagrams</span>
                        <ExternalLink aria-hidden="true" className="size-3.5" />
                    </a>
                </div>
            </div>

            <div className="space-y-6">
                {/* Layer 1: Deterministic Engine */}
                <div className="pixel-panel p-5 md:p-6">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                        <div className="flex items-center gap-2">
                            <span className="rounded bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">
                                Layer 1 · Server-Computed
                            </span>
                            <h3 className="text-sm font-semibold md:text-base">
                                Deterministic Data, Analytics &amp; Forecasting
                                Engine
                            </h3>
                        </div>
                        <span className="text-xs text-muted-foreground">
                            Zero AI provider calls · Exact BigDecimal arithmetic
                        </span>
                    </div>

                    <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        {DETERMINISTIC_STAGES.map((stage, index) => {
                            const Icon = stage.icon;
                            return (
                                <li
                                    key={stage.step}
                                    className="relative flex flex-col gap-2.5 rounded-lg border bg-background/80 p-4"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="pixel-icon-tile">
                                            <Icon
                                                aria-hidden="true"
                                                className="size-4"
                                            />
                                        </span>
                                        <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                                            Step {stage.step}
                                        </span>
                                    </div>
                                    <h4 className="text-sm font-semibold">
                                        {stage.title}
                                    </h4>
                                    <p className="text-xs leading-relaxed text-muted-foreground">
                                        {stage.detail}
                                    </p>
                                    {index <
                                        DETERMINISTIC_STAGES.length - 1 && (
                                        <ArrowRight
                                            aria-hidden="true"
                                            className="absolute top-1/2 -right-3 hidden size-4 -translate-y-1/2 text-primary/60 lg:block"
                                        />
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                </div>

                {/* Layer 2: AI Workflow & Report Validation */}
                <div className="pixel-panel p-5 md:p-6">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                        <div className="flex items-center gap-2">
                            <span className="rounded border border-primary/35 bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">
                                Layer 2 · Evidence-Constrained
                            </span>
                            <h3 className="text-sm font-semibold md:text-base">
                                Multi-Agent Reasoning, Validation &amp;
                                Publication
                            </h3>
                        </div>
                        <span className="text-xs text-muted-foreground">
                            Mock (default), Google Gemini, or OpenAI · Budget
                            capped
                        </span>
                    </div>

                    <ol className="grid gap-4 md:grid-cols-3">
                        {STRATEGY_STAGES.map((stage, index) => {
                            const Icon = stage.icon;
                            return (
                                <li
                                    key={stage.step}
                                    className="relative flex flex-col gap-2.5 rounded-lg border bg-background/80 p-4"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="pixel-icon-tile">
                                            <Icon
                                                aria-hidden="true"
                                                className="size-4"
                                            />
                                        </span>
                                        <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                                            Step {stage.step}
                                        </span>
                                    </div>
                                    <h4 className="text-sm font-semibold">
                                        {stage.title}
                                    </h4>
                                    <p className="text-xs leading-relaxed text-muted-foreground">
                                        {stage.detail}
                                    </p>
                                    {index < STRATEGY_STAGES.length - 1 && (
                                        <ArrowRight
                                            aria-hidden="true"
                                            className="absolute top-1/2 -right-3 hidden size-4 -translate-y-1/2 text-primary/60 md:block"
                                        />
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                </div>

                {/* Explicit Pixel Office Separation Callout */}
                <div className="pixel-callout pixel-callout-info flex flex-col gap-3 sm:flex-row sm:items-start">
                    <span className="pixel-icon-tile shrink-0">
                        <Monitor aria-hidden="true" className="size-5" />
                    </span>
                    <div className="space-y-1 text-xs leading-relaxed text-muted-foreground md:text-sm">
                        <h3 className="text-sm font-semibold text-foreground">
                            How the Pixel Office connects to this pipeline
                        </h3>
                        <p>
                            AI Headquarters is a{' '}
                            <strong className="font-medium text-foreground">
                                real-time visualization layer
                            </strong>{' '}
                            driven by persisted backend workflow events (over
                            authenticated HTTP polling by default, or optional
                            Laravel Reverb WebSockets). It makes agent progress,
                            Conference Room reviews, and failures legible to
                            users — it{' '}
                            <strong className="font-medium text-foreground">
                                never
                            </strong>{' '}
                            performs financial calculations, forecasting math,
                            or strategic decisions inside the browser canvas.
                        </p>
                    </div>
                </div>
            </div>
        </section>
    );
}

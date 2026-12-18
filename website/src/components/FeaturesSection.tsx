import {
    Calculator,
    CalendarCheck2,
    ChevronDown,
    ChevronUp,
    Cpu,
    ExternalLink,
    FileSpreadsheet,
    FileText,
    Monitor,
    ShieldCheck,
    TrendingUp,
    UserCheck,
    Users,
} from 'lucide-react';
import { useState } from 'react';
import { VERIFIED_FEATURES } from '@/data/features';
import type { FeatureItem } from '@/data/features';
import { repoBlob } from '@/lib/assets';

const FEATURE_ICONS: Record<FeatureItem['icon'], typeof FileSpreadsheet> = {
    FileSpreadsheet,
    Calculator,
    CalendarCheck2,
    UserCheck,
    TrendingUp,
    Users,
    FileText,
    Monitor,
    Cpu,
    ShieldCheck,
};

export function FeaturesSection() {
    const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
    const [scopeExpanded, setScopeExpanded] = useState(false);

    const toggleCard = (id: string) => {
        setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    return (
        <section
            id="features"
            aria-labelledby="features-heading"
            className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:px-10 md:py-14"
        >
            <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div className="max-w-2xl">
                    <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                        Verified Capabilities · V1.6.2
                    </p>
                    <h2
                        id="features-heading"
                        className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl md:text-3xl"
                    >
                        Built for deterministic accuracy first
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                        Every capability below is verified in the V1.6.2
                        codebase. Expand any card for technical details and
                        specifications.
                    </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground">
                    <span
                        aria-hidden="true"
                        className="size-1.5 rounded-full bg-amber-600 dark:bg-amber-400"
                    />
                    Optional / Experimental items labeled
                </span>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {VERIFIED_FEATURES.map((feature) => {
                    const Icon = FEATURE_ICONS[feature.icon];
                    const isOptional =
                        feature.status === 'Optional / Experimental';
                    const expanded = Boolean(expandedIds[feature.id]);
                    const panelId = `feature-details-${feature.id}`;

                    return (
                        <article
                            key={feature.id}
                            className="pixel-panel flex min-w-0 flex-col gap-3 p-4 transition-colors hover:border-primary/45"
                        >
                            <div className="flex items-start justify-between gap-2.5">
                                <div className="flex min-w-0 items-center gap-2.5">
                                    <span className="pixel-icon-tile">
                                        <Icon
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                    </span>
                                    <h3 className="text-sm leading-snug font-semibold">
                                        {feature.title}
                                    </h3>
                                </div>
                                {isOptional && (
                                    <span className="shrink-0 rounded border border-amber-600/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-200">
                                        Optional
                                    </span>
                                )}
                            </div>

                            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                                {feature.summary}
                            </p>

                            <div className="mt-auto flex items-center justify-between gap-2 border-t pt-2.5 text-xs">
                                <button
                                    type="button"
                                    aria-expanded={expanded}
                                    aria-controls={panelId}
                                    onClick={() => toggleCard(feature.id)}
                                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-foreground transition-colors hover:text-primary"
                                >
                                    <span>
                                        {expanded
                                            ? 'Hide details'
                                            : 'Technical details'}
                                    </span>
                                    {expanded ? (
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
                                    href={repoBlob(feature.docPath)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                                >
                                    <span>Spec</span>
                                    <ExternalLink
                                        aria-hidden="true"
                                        className="size-3"
                                    />
                                </a>
                            </div>

                            {expanded && (
                                <div
                                    id={panelId}
                                    className="space-y-2 rounded-md border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground"
                                >
                                    <ul className="space-y-1.5">
                                        {feature.highlights.map((highlight) => (
                                            <li
                                                key={highlight}
                                                className="flex items-start gap-2"
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/70"
                                                />
                                                <span>{highlight}</span>
                                            </li>
                                        ))}
                                    </ul>
                                    <a
                                        href={repoBlob(feature.docPath)}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                                    >
                                        <span>Read {feature.docLabel}</span>
                                        <ExternalLink
                                            aria-hidden="true"
                                            className="size-3"
                                        />
                                    </a>
                                </div>
                            )}
                        </article>
                    );
                })}
            </div>

            <div className="pixel-callout pixel-callout-info mt-5 text-xs leading-relaxed text-muted-foreground">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <p>
                        <strong className="font-semibold text-foreground">
                            V1 Scope:
                        </strong>{' '}
                        Single-currency sales CSV/delimited datasets per
                        workspace with offline Mock Mode by default and opt-in
                        Gemini / OpenAI keys.
                    </p>
                    <button
                        type="button"
                        aria-expanded={scopeExpanded}
                        onClick={() => setScopeExpanded((v) => !v)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                    >
                        <span>
                            {scopeExpanded ? 'Hide limits' : 'View V1 limits'}
                        </span>
                        {scopeExpanded ? (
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
                </div>
                {scopeExpanded && (
                    <p className="mt-2 border-t pt-2">
                        Native Excel (`.xlsx`), operating expenses, inventory
                        stock ledgers, and hosted multi-tenant SaaS deployment
                        are planned for future versions and are not yet
                        implemented in V1.6.2. Live AI inference remains
                        disabled unless explicitly enabled by the workspace
                        administrator.
                    </p>
                )}
            </div>
        </section>
    );
}

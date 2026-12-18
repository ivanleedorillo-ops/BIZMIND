import {
    Calculator,
    CalendarCheck2,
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
    return (
        <section
            id="features"
            aria-labelledby="features-heading"
            className="mx-auto max-w-7xl px-5 py-12 md:px-10 md:py-16"
        >
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-2xl">
                    <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                        Verified Capabilities · V1.6.2
                    </p>
                    <h2
                        id="features-heading"
                        className="mt-1.5 text-2xl font-semibold tracking-tight md:text-3xl"
                    >
                        Deterministic truth paired with evidence-constrained AI
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
                        Every capability below is verified directly against the
                        current BIZMIND codebase. Optional or experimental
                        capabilities are labeled explicitly, and unbuilt V2
                        formats are kept strictly in the roadmap.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 rounded-full border bg-accent px-3 py-1 font-medium text-accent-foreground">
                        <span
                            aria-hidden="true"
                            className="size-1.5 rounded-full bg-primary"
                        />
                        Implemented in V1.6.2
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border bg-secondary px-3 py-1 font-medium text-secondary-foreground">
                        <span
                            aria-hidden="true"
                            className="size-1.5 rounded-full bg-amber-600 dark:bg-amber-400"
                        />
                        Optional / Experimental
                    </span>
                </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
                {VERIFIED_FEATURES.map((feature) => {
                    const Icon = FEATURE_ICONS[feature.icon];
                    const isOptional =
                        feature.status === 'Optional / Experimental';

                    return (
                        <article
                            key={feature.id}
                            className="pixel-panel flex flex-col gap-4 p-5 transition-colors hover:border-primary/45"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <span className="pixel-icon-tile">
                                        <Icon
                                            aria-hidden="true"
                                            className="size-5"
                                        />
                                    </span>
                                    <h3 className="text-base leading-snug font-semibold">
                                        {feature.title}
                                    </h3>
                                </div>
                                <span
                                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                                        isOptional
                                            ? 'border-amber-600/35 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                                            : 'border-primary/30 bg-accent text-accent-foreground'
                                    }`}
                                >
                                    {feature.status}
                                </span>
                            </div>

                            <p className="text-sm leading-relaxed text-muted-foreground">
                                {feature.summary}
                            </p>

                            <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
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

                            <div className="mt-auto border-t pt-3">
                                <a
                                    href={repoBlob(feature.docPath)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
                                >
                                    <span>Read {feature.docLabel}</span>
                                    <ExternalLink
                                        aria-hidden="true"
                                        className="size-3"
                                    />
                                </a>
                            </div>
                        </article>
                    );
                })}
            </div>

            <div className="pixel-callout pixel-callout-info mt-6 text-xs leading-relaxed text-muted-foreground md:text-sm">
                <strong className="font-semibold text-foreground">
                    Current V1 Scope Transparency:
                </strong>{' '}
                BIZMIND V1.6.2 operates on single-currency sales CSV/delimited
                datasets per business workspace in local or self-hosted
                environments. Built-in{' '}
                <strong className="font-medium text-foreground">
                    Mock Mode
                </strong>{' '}
                runs offline at zero API cost;{' '}
                <strong className="font-medium text-foreground">
                    Google Gemini
                </strong>{' '}
                and{' '}
                <strong className="font-medium text-foreground">OpenAI</strong>{' '}
                require your own API keys and remain disabled by default. Native
                Excel (`.xlsx`), operating expenses, inventory stock ledgers,
                and hosted multi-tenant SaaS deployment are not yet built.
            </div>
        </section>
    );
}

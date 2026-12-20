import {
    ArrowRight,
    CheckCircle2,
    ExternalLink,
    GitBranch,
    Map,
} from 'lucide-react';
import type { RoleCode } from '@bizmind/features/headquarters/activity';
import { PixelWorkforceGroup } from '@/components/PixelWorkforce';
import { WORKFORCE_AGENTS } from '@/data/workforce';
import { REPO_URL } from '@/lib/assets';

const GUARANTEES = [
    'Exact BigDecimal ledger math',
    'Causal rolling-origin forecasts',
    '21-check validated reports',
    'Self-hosted & tenant-isolated',
] as const;

export function HeroSection({
    selectedRole,
    onSelectRole,
}: {
    selectedRole: RoleCode | null;
    onSelectRole: (role: RoleCode) => void;
}) {
    const activeAgent = selectedRole
        ? WORKFORCE_AGENTS.find((agent) => agent.role === selectedRole)
        : null;

    return (
        <section id="overview" className="border-b bg-card/55">
            <div className="mx-auto grid max-w-7xl items-center gap-7 px-4 py-8 sm:px-6 md:px-10 md:py-12 lg:grid-cols-[0.92fr_1.08fr] lg:gap-12 lg:py-14">
                <div className="min-w-0 space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 rounded-full border bg-secondary/80 px-2.5 py-1 font-semibold tracking-wider text-primary uppercase">
                            <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full bg-primary"
                            />
                            Imagine, Plan, Build.
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 font-medium text-muted-foreground tabular-nums">
                            <GitBranch
                                aria-hidden="true"
                                className="size-3.5 text-primary"
                            />
                            V1.6.4 · Apache-2.0
                        </span>
                    </div>

                    <h1 className="max-w-[18ch] text-[clamp(1.75rem,4vw,3.15rem)] leading-[1.08] font-semibold tracking-[-0.03em] text-foreground">
                        BIZMIND — Turn Business Data Into Actionable
                        Intelligence
                    </h1>

                    <p className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
                        Open-source business intelligence combining
                        deterministic sales analytics, statistical forecasting,
                        and evidence-backed AI workflows inside a living
                        pixel-art AI Headquarters.
                    </p>

                    <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                        <a
                            href={REPO_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="pixel-btn-primary h-10 px-4 text-sm"
                        >
                            <span>View on GitHub</span>
                            <ExternalLink
                                aria-hidden="true"
                                className="size-4"
                            />
                        </a>
                        <a
                            href="#roadmap"
                            className="pixel-btn-outline h-10 px-4 text-sm"
                        >
                            <Map aria-hidden="true" className="size-4" />
                            <span>Public Roadmap</span>
                        </a>
                        <a
                            href="#contributing"
                            className="inline-flex h-10 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-primary transition-colors hover:bg-accent"
                        >
                            <span>Quick Start</span>
                            <ArrowRight aria-hidden="true" className="size-4" />
                        </a>
                    </div>

                    <ul className="grid grid-cols-1 gap-x-4 gap-y-1.5 pt-1 text-xs text-muted-foreground sm:grid-cols-2">
                        {GUARANTEES.map((item) => (
                            <li
                                key={item}
                                className="flex items-center gap-1.5"
                            >
                                <CheckCircle2
                                    aria-hidden="true"
                                    className="size-3.5 shrink-0 text-primary"
                                />
                                <span>{item}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <figure className="min-w-0 space-y-2">
                    <PixelWorkforceGroup
                        animated
                        showNameplates
                        selectedRole={selectedRole}
                        onSelectRole={onSelectRole}
                        className="shadow-sm"
                    />
                    <figcaption className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-muted-foreground">
                        {activeAgent ? (
                            <span className="text-foreground">
                                <strong className="font-semibold">
                                    {activeAgent.name} ({activeAgent.role})
                                </strong>{' '}
                                — {activeAgent.title}.{' '}
                                <a
                                    href="#workforce"
                                    className="font-medium text-primary underline underline-offset-4"
                                >
                                    Inspect role
                                </a>
                            </span>
                        ) : (
                            <span>
                                Tap a specialist above to explore their role in
                                AI Headquarters.
                            </span>
                        )}
                        <span className="hidden sm:inline">
                            Authentic in-game pixel sprites
                        </span>
                    </figcaption>
                </figure>
            </div>
        </section>
    );
}

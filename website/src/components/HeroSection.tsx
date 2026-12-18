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
    'Exact BigDecimal ledger arithmetic',
    'Causal rolling-origin forecasting',
    '17-check validated strategic reports',
    'Tenant-isolated self-hosted workspaces',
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
            <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-10 md:px-10 lg:grid-cols-[0.92fr_1.08fr] lg:gap-12 lg:py-16">
                <div className="space-y-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 rounded-full border bg-secondary/80 px-3 py-1 font-semibold tracking-wider text-primary uppercase">
                            <span
                                aria-hidden="true"
                                className="size-1.5 rounded-full bg-primary"
                            />
                            Imagine, Plan, Build.
                        </span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 font-medium text-muted-foreground tabular-nums">
                            <GitBranch
                                aria-hidden="true"
                                className="size-3.5 text-primary"
                            />
                            V1.6.2 · Apache-2.0 · Active Development
                        </span>
                    </div>

                    <h1 className="max-w-[18ch] text-[clamp(2rem,3.9vw,3.25rem)] leading-[1.07] font-semibold tracking-[-0.03em] text-foreground">
                        BIZMIND — Turn Business Data Into Actionable
                        Intelligence
                    </h1>

                    <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
                        BIZMIND is an independent, open-source business
                        intelligence and strategic decision-support system built
                        with Laravel, React, TypeScript, and Phaser. It helps
                        individuals, small businesses, and growing organizations
                        organize sales CSV records, verify financial performance
                        deterministically, explore statistical forecasts, and
                        generate evidence-backed strategic plans alongside a
                        living pixel-art AI workforce.
                    </p>

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                        <a
                            href={REPO_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="pixel-btn-primary h-10 px-4 text-sm"
                        >
                            <span>View Repository on GitHub</span>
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
                            <span>Explore Public Roadmap</span>
                        </a>
                        <a
                            href="#contributing"
                            className="inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-sm font-medium text-primary transition-colors hover:bg-accent"
                        >
                            <span>Quick Start &amp; Contribute</span>
                            <ArrowRight aria-hidden="true" className="size-4" />
                        </a>
                    </div>

                    <ul className="grid gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground sm:grid-cols-2">
                        {GUARANTEES.map((item) => (
                            <li key={item} className="flex items-center gap-2">
                                <CheckCircle2
                                    aria-hidden="true"
                                    className="size-3.5 shrink-0 text-primary"
                                />
                                <span>{item}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <figure className="space-y-2.5">
                    <PixelWorkforceGroup
                        animated
                        showNameplates
                        selectedRole={selectedRole}
                        onSelectRole={onSelectRole}
                        className="shadow-sm"
                    />
                    <figcaption className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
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
                                    View role details
                                </a>
                            </span>
                        ) : (
                            <span>
                                Select any specialist below the scene to inspect
                                their role in BIZMIND Headquarters.
                            </span>
                        )}
                        <span className="hidden sm:inline">
                            Rendered directly from BIZMIND&apos;s in-game pixel
                            sprites
                        </span>
                    </figcaption>
                </figure>
            </div>
        </section>
    );
}

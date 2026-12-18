import {
    ArrowRight,
    BarChart3,
    Compass,
    Database,
    ExternalLink,
    Megaphone,
    ShieldCheck,
} from 'lucide-react';
import type { RoleCode } from '@bizmind/features/headquarters/activity';
import { PixelAgentPortrait } from '@/components/PixelWorkforce';
import { COLLABORATION_STAGES, WORKFORCE_AGENTS } from '@/data/workforce';
import { repoBlob } from '@/lib/assets';

const ROLE_ICONS: Record<RoleCode, typeof Database> = {
    A01: Database,
    A02: BarChart3,
    A03: Megaphone,
    A04: ShieldCheck,
    A05: Compass,
};

export function WorkforceSection({
    selectedRole,
    onSelectRole,
}: {
    selectedRole: RoleCode | null;
    onSelectRole: (role: RoleCode) => void;
}) {
    const activeRole = selectedRole ?? 'A01';
    const activeAgent =
        WORKFORCE_AGENTS.find((agent) => agent.role === activeRole) ??
        WORKFORCE_AGENTS[0];

    return (
        <section
            id="workforce"
            aria-labelledby="workforce-heading"
            className="border-y bg-card/45"
        >
            <div className="mx-auto max-w-7xl px-5 py-12 md:px-10 md:py-16">
                <div className="pixel-panel space-y-6 p-5 md:p-7">
                    <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
                        <div className="max-w-2xl">
                            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                                Five-Agent AI Workforce
                            </p>
                            <h2
                                id="workforce-heading"
                                className="mt-1.5 text-2xl font-semibold tracking-tight md:text-3xl"
                            >
                                Five specialized roles collaborating over
                                verified evidence
                            </h2>
                            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                                Each specialist has a strict input contract,
                                persisted output, and authentic pixel-art desk
                                inside AI Headquarters. Select any specialist to
                                inspect their exact verified responsibilities.
                            </p>
                        </div>
                        <a
                            href={repoBlob('docs/AGENT_SPECIFICATIONS.md')}
                            target="_blank"
                            rel="noreferrer"
                            className="pixel-btn-outline h-8 px-3 text-xs"
                        >
                            <span>Agent Specifications</span>
                            <ExternalLink
                                aria-hidden="true"
                                className="size-3.5"
                            />
                        </a>
                    </div>

                    {/* 5 Authentic Pixel Agent Cards */}
                    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                        {WORKFORCE_AGENTS.map((agent) => {
                            const RoleIcon = ROLE_ICONS[agent.role];
                            const isSelected = activeAgent.role === agent.role;

                            return (
                                <li key={agent.role}>
                                    <button
                                        type="button"
                                        aria-pressed={isSelected}
                                        onClick={() => onSelectRole(agent.role)}
                                        className={`group flex h-full w-full cursor-pointer flex-col overflow-hidden rounded-lg border bg-card text-left transition-all hover:border-primary/50 ${
                                            isSelected
                                                ? 'border-primary ring-2 ring-primary/25'
                                                : ''
                                        }`}
                                    >
                                        <div className="relative aspect-square w-full overflow-hidden border-b bg-secondary/70">
                                            <PixelAgentPortrait
                                                role={agent.role}
                                                variant="portrait"
                                                scale={6}
                                                animated
                                                alt={`${agent.name} (${agent.role}) — ${agent.department}`}
                                                className="h-full w-full"
                                            />
                                            <span
                                                aria-hidden="true"
                                                className="absolute bottom-2.5 left-2.5 inline-flex size-6 items-center justify-center rounded-md border border-white/25 text-white shadow-xs"
                                                style={{
                                                    backgroundColor:
                                                        agent.blazer,
                                                }}
                                            >
                                                <RoleIcon className="size-3.5" />
                                            </span>
                                            <span className="absolute top-2.5 right-2.5 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold text-foreground tabular-nums">
                                                {agent.role}
                                            </span>
                                        </div>

                                        <div className="flex flex-1 flex-col p-4">
                                            <div className="flex items-center justify-between gap-2">
                                                <h3 className="text-sm font-semibold">
                                                    {agent.name}
                                                </h3>
                                                <span
                                                    aria-hidden="true"
                                                    className="size-2 rounded-full"
                                                    style={{
                                                        backgroundColor:
                                                            agent.accent,
                                                    }}
                                                />
                                            </div>
                                            <p className="mt-0.5 text-xs font-medium text-primary">
                                                {agent.department}
                                            </p>
                                            <p className="mt-1 text-[11px] font-medium text-muted-foreground">
                                                {agent.title}
                                            </p>
                                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                                                {agent.summary}
                                            </p>
                                        </div>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>

                    {/* Selected Specialist Inspector Detail Panel */}
                    <div
                        aria-live="polite"
                        className="grid gap-5 rounded-lg border bg-background/85 p-5 lg:grid-cols-[1.2fr_0.8fr]"
                    >
                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                                <span
                                    className="inline-block size-2.5 rounded-full"
                                    style={{
                                        backgroundColor: activeAgent.accent,
                                    }}
                                />
                                <h3 className="text-base font-semibold">
                                    {activeAgent.name} ({activeAgent.role}) —{' '}
                                    {activeAgent.title}
                                </h3>
                                <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                                    {activeAgent.stageLabel}
                                </span>
                                <span className="rounded border border-primary/30 bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">
                                    {activeAgent.executionMode}
                                </span>
                            </div>

                            <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground md:text-sm">
                                {activeAgent.responsibilities.map((item) => (
                                    <li
                                        key={item}
                                        className="flex items-start gap-2"
                                    >
                                        <span
                                            aria-hidden="true"
                                            className="mt-2 size-1.5 shrink-0 rounded-full bg-primary"
                                        />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <div className="flex flex-col justify-between gap-3 rounded-md border bg-card p-4 text-xs">
                            <div>
                                <p className="font-semibold tracking-wider text-primary uppercase">
                                    Persisted Output Contract
                                </p>
                                <p className="mt-1.5 leading-relaxed text-muted-foreground">
                                    {activeAgent.persistedOutput}
                                </p>
                            </div>
                            <p className="border-t pt-2.5 text-[11px] text-muted-foreground">
                                Orchestrated by{' '}
                                <code className="rounded bg-secondary px-1 py-0.5 text-foreground">
                                    Workflows.php
                                </code>{' '}
                                over Laravel&apos;s database queue; AI
                                Headquarters animates these persisted states.
                            </p>
                        </div>
                    </div>

                    {/* Verified 4-Stage Execution Order */}
                    <div className="space-y-3 border-t pt-5">
                        <h3 className="text-xs font-semibold tracking-wider text-primary uppercase">
                            Verified Orchestration Sequence
                        </h3>
                        <ol className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                            {COLLABORATION_STAGES.map((stage, index) => (
                                <li
                                    key={stage.step}
                                    className="relative rounded-lg border bg-card p-3.5"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-semibold text-primary tabular-nums">
                                            Stage {stage.step}
                                        </span>
                                        <span className="text-[11px] font-medium text-muted-foreground">
                                            {stage.actors.join(' + ')}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-sm font-semibold">
                                        {stage.title}
                                    </p>
                                    <p className="mt-0.5 text-[11px] font-medium text-primary">
                                        {stage.label}
                                    </p>
                                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                                        {stage.detail}
                                    </p>
                                    {index <
                                        COLLABORATION_STAGES.length - 1 && (
                                        <ArrowRight
                                            aria-hidden="true"
                                            className="absolute top-1/2 -right-2.5 hidden size-4 -translate-y-1/2 text-primary/60 lg:block"
                                        />
                                    )}
                                </li>
                            ))}
                        </ol>
                    </div>
                </div>
            </div>
        </section>
    );
}

import {
    BarChart3,
    ChevronDown,
    ChevronUp,
    Compass,
    Database,
    ExternalLink,
    Megaphone,
    ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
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
    const [showRoleDetails, setShowRoleDetails] = useState(false);
    const activeRole = selectedRole ?? 'A01';
    const activeAgent =
        WORKFORCE_AGENTS.find((agent) => agent.role === activeRole) ??
        WORKFORCE_AGENTS[0];
    const ActiveIcon = ROLE_ICONS[activeAgent.role];

    return (
        <section
            id="workforce"
            aria-labelledby="workforce-heading"
            className="border-y bg-card/45"
        >
            <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:px-10 md:py-14">
                <div className="pixel-panel space-y-5 p-4 sm:p-5 md:p-6">
                    <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
                        <div className="max-w-2xl">
                            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                                Five-Agent AI Workforce
                            </p>
                            <h2
                                id="workforce-heading"
                                className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl md:text-3xl"
                            >
                                Five specialists collaborating over verified
                                evidence
                            </h2>
                            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                                Select any specialist to inspect their role,
                                execution mode, and output contract.
                            </p>
                        </div>
                        <a
                            href={repoBlob('docs/AGENT_SPECIFICATIONS.md')}
                            target="_blank"
                            rel="noreferrer"
                            className="pixel-btn-outline h-9 px-3 text-xs"
                        >
                            <span>Agent Specs</span>
                            <ExternalLink
                                aria-hidden="true"
                                className="size-3.5"
                            />
                        </a>
                    </div>

                    {/* Compact Mobile/Tablet 5-Agent Selector Strip (No giant stacked cards!) */}
                    <div
                        role="group"
                        aria-label="Select an AI workforce specialist"
                        className="grid grid-cols-5 gap-1.5 lg:hidden"
                    >
                        {WORKFORCE_AGENTS.map((agent) => {
                            const isSelected = activeAgent.role === agent.role;
                            return (
                                <button
                                    key={agent.role}
                                    type="button"
                                    aria-pressed={isSelected}
                                    onClick={() => onSelectRole(agent.role)}
                                    className={`flex min-w-0 cursor-pointer flex-col items-center gap-1 rounded-lg border p-1.5 text-center transition-colors ${
                                        isSelected
                                            ? 'border-primary bg-accent ring-1 ring-primary/30'
                                            : 'border-border bg-card hover:bg-secondary/60'
                                    }`}
                                >
                                    <div className="aspect-square w-full max-w-14 overflow-hidden rounded border bg-secondary/60">
                                        <PixelAgentPortrait
                                            role={agent.role}
                                            variant="portrait"
                                            scale={3}
                                            animated={false}
                                            alt={`${agent.name} (${agent.role}) — ${agent.department}`}
                                            className="h-full w-full"
                                        />
                                    </div>
                                    <span className="flex max-w-full items-center gap-1 text-[11px] font-semibold text-foreground">
                                        <span
                                            aria-hidden="true"
                                            className="size-1.5 shrink-0 rounded-full"
                                            style={{
                                                backgroundColor: agent.accent,
                                            }}
                                        />
                                        <span className="truncate">
                                            {agent.name}
                                        </span>
                                    </span>
                                    <span className="text-[10px] text-muted-foreground tabular-nums">
                                        {agent.role}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Desktop 5-Column Portrait Grid */}
                    <ul className="hidden gap-3.5 lg:grid lg:grid-cols-5">
                        {WORKFORCE_AGENTS.map((agent) => {
                            const RoleIcon = ROLE_ICONS[agent.role];
                            const isSelected = activeAgent.role === agent.role;

                            return (
                                <li key={agent.role} className="min-w-0">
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
                                                className="absolute bottom-2 left-2 inline-flex size-6 items-center justify-center rounded-md border border-white/25 text-white shadow-xs"
                                                style={{
                                                    backgroundColor:
                                                        agent.blazer,
                                                }}
                                            >
                                                <RoleIcon className="size-3.5" />
                                            </span>
                                            <span className="absolute top-2 right-2 rounded bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold text-foreground tabular-nums">
                                                {agent.role}
                                            </span>
                                        </div>

                                        <div className="flex flex-1 flex-col p-3.5">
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
                                            <p className="mt-1 text-[11px] text-muted-foreground">
                                                {agent.title}
                                            </p>
                                        </div>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>

                    {/* Active Specialist Detail Card (Mobile & Desktop Unified Inspector) */}
                    <div
                        aria-live="polite"
                        className="rounded-lg border bg-background/85 p-4"
                    >
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                            <div className="relative size-20 shrink-0 overflow-hidden rounded-lg border bg-secondary/70 lg:hidden">
                                <PixelAgentPortrait
                                    role={activeAgent.role}
                                    variant="portrait"
                                    scale={4}
                                    animated
                                    alt={`${activeAgent.name} (${activeAgent.role}) portrait`}
                                    className="h-full w-full"
                                />
                                <span
                                    aria-hidden="true"
                                    className="absolute right-1.5 bottom-1.5 inline-flex size-5 items-center justify-center rounded border border-white/25 text-white"
                                    style={{
                                        backgroundColor: activeAgent.blazer,
                                    }}
                                >
                                    <ActiveIcon className="size-3" />
                                </span>
                            </div>

                            <div className="min-w-0 flex-1 space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span
                                        aria-hidden="true"
                                        className="inline-block size-2.5 shrink-0 rounded-full"
                                        style={{
                                            backgroundColor: activeAgent.accent,
                                        }}
                                    />
                                    <h3 className="text-sm font-semibold sm:text-base">
                                        {activeAgent.name} ({activeAgent.role})
                                        — {activeAgent.title}
                                    </h3>
                                </div>

                                <div className="flex flex-wrap gap-1.5 text-[11px]">
                                    <span className="rounded bg-secondary px-2 py-0.5 font-medium text-secondary-foreground">
                                        {activeAgent.stageLabel}
                                    </span>
                                    <span className="rounded border border-primary/30 bg-accent px-2 py-0.5 font-medium text-accent-foreground">
                                        {activeAgent.executionMode}
                                    </span>
                                </div>

                                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                                    {activeAgent.summary}
                                </p>

                                <button
                                    type="button"
                                    aria-expanded={showRoleDetails}
                                    aria-controls="workforce-role-details"
                                    onClick={() =>
                                        setShowRoleDetails((open) => !open)
                                    }
                                    className="inline-flex cursor-pointer items-center gap-1 pt-0.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
                                >
                                    <span>
                                        {showRoleDetails
                                            ? 'Hide responsibilities & output contract'
                                            : 'View responsibilities & output contract'}
                                    </span>
                                    {showRoleDetails ? (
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

                                {showRoleDetails && (
                                    <div
                                        id="workforce-role-details"
                                        className="grid gap-3 border-t pt-3 text-xs lg:grid-cols-[1.2fr_0.8fr]"
                                    >
                                        <ul className="space-y-1.5 leading-relaxed text-muted-foreground">
                                            {activeAgent.responsibilities.map(
                                                (item) => (
                                                    <li
                                                        key={item}
                                                        className="flex items-start gap-2"
                                                    >
                                                        <span
                                                            aria-hidden="true"
                                                            className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary"
                                                        />
                                                        <span>{item}</span>
                                                    </li>
                                                ),
                                            )}
                                        </ul>
                                        <div className="rounded-md border bg-card p-3">
                                            <p className="font-semibold tracking-wider text-primary uppercase">
                                                Persisted Output
                                            </p>
                                            <p className="mt-1 leading-relaxed text-muted-foreground">
                                                {activeAgent.persistedOutput}
                                            </p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Compact 4-Stage Execution Order */}
                    <div className="space-y-2.5 border-t pt-4">
                        <h3 className="text-xs font-semibold tracking-wider text-primary uppercase">
                            Execution Sequence
                        </h3>
                        <ol className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                            {COLLABORATION_STAGES.map((stage) => (
                                <li
                                    key={stage.step}
                                    className="min-w-0 rounded-lg border bg-card p-3"
                                >
                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                        <span className="font-semibold text-primary tabular-nums">
                                            Stage {stage.step}
                                        </span>
                                        <span className="font-medium text-muted-foreground">
                                            {stage.actors.join(' + ')}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-sm font-semibold">
                                        {stage.title}
                                    </p>
                                    <p className="mt-0.5 text-[11px] font-medium text-muted-foreground">
                                        {stage.label}
                                    </p>
                                </li>
                            ))}
                        </ol>
                    </div>
                </div>
            </div>
        </section>
    );
}

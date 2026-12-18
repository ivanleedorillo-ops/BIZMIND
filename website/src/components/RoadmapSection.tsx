import {
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Clock,
    Compass,
    ExternalLink,
    Filter,
    Search,
    Sparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ROADMAP_MILESTONES, ROADMAP_TRACKS } from '@/data/roadmap';
import type {
    RoadmapMilestone,
    RoadmapStatus,
    RoadmapTrackId,
} from '@/data/roadmap';
import { REPO_URL, repoBlob } from '@/lib/assets';

const STATUS_FILTERS: readonly ('All' | RoadmapStatus)[] = [
    'All',
    'Completed',
    'In Progress',
    'Planned',
    'Exploring',
];

function statusBadgeStyle(status: RoadmapStatus): string {
    switch (status) {
        case 'Completed':
            return 'border-emerald-700/30 bg-emerald-600/12 text-emerald-900 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-200';
        case 'In Progress':
            return 'border-amber-700/35 bg-amber-500/15 text-amber-950 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200';
        case 'Planned':
            return 'border-sky-700/30 bg-sky-600/10 text-sky-950 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-200';
        case 'Exploring':
            return 'border-purple-700/30 bg-purple-600/10 text-purple-950 dark:border-purple-400/35 dark:bg-purple-500/15 dark:text-purple-200';
    }
}

function StatusIcon({ status }: { status: RoadmapStatus }) {
    switch (status) {
        case 'Completed':
            return <CheckCircle2 aria-hidden="true" className="size-3.5" />;
        case 'In Progress':
            return <Clock aria-hidden="true" className="size-3.5" />;
        case 'Planned':
            return <Compass aria-hidden="true" className="size-3.5" />;
        case 'Exploring':
            return <Sparkles aria-hidden="true" className="size-3.5" />;
    }
}

export function RoadmapSection() {
    const [activeTrack, setActiveTrack] = useState<'all' | RoadmapTrackId>(
        'all',
    );
    const [activeStatus, setActiveStatus] = useState<'All' | RoadmapStatus>(
        'All',
    );
    const [query, setQuery] = useState('');
    const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
        'v1x-advanced-intelligence': true,
        'v1x-live-quality-eval': true,
        'v1x-oss-release': true,
    });

    const normalizedQuery = query.trim().toLowerCase();

    const filteredMilestones = useMemo(() => {
        return ROADMAP_MILESTONES.filter((item) => {
            if (activeTrack !== 'all' && item.track !== activeTrack) {
                return false;
            }
            if (activeStatus !== 'All' && item.status !== activeStatus) {
                return false;
            }
            if (!normalizedQuery) {
                return true;
            }
            const haystack = [
                item.title,
                item.versionTag,
                item.summary,
                item.validationLevel,
                item.status,
                ...item.details,
            ]
                .join(' ')
                .toLowerCase();
            return haystack.includes(normalizedQuery);
        });
    }, [activeTrack, activeStatus, normalizedQuery]);

    const groupedTracks = useMemo(() => {
        const tracksToShow =
            activeTrack === 'all'
                ? ROADMAP_TRACKS
                : ROADMAP_TRACKS.filter((t) => t.id === activeTrack);

        return tracksToShow
            .map((track) => ({
                track,
                items: filteredMilestones.filter((m) => m.track === track.id),
            }))
            .filter((group) => group.items.length > 0);
    }, [activeTrack, filteredMilestones]);

    const statusCounts = useMemo(() => {
        const counts: Record<RoadmapStatus, number> = {
            Completed: 0,
            'In Progress': 0,
            Planned: 0,
            Exploring: 0,
        };
        for (const item of ROADMAP_MILESTONES) {
            counts[item.status] += 1;
        }
        return counts;
    }, []);

    const toggleExpand = (id: string) => {
        setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const setAllVisible = (expanded: boolean) => {
        setExpandedIds((prev) => {
            const next = { ...prev };
            for (const item of filteredMilestones) {
                next[item.id] = expanded;
            }
            return next;
        });
    };

    const resetFilters = () => {
        setActiveTrack('all');
        setActiveStatus('All');
        setQuery('');
    };

    return (
        <section
            id="roadmap"
            aria-labelledby="roadmap-heading"
            className="border-y bg-card/45"
        >
            <div className="mx-auto max-w-7xl px-5 py-12 md:px-10 md:py-16">
                <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                    <div className="max-w-3xl">
                        <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                            Public Development Roadmap
                        </p>
                        <h2
                            id="roadmap-heading"
                            className="mt-1.5 text-2xl font-semibold tracking-tight md:text-3xl"
                        >
                            Where BIZMIND is today — and where it is heading
                        </h2>
                        <p className="mt-2 text-sm leading-relaxed text-muted-foreground md:text-base">
                            Every milestone is derived from repository
                            documentation and explicitly distinguishes{' '}
                            <strong className="font-medium text-foreground">
                                implemented &amp; tested code
                            </strong>{' '}
                            from{' '}
                            <strong className="font-medium text-foreground">
                                pending live evaluations
                            </strong>
                            ,{' '}
                            <strong className="font-medium text-foreground">
                                publicly released milestones
                            </strong>
                            , and{' '}
                            <strong className="font-medium text-foreground">
                                proposed future directions
                            </strong>
                            . No speculative release dates or synthetic
                            completion percentages are shown.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <a
                            href={`${REPO_URL}/issues`}
                            target="_blank"
                            rel="noreferrer"
                            className="pixel-btn-outline h-9 px-3 text-xs"
                        >
                            <span>Track Tasks on GitHub Issues</span>
                            <ExternalLink
                                aria-hidden="true"
                                className="size-3.5"
                            />
                        </a>
                    </div>
                </div>

                {/* Interactive Filter & Search Controls */}
                <div className="pixel-panel mb-8 space-y-4 p-4 md:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div
                            role="tablist"
                            aria-label="Roadmap version tracks"
                            className="flex flex-wrap gap-1.5"
                        >
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeTrack === 'all'}
                                onClick={() => setActiveTrack('all')}
                                className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                                    activeTrack === 'all'
                                        ? 'border-primary bg-primary text-primary-foreground'
                                        : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'
                                }`}
                            >
                                All Tracks ({ROADMAP_MILESTONES.length})
                            </button>
                            {ROADMAP_TRACKS.map((track) => {
                                const count = ROADMAP_MILESTONES.filter(
                                    (m) => m.track === track.id,
                                ).length;
                                const active = activeTrack === track.id;
                                return (
                                    <button
                                        key={track.id}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        onClick={() => setActiveTrack(track.id)}
                                        className={`cursor-pointer rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                                            active
                                                ? 'border-primary bg-primary text-primary-foreground'
                                                : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'
                                        }`}
                                    >
                                        {track.shortLabel} ({count})
                                    </button>
                                );
                            })}
                        </div>

                        <div className="relative w-full sm:w-72">
                            <Search
                                aria-hidden="true"
                                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                            />
                            <input
                                type="search"
                                value={query}
                                onChange={(event) =>
                                    setQuery(event.target.value)
                                }
                                placeholder="Search milestones (e.g. forecast, CSV, V2)..."
                                aria-label="Search roadmap milestones"
                                className="h-9 w-full rounded-md border border-input bg-background pr-3 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-none"
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                                <Filter
                                    aria-hidden="true"
                                    className="size-3.5"
                                />
                                Status:
                            </span>
                            {STATUS_FILTERS.map((status) => {
                                const active = activeStatus === status;
                                const count =
                                    status === 'All'
                                        ? ROADMAP_MILESTONES.length
                                        : statusCounts[status];
                                return (
                                    <button
                                        key={status}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => setActiveStatus(status)}
                                        className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums transition-colors ${
                                            active
                                                ? 'border-primary bg-accent text-accent-foreground'
                                                : 'border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground'
                                        }`}
                                    >
                                        {status} ({count})
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex items-center gap-3 text-xs">
                            <span
                                aria-live="polite"
                                className="text-muted-foreground tabular-nums"
                            >
                                Showing {filteredMilestones.length} of{' '}
                                {ROADMAP_MILESTONES.length} milestones
                            </span>
                            <button
                                type="button"
                                onClick={() => setAllVisible(true)}
                                className="cursor-pointer font-medium text-primary underline-offset-4 hover:underline"
                            >
                                Expand all
                            </button>
                            <button
                                type="button"
                                onClick={() => setAllVisible(false)}
                                className="cursor-pointer font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                            >
                                Collapse all
                            </button>
                        </div>
                    </div>
                </div>

                {/* Grouped Timeline Cards */}
                {groupedTracks.length === 0 ? (
                    <div className="pixel-panel flex flex-col items-center gap-3 p-10 text-center">
                        <p className="text-sm font-medium text-foreground">
                            No roadmap milestones match your current filter.
                        </p>
                        <button
                            type="button"
                            onClick={resetFilters}
                            className="pixel-btn-outline h-8 cursor-pointer px-3 text-xs"
                        >
                            Reset roadmap filters
                        </button>
                    </div>
                ) : (
                    <div className="space-y-9">
                        {groupedTracks.map(({ track, items }) => (
                            <div key={track.id} className="space-y-4">
                                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-3">
                                    <div>
                                        <h3 className="text-lg font-semibold tracking-tight">
                                            {track.label}
                                        </h3>
                                        <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground md:text-sm">
                                            {track.description}
                                        </p>
                                    </div>
                                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                                        {items.length}{' '}
                                        {items.length === 1
                                            ? 'milestone'
                                            : 'milestones'}
                                    </span>
                                </div>

                                {track.caveat && (
                                    <div className="pixel-callout pixel-callout-warning text-xs leading-relaxed text-muted-foreground">
                                        <strong className="font-semibold text-foreground">
                                            Roadmap Notice:
                                        </strong>{' '}
                                        {track.caveat}
                                    </div>
                                )}

                                <ol className="relative space-y-3 border-l-2 border-border pl-4 md:pl-6">
                                    {items.map((item) => (
                                        <MilestoneCard
                                            key={item.id}
                                            item={item}
                                            expanded={Boolean(
                                                expandedIds[item.id],
                                            )}
                                            onToggle={() =>
                                                toggleExpand(item.id)
                                            }
                                        />
                                    ))}
                                </ol>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
}

function MilestoneCard({
    item,
    expanded,
    onToggle,
}: {
    item: RoadmapMilestone;
    expanded: boolean;
    onToggle: () => void;
}) {
    const panelId = `milestone-panel-${item.id}`;

    return (
        <li className="relative">
            <span
                aria-hidden="true"
                className="absolute top-5 -left-[1.375rem] size-2.5 rounded-full border-2 border-card bg-primary md:-left-[1.875rem]"
            />
            <article className="pixel-panel overflow-hidden">
                <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={onToggle}
                    className="flex w-full cursor-pointer items-start justify-between gap-4 p-4 text-left transition-colors hover:bg-secondary/45 md:p-5"
                >
                    <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-secondary px-2 py-0.5 text-[11px] font-semibold text-secondary-foreground tabular-nums">
                                {item.versionTag}
                            </span>
                            <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusBadgeStyle(item.status)}`}
                            >
                                <StatusIcon status={item.status} />
                                {item.status}
                            </span>
                            <span className="text-[11px] font-medium text-muted-foreground">
                                {item.validationLevel}
                            </span>
                        </div>
                        <h4 className="text-sm font-semibold text-foreground md:text-base">
                            {item.title}
                        </h4>
                        <p className="text-xs leading-relaxed text-muted-foreground md:text-sm">
                            {item.summary}
                        </p>
                    </div>
                    <span className="mt-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md border bg-background text-muted-foreground">
                        {expanded ? (
                            <ChevronUp aria-hidden="true" className="size-4" />
                        ) : (
                            <ChevronDown
                                aria-hidden="true"
                                className="size-4"
                            />
                        )}
                    </span>
                </button>

                {expanded && (
                    <div
                        id={panelId}
                        className="space-y-3 border-t bg-muted/35 px-4 py-3.5 text-xs md:px-5"
                    >
                        <ul className="space-y-1.5 leading-relaxed text-muted-foreground">
                            {item.details.map((detail) => (
                                <li
                                    key={detail}
                                    className="flex items-start gap-2"
                                >
                                    <span
                                        aria-hidden="true"
                                        className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary"
                                    />
                                    <span>{detail}</span>
                                </li>
                            ))}
                        </ul>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                            <span className="font-medium text-foreground">
                                Source documentation:
                            </span>
                            {item.evidenceLinks.map((link) => (
                                <a
                                    key={link.path}
                                    href={repoBlob(link.path)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                                >
                                    <span>{link.label}</span>
                                    <ExternalLink
                                        aria-hidden="true"
                                        className="size-3"
                                    />
                                </a>
                            ))}
                        </div>
                    </div>
                )}
            </article>
        </li>
    );
}

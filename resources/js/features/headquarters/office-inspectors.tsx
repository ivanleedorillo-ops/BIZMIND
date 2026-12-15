import { ArrowLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAppearance } from '@/hooks/use-appearance';
import { cn } from '@/lib/utils';
import type { RoleCode } from './activity';
import { characterPortrait } from './office-characters';
import type { NeedEdit, OfficeSuggestion } from './office';
import type { OfficeLifeSnapshot, OfficeLifeStatus } from './office-life';
import {
    activitySpots,
    fixtureKey,
    fixtureNames,
    fixtures,
    objectAt,
    rooms,
    sharedSpots,
    stations,
} from './office-map';
import type { Room } from './office-map';
import { activities, needs, personalities } from './office-personalities';
import type { ActivityName, Need } from './office-personalities';

const fixtureInteractions = new Map<string, Set<ActivityName>>();
for (const [activity, points] of Object.entries({
    ...activitySpots,
    ...Object.fromEntries(
        Object.entries(sharedSpots).map(([name, pairs]) => [
            name,
            pairs.flat(),
        ]),
    ),
})) {
    if (activity === 'clock') continue;
    for (const { face } of points) {
        const fixture = objectAt(face);
        if (!fixture) continue;
        const key = fixtureKey(fixture);
        const uses = fixtureInteractions.get(key) ?? new Set<ActivityName>();
        uses.add(activity as ActivityName);
        fixtureInteractions.set(key, uses);
    }
}

export function ObjectInspector({
    selection,
    life,
    back,
}: {
    selection: string;
    life: OfficeLifeSnapshot;
    back: (room: Room) => void;
}) {
    const fixture = fixtures.find((item) => fixtureKey(item) === selection);
    if (!fixture) return null;
    const uses = Array.from(fixtureInteractions.get(selection) ?? []);
    const users = Object.entries(life).filter(
        ([, actor]) => actor.object === selection,
    );
    return (
        <div className="space-y-3">
            <button
                type="button"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                onClick={() => back(fixture.room)}
            >
                <ArrowLeft aria-hidden="true" className="size-3.5" />
                {rooms[fixture.room].title}
            </button>
            <h2 className="text-base font-semibold">
                {fixtureNames[fixture.kind]}
            </h2>
            {uses.length > 0 && (
                <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">
                        Supported activities
                    </p>
                    <ul className="flex flex-wrap gap-1.5 text-xs">
                        {uses.map((name) => (
                            <li
                                key={name}
                                className="rounded-sm border bg-muted/50 px-2 py-0.5"
                            >
                                {activities[name].label}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {users.length > 0 && (
                <div className="space-y-1 border-t pt-2.5">
                    {users.map(([role, actor]) => (
                        <p key={role} className="text-xs">
                            <span className="font-medium">
                                {personalities[role as RoleCode].name}
                            </span>{' '}
                            ·{' '}
                            <span className="text-muted-foreground">
                                {actor.phase === 'travel'
                                    ? 'On the way'
                                    : 'In use'}
                            </span>
                        </p>
                    ))}
                </div>
            )}
        </div>
    );
}

export function AgentPortrait({
    role,
    className,
}: {
    role: RoleCode;
    className?: string;
}) {
    const { resolvedAppearance } = useAppearance();
    const background = resolvedAppearance === 'dark' ? 'night' : 'daylight';
    const [portrait, setPortrait] = useState('');
    useEffect(
        () => setPortrait(characterPortrait(role, { scale: 2, background })),
        [role, background],
    );
    return portrait ? (
        <img
            src={portrait}
            alt=""
            className={cn(
                'size-11 shrink-0 rounded-sm border bg-muted [image-rendering:pixelated]',
                className,
            )}
        />
    ) : (
        <span
            aria-hidden="true"
            className={cn(
                'inline-block size-11 shrink-0 rounded-sm border bg-muted',
                className,
            )}
        />
    );
}

export function RoomInspector({
    room,
    life,
    inspect,
}: {
    room: Room;
    life: OfficeLifeSnapshot;
    inspect: (selection: ReturnType<typeof fixtureKey>) => void;
}) {
    const occupants = stations.flatMap(({ role }) => {
        const actor = life[role];
        return actor &&
            (actor.location === room ||
                (actor.phase === 'travel' && actor.destination === room))
            ? [{ role, actor }]
            : [];
    });
    const roomFixtures = fixtures.filter((fixture) => fixture.room === room);

    return (
        <div className="space-y-3">
            <div>
                <h2 className="text-base font-semibold">{rooms[room].title}</h2>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {rooms[room].detail}
                </p>
            </div>
            {occupants.length > 0 && (
                <div className="space-y-1 border-y py-2">
                    <h3 className="text-[11px] font-medium text-muted-foreground uppercase">
                        In this room
                    </h3>
                    <ul
                        className="divide-y text-xs"
                        aria-label="Room occupants"
                    >
                        {occupants.map(({ role, actor }) => (
                            <li key={role} className="py-1.5">
                                <span className="font-medium">
                                    {personalities[role].name}
                                </span>
                                <span className="text-muted-foreground">
                                    {' · '}
                                    {actor.phase === 'travel'
                                        ? 'On the way'
                                        : actor.activity
                                          ? activities[actor.activity].label
                                          : actor.phase === 'business'
                                            ? 'On assignment'
                                            : 'In this room'}
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {roomFixtures.length > 0 && (
                <div className="space-y-1.5">
                    <h3 className="text-[11px] font-medium text-muted-foreground uppercase">
                        Furnishings & fixtures
                    </h3>
                    <ul
                        className="flex flex-wrap gap-1"
                        aria-label="Room objects"
                    >
                        {roomFixtures.map((fixture) => {
                            const key = fixtureKey(fixture);
                            return (
                                <li key={key}>
                                    <button
                                        type="button"
                                        className="rounded-sm border bg-muted/35 px-2 py-1 text-xs transition-colors hover:border-primary/50 hover:bg-accent"
                                        onClick={() => inspect(key)}
                                    >
                                        {fixtureNames[fixture.kind]}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
        </div>
    );
}

export function PersonalityInspector({
    role,
    life,
    simulated,
    editNeed,
    suggest,
}: {
    role: RoleCode;
    life?: OfficeLifeStatus;
    simulated: boolean;
    editNeed: (edit: NeedEdit) => void;
    suggest: (suggestion: OfficeSuggestion) => void;
}) {
    const person = personalities[role];
    const social = person.friends
        .map((friend) => personalities[friend].name)
        .join(', ');
    return (
        <section
            aria-label="Simulated office life"
            className="space-y-2 rounded-md border bg-muted/20 p-2.5 text-xs"
        >
            <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">Office life · simulated</h3>
                <span className="text-[11px] text-muted-foreground">
                    {person.name}
                </span>
            </div>
            {simulated && life?.activity && (
                <p
                    data-office-life-summary
                    className="rounded-sm border bg-card px-2 py-1 font-medium"
                >
                    {life.phase === 'travel' ? 'On the way · ' : ''}
                    {activities[life.activity].label}
                </p>
            )}
            {simulated && life?.speech && (
                <p className="border-l-2 border-emerald-600 pl-2 text-muted-foreground italic">
                    “{life.speech}”
                </p>
            )}
            {simulated && Boolean(life?.companions.length) && (
                <p className="text-muted-foreground">
                    With{' '}
                    {life?.companions
                        .map((code) => personalities[code].name)
                        .join(', ')}
                </p>
            )}
            {simulated && life && (
                <details className="border-t pt-2">
                    <summary className="cursor-pointer font-medium">
                        Suggest an activity
                    </summary>
                    {life.suggestion && (
                        <p
                            className="mt-1.5 text-muted-foreground"
                            role="status"
                        >
                            Suggested activity ·{' '}
                            {activities[life.suggestion].label}
                        </p>
                    )}
                    <div className="mt-1.5 flex flex-wrap gap-1">
                        {(
                            [
                                ['coffee', 'Coffee break'],
                                ['play', 'Arcade'],
                                ['read', 'Reading'],
                                ['chat', 'Conversation'],
                                ['exchange', 'Share an office item'],
                                ['decorate', 'Visit workstation'],
                            ] as const
                        ).map(([activity, label]) => {
                            const active = life.suggestion === activity;
                            return (
                                <button
                                    type="button"
                                    key={activity}
                                    aria-pressed={active}
                                    className={
                                        'rounded-sm border px-2 py-1 text-[11px] transition-colors ' +
                                        (active
                                            ? 'border-primary bg-accent font-medium text-accent-foreground'
                                            : 'bg-card hover:bg-muted')
                                    }
                                    onClick={() => suggest({ role, activity })}
                                >
                                    {label}
                                </button>
                            );
                        })}
                    </div>
                </details>
            )}
            <details className="border-t pt-2">
                <summary className="cursor-pointer font-medium">
                    Personality & social profile
                </summary>
                <dl className="mt-2 space-y-1.5">
                    <div>
                        <dt className="font-medium">Traits</dt>
                        <dd className="text-muted-foreground">
                            {person.traits}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-medium">Hobbies</dt>
                        <dd className="text-muted-foreground">
                            {person.hobbies}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-medium">Social style</dt>
                        <dd className="text-muted-foreground">
                            {person.socialStyle} · Often chats with {social}
                        </dd>
                    </div>
                    <div>
                        <dt className="font-medium">Dialogue style</dt>
                        <dd className="text-muted-foreground">
                            {person.dialogueStyle}
                        </dd>
                    </div>
                </dl>
            </details>
            {simulated && life?.history.length ? (
                <details className="border-t pt-2">
                    <summary className="cursor-pointer font-medium">
                        Recent simulated activities
                    </summary>
                    <ul className="mt-1.5 space-y-1 text-muted-foreground">
                        {life.history.map((name, index) => (
                            <li key={`${name}-${index}`}>
                                {activities[name].label}
                            </li>
                        ))}
                    </ul>
                </details>
            ) : null}
            {Boolean(life?.conversations.length) && (
                <details className="border-t pt-2">
                    <summary className="cursor-pointer font-medium">
                        Recent conversations
                    </summary>
                    <ul className="mt-1.5 space-y-1.5 text-muted-foreground">
                        {life?.conversations.map((entry) => (
                            <li key={entry.id}>
                                <span className="block font-medium text-foreground">
                                    {entry.title}
                                </span>
                                With{' '}
                                {entry.with
                                    .map((code) => personalities[code].name)
                                    .join(', ')}
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            {life && (
                <details className="border-t pt-2">
                    <summary className="cursor-pointer font-medium">
                        Adjust simulated needs
                    </summary>
                    <p className="mt-1.5 text-muted-foreground">
                        Higher hunger and stress values increase those needs.
                    </p>
                    <div className="mt-2 space-y-2">
                        {(Object.keys(needs) as Need[]).map((need) => {
                            const val = Math.round(life.needs[need]);
                            const urgent =
                                (need === 'hunger' || need === 'stress') &&
                                val >= 70;
                            return (
                                <label key={need} className="block">
                                    <span className="mb-0.5 flex justify-between gap-2">
                                        <span>{needs[need]}</span>
                                        <output
                                            className={
                                                'font-mono tabular-nums ' +
                                                (urgent
                                                    ? 'font-semibold text-amber-700 dark:text-amber-300'
                                                    : 'text-muted-foreground')
                                            }
                                        >
                                            {val}%
                                        </output>
                                    </span>
                                    <input
                                        aria-label={needs[need]}
                                        type="range"
                                        min={0}
                                        max={100}
                                        value={val}
                                        onChange={(event) =>
                                            editNeed({
                                                role,
                                                need,
                                                value: event.target
                                                    .valueAsNumber,
                                            })
                                        }
                                        className="w-full accent-emerald-700"
                                    />
                                </label>
                            );
                        })}
                    </div>
                </details>
            )}
        </section>
    );
}

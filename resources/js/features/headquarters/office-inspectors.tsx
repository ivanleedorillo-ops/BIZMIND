import { useEffect, useState } from 'react';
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
                className="text-sm underline"
                onClick={() => back(fixture.room)}
            >
                {rooms[fixture.room].title}
            </button>
            <h2 className="text-lg font-semibold">
                {fixtureNames[fixture.kind]}
            </h2>
            {uses.length > 0 && (
                <ul className="space-y-1 text-sm text-muted-foreground">
                    {uses.map((name) => (
                        <li key={name}>{activities[name].label}</li>
                    ))}
                </ul>
            )}
            {users.map(([role, actor]) => (
                <p key={role} className="text-sm">
                    {personalities[role as RoleCode].name} ·{' '}
                    {actor.phase === 'travel' ? 'On the way' : 'In use'}
                </p>
            ))}
        </div>
    );
}

export function AgentPortrait({ role }: { role: RoleCode }) {
    const [portrait, setPortrait] = useState('');
    useEffect(() => setPortrait(characterPortrait(role)), [role]);
    return portrait ? (
        <img
            src={portrait}
            alt=""
            className="size-12 shrink-0 rounded-md border bg-muted [image-rendering:pixelated]"
        />
    ) : null;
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

    return (
        <div className="space-y-3">
            <h2 className="text-lg font-semibold">{rooms[room].title}</h2>
            <p className="text-sm text-muted-foreground">
                {rooms[room].detail}
            </p>
            {occupants.length > 0 && (
                <ul
                    className="divide-y border-y text-sm"
                    aria-label="Room occupants"
                >
                    {occupants.map(({ role, actor }) => (
                        <li key={role} className="py-2">
                            <span className="font-medium">
                                {personalities[role].name}
                            </span>
                            {' · '}
                            {actor.phase === 'travel'
                                ? 'On the way'
                                : actor.activity
                                  ? activities[actor.activity].label
                                  : actor.phase === 'business'
                                    ? 'On assignment'
                                    : 'In this room'}
                        </li>
                    ))}
                </ul>
            )}
            <ul className="flex flex-wrap gap-1.5" aria-label="Room objects">
                {fixtures
                    .filter((fixture) => fixture.room === room)
                    .map((fixture) => {
                        const key = fixtureKey(fixture);
                        return (
                            <li key={key}>
                                <button
                                    type="button"
                                    className="rounded-md border px-2 py-1 text-xs hover:bg-muted"
                                    onClick={() => inspect(key)}
                                >
                                    {fixtureNames[fixture.kind]}
                                </button>
                            </li>
                        );
                    })}
            </ul>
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
            className="space-y-3 rounded-lg border bg-muted/25 p-3 text-sm"
        >
            <div>
                <h3 className="font-semibold">
                    {person.name} · Office personality
                </h3>
                <p className="text-muted-foreground">{person.traits}</p>
            </div>
            {simulated && life?.activity && (
                <p data-office-life-summary className="font-medium">
                    {life.phase === 'travel' ? 'On the way · ' : ''}
                    {activities[life.activity].label}
                </p>
            )}
            {simulated && life?.history.length ? (
                <details>
                    <summary className="cursor-pointer text-xs font-medium">
                        Recent simulated activities
                    </summary>
                    <ul className="mt-1 space-y-1 text-xs text-muted-foreground">
                        {life.history.map((name, index) => (
                            <li key={`${name}-${index}`}>
                                {activities[name].label}
                            </li>
                        ))}
                    </ul>
                </details>
            ) : null}
            {simulated && life?.speech && (
                <p className="border-l-2 border-emerald-600 pl-2 text-muted-foreground">
                    “{life.speech}”
                </p>
            )}
            {simulated && Boolean(life?.companions.length) && (
                <p className="text-xs text-muted-foreground">
                    With{' '}
                    {life?.companions
                        .map((code) => personalities[code].name)
                        .join(', ')}
                </p>
            )}
            {Boolean(life?.conversations.length) && (
                <details>
                    <summary className="cursor-pointer text-xs font-medium">
                        Recent conversations
                    </summary>
                    <ul className="mt-2 space-y-2 text-xs text-muted-foreground">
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
            {simulated && life && (
                <details>
                    <summary className="cursor-pointer text-xs font-medium">
                        Suggest an activity
                    </summary>
                    {life.suggestion && (
                        <p
                            className="mt-2 text-xs text-muted-foreground"
                            role="status"
                        >
                            Suggested activity ·{' '}
                            {activities[life.suggestion].label}
                        </p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1.5">
                        {(
                            [
                                ['coffee', 'Coffee break'],
                                ['play', 'Arcade'],
                                ['read', 'Reading'],
                                ['chat', 'Conversation'],
                                ['exchange', 'Share an office item'],
                                ['decorate', 'Visit workstation'],
                            ] as const
                        ).map(([activity, label]) => (
                            <button
                                type="button"
                                key={activity}
                                className="rounded-md border px-2 py-1 text-xs hover:bg-muted"
                                onClick={() => suggest({ role, activity })}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </details>
            )}
            <dl className="space-y-2 text-xs">
                <div>
                    <dt className="font-medium">Hobbies</dt>
                    <dd className="text-muted-foreground">{person.hobbies}</dd>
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
            {life && (
                <details className="border-t pt-2">
                    <summary className="cursor-pointer font-medium">
                        Adjust simulated needs
                    </summary>
                    <p className="mt-2 text-xs text-muted-foreground">
                        Higher hunger and stress values increase those needs.
                    </p>
                    <div className="mt-2 space-y-2">
                        {(Object.keys(needs) as Need[]).map((need) => (
                            <label key={need} className="block text-xs">
                                <span className="flex justify-between gap-2">
                                    <span>{needs[need]}</span>
                                    <output>
                                        {Math.round(life.needs[need])}
                                    </output>
                                </span>
                                <input
                                    aria-label={needs[need]}
                                    type="range"
                                    min={0}
                                    max={100}
                                    value={Math.round(life.needs[need])}
                                    onChange={(event) =>
                                        editNeed({
                                            role,
                                            need,
                                            value: event.target.valueAsNumber,
                                        })
                                    }
                                    className="w-full accent-emerald-700"
                                />
                            </label>
                        ))}
                    </div>
                </details>
            )}
        </section>
    );
}

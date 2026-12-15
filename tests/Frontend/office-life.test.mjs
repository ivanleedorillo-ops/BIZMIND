import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

// The browser's bundler resolves the office's extensionless TypeScript imports.
registerHooks({
    resolve(specifier, context, next) {
        const officeModule = context.parentURL?.includes(
            '/features/headquarters/',
        );
        if (
            officeModule &&
            specifier.startsWith('./') &&
            !specifier.endsWith('.ts')
        ) {
            return next(`${specifier}.ts`, context);
        }
        return next(specifier, context);
    },
});

const { OfficeLife } =
    await import('../../resources/js/features/headquarters/office-life.ts');
const { taskLabel, waitingDependency } =
    await import('../../resources/js/features/headquarters/activity.ts');
const { choosePose } =
    await import('../../resources/js/features/headquarters/office-animation.ts');
const { officeAction } =
    await import('../../resources/js/features/headquarters/office-actions.ts');
const { buildConversation, readingDuration, defaultDialogue } =
    await import('../../resources/js/features/headquarters/office-dialogue.ts');
const { placeBubbles } =
    await import('../../resources/js/features/headquarters/bubble-layout.ts');
const { workflowNotes } =
    await import('../../resources/js/features/headquarters/office-work-notes.ts');
const { buildStageBeats } =
    await import('../../resources/js/features/headquarters/workflow-stage.ts');
const { poses, propGrip } =
    await import('../../resources/js/features/headquarters/office-characters.ts');
const { validateOffice } =
    await import('../../resources/js/features/headquarters/office-validation.ts');
const { attachments } =
    await import('../../resources/js/features/headquarters/office-environment.ts');
const { activities } =
    await import('../../resources/js/features/headquarters/office-personalities.ts');
const { dataStudio } =
    await import('../../resources/js/features/headquarters/office-data-layout.ts');
const {
    activitySpots,
    blockedKeys,
    canStepBetween,
    sharedBreaks,
    sharedSpots,
    findPath,
    sameTile,
    stations,
    tileKey,
    connections,
    doorLeaf,
    entryTile,
    meetingSeats,
    gardenBed,
    conference,
    gardenBench,
    groundDepth,
    loungeSofa,
    loungeTelevision,
    operationsSofa,
    openings,
    walls,
    wallAlpha,
    wallBetween,
    placementProblems,
    placements,
    presentationBoard,
    presentationDepth,
    presentationScreen,
    seatAt,
    sofaDepth,
    sofaSeatTop,
} = await import('../../resources/js/features/headquarters/office-map.ts');

const idle = {
    agents: { A01: 'idle', A02: 'idle', A03: 'idle', A04: 'idle', A05: 'idle' },
    enabled: true,
    meeting: false,
    celebration: null,
};

function setup(seed = 613) {
    let state = seed;
    const office = new OfficeLife(() => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 0x100000000;
    });
    office.apply(idle, true);
    return office;
}

function elapse(office, seconds) {
    for (let tick = 0; tick < seconds * 10; tick++) office.step(100);
}

void test('work seats, meeting points, room furniture and social spots are reachable', () => {
    const goals = [
        ...stations.flatMap(({ seat, meeting }) => [seat, meeting]),
        ...Object.values(activitySpots).flatMap((spots) =>
            spots.map(({ tile }) => tile),
        ),
        ...Object.values({ ...sharedSpots, ...sharedBreaks })
            .flat(2)
            .map(({ tile }) => tile),
    ];
    for (const station of stations)
        for (const goal of goals) {
            if (!sameTile(station.seat, goal))
                assert(
                    findPath(station.seat, goal).length > 0,
                    `${station.role} to ${tileKey(goal)}`,
                );
        }
    const blocked = new Set([tileKey([2, 3])]);
    assert(
        findPath([2, 2], [2, 4], blocked).every(
            (tile) => !blocked.has(tileKey(tile)),
        ),
    );
});

void test('room boundaries can only be crossed at registered doors and open thresholds', () => {
    const doors = connections
        .filter(({ type }) => type === 'door')
        .flatMap(({ edges }) => edges);
    for (const [a, b] of doors) {
        assert(wallBetween(a, b)?.door);
        assert.deepEqual(findPath(a, b), [b]);
        assert.deepEqual(findPath(b, a), [a]);
    }
    for (const [a, b] of openings) {
        assert.equal(wallBetween(a, b), undefined);
        assert.deepEqual(findPath(a, b), [b]);
        assert.deepEqual(findPath(b, a), [a]);
    }
    for (const wall of walls.filter(({ door }) => !door)) {
        assert(
            !findPath(wall.a, wall.b).some(
                (tile, index, path) =>
                    wallBetween(path[index - 1] ?? wall.a, tile) === wall,
            ),
        );
        assert.equal(wallAlpha(wall, 'cutaway'), wall.rear ? 1 : 0);
        assert.equal(wallAlpha(wall, 'full'), 1);
    }
    const office = setup();
    const opened = new Set();
    for (let tick = 0; tick < 1200; tick++) {
        office.step(100);
        for (const frame of office.frames(true)) {
            if (!frame.next) continue;
            const wall = wallBetween(frame.tile, frame.next);
            if (!wall) continue;
            assert(wall.door);
            assert.equal(office.doorOpenness(wall.key), 1);
            opened.add(wall.key);
        }
    }
    assert(opened.size >= 6, 'idle routes exercised doors across the office');
    assert(
        walls.some(
            ({ key }) => opened.has(key) && office.doorOpenness(key) === 0,
        ),
    );
});

void test('opposing business agents clear a single doorway without releasing their desks', () => {
    const office = setup();
    const strategy = office.agents.find(
        ({ station }) => station.role === 'A04',
    );
    const executive = office.agents.find(
        ({ station }) => station.role === 'A05',
    );
    strategy.tile = [15, 5];
    executive.tile = [15, 4];
    office.apply({
        ...idle,
        enabled: false,
        agents: { ...idle.agents, A04: 'working', A05: 'working' },
    });
    const crossed = new Set();
    for (let tick = 0; tick < 180; tick++) {
        office.step(100);
        const occupied = new Set();
        for (const frame of office.frames(true)) {
            for (const tile of [frame.tile, frame.next].filter(Boolean)) {
                const key = tileKey(tile);
                assert(!occupied.has(key), `two agents at ${key}`);
                occupied.add(key);
            }
            if (
                frame.next &&
                wallBetween(frame.tile, frame.next)?.key === '15,4:15,5'
            ) {
                assert.equal(office.doorOpenness('15,4:15,5'), 1);
                crossed.add(frame.role);
            }
        }
    }
    assert.deepEqual(crossed, new Set(['A04', 'A05']));
    assert.deepEqual(strategy.tile, strategy.station.seat);
    assert.deepEqual(executive.tile, executive.station.seat);
    assert.equal(office.doorOpenness('15,4:15,5'), 0);
});

void test('reworked plan validates placements, connects the west entrance and reserves predominantly solid interior walls', () => {
    assert.deepEqual(placementProblems(), []);
    assert(findPath(entryTile, [15, 1]).length > 0);
    const interior = walls.filter((wall) => !wall.exterior);
    const solid = interior.filter(
        (wall) => !wall.door && ['oak', 'plaster'].includes(wall.kind),
    );
    assert(solid.length / interior.length >= 0.7);
    const behindConference = interior.find(
        (wall) => wall.kind === 'plaster' && wall.a[0] === 8 && wall.a[1] === 5,
    );
    assert(
        behindConference,
        'conference north gallery wall is solid plaster (no blue glass panes)',
    );
    assert.equal(
        interior.filter((wall) => wall.kind === 'glass').length,
        0,
        'no unwanted blue glass panels remain on the conference wall',
    );
    assert.equal(wallAlpha(behindConference, 'auto', 'conference'), 1);
    assert.equal(wallAlpha(behindConference, 'auto', 'lounge'), 0);
});

void test('approved architectural plan connects the whole building with supported props', () => {
    const report = validateOffice();
    assert.deepEqual(report.issues, []);
    assert.equal(report.roomsReached, 11);
    assert.equal(report.reachableTiles, 302);
    assert.equal(connections.filter(({ type }) => type === 'door').length, 8);
    assert.equal(connections.filter(({ type }) => type === 'open').length, 6);
    assert.equal(wallBetween([8, 3], [9, 3]).door, false);
    assert.equal(wallBetween([6, 13], [7, 13]).door, false);
    assert.equal(wallBetween([11, 11], [11, 12]).door, false);
    assert.deepEqual(seatAt([3, 8]).face, [2, 8]);
});

void test('conference chairs face their nearest table edge and the garden bench faces the planting', () => {
    assert.deepEqual(seatAt([10, 7]).face, [9, 7]);
    assert.deepEqual(seatAt([10, 8]).face, [9, 8]);
    assert.equal(meetingSeats.length, 5);
    for (const chair of meetingSeats) {
        assert.equal(
            Math.abs(chair.face[0] - chair.tile[0]) +
                Math.abs(chair.face[1] - chair.tile[1]),
            1,
        );
        assert(
            chair.face[0] >= 8 &&
                chair.face[0] <= 9 &&
                chair.face[1] >= 7 &&
                chair.face[1] <= 8,
        );
    }
    assert(gardenBed.tile[0] + gardenBed.span <= gardenBench[0]);
    for (const r of [14, 15]) {
        const bench = seatAt([4, r]);
        assert.equal(bench.kind, 'bench');
        assert.deepEqual(bench.face, [3, r]);
        assert(bench.position[0] > gardenBench[0]);
    }
});

void test('environmental validation identifies nested pots, floating props and overhang', () => {
    const root = attachments.find(({ id }) => id === 'garden:plant-1');
    const cup = attachments.find(({ id }) => id === 'coffee:brew-cup-0');
    const sign = attachments.find(({ id }) => id === 'reception:wordmark');
    const report = validateOffice([
        { ...root, kind: 'pottedPlant' },
        { ...cup, position: [cup.position[0], cup.position[1], 31] },
        { ...sign, bounds: [2.22, 8.88, 2.81, 8.88] },
    ]);
    assert.deepEqual(
        report.issues.map(({ code, object, room }) => [code, object, room]),
        [
            ['unsupported-attachment', root.id, 'garden'],
            ['attachment-height', cup.id, 'kitchen'],
            ['attachment-overhang', sign.id, 'reception'],
        ],
    );
});

void test('the Data Engineering sample aligns Mira with the monitors and keeps storage approaches clear', () => {
    const { workstation, shelf, cabinet, server } = dataStudio;
    const chair = seatAt(workstation.approach);
    assert.deepEqual(chair.face, workstation.tile);
    assert.deepEqual(chair.position, workstation.seat);
    const desk = placements.find(({ id }) => id === 'desk:A01');
    assert.deepEqual(desk.collision, [
        [1, 1],
        [1, 2],
    ]);
    assert.deepEqual(desk.facing, chair.tile);
    assert(desk.attachments.primary[0] < desk.attachments.keyboard[0]);
    for (const furniture of [workstation, shelf, cabinet, server]) {
        const path = findPath([2, 4], furniture.approach);
        assert(path.length > 0);
        assert(!path.some((tile) => sameTile(tile, furniture.tile)));
    }
});

void test('placement validation identifies a fractional wall penetration by object and wall', () => {
    const shelf = placements.find(({ id }) => id === 'object:shelf-0,3');
    const invalid = { ...shelf, bounds: [-0.03, 3.08, 0.715, 3.931] };
    assert(
        placementProblems([invalid]).some(
            (message) =>
                message.includes(shelf.id) &&
                message.includes('intersects wall') &&
                message.endsWith('0,3'),
        ),
    );
});

void test('the idle scheduler uses every supported activity and reserves movement without collisions', () => {
    const seen = new Set();
    const seenShared = new Set();
    let allHands = false;
    let groupChat = false;
    for (const seed of [613, 2811, 442, 62, 314]) {
        const office = setup(seed);
        if (seed === 613) office.suggest('A05', 'chat');
        if (seed === 2811) office.suggest('A03', 'water');
        if (seed === 442) office.suggest('A04', 'board');
        if (seed === 314) office.suggest('A01', 'coffee');
        if (seed === 62) {
            for (const [need, value] of Object.entries({
                energy: 100,
                hunger: 0,
                happiness: 100,
                focus: 100,
                entertainment: 0,
                social: 52,
            }))
                office.setNeed('A01', need, value);
        }
        for (let tick = 0; tick < 6500; tick++) {
            if (tick === 300) office.apply({ ...idle, celebration: 91 });
            office.step(100);
            const occupied = new Set();
            const actors = [...office.frames(true)];
            const celebrating = actors.filter(
                (actor) =>
                    actor.phase === 'activity' &&
                    actor.activity === 'celebrate',
            );
            if (celebrating.length === 5) {
                assert(
                    celebrating.every(
                        (actor) => actor.location === 'conference',
                    ),
                );
                allHands = true;
            }
            for (const actor of actors) {
                for (const tile of [actor.tile, actor.next])
                    if (tile) {
                        const key = tileKey(tile);
                        assert(!occupied.has(key), `two agents at ${key}`);
                        occupied.add(key);
                    }
                if (actor.phase === 'activity') {
                    seen.add(actor.activity);
                    if (actor.companions.length) seenShared.add(actor.activity);
                    if (
                        actor.companions.length === 2 &&
                        actor.activity === 'chat'
                    )
                        groupChat = true;
                }
            }
        }
    }
    assert.deepEqual(seen, new Set(Object.keys(activities)));
    for (const name of ['chess', 'pool', 'coffee', 'eat', 'read', 'rest']) {
        assert(seenShared.has(name), `shared ${name}`);
    }
    assert(groupChat);
    assert(allHands);
});

void test('a suggested item exchange finds a partner during ordinary hallway traffic', () => {
    for (const seed of [90, 613, 6061]) {
        const office = setup(seed);
        elapse(office, 14);
        assert(office.suggest('A01', 'exchange'));
        let spoken = false;
        for (let tick = 0; tick < 550; tick++) {
            office.step(100);
            const frame = office.snapshot().A01;
            if (
                frame.activity === 'exchange' &&
                frame.companions.length &&
                frame.phase === 'activity'
            ) {
                spoken = true;
                break;
            }
        }
        assert(spoken, `suggested exchange in seed ${seed}`);
    }
});

void test('business assignments interrupt conversation and reserve the assigned workstation', () => {
    const office = setup();
    office.suggest('A05', 'chat');
    for (let tick = 0; tick < 450; tick++) {
        office.step(100);
        if (
            Object.values(office.snapshot()).some(
                (actor) => actor.activity === 'chat' && actor.speech,
            )
        )
            break;
    }
    const chatters = Object.entries(office.snapshot()).filter(
        ([, actor]) => actor.activity === 'chat',
    );
    assert(chatters.length >= 2);
    const first = chatters.find(([, actor]) => actor.speech)?.[0];
    assert(first);
    const turn = office.snapshot()[first].bubble;
    elapse(office, (turn.duration - turn.elapsed) / 1000 + 0.2);
    const second = Object.entries(office.snapshot()).find(
        ([, actor]) => actor.activity === 'chat' && actor.speech,
    )?.[0];
    assert(
        second && second !== first,
        'the coworker answers on the second turn',
    );
    const [role, ...others] = chatters.map(([code]) => code);
    const station = stations.find((entry) => entry.role === role);
    office.apply({ ...idle, agents: { ...idle.agents, [role]: 'queued' } });
    assert.equal(office.snapshot()[role].phase, 'business');
    assert.equal(office.snapshot()[role].speech, null);
    for (const other of others)
        assert.equal(office.snapshot()[other].activity, null);
    office.apply({ ...idle, agents: { ...idle.agents, [role]: 'working' } });
    elapse(office, 9);
    const worker = [...office.frames(true)].find(
        (actor) => actor.role === role,
    );
    assert.equal(worker.state, 'working');
    assert(sameTile(worker.tile, station.seat));
});

void test('manual needs, pause and live meetings stay independent of idle office life', () => {
    const office = setup();
    office.setNeed('A01', 'energy', -20);
    office.setNeed('A01', 'hunger', 120);
    assert.equal(office.snapshot().A01.needs.energy, 0);
    assert.equal(office.snapshot().A01.needs.hunger, 100);
    elapse(office, 1.6);

    office.apply({ ...idle, enabled: false });
    const paused = office.snapshot();
    const positions = [...office.frames(true)].map(({ column, row }) => [
        column,
        row,
    ]);
    elapse(office, 3);
    assert.deepEqual(office.snapshot(), paused);
    assert.deepEqual(
        [...office.frames(true)].map(({ column, row }) => [column, row]),
        positions,
    );

    office.apply({
        ...idle,
        enabled: false,
        agents: { ...idle.agents, A01: 'working' },
    });
    assert.equal(office.snapshot().A01.phase, 'business');
    office.apply({ ...idle, enabled: false, meeting: true });
    elapse(office, 4);
    assert(
        Object.values(office.snapshot()).every(
            (actor) => actor.activity === null,
        ),
    );
    const review = [...office.frames(true)].filter(
        ({ state }) => state === 'meeting',
    );
    assert.deepEqual(
        review.map(({ role }) => role),
        ['A02', 'A03', 'A04'],
    );
    elapse(office, 7.3);
    for (const actor of office.frames(true)) {
        if (actor.state !== 'meeting') continue;
        const { meeting } = stations.find(({ role }) => actor.role === role);
        assert(sameTile(actor.tile, meeting));
    }

    // All-hands 5-agent executive briefing seats all 5 agents around the Conference table
    office.apply({
        ...idle,
        enabled: false,
        meeting: true,
        meetingParticipants: ['A01', 'A02', 'A03', 'A04', 'A05'],
    });
    elapse(office, 9.5);
    for (const actor of office.frames(true)) {
        const { meeting } = stations.find(({ role }) => actor.role === role);
        assert.equal(actor.state, 'meeting');
        assert(
            sameTile(actor.tile, meeting),
            `${actor.role} reached conference chair`,
        );
        assert.equal(actor.posture, 1, `${actor.role} seated at conference`);
    }
});

void test('animation poses follow assignments, movement and office activities', () => {
    const base = {
        role: 'A01',
        state: 'idle',
        activity: null,
        walking: false,
        speech: null,
        time: 0,
        animate: true,
    };
    assert.equal(choosePose({ ...base, state: 'working' }), 'type');
    assert.equal(
        choosePose({ ...base, role: 'A04', state: 'meeting' }),
        'sit-present',
    );
    assert.equal(
        choosePose({ ...base, role: 'A02', state: 'meeting' }),
        'listen',
    );
    assert.equal(
        choosePose({ ...base, activity: 'chess', walking: true }),
        'walk-a',
    );
    assert.equal(
        choosePose({ ...base, activity: 'chat', speech: 'Hello' }),
        'talk',
    );
    for (const activity of Object.keys(activities))
        for (const time of [0, 480, 960, 1440])
            assert(poses.includes(choosePose({ ...base, activity, time })));
    assert.match(taskLabel('A02', 'waiting', 'rate_limited'), /API rate limit/);
    assert.match(
        taskLabel('A02', 'error', 'provider_quota'),
        /quota exhausted/,
    );
});

void test('all five agents settle at their actual desks and stand before traversing the floor', () => {
    const office = setup();
    office.apply({
        ...idle,
        agents: Object.fromEntries(
            stations.map(({ role }) => [role, 'working']),
        ),
    });
    office.step(100);
    for (const frame of office.frames(true)) {
        assert(frame.posture > 0 && frame.posture < 1);
        assert.equal(frame.next, null);
        assert.equal(
            officeAction({
                ...frame,
                moving: false,
                settled: true,
                animate: true,
                time: 100,
                reactions: true,
            }).stage,
            'align',
        );
    }
    elapse(office, 0.7);
    for (const frame of office.frames(true)) {
        assert.equal(frame.posture, 1);
        assert.equal(frame.seat.kind, 'office');
        assert.equal(
            officeAction({
                ...frame,
                moving: false,
                settled: true,
                animate: true,
                time: 700,
                reactions: true,
            }).equipment,
            true,
        );
    }
    office.apply({ ...idle, meeting: true });
    office.step(100);
    for (const frame of [...office.frames(true)].filter(({ role }) =>
        ['A02', 'A03', 'A04'].includes(role),
    )) {
        assert(frame.posture > 0 && frame.posture < 1);
        assert.equal(frame.next, null);
    }
    elapse(office, 10);
    const review = [...office.frames(true)].filter(
        ({ state }) => state === 'meeting',
    );
    assert(
        review.every(
            ({ seat, posture }) => seat?.kind === 'meeting' && posture === 1,
        ),
    );
});

void test('the coffee sequence prepares at the appliance, sips, carries one cup and relinquishes it for work', () => {
    const office = setup();
    office.apply({ ...idle, dialogue: { ...defaultDialogue, social: 'off' } });
    assert(office.suggest('A01', 'coffee'));
    const observed = new Set();
    for (let tick = 0; tick < 200; tick++) {
        office.step(100);
        const frame = [...office.frames(true)].find(
            ({ role }) => role === 'A01',
        );
        const action = officeAction({
            ...frame,
            moving: !!frame.next,
            settled: !!frame.seat,
            animate: true,
            time: tick * 100,
            reactions: true,
        });
        if (
            frame.activity === 'coffee' &&
            action.stage === 'start' &&
            action.equipment &&
            !action.prop
        )
            observed.add('brew');
        if (
            frame.activity === 'coffee' &&
            action.pose === 'sip' &&
            action.prop === 'cup'
        )
            observed.add('sip');
        if (
            frame.supplies.cup &&
            action.stage === 'navigate' &&
            action.prop === 'cup'
        ) {
            observed.add('carry');
            office.apply({
                ...idle,
                agents: { ...idle.agents, A01: 'working' },
            });
            assert.equal(office.snapshot().A01.supplies.cup, false);
            break;
        }
    }
    assert.deepEqual(observed, new Set(['brew', 'sip', 'carry']));
});

void test('book retrieval carries a book to a reserved reading chair and returns it to the shelf', () => {
    const office = setup();
    office.apply({ ...idle, dialogue: { ...defaultDialogue, social: 'off' } });
    assert(office.suggest('A01', 'read'));
    const stages = new Set();
    for (let tick = 0; tick < 320; tick++) {
        office.step(100);
        const frame = [...office.frames(true)].find(
            ({ role }) => role === 'A01',
        );
        if (frame.bookStage === 'collect' && frame.phase === 'activity')
            stages.add('shelf');
        if (frame.bookStage === 'read' && frame.next && frame.supplies.book)
            stages.add('carry');
        if (
            frame.bookStage === 'read' &&
            frame.seat?.kind === 'lounge' &&
            frame.posture === 1
        )
            stages.add('seated');
        if (frame.bookStage === 'return' && frame.phase === 'activity')
            stages.add('return');
        if (stages.size === 4) break;
    }
    assert.deepEqual(stages, new Set(['shelf', 'carry', 'seated', 'return']));
});

void test('a worker reaches each assigned desk when office life pauses mid-traffic', () => {
    for (const station of stations) {
        const office = setup(5519);
        elapse(office, 27);
        office.apply({
            ...idle,
            enabled: false,
            agents: { ...idle.agents, [station.role]: 'working' },
        });
        elapse(office, 16);
        const agent = [...office.frames(true)].find(
            ({ role }) => role === station.role,
        );
        assert(
            sameTile(agent.tile, station.seat),
            `${station.role} reached the workstation`,
        );
    }
});

void test('dialogue uses connected context, variable reading times and a topic cooldown', () => {
    const office = setup();
    const base = {
        activity: 'coffee',
        participants: ['A01', 'A04', 'A03'],
        room: 'kitchen',
        clock: 2000,
        affinity: 6,
        recentTopics: new Set(),
        recentActivities: [],
        needs: office.snapshot().A01.needs,
        random: () => 0.4,
    };
    const script = buildConversation(base);
    assert(script.beats.length >= 6);
    assert.deepEqual(
        script.beats.slice(0, 4).map(({ speaker }) => speaker),
        [0, 1, 0, 1],
    );
    assert(script.beats.some(({ speaker }) => speaker === 2));
    assert(script.beats.some(({ prop }) => prop === 'cup'));
    assert(
        script.beats.every(
            (beat, index) =>
                index === 0 ||
                beat.from ===
                    script.beats[index - 1].from +
                        script.beats[index - 1].duration,
        ),
    );
    assert(
        readingDuration('Good morning!') <
            readingDuration(script.beats[2].text),
    );
    assert.notEqual(
        buildConversation({ ...base, recentTopics: new Set([script.id]) }).id,
        script.id,
    );
});

void test('multiple groups, coordinated props and priority interruption operate independently', () => {
    const office = setup(17);
    assert(office.suggest('A01', 'exchange'));
    assert(office.suggest('A03', 'chat'));
    let sawConcurrent = false;
    let gotTransfer = null;
    for (let tick = 0; tick < 420; tick++) {
        office.step(100);
        if (
            [...office.frames(true)].filter(
                ({ social, bubble }) => social && bubble,
            ).length > 1
        )
            sawConcurrent = true;
        const prop = [...office.transfers()].find(
            ({ progress }) => progress > 0.25 && progress < 0.75,
        );
        if (prop) {
            gotTransfer = prop;
            break;
        }
    }
    assert(sawConcurrent);
    assert(gotTransfer);
    const { giver, receiver } = gotTransfer;
    assert.equal(office.snapshot()[giver].social.gesture, 'give');
    assert.equal(office.snapshot()[receiver].social.gesture, 'receive');
    office.apply({ ...idle, agents: { ...idle.agents, [giver]: 'working' } });
    assert.equal(office.snapshot()[giver].bubble, null);
    assert.equal(office.snapshot()[receiver].companions.length, 0);
    assert(!office.suggest(giver, 'read'));
    assert(
        ![...office.transfers()].some(
            (transfer) => transfer.id === gotTransfer.id,
        ),
    );
    office.apply({
        ...idle,
        dialogue: { ...defaultDialogue, social: 'off', dialogue: 'off' },
    });
    assert(!office.suggest('A01', 'chat'));
    elapse(office, 3);
    assert(
        Object.values(office.snapshot()).every(
            (agent) => agent.bubble === null && agent.companions.length === 0,
        ),
    );
});

void test('bubble layout keeps speaking labels within viewport and clear of each other and avatars', () => {
    const shared = { width: 126, height: 44 };
    const head = [
        { x: 28, y: 178 },
        { x: 88, y: 178 },
        { x: 170, y: 139 },
    ];
    const characters = head.map(({ x, y }) => ({
        x: x - 12,
        y,
        width: 24,
        height: 33,
    }));
    const boxes = head.map((anchor, index) => ({
        ...shared,
        id: String(index),
        head: anchor,
        priority: index,
    }));
    const result = placeBubbles(boxes, { width: 280, height: 280 }, characters);
    assert.equal(result.length, 2);
    assert.equal(result[0].id, '2');
    for (const [index, bubble] of result.entries()) {
        assert(bubble.x >= 5 && bubble.x + bubble.width <= 275);
        assert(bubble.y >= 5 && bubble.y + bubble.height <= 275);
        assert(bubble.tail >= 10 && bubble.tail <= bubble.width - 10);
        for (const other of [...characters, ...result.slice(index + 1)])
            assert(
                bubble.x + bubble.width <= other.x ||
                    other.x + other.width <= bubble.x ||
                    bubble.y + bubble.height <= other.y ||
                    other.y + other.height <= bubble.y,
            );
    }
    assert.equal(
        placeBubbles(boxes, { width: 280, height: 230 }, characters).length,
        1,
    );
    assert.equal(
        placeBubbles(
            [{ ...shared, id: 'off', head: { x: -3, y: 12 }, priority: 10 }],
            { width: 280, height: 230 },
            [],
        ).length,
        0,
    );
});

void test('business speech uses recorded results and errors without inventing reviews or counts', () => {
    const notes = workflowNotes(
        { ...idle.agents, A04: 'meeting', A02: 'waiting' },
        [
            { sequence: 1, role_code: 'A04', type: 'meeting_started' },
            {
                sequence: 2,
                role_code: 'A02',
                type: 'task_failed',
                code: 'rate_limited',
            },
        ],
        null,
    );
    assert.equal(notes.A04.kind, 'review');
    assert.equal(notes.A04.require, 'conference');
    assert.equal(notes.A02.kind, 'technical');
    assert.match(notes.A02.text, /rate limit/);
    assert.deepEqual(
        workflowNotes({ ...idle.agents, A04: 'meeting' }, [], null),
        {},
    );
    const completed = workflowNotes(
        { ...idle.agents, A04: 'complete' },
        [{ sequence: 4, role_code: 'A04', type: 'task_completed' }],
        { disposition: { accepted: ['one'] } },
    );
    assert.equal(completed.A04.text, 'Review complete. 1 finding accepted.');
});

void test('recreation room separates activity zones, removes console-side chairs and keeps chess seating', () => {
    // Console play spots have no chairs and remain walkable standing positions
    for (const spot of activitySpots.console) {
        assert.equal(
            seatAt(spot.tile),
            undefined,
            `no chair at console spot ${tileKey(spot.tile)}`,
        );
        assert(
            findPath([16, 12], spot.tile).length > 0,
            `console spot ${tileKey(spot.tile)} reachable from D08`,
        );
    }

    // Both chess seats remain valid opposite chairs facing the chess table at [20, 15]
    const chessPair = sharedSpots.chess[0];
    assert.equal(chessPair.length, 2);
    for (const spot of chessPair) {
        const seat = seatAt(spot.tile);
        assert(seat, `chess chair exists at ${tileKey(spot.tile)}`);
        assert.equal(seat.kind, 'game');
        assert.deepEqual(seat.face, [20, 15]);
        assert(
            findPath([16, 12], spot.tile).length > 0,
            `chess seat ${tileKey(spot.tile)} reachable`,
        );
    }
    assert.equal(chessPair[0].tile[0] + chessPair[1].tile[0], 40);
    assert.equal(chessPair[0].tile[1], 15);
    assert.equal(chessPair[1].tile[1], 15);

    // Main horizontal circulation lane (row 14) and entrance spine (col 16) are unobstructed
    for (let col = 13; col <= 21; col++) {
        assert(
            findPath([16, 12], [col, 14]).length > 0,
            `walking lane [${col},14] reachable`,
        );
    }

    // Console gameplay uses standing posture and standing action pose
    const office = setup(613);
    office.apply({ ...idle, dialogue: { ...defaultDialogue, social: 'off' } });
    assert(office.suggest('A01', 'console'));
    let playedConsole = false;
    for (let tick = 0; tick < 260; tick++) {
        office.step(100);
        const frame = [...office.frames(true)].find(
            ({ role }) => role === 'A01',
        );
        if (frame.phase === 'activity' && frame.activity === 'console') {
            assert.equal(frame.seat, null, 'console player stays standing');
            assert.equal(
                frame.posture,
                0,
                'console player has standing posture',
            );
            const action = officeAction({
                ...frame,
                moving: false,
                settled: false,
                animate: true,
                time: tick * 100,
                reactions: true,
            });
            assert(
                !action.pose.startsWith('sit'),
                `console pose ${action.pose} is standing`,
            );
            playedConsole = true;
            break;
        }
    }
    assert(playedConsole, 'agent walked to console and played standing');
});

void test('interruptible business transitions cancel mid-walk travel and expose truthful waiting dependencies', () => {
    const office = setup(613);
    const sales = office.agents.find(({ station }) => station.role === 'A02');
    // Place Jon in the recreation room, then start a working assignment
    sales.tile = [16, 14];
    sales.goal = [16, 14];
    office.apply({ ...idle, agents: { ...idle.agents, A02: 'working' } });
    elapse(office, 0.5);
    assert(!sameTile(sales.tile, sales.station.seat), 'still walking to desk');
    assert.deepEqual(sales.goal, sales.station.seat);

    // Task completes while Jon is still walking: travel must be cancelled immediately without locking to desk
    office.apply({ ...idle, agents: { ...idle.agents, A02: 'complete' } });
    assert.equal(office.snapshot().A02.phase, 'available');
    assert(
        !sameTile(sales.goal, sales.station.seat),
        'cancelled stale workstation goal mid-walk',
    );

    // Truthful downstream dependency waiting labels while A01 runs
    const activeSnap = {
        status: 'running',
        provider: 'openai',
        channel: null,
        tasks: [
            {
                id: 1,
                role_code: 'A01',
                status: 'running',
                revision: 0,
                attempts: 1,
                code: null,
            },
        ],
        usage: {
            attempts: 0,
            simulated_microusd: 0,
            estimated_microusd: 0,
            reserved_or_unknown: 0,
            input_tokens: 0,
            output_tokens: 0,
        },
        review_round: 0,
        disposition: null,
        documents: { analytics: null, forecast: null, report: null },
    };
    assert.equal(waitingDependency('A01', activeSnap), null);
    assert.match(waitingDependency('A02', activeSnap), /Mira/);
    assert.match(waitingDependency('A03', activeSnap), /Mira/);
    assert.match(waitingDependency('A05', activeSnap), /Data/);
    assert.match(
        taskLabel('A02', 'working', null, 'openai'),
        /waiting for AI/i,
    );
    assert.match(taskLabel('A01', 'working', null, 'openai'), /Profiling CSV/);
});

void test('workflow stage choreography builds full office work and conference meeting beats from real events', () => {
    const events = [
        {
            sequence: 1,
            type: 'workflow_started',
            status: 'queued',
            role_code: null,
        },
        {
            sequence: 2,
            type: 'task_assigned',
            status: 'queued',
            role_code: 'A01',
        },
        {
            sequence: 3,
            type: 'task_started',
            status: 'running',
            role_code: 'A01',
        },
        {
            sequence: 4,
            type: 'task_completed',
            status: 'completed',
            role_code: 'A01',
        },
        {
            sequence: 5,
            type: 'task_assigned',
            status: 'queued',
            role_code: 'A02',
        },
        {
            sequence: 6,
            type: 'task_assigned',
            status: 'queued',
            role_code: 'A03',
        },
        {
            sequence: 7,
            type: 'task_started',
            status: 'running',
            role_code: 'A02',
        },
        {
            sequence: 8,
            type: 'task_completed',
            status: 'completed',
            role_code: 'A02',
        },
        {
            sequence: 9,
            type: 'task_started',
            status: 'running',
            role_code: 'A03',
        },
        {
            sequence: 10,
            type: 'task_completed',
            status: 'completed',
            role_code: 'A03',
        },
        {
            sequence: 11,
            type: 'task_assigned',
            status: 'queued',
            role_code: 'A04',
        },
        {
            sequence: 12,
            type: 'task_started',
            status: 'running',
            role_code: 'A04',
        },
        {
            sequence: 13,
            type: 'meeting_started',
            status: 'running',
            role_code: 'A04',
        },
        {
            sequence: 14,
            type: 'task_completed',
            status: 'completed',
            role_code: 'A04',
        },
        {
            sequence: 15,
            type: 'task_assigned',
            status: 'queued',
            role_code: 'A05',
        },
        {
            sequence: 16,
            type: 'task_started',
            status: 'running',
            role_code: 'A05',
        },
        {
            sequence: 17,
            type: 'task_completed',
            status: 'completed',
            role_code: 'A05',
        },
        {
            sequence: 18,
            type: 'workflow_completed',
            status: 'completed',
            role_code: null,
        },
    ];
    const snap = {
        status: 'completed',
        provider: 'gemini',
        tasks: [],
        disposition: {
            accepted: ['f1', 'f2'],
            rejected: [],
            unresolved_roles: [],
        },
    };
    const beats = buildStageBeats(events, snap);
    assert.equal(beats.length, 7);
    // START: Mira profiling + dataset handoff
    assert.equal(beats[0].phase, 'start');
    assert.equal(beats[0].agents.A01, 'working');
    assert.equal(beats[0].notes.A01.require, 'office');
    assert.equal(beats[1].phase, 'start');
    assert.equal(beats[1].agents.A01, 'complete');
    assert.equal(beats[1].notes.A01.require, 'office');
    // MID: Jon & Lina office work -> 2-turn Conference Room review with document transfers
    assert.equal(beats[2].phase, 'mid');
    assert.equal(beats[2].agents.A02, 'working');
    assert.equal(beats[2].agents.A03, 'working');
    assert.equal(beats[2].notes.A02.require, 'office');
    assert.equal(beats[2].notes.A03.require, 'office');
    assert.match(beats[2].notes.A02.text, /Gemini/);
    assert.match(beats[2].notes.A03.text, /Gemini/);
    assert.equal(beats[3].phase, 'mid');
    assert.equal(beats[3].meeting, true);
    assert.equal(beats[3].presentingRole, 'A02');
    assert.equal(beats[3].transfers[0].prop, 'document');
    assert.equal(beats[3].notes.A02.require, 'conference');
    assert.equal(beats[4].phase, 'mid');
    assert.equal(beats[4].meeting, true);
    assert.equal(beats[4].presentingRole, 'A04');
    assert.equal(beats[4].notes.A04.require, 'conference');
    // END: Dev drafts Strategic Plan -> All-Hands 5-agent Conference Room Briefing & celebration
    assert.equal(beats[5].phase, 'end');
    assert.equal(beats[5].agents.A05, 'working');
    assert.equal(beats[5].notes.A05.require, 'office');
    assert.equal(beats[6].phase, 'end');
    assert.equal(beats[6].meeting, true);
    assert.deepEqual(beats[6].meetingParticipants, [
        'A01',
        'A02',
        'A03',
        'A04',
        'A05',
    ]);
    assert.equal(beats[6].presentingRole, 'A05');
    assert.equal(beats[6].celebrate, true);
    assert.equal(beats[6].notes.A05.require, 'conference');
    assert.equal(beats[6].backendDone, true);
});

void test('conference table depth, kitchen dining depth, and employee lounge orientation prevent head overlap', () => {
    // Conference table center-plane depth (17.25) places far-side seat (Mira) behind tabletop
    // and all four near-side seats (Dev, Jon, Amara, Lina) cleanly in front without head clipping.
    const tableDepth = groundDepth(conference, 2.25);
    const miraSeat = meetingSeats.find(({ tile }) => sameTile(tile, [7, 7]));
    const nearSeats = meetingSeats.filter(
        ({ tile }) => !sameTile(tile, [7, 7]),
    );
    assert(miraSeat, 'far-side conference seat exists');
    assert(
        groundDepth(miraSeat.position, 0.11) < tableDepth,
        'far-side Mira renders behind conference table front plane',
    );
    assert.equal(nearSeats.length, 4);
    for (const seat of nearSeats) {
        assert(
            groundDepth(seat.position, 0.11) > tableDepth,
            `near-side conference seat ${tileKey(seat.tile)} renders in front of conference table`,
        );
    }

    // Employee lounge: 3-seater sofa at [11,14..15] faces west toward coffee table [9,15] and TV [7,15]
    assert.deepEqual(loungeSofa, [11, 14]);
    assert.deepEqual(loungeTelevision, [7, 15]);
    for (const spot of activitySpots.tv) {
        const seat = seatAt(spot.tile);
        assert(seat, `TV viewing spot ${tileKey(spot.tile)} has a sofa seat`);
        assert.equal(seat.kind, 'sofa');
        assert(
            seat.face[0] < seat.tile[0],
            'lounge sofa seat faces west toward the TV',
        );
    }
    // Both matching lounge chairs at [8,16] and [9,16] are reachable and face north toward the seating area
    for (const chairTile of [
        [8, 16],
        [9, 16],
    ]) {
        const chair = seatAt(chairTile);
        assert(
            chair && chair.kind === 'lounge',
            `lounge chair exists at ${tileKey(chairTile)}`,
        );
        assert(
            chair.face[1] < chairTile[1],
            'lounge chair faces north into lounge',
        );
        assert(
            findPath([9, 12], chairTile).length > 0,
            `lounge chair ${tileKey(chairTile)} reachable`,
        );
    }

    for (const [approach, sofa, vertical, cushion] of [
        [[0, 9], operationsSofa, false, 0],
        [[1, 9], operationsSofa, false, 2],
        [[10, 14], loungeSofa, true, 0],
        [[10, 15], loungeSofa, true, 2],
    ]) {
        const seat = seatAt(approach);
        assert(
            seat && seat.kind === 'sofa',
            `sofa seat exists at ${tileKey(approach)}`,
        );
        assert.equal(seat.height + 11, sofaSeatTop);
        const crossSection = vertical ? 0 : 1;
        const inset = seat.position[crossSection] - sofa[crossSection];
        assert(inset > 0.12 && inset < 0.61);
        const base = sofaDepth(sofa, vertical, cushion, 'base');
        const back = sofaDepth(sofa, vertical, cushion, 'back');
        const seatedDepth = groundDepth(seat.position, 0.11);
        assert(
            seatedDepth > base && seatedDepth < back,
            `sofa seat ${tileKey(approach)} sits cleanly between base and backrest`,
        );
        if (cushion === 0) assert(back < sofaDepth(sofa, vertical, 1, 'back'));
        else assert(seatedDepth > sofaDepth(sofa, vertical, 1, 'back'));
    }
});

void test('conference display footprint, approaches and response leave the doorway clear', () => {
    const display = placements.find(({ id }) => id.startsWith('object:screen'));
    const door = walls.find(
        ({ connection }) =>
            connection?.room === 'conference' && connection.type === 'door',
    );
    assert(display && door);
    assert.deepEqual(display.tile, presentationScreen);
    assert.deepEqual(display.collision, [
        [6, 8],
        [6, 9],
    ]);
    assert(!blockedKeys.has('5,7') && !blockedKeys.has('5,8'));
    const [left, north, right, south] = display.bounds;
    for (let step = 0; step <= 12; step++) {
        const { hinge, tip, roomTile } = doorLeaf(door, step / 12);
        assert(!blockedKeys.has(tileKey(roomTile)));
        assert(
            Math.max(hinge[0], tip[0]) < left ||
                Math.min(hinge[0], tip[0]) > right ||
                Math.max(hinge[1], tip[1]) < north ||
                Math.min(hinge[1], tip[1]) > south,
        );
    }
    const board = activitySpots.board.find(({ face }) =>
        sameTile(face, presentationBoard),
    );
    assert.deepEqual(board?.tile, [7, 9]);
    assert.equal(display.approaches.length, 2);
    assert(canStepBetween(door.a, door.b));
    for (const { tile } of display.approaches) {
        assert(findPath(entryTile, tile).length);
        assert(
            groundDepth(display.ground, 0.02) <
                groundDepth([tile[0] + 0.5, tile[1] + 0.5], 0.11),
        );
    }
    assert.equal(
        groundDepth(display.ground),
        groundDepth(display.tile, presentationDepth),
    );
});

void test('isometric depth invariants hold for kitchen coffee, garden, pool, ops monitor, and rear props', () => {
    // Per-tile coffee station [18,6] and [19,6] at +1.83 stays behind standing agents at [18,7] and [19,7]
    for (const col of [18, 19]) {
        const counterDepth = groundDepth([col, 6], 1.83);
        const cupResponseDepth = groundDepth([col, 6], 1.91);
        const agentDepth = groundDepth([col + 0.5, 7.5], 0.11);
        assert(
            counterDepth < cupResponseDepth && cupResponseDepth < agentDepth,
            `coffee tile [${col},6] sorts cleanly behind cup response and standing agent`,
        );
    }
    // Per-tile garden bed [1..3, 15] sorts behind south walkers [1..3, 16] and in front of north waterers [1..3, 14]
    for (const col of [1, 2, 3]) {
        const northDepth = groundDepth([col + 0.5, 14.5], 0.11);
        const bedDepth = groundDepth([col, 15], 1.83);
        const foliageDepth = groundDepth([col, 15], 1.88);
        const southDepth = groundDepth([col + 0.5, 16.5], 0.11);
        assert(
            northDepth < bedDepth &&
                bedDepth < foliageDepth &&
                foliageDepth < southDepth,
            `garden segment [${col},15] sorts cleanly between north and south walkways`,
        );
    }
    // Billiards table [14..15, 15] center-plane depth (+1.85) sorts cleanly against all surrounding tiles
    const poolDepth = groundDepth([14, 15], 1.85);
    assert(groundDepth([14.5, 14.5], 0.11) < poolDepth);
    assert(groundDepth([15.5, 14.5], 0.11) < poolDepth);
    assert(groundDepth([13.5, 15.5], 0.11) < poolDepth);
    assert(groundDepth([14.5, 16.5], 0.11) > poolDepth);
    assert(groundDepth([15.5, 16.5], 0.11) > poolDepth);
    assert(groundDepth([16.5, 15.5], 0.11) > poolDepth);
    // Operations monitor [3..4, 6] sorts behind its approach stands.
    assert(
        groundDepth([3, 6], 1.85) < groundDepth([3, 6], 1.87) &&
            groundDepth([3, 6], 1.87) < groundDepth([3.5, 7.5], 0.11),
    );
    // Rear-facing held props at kitchen counters / desks render behind back (in front of chest)
    assert.equal(propGrip('A02', 'back-right', 'cup').behind, true);
    assert.equal(propGrip('A03', 'back-right', 'carry').behind, true);
    assert.equal(propGrip('A02', 'right', 'cup').behind, false);
    assert.equal(propGrip('A02', 'back-right', 'wave').behind, false);
});

void test('extended 15-minute accelerated simulation maintains zero overlap, zero obstacle penetration, and active movement', () => {
    const office = setup();
    office.apply({ ...idle, enabled: true });
    const completedActivities = new Set();
    let totalSteps = 0;
    const prevTiles = new Map();

    // 900 seconds (15 minutes) at 100ms ticks = 9,000 ticks
    for (let tick = 0; tick < 9000; tick++) {
        // Trigger a brief mid-run workflow meeting around minute 5, then return to office life
        if (tick === 3000) {
            office.apply({
                ...idle,
                enabled: true,
                meeting: true,
                meetingParticipants: ['A01', 'A02', 'A03', 'A04', 'A05'],
                agents: {
                    A01: 'meeting',
                    A02: 'meeting',
                    A03: 'meeting',
                    A04: 'meeting',
                    A05: 'meeting',
                },
            });
        } else if (tick === 3400) {
            office.apply({ ...idle, enabled: true });
        }

        office.step(100);
        const claimed = new Set();
        for (const agent of office.debugState()) {
            const key = tileKey(agent.tile);
            assert(
                !blockedKeys.has(key),
                `tick ${tick}: ${agent.role} stepped inside blocked obstacle ${key}`,
            );
            assert(
                !claimed.has(key),
                `tick ${tick}: ${agent.role} overlapped another agent at ${key}`,
            );
            claimed.add(key);

            if (agent.next) {
                const nextKey = tileKey(agent.next);
                assert(
                    !blockedKeys.has(nextKey),
                    `tick ${tick}: ${agent.role} moving into blocked obstacle ${nextKey}`,
                );
                assert(
                    canStepBetween(agent.tile, agent.next),
                    `tick ${tick}: ${agent.role} attempted invalid/diagonal/wall step ${key} -> ${nextKey}`,
                );
                assert(
                    !claimed.has(nextKey),
                    `tick ${tick}: ${agent.role} claimed occupied next tile ${nextKey}`,
                );
                claimed.add(nextKey);
            }

            const prev = prevTiles.get(agent.role);
            if (prev && !sameTile(prev, agent.tile)) {
                assert(
                    canStepBetween(prev, agent.tile),
                    `tick ${tick}: ${agent.role} teleported or clipped ${tileKey(prev)} -> ${key}`,
                );
                totalSteps++;
            }
            prevTiles.set(agent.role, agent.tile);
            if (agent.activity && agent.phase === 'activity') {
                completedActivities.add(agent.activity);
            }
        }
    }

    assert(
        totalSteps >= 120,
        `expected sustained multi-room navigation across 15 min, got ${totalSteps} steps`,
    );
    assert(
        completedActivities.size >= 5,
        `expected diverse office activities across 15 min, got ${[...completedActivities].join(', ')}`,
    );
});

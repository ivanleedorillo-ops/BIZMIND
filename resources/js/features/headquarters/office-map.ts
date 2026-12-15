import type { RoleCode } from './activity';
import { bookcaseAt, dataStudio, workstationAt } from './office-data-layout';
import type { Bounds } from './office-data-layout';
import type { ActivityName } from './office-personalities';

export const columns = 22;
export const rows = 17;
export const viewWidth = 1336;
export const viewHeight = 740;
export const tileWidth = 64;
export const tileHeight = 32;

export type Tile = readonly [column: number, row: number];
export const tileKey = ([column, row]: Tile) => `${column},${row}`;
export const sameTile = (a: Tile, b: Tile) => a[0] === b[0] && a[1] === b[1];
export const barrierKey = (a: Tile, b: Tile) =>
    a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])
        ? `${tileKey(a)}:${tileKey(b)}`
        : `${tileKey(b)}:${tileKey(a)}`;

type Area = {
    title: string;
    detail: string;
    focus: Tile;
    bounds: readonly [number, number, number, number];
    floor: number;
    finish: 'oak' | 'carpet' | 'tile' | 'rubber' | 'pavers';
};

export const rooms = {
    reception: {
        title: 'Operations & Reception',
        detail: 'Live workflow monitors, arrival desk and visitor seating.',
        focus: [2.2, 8.2],
        bounds: [0, 6, 5, 5],
        floor: 0xc2a885,
        finish: 'oak',
    },
    data: {
        title: 'Data Intelligence',
        detail: 'Mira’s dual-monitor workstation, server rack and technical library.',
        focus: [1.86, 1.95],
        bounds: [0, 0, 5, 5],
        floor: 0x849197,
        finish: 'carpet',
    },
    sales: {
        title: 'Sales Intelligence',
        detail: 'Jon’s sales dashboards, forecast charts and filing cabinet.',
        focus: [6.8, 2.1],
        bounds: [5, 0, 4, 5],
        floor: 0xc7ad90,
        finish: 'oak',
    },
    marketing: {
        title: 'Marketing Intelligence',
        detail: 'Lina’s campaign boards, swatch display and growth desk.',
        focus: [10.8, 2.1],
        bounds: [9, 0, 4, 5],
        floor: 0xc7ad95,
        finish: 'oak',
    },
    strategy: {
        title: 'Strategic Intelligence',
        detail: 'Amara’s review workstation, strategy board and report archives.',
        focus: [14.8, 2.1],
        bounds: [13, 0, 4, 5],
        floor: 0xbba084,
        finish: 'oak',
    },
    executive: {
        title: 'Executive Office',
        detail: 'Dev’s walnut desk, executive bookshelf and planning board.',
        focus: [19.1, 2.1],
        bounds: [17, 0, 5, 5],
        floor: 0xb49a7e,
        finish: 'oak',
    },
    conference: {
        title: 'Conference room',
        detail: 'Central review table for all five agents, unified business planning display and framed gallery wall.',
        focus: [8.8, 8.1],
        bounds: [5, 6, 8, 5],
        floor: 0xb1977b,
        finish: 'oak',
    },
    kitchen: {
        title: 'Kitchen & dining',
        detail: 'Aligned counter appliances, coffee bar and dining table.',
        focus: [17.8, 8.2],
        bounds: [13, 6, 9, 5],
        floor: 0xc5c1b3,
        finish: 'tile',
    },
    garden: {
        title: 'Garden & quiet area',
        detail: 'Raised cedar planters, greenery and a quiet bench.',
        focus: [3.2, 14.5],
        bounds: [0, 12, 7, 5],
        floor: 0xa59c85,
        finish: 'pavers',
    },
    lounge: {
        title: 'Employee lounge',
        detail: 'Sofas, reading chairs, bookcases and a lounge television.',
        focus: [9.8, 14.3],
        bounds: [7, 12, 6, 5],
        floor: 0xc2a17c,
        finish: 'oak',
    },
    recreation: {
        title: 'Recreation room',
        detail: 'Arcade cabinets, console, chess table and billiards table.',
        focus: [17.5, 14.6],
        bounds: [13, 12, 9, 5],
        floor: 0x7e8193,
        finish: 'rubber',
    },
} as const satisfies Record<string, Area>;

export type Room = keyof typeof rooms;
export const roomIds = Object.keys(rooms) as Room[];

type Station = {
    role: RoleCode;
    name: string;
    department: string;
    color: string;
    ink: number;
    skin: string;
    hair: string;
    desk: Tile;
    seat: Tile;
    meeting: Tile;
    room: Room;
    task: string;
};

export const stations: Station[] = [
    {
        role: 'A01',
        name: 'Data Engineer',
        department: 'Data Intelligence',
        color: '#67b9f2',
        ink: 0x67b9f2,
        skin: '#ecc09d',
        hair: '#2f2421',
        desk: dataStudio.workstation.tile,
        seat: dataStudio.workstation.approach,
        meeting: [7, 7],
        room: 'data',
        task: 'Prepare analytics, coverage and the forecast.',
    },
    {
        role: 'A02',
        name: 'Sales and Financial Analyst',
        department: 'Sales Intelligence',
        color: '#82d6a0',
        ink: 0x82d6a0,
        skin: '#c9956b',
        hair: '#3e2b1f',
        desk: [6, 1],
        seat: [7, 1],
        meeting: [10, 7],
        room: 'sales',
        task: 'Review sales, cost coverage and forecast evidence.',
    },
    {
        role: 'A03',
        name: 'Marketing and Growth Analyst',
        department: 'Marketing Intelligence',
        color: '#c3a1ef',
        ink: 0xc3a1ef,
        skin: '#e8bfa0',
        hair: '#5a3d2e',
        desk: [10, 1],
        seat: [11, 1],
        meeting: [10, 8],
        room: 'marketing',
        task: 'Choose evidence-linked growth experiments.',
    },
    {
        role: 'A04',
        name: 'Chief Analyst',
        department: 'Strategic Intelligence',
        color: '#f2a477',
        ink: 0xf2a477,
        skin: '#ad7852',
        hair: '#1f2228',
        desk: [14, 1],
        seat: [15, 1],
        meeting: [9, 9],
        room: 'strategy',
        task: 'Review analyst findings and request revisions when needed.',
    },
    {
        role: 'A05',
        name: 'Executive Business Strategist',
        department: 'Executive Office',
        color: '#f2cf79',
        ink: 0xf2cf79,
        skin: '#cfa281',
        hair: '#343c47',
        desk: [18, 1],
        seat: [19, 1],
        meeting: [8, 9],
        room: 'executive',
        task: 'Prioritize reviewed findings for the strategic plan.',
    },
];

export const plants: Tile[] = [
    dataStudio.planter,
    [8, 0],
    [9, 3],
    [21, 0],
    [0, 6],
    [4, 10],
    [12, 6],
    [12, 10],
    [0, 16],
    [6, 16],
    [12, 16],
    [18, 12],
];
export const conference: Tile = [8, 7];
export const presentationScreen: Tile = [6, 8];
export const presentationLength = 2;
export const presentationFace = 0.672;
export const presentationDepth = presentationFace + presentationLength / 2;
export const presentationBoard: Tile = [
    presentationScreen[0],
    presentationScreen[1] + 1,
];
export const opsMonitor: Tile = [3, 6];
export const kitchenCounterRow = 6;
export const kitchenDiningTable: Tile = [18, 9];
export const loungeTelevision: Tile = [7, 15];
export const loungeSofa: Tile = [11, 14];
export const gardenBench: Tile = [5, 14];
export const operations: Tile = [2, 8];
export const building: Bounds = [0, 0, columns, rows];
export const arrivalLanding = {
    id: 'west-arrival-landing',
    bounds: [-1, 8, 0, 9] as Bounds,
    ground: [0, 9] as Tile,
    threshold: [
        [-1, 8],
        [0, 8],
    ] as const,
    origin: [0.5, 1] as const,
};
export const arrival: readonly Tile[] = [arrivalLanding.threshold[0]];
export const entryTile = arrival[0];

export const operationsSofa: Tile = [0, 10];
export const sofaCushions = [
    { start: 0.04, end: 0.72, cushion: 0.19, width: 0.52 },
    { start: 0.72, end: 1.28, cushion: 0.735, width: 0.53 },
    { start: 1.28, end: 1.96, cushion: 1.29, width: 0.52 },
] as const;
export const sofaSeatTop = 12.8;
const sofaSeatInset = 0.24;

function sofaPoint(
    [c, r]: Tile,
    vertical: boolean,
    u: number,
    v: number,
): Tile {
    return vertical ? [c + v, r + u] : [c + u, r + v];
}

export function sofaDepth(
    tile: Tile,
    vertical: boolean,
    index: number,
    layer: 'base' | 'back',
) {
    const { cushion, width } = sofaCushions[index];
    return groundDepth(
        sofaPoint(
            tile,
            vertical,
            cushion + width / 2,
            layer === 'base' ? 0.16 : 0.78,
        ),
    );
}

function sofaSeatPosition(tile: Tile, vertical: boolean, index: number) {
    const { cushion, width } = sofaCushions[index];
    return sofaPoint(tile, vertical, cushion + width / 2, sofaSeatInset);
}

// The seated atlas puts the top of the legs 11 pixels above the sprite origin.
const sofaSeatHeight = sofaSeatTop - 11;
export const operationsSeat = {
    tile: [3, 8] as Tile,
    position: [3.27, 8.52] as Tile,
    face: operations,
    height: 2,
    kind: 'office',
} as const;
export const sofaApproaches: readonly Spot[] = [
    { tile: [0, 9], face: operationsSofa },
    { tile: [1, 9], face: [1, 10] },
];
export const gardenBed = {
    tile: [1, 15] as Tile,
    span: 3,
    soil: [1.13, 15.23, 3.87, 15.77] as Bounds,
    soilHeight: 9,
    roots: [
        [1.48, 15.48, 9],
        [2.48, 15.48, 9],
        [3.52, 15.53, 9],
    ] as const,
};
export const receptionClock = {
    edge: [
        [0, 7],
        [-1, 7],
    ] as const,
    position: [0.023, 7.49, 34] as const,
};
export const dataWallArt = {
    edge: [
        [0, 1],
        [-1, 1],
    ] as const,
    position: [0.01, 1.5, 34] as const,
};
export const conferenceWallArt = [
    {
        edge: [
            [8, 5],
            [8, 6],
        ] as const,
        kind: 'mountain' as const,
    },
    {
        edge: [
            [9, 5],
            [9, 6],
        ] as const,
        kind: 'forest-left' as const,
    },
    {
        edge: [
            [10, 5],
            [10, 6],
        ] as const,
        kind: 'forest-right' as const,
    },
    {
        edge: [
            [11, 5],
            [11, 6],
        ] as const,
        kind: 'abstract' as const,
    },
] as const;
export const coffeeCupAt = ([c, r]: Tile) => [c + 0.48, r + 0.584, 26] as const;
export const receptionSign = { position: [2.56, 8.879, 11] as const };

export type FixtureKind =
    | 'range'
    | 'prep'
    | 'coffee'
    | 'table'
    | 'sofa'
    | 'shelf'
    | 'arcade'
    | 'garden'
    | 'server'
    | 'board'
    | 'cabinet'
    | 'screen'
    | 'opsMonitor'
    | 'chair'
    | 'fridge'
    | 'water'
    | 'sink'
    | 'microwave'
    | 'tv'
    | 'pool'
    | 'chess'
    | 'console'
    | 'bench'
    | 'display'
    | 'sideTable';
type Fixture = {
    kind: FixtureKind;
    tile: Tile;
    room: Room;
    span?: number;
    depth?: number;
};

export const fixtures: readonly Fixture[] = [
    { kind: 'server', tile: dataStudio.server.tile, room: 'data' },
    { kind: 'shelf', tile: dataStudio.shelf.tile, room: 'data' },
    { kind: 'cabinet', tile: dataStudio.cabinet.tile, room: 'data' },
    { kind: 'board', tile: [5, 2], room: 'sales' },
    { kind: 'cabinet', tile: [8, 2], room: 'sales' },
    { kind: 'board', tile: [12, 1], room: 'marketing' },
    { kind: 'display', tile: [12, 3], room: 'marketing' },
    { kind: 'shelf', tile: [13, 3], room: 'strategy' },
    { kind: 'board', tile: [16, 1], room: 'strategy' },
    { kind: 'cabinet', tile: [16, 3], room: 'strategy' },
    { kind: 'board', tile: [21, 1], room: 'executive' },
    { kind: 'shelf', tile: [17, 2], room: 'executive' },
    { kind: 'chair', tile: [17, 4], room: 'executive' },
    { kind: 'cabinet', tile: [21, 3], room: 'executive' },
    { kind: 'opsMonitor', tile: opsMonitor, room: 'reception', span: 2 },
    { kind: 'chair', tile: [0, 7], room: 'reception' },
    { kind: 'sofa', tile: operationsSofa, room: 'reception', span: 2 },
    { kind: 'sideTable', tile: [3, 10], room: 'reception' },
    {
        kind: 'screen',
        tile: presentationScreen,
        room: 'conference',
        depth: presentationLength,
    },
    { kind: 'fridge', tile: [14, kitchenCounterRow], room: 'kitchen' },
    { kind: 'range', tile: [15, kitchenCounterRow], room: 'kitchen' },
    { kind: 'prep', tile: [16, kitchenCounterRow], room: 'kitchen' },
    { kind: 'water', tile: [17, kitchenCounterRow], room: 'kitchen' },
    {
        kind: 'coffee',
        tile: [18, kitchenCounterRow],
        room: 'kitchen',
        span: 2,
    },
    { kind: 'sink', tile: [20, kitchenCounterRow], room: 'kitchen' },
    { kind: 'microwave', tile: [21, kitchenCounterRow], room: 'kitchen' },
    { kind: 'table', tile: kitchenDiningTable, room: 'kitchen', span: 2 },
    {
        kind: 'garden',
        tile: gardenBed.tile,
        room: 'garden',
        span: gardenBed.span,
    },
    { kind: 'bench', tile: gardenBench, room: 'garden', depth: 2 },
    { kind: 'sofa', tile: loungeSofa, room: 'lounge', depth: 2 },
    { kind: 'shelf', tile: [7, 13], room: 'lounge' },
    { kind: 'shelf', tile: [11, 12], room: 'lounge' },
    { kind: 'table', tile: [9, 15], room: 'lounge' },
    { kind: 'tv', tile: loungeTelevision, room: 'lounge' },
    { kind: 'arcade', tile: [13, 12], room: 'recreation' },
    { kind: 'arcade', tile: [14, 12], room: 'recreation' },
    { kind: 'shelf', tile: [17, 12], room: 'recreation' },
    { kind: 'console', tile: [20, 12], room: 'recreation' },
    { kind: 'pool', tile: [14, 15], room: 'recreation', span: 2 },
    { kind: 'chess', tile: [20, 15], room: 'recreation' },
];

export const fixtureKey = (fixture: Fixture) =>
    `object:${fixture.kind}-${tileKey(fixture.tile)}` as const;
export const fixtureNames: Record<FixtureKind, string> = {
    range: 'Cooking range',
    prep: 'Preparation counter',
    coffee: 'Coffee station',
    table: 'Table',
    sofa: 'Sofa',
    shelf: 'Bookshelf',
    arcade: 'Arcade cabinet',
    garden: 'Planter bed',
    server: 'Server rack',
    board: 'Planning board',
    cabinet: 'Report cabinet',
    screen: 'Business planning display',
    opsMonitor: 'Workflow monitor console',
    chair: 'Visitor chair',
    fridge: 'Refrigerator',
    water: 'Water dispenser',
    sink: 'Sink',
    microwave: 'Microwave',
    tv: 'Television',
    pool: 'Billiards table',
    chess: 'Chess table',
    console: 'Game console',
    bench: 'Garden bench',
    display: 'Product display',
    sideTable: 'Waiting area side table',
};

export type Spot = { tile: Tile; face?: Tile };

export const sharedSpots = {
    exchange: [
        [
            { tile: [1, 7], face: [2, 7] },
            { tile: [2, 7], face: [1, 7] },
        ],
        [
            { tile: [6, 10], face: [7, 10] },
            { tile: [7, 10], face: [6, 10] },
        ],
        [
            { tile: [11, 13], face: [12, 13] },
            { tile: [12, 13], face: [11, 13] },
        ],
        [
            { tile: [15, 5], face: [16, 5] },
            { tile: [16, 5], face: [15, 5] },
        ],
    ],
    chat: [
        [
            { tile: [6, 6], face: [8, 6] },
            { tile: [8, 6], face: [6, 6] },
        ],
        [
            { tile: [10, 13], face: [11, 13] },
            { tile: [11, 13], face: [10, 13] },
        ],
        [
            { tile: [3, 13], face: [4, 13] },
            { tile: [4, 13], face: [3, 13] },
        ],
    ],
    chess: [
        [
            { tile: [19, 15], face: [20, 15] },
            { tile: [21, 15], face: [20, 15] },
        ],
    ],
    pool: [
        [
            { tile: [14, 14], face: [14, 15] },
            { tile: [15, 16], face: [15, 15] },
        ],
    ],
} as const satisfies Record<string, readonly (readonly [Spot, Spot])[]>;

export type SharedActivity = keyof typeof sharedSpots;
export const isShared = (activity: ActivityName): activity is SharedActivity =>
    activity in sharedSpots;

export const activitySpots: Record<
    Exclude<ActivityName, SharedActivity | 'decorate'>,
    readonly Spot[]
> = {
    organize: [
        { tile: [8, 3], face: [8, 2] },
        { tile: [16, 4], face: [16, 3] },
        { tile: [21, 4], face: [21, 3] },
        { tile: dataStudio.cabinet.approach, face: dataStudio.cabinet.tile },
    ],
    board: [
        {
            tile: [presentationBoard[0] + 1, presentationBoard[1]],
            face: presentationBoard,
        },
        { tile: [5, 3], face: [5, 2] },
        { tile: [12, 2], face: [12, 1] },
        { tile: [16, 2], face: [16, 1] },
        { tile: [21, 2], face: [21, 1] },
    ],
    cleanCup: [{ tile: [20, 7], face: [20, 6] }],
    clock: [{ tile: [1, 7], face: receptionClock.edge[0] }],
    walk: [
        { tile: [3, 5] },
        { tile: [12, 5] },
        { tile: [18, 5] },
        { tile: [3, 9] },
        { tile: [4, 13] },
        { tile: [11, 11] },
        { tile: [1, 8] },
    ],
    coffee: [
        { tile: [18, 7], face: [18, 6] },
        { tile: [19, 7], face: [19, 6] },
    ],
    hydrate: [{ tile: [17, 7], face: [17, 6] }],
    collectFood: [{ tile: [14, 7], face: [14, 6] }],
    cook: [
        { tile: [15, 7], face: [15, 6] },
        { tile: [16, 7], face: [16, 6] },
    ],
    eat: [
        { tile: [18, 10], face: [18, 9] },
        { tile: [20, 9], face: [19, 9] },
        { tile: [17, 9], face: [18, 9] },
    ],
    read: [
        { tile: [8, 13], face: [7, 13] },
        { tile: [11, 13], face: [11, 12] },
        { tile: dataStudio.shelf.approach, face: dataStudio.shelf.tile },
        { tile: [14, 3], face: [13, 3] },
        { tile: [18, 2], face: [17, 2] },
        { tile: [17, 13], face: [17, 12] },
    ],
    play: [
        { tile: [13, 13], face: [13, 12] },
        { tile: [14, 13], face: [14, 12] },
    ],
    console: [
        { tile: [20, 13], face: [20, 12] },
        { tile: [19, 13], face: [20, 12] },
    ],
    tv: [
        { tile: [10, 15], face: loungeTelevision },
        { tile: [10, 14], face: loungeTelevision },
    ],
    water: [
        { tile: [1, 14], face: [1, 15] },
        { tile: [2, 14], face: [2, 15] },
        { tile: [3, 14], face: [3, 15] },
    ],
    rest: [
        { tile: [10, 14], face: loungeSofa },
        { tile: [10, 15], face: [11, 15] },
        { tile: [4, 14], face: gardenBench },
        { tile: [4, 15], face: [5, 15] },
        ...sofaApproaches,
    ],
    window: [
        { tile: [1, 0], face: [1, -1] },
        { tile: [7, 0], face: [7, -1] },
        { tile: [11, 0], face: [11, -1] },
        { tile: [15, 0], face: [15, -1] },
        { tile: [19, 0], face: [19, -1] },
        { tile: [0, 12], face: [-1, 12] },
    ],
    celebrate: stations.map(({ meeting }) => ({ tile: meeting })),
};

export const sharedBreaks = {
    coffee: [[activitySpots.coffee[0], activitySpots.coffee[1]]],
    eat: [
        [activitySpots.eat[0], activitySpots.eat[1]],
        [activitySpots.eat[2], activitySpots.eat[0]],
    ],
    read: [
        [
            { tile: [8, 13], face: [7, 13] },
            { tile: [8, 12], face: [7, 13] },
        ],
    ],
    rest: [
        [activitySpots.rest[0], activitySpots.rest[1]],
        [sofaApproaches[0], sofaApproaches[1]],
    ],
    play: [[activitySpots.play[0], activitySpots.play[1]]],
    water: [[activitySpots.water[0], activitySpots.water[1]]],
    walk: [
        [
            { tile: [3, 13], face: [4, 13] },
            { tile: [4, 13], face: [3, 13] },
        ],
    ],
} as const satisfies Record<string, readonly (readonly [Spot, Spot])[]>;
export type SharedBreak = keyof typeof sharedBreaks;
export const isSharedBreak = (
    activity: ActivityName,
): activity is SharedBreak => activity in sharedBreaks;

export function extraSocialSpot(
    activity: ActivityName,
    [first, second]: readonly [Spot, Spot],
): Spot | undefined {
    switch (activity) {
        case 'chat':
            if (sameTile(first.tile, [6, 6]))
                return { tile: [7, 8], face: [7, 7] };
            if (sameTile(first.tile, [10, 13]))
                return { tile: [12, 13], face: first.tile };
            return undefined;
        case 'coffee':
            return { tile: [19, 8], face: [19, 7] };
        case 'eat':
            return activitySpots.eat.find(
                (spot) => spot !== first && spot !== second,
            );
        case 'chess':
            return { tile: [20, 14], face: [20, 15] };
        default:
            return undefined;
    }
}

export function objectAt(tile?: Tile) {
    if (!tile) return undefined;
    return fixtures.find(
        ({ tile: [c, r], span = 1, depth = 1 }) =>
            tile[1] >= r &&
            tile[1] < r + depth &&
            tile[0] >= c &&
            tile[0] < c + span,
    );
}

const grid = new Map<string, Room>();
for (const id of roomIds) {
    const [x, y, w, h] = rooms[id].bounds;
    for (let r = y; r < y + h; r++)
        for (let c = x; c < x + w; c++) grid.set(tileKey([c, r]), id);
}

export const roomAt = (tile: Tile) => grid.get(tileKey(tile));
export const inside = ([c, r]: Tile) =>
    c >= building[0] && c < building[2] && r >= building[1] && r < building[3];
export const isFloor = (tile: Tile) =>
    inside(tile) || arrival.some((step) => sameTile(tile, step));
export type Edge = readonly [Tile, Tile];
export type Connection = {
    id: string;
    room: Room;
    side: 'arrival' | 'north hall' | 'south hall';
    type: 'door' | 'open';
    edges: readonly Edge[];
};

export const connections: readonly Connection[] = [
    {
        id: 'D01',
        room: 'reception',
        side: 'arrival',
        type: 'door',
        edges: [arrivalLanding.threshold],
    },
    {
        id: 'D02',
        room: 'data',
        side: 'north hall',
        type: 'door',
        edges: [
            [
                [2, 4],
                [2, 5],
            ],
        ],
    },
    {
        id: 'D03',
        room: 'sales',
        side: 'north hall',
        type: 'door',
        edges: [
            [
                [7, 4],
                [7, 5],
            ],
        ],
    },
    {
        id: 'D04',
        room: 'marketing',
        side: 'north hall',
        type: 'door',
        edges: [
            [
                [11, 4],
                [11, 5],
            ],
        ],
    },
    {
        id: 'D05',
        room: 'strategy',
        side: 'north hall',
        type: 'door',
        edges: [
            [
                [15, 4],
                [15, 5],
            ],
        ],
    },
    {
        id: 'D06',
        room: 'executive',
        side: 'north hall',
        type: 'door',
        edges: [
            [
                [19, 4],
                [19, 5],
            ],
        ],
    },
    {
        id: 'D07',
        room: 'conference',
        side: 'north hall',
        type: 'door',
        edges: [
            [
                [7, 5],
                [7, 6],
            ],
        ],
    },
    {
        id: 'D08',
        room: 'recreation',
        side: 'south hall',
        type: 'door',
        edges: [
            [
                [16, 11],
                [16, 12],
            ],
        ],
    },
    {
        id: 'O01',
        room: 'reception',
        side: 'north hall',
        type: 'open',
        edges: [
            [
                [1, 5],
                [1, 6],
            ],
            [
                [2, 5],
                [2, 6],
            ],
        ],
    },
    {
        id: 'O02',
        room: 'kitchen',
        side: 'north hall',
        type: 'open',
        edges: [
            [
                [13, 5],
                [13, 6],
            ],
        ],
    },
    {
        id: 'O03',
        room: 'garden',
        side: 'south hall',
        type: 'open',
        edges: [
            [
                [2, 11],
                [2, 12],
            ],
            [
                [3, 11],
                [3, 12],
            ],
        ],
    },
    {
        id: 'O04',
        room: 'lounge',
        side: 'south hall',
        type: 'open',
        edges: [
            [
                [9, 11],
                [9, 12],
            ],
            [
                [10, 11],
                [10, 12],
            ],
        ],
    },
    {
        id: 'O05',
        room: 'reception',
        side: 'south hall',
        type: 'open',
        edges: [
            [
                [2, 10],
                [2, 11],
            ],
        ],
    },
    {
        id: 'O06',
        room: 'kitchen',
        side: 'south hall',
        type: 'open',
        edges: [
            [
                [13, 10],
                [13, 11],
            ],
            [
                [14, 10],
                [14, 11],
            ],
        ],
    },
];
export const connectionAt = new Map(
    connections.flatMap((connection) =>
        connection.edges.map(
            ([a, b]) => [barrierKey(a, b), connection] as const,
        ),
    ),
);
export const openings = connections
    .filter(({ type }) => type === 'open')
    .flatMap(({ edges }) => edges);
const glassEdges = new Set<string>();
const rearWindowColumns = new Set([1, 2, 6, 7, 10, 11, 14, 15, 18, 19]);
const westWindowRows = new Set([2, 6, 12, 13, 15]);

export type Wall = {
    key: string;
    a: Tile;
    b: Tile;
    start: Tile;
    end: Tile;
    door: boolean;
    exterior: boolean;
    rear: boolean;
    kind: 'glass' | 'plaster' | 'window' | 'oak';
    connection?: Connection;
    sill?: number;
};
export const walls: Wall[] = [];
const wallByKey = new Map<string, Wall>();

function registerWall(
    a: Tile,
    b: Tile,
    start: Tile,
    end: Tile,
    exterior = false,
) {
    if (!exterior && roomAt(a) === roomAt(b)) return;
    const key = barrierKey(a, b);
    const connection = connectionAt.get(key);
    if (connection?.type === 'open') return;
    const door = connection?.type === 'door';
    const rear = exterior && (b[0] < 0 || b[1] < 0);
    const window =
        exterior &&
        ((b[1] < 0 && rearWindowColumns.has(a[0])) ||
            (b[0] < 0 && westWindowRows.has(a[1])) ||
            (b[1] === rows && (a[0] === 8 || a[0] === 9)));
    const sill =
        window && a[1] === 0 && roomAt(a) === 'kitchen' ? 34 : undefined;
    const suite = roomAt(a) ?? roomAt(b);
    const kind = door
        ? 'oak'
        : window
          ? 'window'
          : glassEdges.has(key)
            ? 'glass'
            : suite === 'executive' || suite === 'reception'
              ? 'oak'
              : 'plaster';
    const wall: Wall = {
        key,
        a,
        b,
        start,
        end,
        door,
        exterior,
        rear,
        kind,
        connection,
        sill,
    };
    walls.push(wall);
    wallByKey.set(key, wall);
}

for (let r = 0; r < rows; r++)
    for (let c = 0; c < columns; c++) {
        registerWall(
            [c, r],
            [c + 1, r],
            [c + 1, r],
            [c + 1, r + 1],
            c === columns - 1,
        );
        registerWall(
            [c, r],
            [c, r + 1],
            [c, r + 1],
            [c + 1, r + 1],
            r === rows - 1,
        );
        if (c === 0) registerWall([c, r], [-1, r], [c, r], [c, r + 1], true);
        if (r === 0) registerWall([c, r], [c, -1], [c, r], [c + 1, r], true);
    }

export const wallBetween = (a: Tile, b: Tile) =>
    wallByKey.get(barrierKey(a, b));

export type WallMode = 'auto' | 'full' | 'cutaway';
export function wallAlpha(wall: Wall, mode: WallMode, focus?: Room) {
    if (mode === 'full') return 1;
    if (wall.rear) return 1;
    if (mode === 'cutaway') return 0;
    if (wall.exterior || !focus) return 0;
    const a = roomAt(wall.a);
    const b = roomAt(wall.b);
    if (a === focus) return 0;
    if (b === focus) return wall.door ? 0.38 : 1;
    return 0;
}

const occupiedTiles = ([c, r]: Tile, width = 1, depth = 1): Tile[] =>
    Array.from({ length: depth }, (_, row) =>
        Array.from({ length: width }, (_, col): Tile => [c + col, r + row]),
    ).flat();

export type Placement = {
    bounds: Bounds;
    id: string;
    tile: Tile;
    collision: readonly Tile[];
    room: Room;
    ground: Tile;
    sprite: { width: number; height: number };
    origin: readonly [0.5, 1];
    facing: Tile;
    approaches: readonly Spot[];
    capacity: number;
    attachments?: Readonly<Record<string, readonly [number, number, number]>>;
};

export const allSpots: readonly Spot[] = [
    ...Object.values(activitySpots).flat(),
    ...Object.values(sharedSpots).flat(2),
    ...Object.values(sharedBreaks).flat(2),
    { tile: [3, 9], face: [3, 10] },
    {
        tile: [presentationScreen[0] + 1, presentationScreen[1]],
        face: presentationScreen,
    },
    { tile: [3, 7], face: opsMonitor },
    { tile: [4, 7], face: [4, 6] },
];

function placement(
    id: string,
    tile: Tile,
    room: Room,
    span: number,
    depth: number,
    scale: number,
    approaches?: readonly Spot[],
    details?: {
        bounds: Bounds;
        ground: Tile;
        facing: Tile;
        attachments?: Placement['attachments'];
    },
): Placement {
    const collision = occupiedTiles(tile, span, depth);
    const use =
        approaches ??
        allSpots.filter(
            (spot) =>
                spot.face &&
                collision.some((cell) => sameTile(cell, spot.face!)),
        );
    return {
        id,
        tile,
        collision,
        bounds: details?.bounds ?? [
            tile[0],
            tile[1],
            tile[0] + span,
            tile[1] + depth,
        ],
        room,
        ground: details?.ground ?? [tile[0] + span, tile[1] + depth],
        sprite: {
            width: ((span + depth) * tileWidth) / 2,
            height: ((span + depth) * tileHeight) / 2 + scale,
        },
        origin: [0.5, 1],
        facing: details
            ? [tile[0] + details.facing[0], tile[1] + details.facing[1]]
            : [tile[0], tile[1] + 1],
        approaches: use,
        capacity: new Set(use.map(({ tile }) => tileKey(tile))).size,
        attachments: details?.attachments,
    };
}

const dataFurniture = {
    cabinet: dataStudio.cabinet,
    shelf: dataStudio.shelf,
    server: dataStudio.server,
};

export const placements: readonly Placement[] = [
    ...fixtures.map((fixture) => {
        const sample =
            fixture.room === 'data'
                ? dataFurniture[fixture.kind as keyof typeof dataFurniture]
                : undefined;
        return placement(
            fixtureKey(fixture),
            fixture.tile,
            fixture.room,
            fixture.span ?? 1,
            fixture.depth ?? 1,
            ['server', 'shelf', 'fridge', 'screen', 'arcade'].includes(
                fixture.kind,
            )
                ? 52
                : 36,
            sample ? [{ tile: sample.approach, face: sample.tile }] : undefined,
            sample ??
                (fixture.kind === 'screen'
                    ? {
                          bounds: [
                              presentationScreen[0] + 0.32,
                              presentationScreen[1] + 0.08,
                              presentationScreen[0] + 0.8,
                              presentationScreen[1] + presentationLength - 0.08,
                          ],
                          ground: [
                              presentationScreen[0] + presentationFace,
                              presentationScreen[1] + presentationLength / 2,
                          ],
                          facing: [1, 0],
                      }
                    : fixture.kind === 'shelf'
                      ? bookcaseAt(fixture.tile)
                      : undefined),
        );
    }),
    ...stations.map((station) =>
        placement(
            `desk:${station.role}`,
            station.desk,
            station.room,
            station.room === 'data' ? dataStudio.workstation.size[0] : 1,
            station.room === 'data' ? dataStudio.workstation.size[1] : 1,
            44,
            [{ tile: station.seat, face: station.desk }],
            workstationAt(station.desk),
        ),
    ),
    ...plants.map((tile) =>
        placement(`planter:${tileKey(tile)}`, tile, roomAt(tile)!, 1, 1, 43),
    ),
    placement(
        'conference-table',
        conference,
        'conference',
        2,
        2,
        45,
        activitySpots.celebrate,
    ),
    placement(
        'reception-desk',
        operations,
        'reception',
        1,
        1,
        44,
        [operationsSeat],
        workstationAt(operations),
    ),
];

export const blockedKeys = new Set(
    placements.flatMap(({ collision }) => collision.map(tileKey)),
);

export function groundDepth(ground: Tile, layer = 0) {
    return ground[0] + ground[1] + layer;
}

export type Seating =
    | 'office'
    | 'meeting'
    | 'dining'
    | 'sofa'
    | 'bench'
    | 'game'
    | 'lounge';
export type Seat = {
    tile: Tile;
    face: Tile;
    position: Tile;
    height: number;
    kind: Seating;
};
export const meetingSeats: readonly Seat[] = [
    {
        tile: [7, 7],
        face: [8, 7],
        position: [7.67, 7.47],
        height: 2,
        kind: 'meeting',
    },
    {
        tile: [10, 7],
        face: [9, 7],
        position: [10.3, 7.47],
        height: 2,
        kind: 'meeting',
    },
    {
        tile: [10, 8],
        face: [9, 8],
        position: [10.3, 8.48],
        height: 2,
        kind: 'meeting',
    },
    {
        tile: [9, 9],
        face: [9, 8],
        position: [9.49, 9.28],
        height: 2,
        kind: 'meeting',
    },
    {
        tile: [8, 9],
        face: [8, 8],
        position: [8.48, 9.28],
        height: 2,
        kind: 'meeting',
    },
];

export const seats: readonly Seat[] = [
    operationsSeat,
    ...sofaApproaches.map(({ tile }, index): Seat => ({
        tile,
        face: [tile[0], tile[1] - 1],
        position: sofaSeatPosition(operationsSofa, false, index === 0 ? 0 : 2),
        height: sofaSeatHeight,
        kind: 'sofa',
    })),
    {
        tile: [9, 16],
        face: [9, 15],
        position: [9.5, 16.44],
        height: 4,
        kind: 'lounge',
    },
    {
        tile: [8, 16],
        face: [8, 15],
        position: [8.5, 16.44],
        height: 4,
        kind: 'lounge',
    },
    ...stations.map(({ seat, desk }): Seat => ({
        tile: seat,
        face: desk,
        position: workstationAt(desk).seat,
        height: 2,
        kind: 'office',
    })),
    ...meetingSeats,
    ...activitySpots.eat.map(({ tile, face }): Seat => ({
        tile,
        face: face!,
        position: [tile[0] + 0.5, tile[1] + 0.5],
        height: 2,
        kind: 'dining',
    })),
    ...activitySpots.rest
        .filter(({ face }) => face?.[1] !== operationsSofa[1])
        .map(({ tile }): Seat => ({
            tile,
            face: [tile[0] - 1, tile[1]],
            position:
                tile[0] === gardenBench[0] - 1
                    ? [tile[0] + 1.24, tile[1] + 0.5]
                    : sofaSeatPosition(
                          loungeSofa,
                          true,
                          tile[1] === loungeSofa[1] ? 0 : 2,
                      ),
            height: tile[0] === gardenBench[0] - 1 ? 5 : sofaSeatHeight,
            kind: tile[0] === gardenBench[0] - 1 ? 'bench' : 'sofa',
        })),
    ...sharedSpots.chess.flat().map(({ tile, face }): Seat => ({
        tile,
        face,
        position: [tile[0] + 0.5, tile[1] + 0.5],
        height: 2,
        kind: 'game',
    })),
];
const seatsByTile = new Map(seats.map((seat) => [tileKey(seat.tile), seat]));
export const seatAt = (tile: Tile) => seatsByTile.get(tileKey(tile));

export function doorLeaf(wall: Wall, open: number) {
    const [c, r] = wall.start;
    const alongColumn = c === wall.end[0];
    const axis = alongColumn ? 0 : 1;
    const roomTile = roomAt(wall.a) === wall.connection?.room ? wall.a : wall.b;
    const side = roomTile[axis] < wall.start[axis] ? -1 : 1;
    const angle = (Math.PI / 2) * open;
    const hinge: Tile = [
        c + (alongColumn ? 0 : 0.09),
        r + (alongColumn ? 0.09 : 0),
    ];
    const width = 0.82;
    const straight = Math.cos(angle) * width;
    const inward = Math.sin(angle) * width * side;
    const tip: Tile = [
        hinge[0] + (alongColumn ? inward : straight),
        hinge[1] + (alongColumn ? straight : inward),
    ];
    return { hinge, tip, roomTile };
}

export function project(column: number, row: number, height = 0) {
    return {
        x: 590 + ((column - row) * tileWidth) / 2,
        y: 73 + ((column + row) * tileHeight) / 2 - height,
    };
}

const distance = (a: Tile, b: Tile) =>
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
const directions: Tile[] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
];

// Precompute static topology once. A* still checks live agent occupancy on each search.
const neighbors = new Map<string, readonly Tile[]>();
for (let r = 0; r < rows; r++)
    for (let c = arrivalLanding.bounds[0]; c < columns; c++) {
        const tile: Tile = [c, r];
        if (!isFloor(tile) || blockedKeys.has(tileKey(tile))) continue;
        neighbors.set(
            tileKey(tile),
            directions.flatMap(([dx, dy]) => {
                const next = [c + dx, r + dy] as const;
                const wall = wallBetween(tile, next);
                return !isFloor(next) ||
                    blockedKeys.has(tileKey(next)) ||
                    (wall && !wall.door)
                    ? []
                    : [next];
            }),
        );
    }

export const adjacentFloor = (tile: Tile) => neighbors.get(tileKey(tile)) ?? [];

export function canStepBetween(from: Tile, to: Tile) {
    if (Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1]) !== 1)
        return false;
    return adjacentFloor(from).some((tile) => sameTile(tile, to));
}

export function findPath(
    start: Tile,
    target: Tile,
    occupied?: ReadonlySet<string>,
): Tile[] {
    if (!neighbors.has(tileKey(target)) || occupied?.has(tileKey(target)))
        return [];
    const open = [
        { tile: start, distance: 0, estimate: distance(start, target) },
    ];
    const parents = new Map<string, Tile>();
    const costs = new Map([[tileKey(start), 0]]);
    while (open.length) {
        open.sort((a, b) => a.estimate - b.estimate || b.distance - a.distance);
        const current = open.shift();
        if (!current || current.distance !== costs.get(tileKey(current.tile)))
            continue;
        if (sameTile(current.tile, target)) {
            const path: Tile[] = [];
            let tile: Tile | undefined = current.tile;
            while (tile && !sameTile(tile, start)) {
                path.push(tile);
                tile = parents.get(tileKey(tile));
            }
            return path.reverse();
        }
        for (const tile of neighbors.get(tileKey(current.tile)) ?? []) {
            const key = tileKey(tile);
            if (occupied?.has(key)) continue;
            const seatPenalty =
                seatsByTile.has(key) && !sameTile(tile, target) ? 2 : 0;
            const next =
                current.distance +
                (wallBetween(current.tile, tile)?.door ? 1.3 : 1) +
                seatPenalty;
            if (next >= (costs.get(key) ?? Infinity)) continue;
            parents.set(key, current.tile);
            costs.set(key, next);
            open.push({
                tile,
                distance: next,
                estimate: next + distance(tile, target),
            });
        }
    }
    return [];
}

export type OfficeIssue = {
    code: string;
    category:
        | 'architecture'
        | 'placement'
        | 'support'
        | 'navigation'
        | 'interaction';
    severity: 'error' | 'warning';
    room?: Room;
    object: string;
    coordinates: Tile;
    description: string;
    correction: string;
};

export function placementIssues(objects: readonly Placement[] = placements) {
    const issues: OfficeIssue[] = [];
    const occupancy = new Map<string, string>();
    const seating = new Set<string>();
    const thresholdTiles = new Set(
        connections.flatMap(({ edges }) =>
            edges.flatMap((edge) => edge.map(tileKey)),
        ),
    );
    const report = (
        code: string,
        object: Pick<Placement, 'id' | 'room'>,
        coordinates: Tile,
        detail: string,
        correction: string,
    ) => {
        issues.push({
            code,
            category: 'placement',
            severity: 'error',
            room: object.room,
            object: object.id,
            coordinates,
            description: `${object.id} ${detail} at ${tileKey(coordinates)}`,
            correction,
        });
    };
    for (const object of objects) {
        const [left, back, right, front] = object.bounds;
        if (
            !object.bounds.every(Number.isFinite) ||
            right <= left ||
            front <= back
        ) {
            report(
                'invalid-bounds',
                object,
                object.tile,
                'has invalid physical bounds',
                'Set finite positive world dimensions',
            );
        } else {
            if (
                left < building[0] ||
                back < building[1] ||
                right > building[2] ||
                front > building[3]
            ) {
                report(
                    'beyond-envelope',
                    object,
                    [left, back],
                    'extends outside the building',
                    'Move the object inside the exterior wall',
                );
            }
            for (let r = Math.floor(back); r < Math.ceil(front); r++)
                for (let c = Math.floor(left); c < Math.ceil(right); c++) {
                    if (
                        !object.collision.some((tile) =>
                            sameTile(tile, [c, r]),
                        ) ||
                        roomAt([c, r]) !== object.room
                    )
                        report(
                            'unreserved-footprint',
                            object,
                            [c, r],
                            'extends beyond its reserved footprint',
                            'Match the collision envelope to the physical bounds',
                        );
                }
            for (const wall of walls) {
                const [x, y] = wall.start;
                const vertical = x === wall.end[0];
                const crosses = vertical
                    ? left < x && x < right && back < y + 1 && front > y
                    : back < y && y < front && left < x + 1 && right > x;
                if (crosses)
                    report(
                        'wall-intersection',
                        object,
                        [x, y],
                        `intersects wall ${wall.key}`,
                        'Move the object away from the wall plane',
                    );
            }
        }
        for (const tile of object.collision) {
            const key = tileKey(tile);
            const other = occupancy.get(key);
            if (other)
                report(
                    'overlapping-reservations',
                    object,
                    tile,
                    `overlaps ${other}`,
                    'Reserve a separate floor tile',
                );
            if (roomAt(tile) !== object.room)
                report(
                    'room-mismatch',
                    object,
                    tile,
                    `extends beyond ${object.room}`,
                    'Assign the correct room or relocate the object',
                );
            if (thresholdTiles.has(key))
                report(
                    'threshold-obstruction',
                    object,
                    tile,
                    'blocks a threshold',
                    'Keep both threshold tiles clear of fixtures',
                );
            occupancy.set(key, object.id);
        }
        for (const { tile, face } of object.approaches) {
            if (!findPath(entryTile, tile).length)
                report(
                    'unreachable-approach',
                    object,
                    tile,
                    'has no route',
                    'Provide a clear approach from the main circulation route',
                );
            const wall = face && wallBetween(tile, face);
            if (wall && !wall.door)
                report(
                    'blocked-reach',
                    object,
                    tile,
                    'reaches through a wall',
                    'Move the approach onto the accessible side',
                );
        }
        for (const [anchor, [c, r]] of Object.entries(
            object.attachments ?? {},
        )) {
            if (
                !object.collision.some((tile) =>
                    sameTile(tile, [Math.floor(c), Math.floor(r)]),
                )
            )
                report(
                    'attachment-envelope',
                    object,
                    [c, r],
                    `attachment ${anchor} is outside its footprint`,
                    'Fit the attachment within the fixture footprint',
                );
        }
    }
    for (const seat of seats) {
        const key = tileKey(seat.tile);
        const object = {
            id: `${seat.kind} seat`,
            room: roomAt(seat.tile) ?? 'reception',
        };
        if (seating.has(key))
            report(
                'duplicate-seat',
                object,
                seat.tile,
                'shares a reserved seat tile',
                'Give each chair its own reservation',
            );
        seating.add(key);
        if (blockedKeys.has(key) || !findPath(entryTile, seat.tile).length)
            report(
                'obstructed-seat',
                object,
                seat.tile,
                'is obstructed',
                'Clear the seat approach',
            );
    }
    return issues;
}

export function placementProblems(objects: readonly Placement[] = placements) {
    return placementIssues(objects).map(({ description }) => description);
}

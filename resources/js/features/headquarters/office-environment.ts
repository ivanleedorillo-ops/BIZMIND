import { bookcaseAt, workstationAt } from './office-data-layout';
import type { Bounds } from './office-data-layout';
import {
    arrivalLanding,
    coffeeCupAt,
    dataWallArt,
    gardenBed,
    kitchenCounterRow,
    operations,
    placements,
    receptionClock,
    receptionSign,
    stations,
    tileKey,
} from './office-map';
import type { Edge, Room, Tile } from './office-map';

export type Position = readonly [column: number, row: number, height: number];
type SupportedKind =
    | 'monitor'
    | 'keyboard'
    | 'mouse'
    | 'lamp'
    | 'book'
    | 'appliance'
    | 'cup'
    | 'rootedPlant'
    | 'pottedPlant'
    | 'sign'
    | 'clock'
    | 'artwork';
type Surface = {
    id: string;
    owner: string;
    room: Room;
    bounds: Bounds;
    accepts: readonly SupportedKind[];
} & (
    | { plane: 'top'; height: number }
    | {
          plane: 'row' | 'column';
          elevation: readonly [number, number];
          edge?: Edge;
      }
);

export type Attachment = {
    id: string;
    surface: string;
    kind: SupportedKind;
    position: Position;
    bounds: Bounds;
    height: number;
};

const centered = (c: number, r: number, w: number, d: number): Bounds => [
    c - w / 2,
    r - d / 2,
    c + w / 2,
    r + d / 2,
];
const worktops: Surface[] = [
    ...stations.map(({ role, room, desk }) => ({
        id: `desk:${role}`,
        room,
        desk,
    })),
    { id: 'reception-desk', room: 'reception' as const, desk: operations },
].map(({ id, room, desk }) => ({
    id: `${id}:worktop`,
    owner: id,
    room,
    plane: 'top',
    height: 22,
    bounds: workstationAt(desk).bounds,
    accepts: ['monitor', 'keyboard', 'mouse', 'lamp'],
}));
const workEquipment: Attachment[] = worktops.flatMap((surface) => {
    const desk =
        surface.owner === 'reception-desk'
            ? operations
            : stations.find(({ role }) => `desk:${role}` === surface.owner)!
                  .desk;
    const anchors = workstationAt(desk).attachments;
    const equipment: Attachment[] = [
        {
            id: 'monitor',
            kind: 'monitor',
            position: [anchors.primary[0] + 0.025, anchors.primary[1], 22],
            width: 0.29,
            length: 0.26,
            height: 22,
        },
        {
            id: 'keyboard',
            kind: 'keyboard',
            position: [anchors.keyboard[0], anchors.keyboard[1], 22],
            width: 0.16,
            length: 0.352,
            height: 2,
        },
        {
            id: 'mouse',
            kind: 'mouse',
            position: [anchors.mouse[0], anchors.mouse[1], 22],
            width: 0.078,
            length: 0.105,
            height: 2,
        },
        {
            id: 'lamp',
            kind: 'lamp',
            position: [anchors.lamp[0], anchors.lamp[1], 22],
            width: 0.14,
            length: 0.16,
            height: 16,
        },
        ...('secondary' in anchors
            ? [
                  {
                      id: 'secondary-monitor',
                      kind: 'monitor',
                      position: [
                          anchors.secondary[0] + 0.025,
                          anchors.secondary[1],
                          22,
                      ],
                      width: 0.29,
                      length: 0.26,
                      height: 21,
                  } as const,
              ]
            : []),
    ].map(({ id, kind, position, width, length, height }) => ({
        id: `${surface.owner}:${id}`,
        surface: surface.id,
        kind: kind as Attachment['kind'],
        position: position as Position,
        bounds: centered(position[0], position[1], width, length),
        height,
    }));
    return equipment;
});

const coffeeFixture = `object:coffee-18,${kitchenCounterRow}`;
const bedFixture = `object:garden-${tileKey(gardenBed.tile)}`;
const shelfSurfaces: Surface[] = placements
    .filter(({ id }) => id.startsWith('object:shelf-'))
    .map(({ tile: [c, r], id, room }) => {
        const side = bookcaseAt([c, r]).axis === 'column';
        return {
            id: `${id}:reference-shelf`,
            owner: id,
            room,
            plane: 'top',
            height: 31,
            accepts: ['book'],
            bounds: side
                ? [c + 0.18, r + 0.16, c + 0.66, r + 0.845]
                : [c + 0.16, r + 0.18, c + 0.845, r + 0.66],
        };
    });
const shelfBooks: Attachment[] = shelfSurfaces.map(
    ({ id, bounds: [c, r, e, f], owner }) => ({
        id: `${owner}:upper-reference-stack`,
        surface: id,
        kind: 'book',
        position: [(c + e) / 2, (r + f) / 2, 31],
        bounds: [c + 0.045, r + 0.045, e - 0.045, f - 0.045],
        height: 8,
    }),
);
const counters = [
    {
        fixture: 'coffee',
        tile: [18, kitchenCounterRow],
        span: 2,
        width: 0.72,
        length: 0.56,
        offset: [0.5, 0.47],
        height: 24,
    },
    {
        fixture: 'microwave',
        tile: [21, kitchenCounterRow],
        span: 1,
        width: 0.75,
        length: 0.58,
        offset: [0.495, 0.45],
        height: 15,
    },
    {
        fixture: 'water',
        tile: [17, kitchenCounterRow],
        span: 1,
        width: 0.48,
        length: 0.43,
        offset: [0.47, 0.445],
        height: 24,
    },
] as const;
const countertopSurfaces: Surface[] = counters.map(
    ({ fixture, tile: [c, r], span }) => ({
        id: `${fixture}:counter`,
        owner: `object:${fixture}-${c},${r}`,
        room: 'kitchen',
        plane: 'top',
        height: 24,
        bounds: [c + 0.012, r + 0.075, c + span - 0.012, r + 0.885],
        accepts: ['appliance'],
    }),
);
const applianceAttachments: Attachment[] = counters.flatMap(
    ({ fixture, tile: [c, r], span, width, length, offset, height }) =>
        Array.from({ length: span }, (_, i) => {
            const x = c + offset[0] + i;
            const y = r + offset[1];
            return {
                id: `${fixture}:appliance-${i}`,
                surface: `${fixture}:counter`,
                kind: 'appliance',
                position: [x, y, 24],
                bounds: centered(x, y, width, length),
                height,
            };
        }),
);
const brewPositions = [
    coffeeCupAt([18, kitchenCounterRow]),
    coffeeCupAt([19, kitchenCounterRow]),
];
const clockWall = 'wall:west-reception';
const printWall = 'wall:west-data';
export const surfaces: readonly Surface[] = [
    ...worktops,
    ...countertopSurfaces,
    ...shelfSurfaces,
    ...brewPositions.map(([c, r, z], i): Surface => ({
        id: `coffee:drip-tray-${i}`,
        owner: coffeeFixture,
        room: 'kitchen',
        plane: 'top',
        height: z,
        bounds: [c - 0.2, r - 0.084, c + 0.2, r + 0.107],
        accepts: ['cup'],
    })),
    {
        id: 'garden:soil',
        owner: bedFixture,
        room: 'garden',
        plane: 'top',
        height: gardenBed.soilHeight,
        bounds: gardenBed.soil,
        accepts: ['rootedPlant'],
    },
    {
        id: 'reception:fascia',
        owner: 'reception-desk',
        room: 'reception',
        plane: 'row',
        bounds: [2.31, 8.879, 2.87, 8.879],
        elevation: [3, 18],
        accepts: ['sign'],
    },
    {
        id: clockWall,
        owner: clockWall,
        room: 'reception',
        plane: 'column',
        bounds: [0, 7, 0, 8],
        elevation: [5, 52],
        edge: receptionClock.edge,
        accepts: ['clock'],
    },
    {
        id: printWall,
        owner: printWall,
        room: 'data',
        plane: 'column',
        bounds: [0, 1, 0, 2],
        elevation: [5, 52],
        edge: dataWallArt.edge,
        accepts: ['artwork'],
    },
];
export const attachments: readonly Attachment[] = [
    ...workEquipment,
    ...applianceAttachments,
    ...shelfBooks,
    ...brewPositions.map(([c, r, z], i): Attachment => ({
        id: `coffee:brew-cup-${i}`,
        surface: `coffee:drip-tray-${i}`,
        kind: 'cup',
        position: [c, r, z],
        bounds: centered(c, r, 0.13, 0.13),
        height: 6,
    })),
    ...gardenBed.roots.map(([c, r, z], i): Attachment => ({
        id: `garden:plant-${i + 1}`,
        surface: 'garden:soil',
        kind: 'rootedPlant',
        position: [c, r, z],
        bounds: centered(c, r, 0.2, 0.18),
        height: 36,
    })),
    {
        id: 'reception:wordmark',
        surface: 'reception:fascia',
        kind: 'sign',
        position: receptionSign.position,
        bounds: [2.317, 8.883, 2.804, 8.883],
        height: 8,
    },
    {
        id: 'reception:clock',
        surface: clockWall,
        kind: 'clock',
        position: receptionClock.position,
        bounds: [0.023, 7.285, 0.023, 7.695],
        height: 16,
    },
    {
        id: 'data:contour-print',
        surface: printWall,
        kind: 'artwork',
        position: dataWallArt.position,
        bounds: [0.01, 1.12, 0.01, 1.88],
        height: 20,
    },
];

export const architectureObjects = [arrivalLanding] as const;

export function pointOnSurface(tile: Tile, boundary: Bounds, margin = 0) {
    return (
        tile[0] >= boundary[0] - margin &&
        tile[1] >= boundary[1] - margin &&
        tile[0] <= boundary[2] + margin &&
        tile[1] <= boundary[3] + margin
    );
}

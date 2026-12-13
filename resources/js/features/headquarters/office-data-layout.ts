import type { Tile } from './office-map';

type SurfacePoint = readonly [column: number, row: number, height: number];
export type Bounds = readonly [
    left: number,
    back: number,
    right: number,
    front: number,
];

export const dataStudio = {
    workstation: {
        tile: [1, 1] as Tile,
        size: [1, 2] as const,
        approach: [2, 1] as Tile,
        seat: [2.23, 1.55] as Tile,
        facing: [1, 0] as Tile,
        ground: [1.94, 2.77] as Tile,
        keyboardGround: [1.94, 1.99] as Tile,
        bounds: [1.07, 1.12, 1.94, 2.77] as Bounds,
        attachments: {
            primary: [1.44, 1.5, 39] as SurfacePoint,
            secondary: [1.43, 2.2, 38] as SurfacePoint,
            keyboard: [1.73, 1.52, 23] as SurfacePoint,
            mouse: [1.82, 1.24, 23] as SurfacePoint,
            lamp: [1.27, 2.56, 35] as SurfacePoint,
        },
    },
    shelf: {
        tile: [0, 3] as Tile,
        approach: [1, 3] as Tile,
        facing: [1, 0] as Tile,
        ground: [0.71, 3.94] as Tile,
        bounds: [0.056, 3.077, 0.715, 3.931] as Bounds,
    },
    cabinet: {
        tile: [3, 0] as Tile,
        approach: [3, 1] as Tile,
        facing: [0, 1] as Tile,
        ground: [3.94, 0.78] as Tile,
        bounds: [3.081, 0.093, 3.89, 0.941] as Bounds,
    },
    server: {
        tile: [4, 0] as Tile,
        approach: [4, 1] as Tile,
        facing: [0, 1] as Tile,
        ground: [4.92, 0.74] as Tile,
        bounds: [4.081, 0.093, 4.89, 0.721] as Bounds,
    },
    planter: [0, 4] as Tile,
} as const;

export function workstationAt([c, r]: Tile) {
    if (
        c === dataStudio.workstation.tile[0] &&
        r === dataStudio.workstation.tile[1]
    )
        return dataStudio.workstation;
    return {
        bounds: [c + 0.05, r + 0.09, c + 0.96, r + 0.91] as Bounds,
        ground: [c + 0.96, r + 0.91] as Tile,
        keyboardGround: [c + 0.96, r + 0.91] as Tile,
        seat: [c + 1.25, r + 0.55] as Tile,
        facing: [1, 0] as Tile,
        attachments: {
            primary: [c + 0.42, r + 0.52, 39] as SurfacePoint,
            keyboard: [c + 0.76, r + 0.53, 23] as SurfacePoint,
            mouse: [c + 0.83, r + 0.23, 23] as SurfacePoint,
            lamp: [c + 0.23, r + 0.78, 36] as SurfacePoint,
        },
    };
}

export function bookcaseAt([c, r]: Tile) {
    const axis =
        c === 0 || (c >= 10 && r < 10) || (c === 13 && r === 16)
            ? 'column'
            : 'row';
    const side = axis === 'column';
    const depth = side ? c : r;
    const along = (side ? r : c) + 0.1;
    return {
        axis,
        depth,
        along,
        facing: (side ? [1, 0] : [0, 1]) as Tile,
        ground: (side ? [c + 0.71, r + 0.94] : [c + 0.94, r + 0.71]) as Tile,
        bounds: (side
            ? [c + 0.056, r + 0.077, c + 0.715, r + 0.931]
            : [c + 0.077, r + 0.056, c + 0.931, r + 0.715]) as Bounds,
    } as const;
}

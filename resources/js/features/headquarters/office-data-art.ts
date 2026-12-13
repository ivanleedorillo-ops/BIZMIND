import { bookcaseAt, dataStudio } from './office-data-layout';
import {
    box,
    line,
    polygon,
    tile,
    front,
    panel,
    trim,
} from './office-geometry';
import type { Graphics, Palette } from './office-geometry';
import { project } from './office-map';
import type { Tile } from './office-map';

const oak: Palette = [0xe5c592, 0x9e7651, 0xbd9567];
const walnut: Palette = [0xab815e, 0x654a38, 0x8c6248];
const iron: Palette = [0x5d737a, 0x2d3b47, 0x405660];
const graphite: Palette = [0x384e5a, 0x1d2d3a, 0x293d49];
const linen: Palette = [0xe4dcca, 0xa6a594, 0xc5c6b4];
const chairMesh: Palette = [0x5b777a, 0x344c56, 0x46646b];
const shelfFront = 0.692;
const cabinetFront = 0.721;
const cabinetSide = 0.081;

export function drawAshFloor(
    g: Graphics,
    [c, r, width, length]: readonly [number, number, number, number],
    color: number,
) {
    const shades = [
        color,
        color + 0x070809,
        color - 0x050505,
        color + 0x0c0d0e,
        color + 0x020304,
    ];
    tile(g, c, r, width, length, 0, color - 0x201c19);
    for (let row = 0; row < length * 3; row++) {
        const offset = (row % 3) * 0.47;
        for (let start = -offset; start < width; start += 1.52) {
            const left = Math.max(0, start) + 0.008;
            const right = Math.min(width, start + 1.52) - 0.008;
            if (right <= left) continue;
            tile(
                g,
                c + left,
                r + row / 3 + 0.007,
                right - left,
                1 / 3 - 0.014,
                0,
                shades[(row + Math.floor((start + 1) * 3)) % shades.length],
            );
            tile(
                g,
                c + left + (right - left) * 0.16,
                r + row / 3 + 0.09,
                (right - left) * 0.51,
                0.012,
                0.05,
                0xe6d0ac,
                0.55,
            );
        }
    }
}

export function drawDataFloor(g: Graphics) {
    drawAshFloor(g, [0, 0, 5, 5], 0xc9ae8e);
    tile(g, 0.81, 0.78, 2.33, 2.11, 0.4, 0x56656a, 0.44);
    tile(g, 0.86, 0.83, 2.23, 2.02, 0.5, 0xc2ae83);
    tile(g, 0.92, 0.89, 2.11, 1.9, 0.6, 0x44696b);
    for (let i = 0; i < 15; i++) {
        const c = 0.91 + i * 0.147;
        tile(g, c, 0.77, 0.026, 0.075, 0.5, 0xe1cda6);
        tile(g, c, 2.84, 0.026, 0.075, 0.5, 0xe1cda6);
    }
    for (const [c, r] of [
        [2.74, 1.11],
        [2.74, 2.49],
        [1.05, 2.49],
    ]) {
        polygon(g, 0xb7ad88, [
            project(c - 0.08, r),
            project(c, r - 0.13),
            project(c + 0.08, r),
            project(c, r + 0.13),
        ]);
        tile(g, c - 0.025, r - 0.025, 0.05, 0.05, 0.8, 0x44696b);
    }
    for (const edge of [0.93, 2.72]) {
        tile(g, 0.95, edge, 2.04, 0.035, 0.7, 0xb4ada0, 0.8);
        tile(g, 0.95, edge + 0.077, 2.04, 0.018, 0.7, 0x829696, 0.8);
    }
    for (let stripe = 0; stripe < 10; stripe++)
        tile(g, 0.97 + stripe * 0.2, 1.01, 0.021, 1.63, 0.7, 0x334f56, 0.22);

    // Short daylight patches follow the rear window bays and stop at the workstation.
    for (const start of [1.13, 1.65, 2.17]) {
        polygon(
            g,
            0xffeac1,
            [
                project(start, 0.1),
                project(start + 0.34, 0.1),
                project(start + 0.78, 0.77),
                project(start + 0.45, 0.77),
            ],
            0.14,
        );
    }
}

export function drawStudioMonitor(
    g: Graphics,
    anchor: readonly [number, number, number],
    wide: number,
    accent: number,
    content: 'chart' | 'editor' | 'swatches' = anchor ===
    dataStudio.workstation.attachments.secondary
        ? 'editor'
        : 'chart',
) {
    const [c, r, z] = anchor;
    const left = r - wide / 2;
    const base = z - 12;
    tile(g, c - 0.12, r - 0.17, 0.31, 0.34, 22.5, 0x493d35, 0.3);
    box(g, c - 0.12, r - 0.13, 0.29, 0.26, 22, 2, graphite);
    box(g, c - 0.09, r - 0.046, 0.078, 0.092, 24, base - 24 + 7, iron);
    box(g, c - 0.071, left, 0.085, wide, base, 17, graphite);
    const face = front('column', c + 0.016, left);
    panel(g, face, 0.036, wide - 0.036, base + 2, base + 15, 0x27424e);
    panel(g, face, 0.05, wide - 0.049, base + 12, base + 14, 0x3a666d);
    if (content === 'swatches') {
        for (const [i, color] of [0xe0a789, 0x9ac4b0, 0xad9bb9].entries())
            panel(
                g,
                face,
                0.08 + i * 0.13,
                0.19 + i * 0.13,
                base + 4,
                base + 10,
                color,
            );
    } else if (content === 'editor') {
        panel(g, face, 0.055, 0.155, base + 3, base + 12, 0x405763);
        for (const [i, length] of [0.19, 0.11, 0.24, 0.16].entries()) {
            trim(
                g,
                face,
                base + 11 - i * 2,
                i % 2 ? 0xd8c29a : accent,
                0.18,
                0.18 + length,
            );
        }
    } else
        for (const [i, level] of [0.06, 0.16, 0.26, 0.36].entries()) {
            const u = level + 0.016;
            if (u + 0.05 >= wide - 0.03) continue;
            panel(
                g,
                face,
                u,
                u + 0.048,
                base + 4,
                base + 6 + ((i * 3) % 6),
                i === 3 ? 0xe2ac6b : accent,
            );
        }
    line(
        g,
        face(0.39, base + 8),
        face(wide - 0.055, base + 14),
        0x87b1ac,
        0.44,
    );
    trim(g, face, base + 1, 0x8caeaa, wide - 0.106, wide - 0.083);
}

export function drawDataDesk(g: Graphics, segment: 0 | 1) {
    const { attachments } = dataStudio.workstation;
    const c = 1.07;
    const r = segment === 0 ? 1.12 : 2;
    const length = segment === 0 ? 0.88 : 0.77;
    const support = segment === 0 ? r + 0.08 : r + 0.59;
    tile(g, c + 0.025, r + 0.035, 0.82, length - 0.01, 0, 0x2a383e, 0.3);

    box(g, c + 0.055, support, 0.08, 0.082, 1, 18, graphite);
    box(g, c + 0.741, support, 0.08, 0.082, 1, 18, graphite);
    box(g, c + 0.055, support, 0.766, 0.089, 17, 2, iron);
    box(g, c + 0.09, support - 0.016, 0.73, 0.12, 0, 1.5, iron);
    box(g, c + 0.05, r + 0.035, 0.11, length - 0.075, 13, 6, walnut);

    if (segment === 1) {
        box(g, c + 0.52, r + 0.37, 0.27, 0.33, 2, 14, walnut);
        const drawer = front('column', c + 0.792, r + 0.37);
        for (const height of [4, 10]) {
            panel(g, drawer, 0.015, 0.31, height, height + 4, 0xb18a62);
            trim(g, drawer, height + 2, 0x49444a, 0.11, 0.222);
        }
        box(g, c + 0.125, r + 0.345, 0.213, 0.27, 2, 11, graphite);
        const mini = front('row', r + 0.617, c + 0.125);
        trim(g, mini, 11, 0x93cabc, 0.045, 0.1);
        trim(g, mini, 9, 0x62888e, 0.045, 0.16);
    }
    box(g, c, r, 0.87, length, 18, 4, oak);
    tile(g, c + 0.014, r + 0.012, 0.045, length - 0.024, 22.1, 0xf2d7a6);
    const desktop = front('column', c + 0.872, r);
    trim(g, desktop, 21, 0xe3b783, 0.02, length - 0.02);
    for (const grain of [0.09, 0.27, 0.64]) {
        tile(g, c + grain, r + 0.08, 0.017, length - 0.19, 22, 0xa97d51, 0.42);
        tile(
            g,
            c + grain + 0.037,
            r + 0.29,
            0.018,
            length - 0.39,
            22,
            0xffdda7,
            0.5,
        );
    }
    tile(g, c + 0.52, r + 0.12, 0.29, length - 0.18, 22.3, 0x536565);
    tile(g, c + 0.55, r + 0.14, 0.235, length - 0.225, 22.4, 0x647877);
    if (segment === 0) {
        drawStudioMonitor(g, attachments.primary, 0.57, 0x8bd1bf);
        const [kc, kr] = attachments.keyboard;
        box(g, kc - 0.087, kr - 0.209, 0.165, 0.418, 22.6, 2, graphite);
        for (let row = 0; row < 3; row++)
            for (let key = 0; key < 10; key++)
                tile(
                    g,
                    kc - 0.073 + row * 0.049,
                    kr - 0.191 + key * 0.038,
                    0.028,
                    0.02,
                    25,
                    row === 0 ? 0xb5c0b4 : 0x889da0,
                );
        const [mc, mr] = attachments.mouse;
        box(g, mc - 0.039, mr - 0.044, 0.112, 0.075, 22.5, 3, iron);
        tile(g, mc - 0.03, mr - 0.014, 0.05, 0.015, 25.5, 0xb3bdb4);
    } else {
        drawStudioMonitor(g, attachments.secondary, 0.54, 0x85aec5);
        const [lc, lr] = attachments.lamp;
        tile(g, lc + 0.05, lr - 0.23, 0.39, 0.34, 22.6, 0xffd09a, 0.24);
        const foot = project(lc, lr, 23);
        g.fillStyle(0x50493b).fillEllipse(foot.x, foot.y, 10, 5);
        g.fillStyle(0xc99f64).fillEllipse(foot.x, foot.y - 1, 8, 3);
        const joint = project(lc - 0.04, lr + 0.02, 34);
        const shade = project(lc + 0.15, lr, 37);
        line(g, foot, joint, 0x96734c, 1, 2);
        line(g, joint, shade, 0xd0ae74, 1, 2);
        polygon(g, 0x315d58, [
            { x: shade.x - 4, y: shade.y - 3 },
            { x: shade.x + 3, y: shade.y - 4 },
            { x: shade.x + 8, y: shade.y + 1 },
            { x: shade.x + 4, y: shade.y + 3 },
            { x: shade.x - 5, y: shade.y + 1 },
        ]);
        line(
            g,
            { x: shade.x - 4, y: shade.y + 1 },
            { x: shade.x + 4, y: shade.y + 3 },
            0xf6d794,
        );
        tile(g, 1.76, 2.49, 0.143, 0.185, 23, 0xd9d0b7);
        tile(g, 1.765, 2.493, 0.105, 0.02, 24, 0x6a877f);
    }
}

export function drawDataChair(g: Graphics) {
    const [c, r] = dataStudio.workstation.seat;
    tile(g, c - 0.26, r - 0.26, 0.59, 0.55, 0, 0x293b41, 0.23);
    box(g, c - 0.26, r - 0.035, 0.57, 0.076, 1, 2, graphite);
    box(g, c - 0.035, r - 0.255, 0.074, 0.55, 1, 2, graphite);
    for (const [dc, dr] of [
        [-0.26, -0.05],
        [0.25, -0.05],
        [-0.053, -0.24],
        [-0.053, 0.24],
    ])
        box(g, c + dc, r + dr, 0.077, 0.073, 0, 3, iron);
    box(g, c - 0.045, r - 0.051, 0.104, 0.104, 2, 6, iron);
    box(g, c - 0.222, r - 0.223, 0.43, 0.453, 8, 4, chairMesh);
    box(g, c + 0.185, r - 0.216, 0.094, 0.44, 9, 14, graphite);
    const back = front('column', c + 0.28, r - 0.216);
    panel(g, back, 0.044, 0.398, 12, 21, 0x567575);
    for (const height of [14, 16, 18, 20])
        trim(g, back, height, 0x70868a, 0.063, 0.37);
    panel(g, back, 0.155, 0.29, 9, 13, 0x293d44);
    trim(g, back, 10, 0xbe9a6c, 0.18, 0.255);
    box(g, c - 0.167, r - 0.245, 0.298, 0.057, 13, 2, iron);
    box(g, c - 0.167, r + 0.209, 0.3, 0.057, 13, 2, iron);
}

export function drawDataPlanter(
    g: Graphics,
    [c, r]: Tile = dataStudio.planter,
) {
    const p = project(c + 0.49, r + 0.5);
    const at = (x: number, y: number) => ({ x: p.x + x, y: p.y + y });
    polygon(
        g,
        0x6c594b,
        [at(-10, -2), at(1, -6), at(17, 0), at(5, 5), at(-8, 3)],
        0.26,
    );
    polygon(g, 0xad7459, [
        at(-9, -13),
        at(9, -13),
        at(6, -1),
        at(2, 1),
        at(-5, 0),
    ]);
    polygon(g, 0xdba581, [at(-9, -13), at(-4, -14), at(-2, 0), at(-6, -1)]);
    g.fillStyle(0xe2b28c).fillEllipse(p.x, p.y - 13, 20, 8);
    g.fillStyle(0x655949).fillEllipse(p.x, p.y - 14, 16, 5);
    for (const [x, y, w, tone] of [
        [-10, -34, 4, 0x527d68],
        [7, -40, 4, 0x487967],
        [-15, -25, 4, 0x699577],
        [13, -31, 4, 0x5a8f74],
        [-3, -43, 4, 0x759979],
        [4, -30, 3, 0x85aa7e],
    ]) {
        const mid = at(x * 0.4, y + 12);
        const side = Math.sign(x);
        line(g, at(0, -14), mid, 0x536e57);
        polygon(g, tone, [
            mid,
            at(x * 0.55 - side * w, y + 6),
            at(x * 0.72 - side * w, y + 2),
            at(x + side * w, y + 1),
            at(x + side * (w + 1), y + 6),
            at(x + side * 2, y + 5),
            at(x + side * w, y + 9),
            at(x * 0.7, y + 12),
        ]);
        line(g, mid, at(x + side * 2, y + 4), 0xaac195, 0.75);
    }
}

export function drawLibraryBookcase(g: Graphics, tile: Tile) {
    const { axis, depth, along } = bookcaseAt(tile);
    const part = (
        x: number,
        y: number,
        w: number,
        length: number,
        z: number,
        h: number,
        material: Palette,
    ) => {
        if (axis === 'column')
            box(g, depth + x, along + y, w, length, z, h, material);
        else box(g, along + y, depth + x, length, w, z, h, material);
    };
    part(0.08, 0, 0.61, 0.808, 1, 46, walnut);
    const x = 0.08,
        y = 0;
    const face = front(axis, depth + shelfFront, along);
    panel(g, face, 0.05, 0.75, 5, 44, 0x52392f);
    panel(g, face, 0.07, 0.73, 6, 41, 0x6c4c36);
    const groups = [
        [0xa47560, 0x8e9c88, 0xdac58f, 0xb9a081, 0x668f92, 0x977b70, 0xacc2ab],
        [0xc7a57e, 0x657a88, 0xb37469, 0xdbc7a2, 0x829c8d, 0x9b878f],
    ];
    for (const [tier, books] of groups.entries()) {
        const floor = tier ? 31 : 18;
        for (const [index, hue] of books.entries()) {
            if (tier && index >= 3) continue;
            const u = 0.08 + index * 0.091;
            const height = 6 + ((index * 3 + tier) % 5);
            panel(g, face, u, u + 0.067, floor, floor + height, hue);
            trim(g, face, floor + height - 2, 0xead4ab, u + 0.012, u + 0.053);
        }
        trim(g, face, floor - 1, 0xe3bb89, 0.035, 0.77);
        if (tier) {
            for (const [i, hue] of [0x567b7d, 0xd6ba8b, 0x946452].entries()) {
                panel(
                    g,
                    face,
                    0.41 + i * 0.02,
                    0.72 - i * 0.012,
                    31 + i * 2.4,
                    33 + i * 2.4,
                    hue,
                );
                trim(g, face, 32 + i * 2.4, 0xdcc7a7, 0.44 + i * 0.02, 0.58);
            }
        }
    }
    for (const slot of [0.09, 0.425]) {
        panel(g, face, slot, slot + 0.286, 6, 15, 0x986d4c);
        trim(g, face, 11, 0xd5ac78, slot + 0.105, slot + 0.179);
    }
    trim(g, face, 44, 0xd4a776, 0.035, 0.77);
    // Recess the bookcase under its cornice; binders rest on the top.
    part(x - 0.024, y - 0.023, 0.659, 0.854, 46, 2, walnut);
    part(x + 0.16, y + 0.16, 0.3, 0.25, 48, 2, [0xb36f53, 0x784b3f, 0x935945]);
    part(x + 0.14, y + 0.18, 0.29, 0.22, 50, 2, [0xd8cbb0, 0x9e9c85, 0xb4ac94]);
}

export function drawDataStorage(
    g: Graphics,
    kind: 'shelf' | 'cabinet' | 'server',
) {
    const [c, r] = dataStudio[kind].tile;
    if (kind === 'shelf') {
        drawLibraryBookcase(g, [c, r]);
        return;
    }
    const top = kind === 'server' ? 47 : 26;
    const x = c + cabinetSide;
    const y = r + 0.093;
    tile(g, x, y, 0.82, 0.68, 0, 0x3d4b50, 0.3);
    box(
        g,
        x,
        y,
        0.809,
        0.626,
        2,
        top - 2,
        kind === 'server' ? graphite : linen,
    );
    const face = front('row', r + cabinetFront, x);
    if (kind === 'server') {
        panel(g, face, 0.052, 0.758, 5, 44, 0x1a2c38);
        for (let shelf = 0; shelf < 6; shelf++) {
            const z = 8 + shelf * 5.6;
            panel(
                g,
                face,
                0.098,
                0.71,
                z,
                z + 4,
                shelf % 2 ? 0x4f6870 : 0x3a535c,
            );
            trim(g, face, z + 3, 0x718b8d, 0.1, 0.71);
            for (let vent = 0; vent < 5; vent++)
                trim(
                    g,
                    face,
                    z + 1,
                    0x233843,
                    0.22 + vent * 0.066,
                    0.257 + vent * 0.066,
                );
            panel(
                g,
                face,
                0.628,
                0.676,
                z + 1,
                z + 2.5,
                shelf % 3 ? 0x8bbcaf : 0xd8ae71,
            );
        }
        panel(g, face, 0.074, 0.11, 9, 34, 0xb7c0b3);
    } else {
        for (const drawer of [4, 11, 18]) {
            panel(g, face, 0.051, 0.754, drawer, drawer + 6, 0xb8b9aa);
            trim(g, face, drawer + 5, 0xe3deca, 0.064, 0.744);
            trim(g, face, drawer + 3, 0x576b6b, 0.34, 0.49);
            panel(g, face, 0.114, 0.219, drawer + 2.2, drawer + 3.6, 0xe6dbbf);
        }
        box(
            g,
            x + 0.13,
            y + 0.1,
            0.233,
            0.22,
            top,
            2,
            [0xab9889, 0x766961, 0x887875],
        );
        box(
            g,
            x + 0.15,
            y + 0.113,
            0.22,
            0.21,
            top + 2,
            1.5,
            [0xe6ddc4, 0xc0b295, 0xd3c5a9],
        );
    }
}

export function drawDataWorkResponse(g: Graphics, elapsed: number) {
    g.clear();
    const { primary, secondary } = dataStudio.workstation.attachments;
    const sweep = Math.floor(elapsed / 215) % 5;
    const cursor = project(
        primary[0] + 0.02,
        primary[1] - 0.185 + sweep * 0.065,
        primary[2] - 6,
    );
    g.fillStyle(0xc3ebca, 0.85).fillRect(
        Math.round(cursor.x),
        Math.round(cursor.y),
        2,
        2,
    );
    const second = project(
        secondary[0] + 0.02,
        secondary[1] + 0.153,
        secondary[2] - 7,
    );
    g.fillStyle(sweep % 2 ? 0xf0c98e : 0x94c6c6, 0.85).fillRect(
        Math.round(second.x),
        Math.round(second.y),
        2,
        2,
    );
}

export function drawDataStorageResponse(
    g: Graphics,
    kind: 'shelf' | 'cabinet',
    elapsed: number,
) {
    g.clear();
    const [c, r] = dataStudio[kind].tile;
    if (kind === 'shelf') {
        drawLibraryResponse(g, [c, r], elapsed);
        return;
    }
    const extension = [0, 0.11, 0.22, 0.11][Math.floor(elapsed / 230) % 4];
    if (!extension) return;
    const x = c + cabinetSide + 0.051;
    const edge = r + cabinetFront;
    box(g, x, edge, 0.703, extension, 18, 6, linen);
    tile(g, x + 0.04, edge + 0.025, 0.62, extension - 0.047, 24.15, 0x656e65);
    tile(g, x + 0.16, edge + 0.025, 0.27, extension - 0.067, 24.4, 0xe8d5a8);
    const face = front('row', edge + extension, c + cabinetSide);
    trim(g, face, 23, 0xe3deca, 0.064, 0.744);
    trim(g, face, 21, 0x576b6b, 0.34, 0.49);
}

export function drawLibraryResponse(g: Graphics, tile: Tile, elapsed: number) {
    if (elapsed >= 1350) return;
    const { axis, depth, along } = bookcaseAt(tile);
    const pull = Math.floor(elapsed / 230) % 4;
    const spine = front(axis, depth + shelfFront + pull * 0.026, along);
    panel(g, spine, 0.263, 0.33, 18, 27, 0xdac58f);
    trim(g, spine, 24, 0xf1dab0, 0.27, 0.324);
}

import {
    drawDataPlanter,
    drawLibraryBookcase,
    drawStudioMonitor,
} from './office-data-art';
import { drawDisplay, drawOperationsConsole } from './office-displays';
import { workstationAt } from './office-data-layout';
import {
    box,
    front,
    line,
    panel,
    polygon,
    tile,
    trim,
} from './office-geometry';
import type { Graphics, Palette } from './office-geometry';
import { drawKitchen } from './office-kitchen-art';
import {
    gardenBed,
    meetingSeats,
    project,
    receptionSign,
    roomAt,
} from './office-map';
import type { FixtureKind, Seating, Tile } from './office-map';

const oak: Palette = [0xcba779, 0x8e6650, 0xaf815c];
const walnut: Palette = [0xa07859, 0x60483e, 0x825e4d];
const brass: Palette = [0xe1bc86, 0x947053, 0xb89262];
const graphite: Palette = [0x53616a, 0x303b47, 0x43515c];
const paper: Palette = [0xe9dfc0, 0xaa9a7f, 0xc9b799];
const jade: Palette = [0x83a297, 0x466960, 0x688980];

function details(
    g: Graphics,
    c: number,
    r: number,
    z: number,
    kind: 'sales' | 'marketing' | 'strategy' | 'executive',
) {
    // Small ceramic desk mug tucked neatly on the upper-left edge
    const mug = project(c + 0.25, r + 0.24, z + 1);
    g.fillStyle(0x3a322d, 0.35).fillEllipse(mug.x, mug.y + 1, 6, 3);
    g.fillStyle(
        kind === 'executive'
            ? 0x2f3b47
            : kind === 'marketing'
              ? 0xb68fa6
              : kind === 'sales'
                ? 0x769986
                : 0xd9c7a6,
    ).fillRect(mug.x - 2, mug.y - 4, 4, 5);
    g.fillStyle(0xefe6d1).fillEllipse(mug.x, mug.y - 4, 4, 2);

    if (kind === 'sales') {
        // Calculator with keypad + forecast ledger sheet
        box(g, c + 0.5, r + 0.72, 0.26, 0.14, z, 2.5, graphite);
        tile(g, c + 0.53, r + 0.745, 0.1, 0.085, z + 2.6, 0x9ec6b4);
        tile(g, c + 0.65, r + 0.745, 0.08, 0.085, z + 2.6, 0xc9c2b2);
        box(g, c + 0.78, r + 0.72, 0.14, 0.14, z, 1.5, paper);
        tile(g, c + 0.8, r + 0.76, 0.09, 0.02, z + 1.6, 0x5c8c78);
    } else if (kind === 'marketing') {
        // Campaign swatch cards + palette strip
        for (const [i, color] of [
            0xe1a387, 0x98baa3, 0xb99bb3, 0xd9bd7b,
        ].entries())
            tile(
                g,
                c + 0.52 + i * 0.079,
                r + 0.76,
                0.066,
                0.105,
                z + 0.1,
                color,
            );
    } else {
        // Stacked report binder / executive portfolio with brass accent clasp
        box(g, c + 0.51, r + 0.72, 0.31, 0.15, z, 2.5, paper);
        tile(
            g,
            c + 0.535,
            r + 0.745,
            0.26,
            0.1,
            z + 2.6,
            kind === 'executive' ? 0x2c454a : 0x7a5975,
        );
        tile(
            g,
            c + 0.61,
            r + 0.775,
            0.1,
            0.022,
            z + 2.7,
            kind === 'executive' ? 0xd9b86c : 0xdcc497,
        );
        if (kind === 'executive') {
            box(g, c + 0.84, r + 0.74, 0.08, 0.1, z, 3, brass);
        }
    }
}

export function drawDesk(
    g: Graphics,
    [c, r]: Tile,
    accent: number,
    reception = false,
    executive = false,
) {
    const room = roomAt([c, r]);
    const timber = executive ? walnut : oak;
    const { attachments } = workstationAt([c, r]);
    tile(g, c + 0.06, r + 0.11, 0.9, 0.78, 0, 0x413835, 0.26);
    for (const y of [r + 0.125, r + 0.8]) {
        box(g, c + 0.1, y, 0.08, 0.085, 0, 18, graphite);
        box(g, c + 0.818, y, 0.083, 0.085, 0, 18, graphite);
        box(g, c + 0.1, y, 0.801, 0.085, 16, 2, graphite);
    }
    if (reception || executive) {
        box(g, c + 0.08, r + 0.11, 0.22, 0.77, 2, 18, walnut);
        box(g, c + 0.31, r + 0.75, 0.56, 0.127, 2, 18, walnut);
        const fascia = front('row', r + 0.879, c);
        for (const z of [5, 8, 11, 14, 17])
            trim(g, fascia, z, 0xaf815d, 0.31, 0.86);
    } else {
        box(g, c + 0.14, r + 0.59, 0.34, 0.26, 2, 15, timber);
        const f = front('column', c + 0.482, r + 0.59);
        for (const z of [5, 11]) {
            panel(g, f, 0.014, 0.25, z, z + 4, 0xb88e66);
            trim(g, f, z + 2, 0x665342, 0.09, 0.18);
        }
    }
    box(g, c + 0.05, r + 0.09, 0.91, 0.82, 18, 4, timber);
    trim(g, front('column', c + 0.962, r + 0.09), 21, 0xe4bd87, 0.027, 0.794);
    for (const u of [0.13, 0.38, 0.66, 0.89])
        tile(g, c + u, r + 0.13, 0.012, 0.714, 22.05, 0x765a44, 0.45);
    tile(g, c + 0.607, r + 0.173, 0.32, 0.532, 22.1, 0x3f5b60);
    drawStudioMonitor(
        g,
        attachments.primary,
        0.53,
        accent,
        room === 'marketing'
            ? 'swatches'
            : executive || room === 'strategy'
              ? 'editor'
              : 'chart',
    );
    const [kc, kr] = attachments.keyboard;
    box(g, kc - 0.079, kr - 0.176, 0.16, 0.352, 22, 1.5, graphite);
    for (const x of [kc - 0.049, kc + 0.009])
        for (let i = 0; i < 7; i++)
            tile(
                g,
                x,
                kr - 0.151 + i * 0.044,
                0.037,
                0.029,
                23.55,
                i === 0 ? accent : 0xb0b9ad,
            );
    const [mc, mr] = attachments.mouse;
    box(g, mc - 0.039, mr - 0.05, 0.078, 0.105, 22, 2, graphite);
    tile(g, mc - 0.008, mr - 0.027, 0.023, 0.048, 24.1, 0xc5bb9e);
    const [lc, lr, lz] = attachments.lamp;
    box(g, lc - 0.057, lr - 0.067, 0.114, 0.134, 22, 1.5, brass);
    const elbow = project(lc - 0.06, lr, 31);
    line(g, project(lc, lr, 23), elbow, 0xc6a479, 1, 2);
    line(g, elbow, project(lc + 0.126, lr - 0.044, lz), 0xddb985, 1, 2);
    box(g, lc + 0.07, lr - 0.112, 0.133, 0.162, lz - 3, 3, brass);
    tile(g, lc + 0.11, lr - 0.051, 0.22, 0.13, 22.2, 0xf1ca8e, 0.22);
    if (reception) drawReceptionSign(g);
    else
        details(
            g,
            c,
            r,
            22,
            room === 'marketing' || room === 'strategy' || room === 'executive'
                ? room
                : 'sales',
        );
}

function drawReceptionSign(g: Graphics) {
    const [c, r, z] = receptionSign.position;
    const f = front('row', r + 0.004, c - 0.243);
    panel(g, f, 0, 0.487, z - 4, z + 4, 0x315050);
    trim(g, f, z + 3.4, 0xd4b27c, 0.02, 0.465);
    // Each letter is laid out on the fascia rather than on a screen-space quad.
    const glyphs = {
        B: ['110', '101', '110', '101', '110'],
        I: ['111', '010', '010', '010', '111'],
        Z: ['111', '001', '010', '100', '111'],
        M: ['101', '111', '111', '101', '101'],
        N: ['1001', '1101', '1011', '1001', '1001'],
        D: ['110', '101', '101', '101', '110'],
    };
    let u = 0.032;
    for (const glyph of ['B', 'I', 'Z', 'M', 'I', 'N', 'D'] as const) {
        for (const [row, pixels] of glyphs[glyph].entries()) {
            for (let col = 0; col < pixels.length; col++) {
                if (pixels[col] === '1')
                    panel(
                        g,
                        f,
                        u + col * 0.015,
                        u + (col + 1) * 0.015,
                        z + 2.5 - row,
                        z + 3.5 - row,
                        0xf0d39a,
                    );
            }
        }
        u += (glyphs[glyph][0].length + 1) * 0.015;
    }
}

export function drawChair(
    g: Graphics,
    [c, r]: Tile,
    face: Tile = [c, r - 1],
    kind: Seating = 'office',
    position: Tile = [c + 0.5, r + 0.5],
    layer: 'all' | 'base' | 'back' = 'all',
) {
    const dc = face[0] - c;
    const dr = face[1] - r;
    const side = Math.abs(dc) > Math.abs(dr);
    const flip = side ? dc > 0 : dr > 0;
    const [x, y] = [position[0] - 0.5, position[1] - 0.5];
    const part = (
        u: number,
        v: number,
        w: number,
        l: number,
        z: number,
        h: number,
        mat: Palette,
    ) => {
        const offset = flip ? 1 - v - l : v;
        if (side) box(g, x + offset, y + u, l, w, z, h, mat);
        else box(g, x + u, y + offset, w, l, z, h, mat);
    };
    const upholstered = kind === 'lounge';
    const task = kind === 'office' || kind === 'game';
    const room = roomAt([c, r]);
    const frame = task ? graphite : kind === 'meeting' ? brass : walnut;
    const loungeUpholstery = (): { base: Palette; cushion: Palette } => {
        if (room === 'reception') {
            return {
                base: [0x7d9b8d, 0x4b675b, 0x648275],
                cushion: [0x8fad9f, 0x58776a, 0x729385],
            };
        }
        if (room === 'executive') {
            return {
                base: [0xb99874, 0x7e634a, 0x9c7e5f],
                cushion: [0xc8a987, 0x8d7157, 0xab8d6d],
            };
        }
        // Employee Lounge warm muted terracotta collection
        return {
            base: [0xc9856b, 0x8b5647, 0xa96d59],
            cushion: [0xd8977e, 0x9a6353, 0xba7c67],
        };
    };
    const loungeTone = upholstered ? loungeUpholstery() : null;
    const cushion: Palette =
        kind === 'game'
            ? [0x716384, 0x413a56, 0x524967]
            : loungeTone
              ? loungeTone.base
              : kind === 'dining'
                ? [0xd5c69c, 0x8d775d, 0xad9975]
                : jade;
    const cushionLight: Palette = loungeTone ? loungeTone.cushion : cushion;

    const drawBase = layer === 'all' || layer === 'base';
    const drawBack = layer === 'all' || layer === 'back';

    if (drawBase) {
        tile(
            g,
            x + (upholstered ? 0.13 : 0.18),
            y + (upholstered ? 0.13 : 0.19),
            upholstered ? 0.74 : 0.65,
            upholstered ? 0.74 : 0.64,
            0,
            0x2f2823,
            0.24,
        );
        if (task) {
            part(0.19, 0.446, 0.62, 0.092, 1, 2, frame);
            part(0.455, 0.19, 0.09, 0.62, 1, 2, frame);
            part(0.447, 0.407, 0.117, 0.13, 2, 6, frame);
            for (const [u, v] of [
                [0.19, 0.45],
                [0.735, 0.45],
                [0.46, 0.19],
                [0.46, 0.74],
            ])
                part(u, v, 0.075, 0.077, 0, 2, graphite);
        } else if (upholstered) {
            // Reconstructed modern club armchair matching the unified 3-seater sofa:
            // 4 tapered walnut legs, solid timber plinth, seamless seat deck, and plush inset seat cushion
            for (const u of [0.18, 0.74])
                for (const v of [0.18, 0.74])
                    part(u, v, 0.075, 0.075, 0, 3.8, walnut);
            part(0.14, 0.14, 0.72, 0.72, 3.5, 2.1, walnut);
            part(0.12, 0.12, 0.76, 0.76, 5.4, 3.6, cushion);
            // Far armrest anchored solidly from plinth up
            part(0.12, 0.13, 0.13, 0.74, 5.4, 10.2, cushion);
            part(0.13, 0.15, 0.11, 0.68, 15.3, 1.5, cushionLight);
            // Generous slightly inset seat cushion
            part(0.255, 0.14, 0.49, 0.54, 8.9, 3.8, cushionLight);
        } else {
            for (const u of [0.27, 0.66])
                for (const v of [0.27, 0.63])
                    part(u, v, 0.071, 0.07, 0, 8, frame);
        }
        if (!upholstered) {
            part(0.227, 0.22, 0.54, 0.52, 7, 4, cushion);
        }
    }

    if (drawBack) {
        if (kind === 'dining') {
            for (const u of [0.25, 0.68])
                part(u, 0.69, 0.065, 0.071, 11, 13, frame);
            for (const z of [15, 21]) part(0.246, 0.69, 0.503, 0.08, z, 2, oak);
        } else if (upholstered) {
            // Cohesive rear backrest frame, tailored back cushion, and near structural armrest
            part(0.12, 0.73, 0.76, 0.15, 5.4, 16.0, cushion);
            part(0.255, 0.61, 0.49, 0.14, 12.1, 8.1, cushionLight);
            // Near armrest anchored down to the plinth
            part(0.75, 0.13, 0.13, 0.74, 5.4, 10.2, cushion);
            part(0.76, 0.15, 0.11, 0.68, 15.3, 1.5, cushionLight);
        } else {
            const top = kind === 'game' ? 26 : 21;
            part(0.227, 0.683, 0.54, 0.106, 10, top - 10, frame);
            part(0.257, 0.666, 0.48, 0.076, 12, top - 14, cushion);
            if (task)
                for (const u of [0.205, 0.727]) {
                    part(u, 0.38, 0.069, 0.092, 9, 5, frame);
                    part(u, 0.31, 0.07, 0.3, 14, 2, cushion);
                }
        }
    }
}

export function drawPlant(g: Graphics, [c, r]: Tile) {
    const variety = (c + r * 2) % 3;
    if (variety === 0) {
        drawDataPlanter(g, [c, r]);
        return;
    }
    const pot: Palette = variety === 1 ? [0xd6ceaa, 0x918d77, 0xafa58a] : jade;
    tile(g, c + 0.24, r + 0.26, 0.55, 0.5, 0, 0x394542, 0.28);
    box(g, c + 0.31, r + 0.3, 0.39, 0.37, 0, 10, pot);
    box(g, c + 0.27, r + 0.26, 0.46, 0.46, 9, 3, pot);
    tile(g, c + 0.32, r + 0.31, 0.36, 0.36, 12.1, 0x534d40);
    const base = project(c + 0.5, r + 0.49, 11);
    for (const [i, [dx, dy]] of [
        [-8, 18],
        [7, 22],
        [-3, 30],
        [5, 33],
        [12, 13],
    ].entries()) {
        const p = { x: base.x + dx, y: base.y - dy };
        line(g, { x: base.x + i - 2, y: base.y }, p, 0x4a7351, 1, 2);
        polygon(g, i % 2 ? 0x588563 : 0x729674, [
            { x: p.x - 4, y: p.y + 3 },
            { x: p.x - 1, y: p.y - 4 },
            { x: p.x + 5, y: p.y - 6 },
            { x: p.x + 4, y: p.y + 2 },
            p,
        ]);
        if (variety === 2 && i % 2)
            g.fillStyle(0xe0b28a).fillRect(p.x, p.y - 5, 4, 4);
    }
}

function placeSetting(g: Graphics, c: number, r: number, z: number) {
    const p = project(c, r, z);
    g.fillStyle(0x614f46, 0.45).fillEllipse(p.x, p.y + 1, 16, 8);
    g.fillStyle(0xe9dfc3).fillEllipse(p.x, p.y, 14, 7);
    g.fillStyle(0xc1bfa4).fillEllipse(p.x, p.y, 9, 4);
    const flatware = project(c + 0.16, r, z);
    g.fillStyle(0xc8cab2).fillRect(flatware.x, flatware.y - 1, 1, 6);
}

export function drawConferenceTable(g: Graphics, [c, r]: Tile) {
    tile(g, c + 0.1, r + 0.115, 1.8, 1.71, 0, 0x353336, 0.23);
    for (const x of [0.28, 1.49]) {
        box(g, c + x, r + 0.24, 0.078, 1.27, 0, 2, graphite);
        box(g, c + x, r + 0.36, 0.14, 1.04, 2, 16, walnut);
        trim(
            g,
            front('column', c + x + 0.141, r + 0.36),
            15,
            0xad875f,
            0.084,
            0.944,
        );
    }
    box(g, c + 0.035, r + 0.05, 1.86, 1.79, 18, 4, walnut);
    tile(g, c + 0.065, r + 0.079, 1.8, 1.726, 22.1, 0xb78d65);
    for (const x of [0.25, 0.54, 0.88, 1.36, 1.58])
        tile(g, c + x, r + 0.132, 0.013, 1.582, 22.13, 0xd4aa76, 0.47);
    trim(g, front('row', r + 1.842, c), 21, 0xdfbc87, 0.055, 1.875);
    tile(g, c + 0.388, r + 0.789, 1.173, 0.286, 22.2, 0x496966);
    box(g, c + 0.843, r + 0.847, 0.232, 0.159, 22.2, 2, graphite);
    tile(g, c + 0.884, r + 0.89, 0.14, 0.069, 24.25, 0x283f44);
    for (const [i, seat] of meetingSeats.entries()) {
        const [sc, sr] = seat.tile;
        const dx = Math.sign(seat.face[0] - sc),
            dy = Math.sign(seat.face[1] - sr);
        const [x, y] = seat.position;
        const u = x + dx * 0.62;
        const v = y + dy * 0.59 - (dx < 0 ? 0.12 : 0);
        const w = dx ? 0.16 : 0.245;
        const length = dx ? 0.245 : 0.16;
        box(g, u - w / 2, v - length / 2, w, length, 22, 1, paper);
        tile(
            g,
            u - w / 2 + 0.037,
            v - length / 2 + 0.041,
            w - 0.067,
            0.021,
            23.05,
            0x887b62,
        );
        tile(
            g,
            u - w / 2 + 0.04,
            v - length / 2 + 0.092,
            w - 0.073,
            0.018,
            23.05,
            0x9e8d6a,
        );
        const cup = project(u + dy * 0.18, v - dx * 0.183, 23);
        g.fillStyle(0x9a7858).fillEllipse(cup.x, cup.y + 1, 6, 3);
        g.fillStyle(i % 2 ? 0xb0c1ab : 0xe6d0a2).fillRect(
            cup.x - 2,
            cup.y - 4,
            4,
            5,
        );
        g.fillStyle(0xece4c7).fillEllipse(cup.x, cup.y - 4, 4, 2);
    }
}

export type SofaSlot =
    | 'all'
    | 'base-left'
    | 'base-mid'
    | 'base-right'
    | 'back-left'
    | 'back-right';

// Reconstructed unified 3-seater modern office sofa with 4 tapered walnut legs,
// continuous plinth & deck, 3 equal inset seat cushions, 3 aligned back cushions,
// and full-height anchored armrests (zero floating cube props or disjointed halves).
export function drawSofa(
    g: Graphics,
    c: number,
    r: number,
    vertical: boolean,
    slot: SofaSlot = 'all',
) {
    const room = roomAt([c, r]);
    const terracotta = room === 'lounge';
    const fabric: Palette = terracotta
        ? [0xc9856b, 0x8b5647, 0xa96d59]
        : [0x7d9b8d, 0x4b675b, 0x648275];
    const cushionTop: Palette = terracotta
        ? [0xd8977e, 0x9a6353, 0xba7c67]
        : [0x8fad9f, 0x58776a, 0x729385];
    const welt: number = terracotta ? 0x945c4c : 0x506e62;

    const part = (
        u: number,
        v: number,
        width: number,
        length: number,
        z: number,
        h: number,
        mat: Palette,
    ) => {
        if (vertical) box(g, c + v, r + u, length, width, z, h, mat);
        else box(g, c + u, r + v, width, length, z, h, mat);
    };
    const shadow = (u: number, v: number, width: number, length: number) => {
        if (vertical) tile(g, c + v, r + u, length, width, 0, 0x2f2823, 0.24);
        else tile(g, c + u, r + v, width, length, 0, 0x2f2823, 0.24);
    };

    const draw = (target: Exclude<SofaSlot, 'all'>) =>
        slot === 'all' || slot === target;

    if (draw('base-left')) {
        shadow(0.06, 0.12, 0.68, 0.78);
        // Far tapered walnut legs
        part(0.1, 0.17, 0.075, 0.075, 0, 3.8, walnut);
        part(0.1, 0.77, 0.075, 0.075, 0, 3.8, walnut);
        // Continuous walnut plinth & upholstered lower deck (left section)
        part(0.05, 0.12, 0.69, 0.76, 3.5, 2.1, walnut);
        part(0.04, 0.1, 0.7, 0.78, 5.4, 3.6, fabric);
        // Far structural armrest anchored seamlessly from the plinth up
        part(0.04, 0.11, 0.14, 0.77, 5.4, 10.2, fabric);
        part(0.05, 0.13, 0.12, 0.71, 15.3, 1.5, cushionTop);
        // Seat cushion #1 (slightly inset, crisp seam edge)
        part(0.19, 0.12, 0.52, 0.55, 8.9, 3.9, cushionTop);
    }

    if (draw('base-mid')) {
        shadow(0.72, 0.12, 0.56, 0.78);
        part(0.72, 0.12, 0.56, 0.76, 3.5, 2.1, walnut);
        part(0.72, 0.1, 0.56, 0.78, 5.4, 3.6, fabric);
        // Seat cushion #2 (center equal-width cushion)
        part(0.735, 0.12, 0.53, 0.55, 8.9, 3.9, cushionTop);
    }

    if (draw('base-right')) {
        shadow(1.26, 0.12, 0.68, 0.78);
        // Near tapered walnut legs
        part(1.825, 0.17, 0.075, 0.075, 0, 3.8, walnut);
        part(1.825, 0.77, 0.075, 0.075, 0, 3.8, walnut);
        part(1.26, 0.12, 0.69, 0.76, 3.5, 2.1, walnut);
        part(1.26, 0.1, 0.7, 0.78, 5.4, 3.6, fabric);
        // Seat cushion #3 (near equal-width cushion)
        part(1.29, 0.12, 0.52, 0.55, 8.9, 3.9, cushionTop);
        // Subtle front deck welt accent
        const seatFront = front(
            vertical ? 'column' : 'row',
            (vertical ? c : r) + 0.1,
            vertical ? r : c,
        );
        trim(g, seatFront, 8.8, welt, 0.18, 1.82);
    }

    if (draw('back-left')) {
        // Unified rear backrest frame (left + center section)
        part(0.04, 0.73, 1.24, 0.17, 5.4, 16.2, fabric);
        // Back cushion #1 & #2 aligned directly above seat cushions #1 & #2
        part(0.19, 0.61, 0.52, 0.14, 12.2, 8.2, cushionTop);
        part(0.735, 0.61, 0.53, 0.14, 12.2, 8.2, cushionTop);
    }

    if (draw('back-right')) {
        // Unified rear backrest frame (right section, overlaps internal seam cleanly)
        part(1.26, 0.73, 0.7, 0.17, 5.4, 16.2, fabric);
        // Back cushion #3 aligned directly above seat cushion #3
        part(1.29, 0.61, 0.52, 0.14, 12.2, 8.2, cushionTop);
        // Near structural armrest anchored cleanly from the plinth up
        part(1.82, 0.11, 0.14, 0.77, 5.4, 10.2, fabric);
        part(1.83, 0.13, 0.12, 0.71, 15.3, 1.5, cushionTop);
        // Clean horizontal upholstery trim along the outer rear shell
        const rearFace = front(
            vertical ? 'column' : 'row',
            (vertical ? c : r) + 0.902,
            vertical ? r : c,
        );
        trim(g, rearFace, 20.6, cushionTop[0], 0.08, 1.92);
        trim(g, rearFace, 13.0, welt, 0.08, 1.92);
    }
}

export function drawSofaPart(
    g: Graphics,
    c: number,
    r: number,
    start: boolean,
    end: boolean,
    layer: 'all' | 'base' | 'back' = 'all',
) {
    const vertical = roomAt([c, r]) === 'lounge';
    if (start && end) {
        drawSofa(g, c, r, vertical, 'all');
        return;
    }
    if (layer === 'back') {
        drawSofa(g, c, r, vertical, start ? 'back-left' : 'back-right');
    } else {
        drawSofa(g, c, r, vertical, start ? 'base-left' : 'base-right');
    }
}

export function drawBenchPart(
    g: Graphics,
    c: number,
    r: number,
    first: boolean,
    last: boolean,
) {
    const start = first ? 0.055 : 0;
    const span = 1 - start - (last ? 0.055 : 0);
    const leg = first ? 0.218 : 0.687;
    for (const x of [0.149, 0.716])
        box(g, c + x, r + leg, 0.079, 0.091, 0, 10, graphite);
    for (const x of [0.16, 0.302, 0.444, 0.586])
        box(g, c + x, r + start, 0.109, span, 10, 2, oak);
    for (const z of [15, 21])
        box(g, c + 0.731, r + start, 0.084, span, z, 3, oak);
    box(g, c + 0.748, r + leg, 0.079, 0.091, 10, 13, graphite);
}

function table(g: Graphics, c: number, r: number, span: number) {
    const dining = span > 1;
    const width = span - 0.14;
    for (const x of [0.16, span - 0.29])
        for (const y of [0.24, 0.69])
            box(g, c + x, r + y, 0.083, 0.086, 0, dining ? 20 : 12, walnut);
    if (!dining) box(g, c + 0.12, r + 0.2, 0.71, 0.61, 6, 2, walnut);
    const z = dining ? 22 : 15;
    box(g, c + 0.07, r + 0.095, width, 0.814, z - 3, 3, oak);
    tile(g, c + 0.105, r + 0.129, width - 0.066, 0.745, z + 0.1, 0xd4b48a);
    if (dining) {
        for (const [x, y] of [
            [0.26, 0.49],
            [0.89, 0.71],
            [1.65, 0.47],
        ])
            placeSetting(g, c + x, r + y, z + 0.4);
        tile(g, c + 0.68, r + 0.26, 0.69, 0.19, z + 0.2, 0x73928a);
        box(g, c + 0.94, r + 0.29, 0.15, 0.135, z, 5, jade);
    } else {
        box(g, c + 0.15, r + 0.17, 0.14, 0.15, z, 2, brass);
        box(g, c + 0.2, r + 0.218, 0.046, 0.052, z + 2, 13, brass);
        box(g, c + 0.111, r + 0.13, 0.215, 0.218, z + 14, 7, paper);
        tile(g, c + 0.17, r + 0.164, 0.49, 0.35, z + 0.15, 0xf4c587, 0.23);
        box(g, c + 0.24, r + 0.38, 0.28, 0.28, z, 2, walnut);
        box(g, c + 0.3, r + 0.44, 0.09, 0.09, z + 2, 4, paper);
        box(g, c + 0.58, r + 0.31, 0.21, 0.3, z, 2, paper);
        tile(g, c + 0.59, r + 0.325, 0.19, 0.27, z + 2.1, 0x907259);
    }
}

function storage(
    g: Graphics,
    c: number,
    r: number,
    kind: 'cabinet' | 'server',
) {
    const tall = kind === 'server';
    box(
        g,
        c + 0.09,
        r + 0.084,
        0.749,
        0.835,
        0,
        tall ? 47 : 26,
        tall ? graphite : walnut,
    );
    const fascia = front('row', r + 0.843, c);
    for (const z of tall ? [5, 14, 23, 32, 41] : [4, 11, 18]) {
        panel(g, fascia, 0.114, 0.807, z, z + 5, tall ? 0x263a40 : 0x775843);
        trim(g, fascia, z + 4, tall ? 0x70948c : 0xc29469, 0.152, 0.77);
        trim(g, fascia, z + 2, tall ? 0x8bc7a6 : 0xe0be8d, 0.412, 0.503);
    }
}

function arcade(g: Graphics, c: number, r: number) {
    const cabinet: Palette =
        c % 2 ? [0x897899, 0x4b455f, 0x615373] : [0x699094, 0x3b5661, 0x52727a];
    box(g, c + 0.09, r + 0.16, 0.81, 0.69, 0, 20, cabinet);
    box(g, c + 0.09, r + 0.16, 0.81, 0.51, 20, 18, graphite);
    box(g, c + 0.09, r + 0.16, 0.81, 0.59, 38, 10, cabinet);
    box(g, c + 0.102, r + 0.57, 0.79, 0.273, 19, 5, cabinet);
    const screen = front('row', r + 0.672, c);
    panel(g, screen, 0.142, 0.856, 24, 38, 0x1f353f);
    panel(g, screen, 0.213, 0.788, 26, 36, 0x48717a);
    trim(g, screen, 27, 0x93b9ac, 0.233, 0.764);
    panel(g, screen, 0.48, 0.55, 29, 33, 0xd5b783);
    const marquee = front('row', r + 0.752, c);
    panel(g, marquee, 0.146, 0.841, 40, 46, c % 2 ? 0xd6a978 : 0x92c0ae);
    for (const u of [0.227, 0.415, 0.612])
        panel(g, marquee, u, u + 0.12, 42, 44, 0x4a535c);
    const stick = project(c + 0.31, r + 0.735, 25);
    line(g, stick, { x: stick.x - 1, y: stick.y - 6 }, 0x263743, 1, 2);
    g.fillStyle(0xd7ae84).fillCircle(stick.x - 1, stick.y - 6, 2);
    for (const [i, color] of [0xba8c98, 0xd9ba69, 0x8db3aa].entries()) {
        const p = project(c + 0.55 + i * 0.093, r + 0.73 + (i % 2) * 0.047, 25);
        g.fillStyle(color).fillEllipse(p.x, p.y, 4, 2);
    }
    const f = front('row', r + 0.852, c);
    panel(g, f, 0.22, 0.626, 4, 13, 0x3b454e);
    trim(g, f, 10, 0xb6b6ad, 0.28, 0.36);
    trim(g, f, 10, 0xc0a974, 0.46, 0.55);
}

function gamesTable(g: Graphics, c: number, r: number, kind: 'chess' | 'pool') {
    const pool = kind === 'pool';
    const w = pool ? 1.86 : 0.87;
    for (const x of [0.19, w - 0.16])
        for (const y of [0.26, 0.69])
            box(g, c + x, r + y, 0.11, 0.11, 0, 17, walnut);
    box(g, c + 0.065, r + 0.11, w, 0.75, 17, 5, walnut);
    if (pool) {
        tile(g, c + 0.126, r + 0.179, 1.728, 0.608, 22.1, 0x3e7264);
        for (const y of [0.142, 0.81])
            tile(g, c + 0.116, r + y, 1.733, 0.057, 23, 0xb78d62);
        for (const x of [0.102, 1.83])
            tile(g, c + x, r + 0.143, 0.057, 0.688, 23, 0xb78d62);
        for (const x of [0.154, 1, 1.831])
            for (const y of [0.18, 0.779]) {
                const p = project(c + x, r + y, 23.2);
                g.fillStyle(0x26393b).fillEllipse(p.x, p.y, 6, 4);
            }
        for (const [i, color] of [
            0xb7856f, 0xe5c27b, 0x8da6a7, 0xc999a2,
        ].entries()) {
            const p = project(
                c + 1.29 + (i % 2) * 0.087,
                r + 0.35 + i * 0.067,
                23.8,
            );
            g.fillStyle(color).fillCircle(p.x, p.y, 1.6);
        }
        line(
            g,
            project(c + 0.28, r + 0.745, 24),
            project(c + 0.91, r + 0.74, 24),
            0xdab386,
        );
        return;
    }
    for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++)
            tile(
                g,
                c + 0.205 + x * 0.073,
                r + 0.196 + y * 0.073,
                0.073,
                0.073,
                22.2,
                (x + y) % 2 ? 0x65776a : 0xd8c69d,
            );
    for (const [x, y, h] of [
        [0, 0, 4],
        [2, 0, 4],
        [3, 0, 6],
        [5, 1, 3],
        [2, 2, 3],
        [4, 3, 3],
        [6, 6, 3],
        [2, 6, 3],
        [0, 7, 4],
        [4, 7, 6],
        [7, 7, 4],
    ]) {
        const p = project(c + 0.243 + x * 0.073, r + 0.234 + y * 0.073, 22.4);
        const color = y < 4 ? 0x34484a : 0xf4e2ba;
        g.fillStyle(color)
            .fillRect(p.x - 1, p.y - h, 2, h + 1)
            .fillRect(p.x - 2, p.y - 1, 4, 2);
    }
}

export function drawGardenBed(g: Graphics) {
    const [c, r] = gardenBed.tile;
    const span = gardenBed.span;
    const [left, back, right, frontEdge] = gardenBed.soil;
    const z = gardenBed.soilHeight;
    box(g, c + 0.055, r + 0.145, span - 0.11, 0.72, 0, z, walnut);
    tile(g, left, back, right - left, frontEdge - back, z, 0x51483b);
    box(g, c + 0.055, r + 0.145, span - 0.11, 0.081, z, 2, oak);
    box(g, c + 0.054, r + 0.225, 0.08, 0.544, z, 2, oak);
    for (const [x, y, height] of gardenBed.roots) {
        const base = project(x, y, height);
        g.fillStyle(0x392e27, 0.55).fillEllipse(base.x, base.y + 1, 16, 7);
        for (let mark = 0; mark < 4; mark++) {
            const soil = project(x - 0.21 + mark * 0.124, y + 0.13, z + 0.1);
            g.fillStyle(mark % 2 ? 0x9d8565 : 0xae9870).fillRect(
                soil.x,
                soil.y,
                2,
                1,
            );
        }
    }
    box(g, c + 0.055, r + 0.771, span - 0.11, 0.094, z, 2, oak);
    box(g, c + span - 0.134, r + 0.226, 0.079, 0.546, z, 2, oak);
    const section = front('row', r + 0.867, c);
    trim(g, section, 5, 0xa37b58, 0.085, span - 0.089);
    trim(g, section, 2, 0x745a46, 0.085, span - 0.089);
}

const foliage = [
    {
        leaves: [
            [-12, 13],
            [-7, 24],
            [6, 28],
            [13, 18],
            [-6, 33],
            [1, 37],
        ],
        palette: [0x446c58, 0x6c997c, 0xa3b788],
        width: 7,
    },
    {
        leaves: [
            [-11, 10],
            [7, 13],
            [-6, 22],
            [6, 28],
            [-1, 34],
        ],
        palette: [0x4b7353, 0x76976a, 0xa4b877],
        width: 5,
    },
    {
        leaves: [
            [-12, 10],
            [11, 10],
            [6, 17],
            [-6, 21],
            [3, 26],
        ],
        palette: [0x516e54, 0x7f9f6d, 0xc6c08a],
        width: 6,
    },
];

export function drawGardenFoliage(g: Graphics, index: number, sway = 0) {
    const [x, y, z] = gardenBed.roots[index];
    const base = project(x, y, z);
    const plant = foliage[index];
    const [dark, mid, bright] = plant.palette;
    for (const [i, [dx, dy]] of plant.leaves.entries()) {
        const px = Math.round(base.x + dx + (sway * dy) / 20);
        const py = Math.round(base.y - dy);
        const tip = {
            x: px + (dx < 0 ? -plant.width : plant.width),
            y: py - 4,
        };
        const joint = { x: px, y: py + 3 };
        line(g, { x: base.x + (i % 2), y: base.y }, joint, dark, 1, 2);
        polygon(g, dark, [
            joint,
            { x: px - plant.width, y: py + 1 },
            { x: px - 2, y: py - 6 },
            tip,
            { x: px + plant.width, y: py + 1 },
            { x: px + 2, y: py + 5 },
        ]);
        polygon(g, mid, [
            joint,
            { x: px - plant.width + 1, y: py },
            { x: px - 2, y: py - 5 },
            tip,
        ]);
        line(g, joint, tip, bright, 0.78);
        if (index === 2 && i >= 2) {
            g.fillStyle(0xcb946f).fillRect(px - 3, py - 5, 6, 4);
            g.fillStyle(0xe6bb7e).fillRect(px - 1, py - 7, 4, 6);
            g.fillStyle(0xf1d3a3).fillRect(px, py - 5, 2, 2);
        }
    }
}

export function drawFixture(
    g: Graphics,
    kind: FixtureKind,
    c: number,
    r: number,
    span: number,
    depth = 1,
) {
    switch (kind) {
        case 'fridge':
        case 'range':
        case 'prep':
        case 'coffee':
        case 'sink':
        case 'microwave':
        case 'water':
            drawKitchen(g, kind, c, r, span);
            break;
        case 'chair':
            drawChair(g, [c, r], c === 0 ? [1, 7] : [18, 4], 'lounge');
            break;
        case 'sideTable':
        case 'table':
            table(g, c, r, span);
            break;
        case 'shelf':
            drawLibraryBookcase(g, [c, r]);
            break;
        case 'cabinet':
        case 'server':
            storage(g, c, r, kind);
            break;
        case 'opsMonitor':
            drawOperationsConsole(g, [c, r], span);
            break;
        case 'screen':
        case 'board':
        case 'tv':
        case 'console':
            drawDisplay(g, [c, r], kind);
            break;
        case 'arcade':
            arcade(g, c, r);
            break;
        case 'chess':
        case 'pool':
            gamesTable(g, c, r, kind);
            break;
        case 'garden':
            drawGardenBed(g);
            gardenBed.roots.forEach((_, index) => drawGardenFoliage(g, index));
            break;
        case 'bench':
            for (let i = 0; i < depth; i++)
                drawBenchPart(g, c, r + i, i === 0, i === depth - 1);
            break;
        case 'display':
            box(g, c + 0.073, r + 0.13, 0.859, 0.727, 0, 17, walnut);
            box(g, c + 0.072, r + 0.13, 0.861, 0.731, 17, 3, oak);
            for (const [i, color] of [0xb68975, 0xd0ad82, 0x8eb7a7].entries())
                box(
                    g,
                    c + 0.18 + i * 0.24,
                    r + 0.28,
                    0.16,
                    0.239,
                    20,
                    4 + i * 2,
                    [color, 0x816658, color],
                );
            break;
        case 'sofa': {
            const count = Math.max(span, depth);
            for (let i = 0; i < count; i++)
                drawSofaPart(
                    g,
                    c + (span > 1 ? i : 0),
                    r + (depth > 1 ? i : 0),
                    i === 0,
                    i === count - 1,
                );
            break;
        }
    }
}

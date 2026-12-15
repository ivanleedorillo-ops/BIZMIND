import type Phaser from 'phaser';
import { drawLibraryResponse } from './office-data-art';
import {
    drawPlanningBoard,
    drawPresentation,
    drawTelevision,
} from './office-displays';
import { workstationAt } from './office-data-layout';
import { box, front, panel, trim } from './office-geometry';
import { drawFridgeOpening } from './office-kitchen-art';
import type { Prop } from './office-dialogue';
import {
    coffeeCupAt,
    gardenBed,
    presentationBoard,
    presentationScreen,
    project,
    receptionClock,
    sameTile,
} from './office-map';
import type { Tile } from './office-map';
import type { ActivityName } from './office-personalities';

type Ink = Phaser.GameObjects.Graphics;
type Point = { x: number; y: number };

export function drawHandProp(
    ink: Ink,
    prop: Prop,
    point: Point,
    side = 1,
    tilt = false,
) {
    const x = Math.round(point.x);
    const y = Math.round(point.y);
    ink.clear();
    if (prop === 'cue') {
        ink.lineStyle(2, 0x4a3532).lineBetween(
            x - side * 8,
            y + 3,
            x + side * 22,
            y - 8,
        );
        ink.lineStyle(1, 0xceaa78).lineBetween(
            x - side * 8,
            y + 2,
            x + side * 22,
            y - 9,
        );
        return;
    }
    if (prop === 'plate') {
        ink.fillStyle(0x354552).fillEllipse(x, y, 16, 7);
        ink.fillStyle(0xf1e6cb).fillEllipse(x, y - 1, 13, 5);
        ink.fillStyle(0xc88a62)
            .fillRect(x - 4, y - 4, 6, 3)
            .fillRect(x + 1, y - 3, 3, 2);
        return;
    }
    const color = {
        cup: 0xecc17f,
        book: 0x8c78af,
        document: 0xf6e7bc,
        pen: 0x69abbd,
        tablet: 0x7db9ba,
        glass: 0xa5dbdd,
        bite: 0xd9a077,
        phone: 0x77a4bd,
        can: 0x8bbbaf,
    }[prop];
    const box = {
        cup: [6, 6],
        glass: [5, 7],
        pen: [8, 2],
        bite: [4, 3],
        document: [9, 7],
        book: [10, 7],
        tablet: [9, 7],
        phone: [5, 8],
        can: [8, 6],
    }[prop];
    const [width, height] = box;
    const left = x - Math.floor(width / 2) + (tilt ? side : 0);
    const top = y - Math.floor(height / 2) - (tilt ? 1 : 0);
    ink.fillStyle(0x293f41).fillRect(left - 1, top - 1, width + 2, height + 2);
    ink.fillStyle(color).fillRect(left, top, width, height);
    if (prop === 'cup' || prop === 'can') {
        ink.fillStyle(0xecdbab).fillRect(
            side > 0 ? left + width : left - 2,
            top + 1,
            2,
            3,
        );
        ink.fillStyle(0x98765b).fillRect(left, top, width, 1);
    }
    if (prop === 'can') {
        ink.lineStyle(2, 0x456b6d).lineBetween(
            x,
            y,
            x + side * 10,
            y - (tilt ? -3 : 4),
        );
        ink.fillStyle(0xa5c9bb).fillRect(
            x + side * 10,
            y - (tilt ? -3 : 4),
            2,
            3,
        );
    }
    if (prop === 'glass')
        ink.fillStyle(0xf1f3df).fillRect(left + 1, top + 1, 1, height - 2);
    if (prop === 'document' || prop === 'book') {
        ink.fillStyle(prop === 'document' ? 0x8d826b : 0xe4d7bd)
            .fillRect(left + 2, top + 2, 5, 1)
            .fillRect(left + 2, top + 4, 4, 1);
        if (prop === 'book')
            ink.fillStyle(0xf1dbb0).fillRect(left + 4, top + 1, 1, 5);
    }
    if (prop === 'tablet' || prop === 'phone')
        ink.fillStyle(0xdbe7bd).fillRect(left + 2, top + 2, width - 4, 1);
}

export function drawWorkResponse(
    ink: Ink,
    tile: Tile,
    elapsed: number,
    review: boolean,
) {
    ink.clear();
    if (review) {
        drawPresentation(ink, tile, elapsed);
        return;
    }
    const p = project(...workstationAt(tile).attachments.primary);
    const phase = Math.floor(elapsed / 190);
    ink.fillStyle(0x88c6c9).fillRect(
        Math.round(p.x + (phase % 4)),
        Math.round(p.y - 2),
        3,
        2,
    );
}

const responds = new Set<ActivityName>([
    'board',
    'cleanCup',
    'clock',
    'coffee',
    'collectFood',
    'console',
    'cook',
    'decorate',
    'eat',
    'hydrate',
    'organize',
    'play',
    'pool',
    'chess',
    'read',
    'tv',
    'water',
]);

export function drawObjectResponse(
    ink: Ink,
    activity: ActivityName,
    tile: Tile,
    elapsed: number,
    grip?: Point,
) {
    ink.clear();
    if (!responds.has(activity)) return;
    const [c, r] = tile;
    const frame = Math.floor(elapsed / 230);
    const pulse = frame % 4;
    const spot = (x: number, y: number, height: number) =>
        project(c + x, r + y, height);
    const pixel = (
        point: Point,
        color: number,
        dx: number,
        dy: number,
        w: number,
        h: number,
        alpha = 1,
    ) =>
        ink
            .fillStyle(color, alpha)
            .fillRect(Math.round(point.x + dx), Math.round(point.y + dy), w, h);
    if (activity === 'collectFood') {
        drawFridgeOpening(ink, c, r, elapsed);
    } else if (activity === 'organize') {
        const extension = Math.min(0.12, elapsed / 2800);
        const drawer = front('row', r + 0.843, c);
        panel(ink, drawer, 0.114, 0.884, 11, 16, 0x503f39);
        box(
            ink,
            c + 0.113,
            r + 0.713,
            0.772,
            0.129 + extension,
            10,
            2,
            [0xa47656, 0x765643, 0x986b50],
        );
        box(
            ink,
            c + 0.226,
            r + 0.739,
            0.342,
            0.19,
            12,
            2,
            [0xe2d5b4, 0x8d7e65, 0xb0a082],
        );
        const lip = front('row', r + 0.843 + extension, c);
        panel(ink, lip, 0.114, 0.884, 11, 16, 0xa17a57);
        trim(ink, lip, 13, 0xe0bd8d, 0.455, 0.554);
    } else if (activity === 'board') {
        if (sameTile(tile, presentationBoard)) {
            drawPresentation(ink, presentationScreen, elapsed);
        } else {
            drawPlanningBoard(ink, tile, elapsed);
        }
    } else if (activity === 'decorate') {
        const p = project(...workstationAt(tile).attachments.lamp);
        pixel(p, 0x806951, -1, 0, 2, 13);
        pixel(p, pulse < 3 ? 0xf4d18b : 0xa89d75, -6, -2, 11, 5);
        if (pulse < 3) {
            const glow = spot(0.82, 0.39, 22);
            pixel(glow, 0xf1d489, -11, -4, 22, 8, 0.38);
        }
        if (elapsed > 2000) {
            const drawer = spot(0.72, 0.81, 14);
            pixel(drawer, 0x8e785b, -7, 0, 14, 5);
            pixel(drawer, 0xdbbc86, -2, 1, 4, 1);
        }
    } else if (activity === 'coffee') {
        const base = project(...coffeeCupAt(tile));
        if (elapsed < 720 || elapsed >= 2350) return;
        const pouring = elapsed >= 920 && elapsed < 1910;
        pixel(base, 0x424642, -5, -2, 10, 3, 0.65);
        pixel(base, 0xe2c19a, -3, -7, 6, 6);
        pixel(base, 0xd8b58a, 3, -6, 2, 3);
        pixel(base, elapsed >= 920 ? 0x865c43 : 0xeed9b9, -2, -7, 4, 2);
        if (pouring) pixel(base, 0xbd8a62, -1, -12, 2, 6);
        if (elapsed > 1290 && !pouring)
            pixel(base, 0xffefd4, pulse - 2, -8 - pulse * 2, 2, 3, 0.72);
    } else if (activity === 'cook') {
        if (c === 15) {
            const pan = spot(0.3, 0.47, 28);
            pixel(pan, 0xd18f51, -4 + (pulse % 2) * 2, -2, 5, 3);
            pixel(pan, 0xffebc7, pulse - 2, -4 - pulse * 2, 2, 3, 0.72);
        } else {
            const board = spot(0.5, 0.41, 27);
            pixel(board, 0xca9570, -5, -2, 2 + pulse, 3);
            pixel(board, 0xe1d7b9, 4, -5 + pulse, 7, 2);
        }
    } else if (activity === 'hydrate' || activity === 'cleanCup') {
        const outlet =
            activity === 'hydrate'
                ? spot(0.443, 0.661, 32)
                : spot(0.46, 0.44, 32);
        pixel(outlet, 0xb6e4e5, pulse % 2, 0, 2, 7 - pulse, 0.82);
        if (activity === 'cleanCup') {
            const drain = spot(0.464, 0.452, 25);
            ink.lineStyle(1, 0xbdd5c9, 0.62).strokeEllipse(
                drain.x,
                drain.y,
                5 + pulse * 2,
                2 + pulse,
            );
        }
    } else if (
        activity === 'play' ||
        activity === 'console' ||
        activity === 'tv'
    ) {
        if (activity === 'play') {
            const face = front('row', r + 0.675, c);
            panel(ink, face, 0.214, 0.786, 27, 36, 0x48717a);
            trim(ink, face, 28, 0x93b9ac, 0.23, 0.76);
            const u = 0.29 + pulse * 0.093;
            panel(
                ink,
                face,
                u,
                u + 0.063,
                30 + (pulse % 2),
                33 + (pulse % 2),
                0xf1cd90,
            );
        } else drawTelevision(ink, tile, activity, elapsed);
    } else if (activity === 'chess' || activity === 'pool') {
        const p =
            activity === 'pool'
                ? spot(0.72 + pulse * 0.12, 0.34 + pulse * 0.05, 25)
                : spot(0.243 + pulse * 0.073, 0.234 + 4 * 0.073, 24);
        pixel(p, activity === 'pool' ? 0xffe9ab : 0xf2ddae, -1, -2, 3, 3);
    } else if (activity === 'read') {
        drawLibraryResponse(ink, tile, elapsed);
    } else if (activity === 'water') {
        const root = gardenBed.roots[c - gardenBed.tile[0]];
        if (!root || !grip) return;
        const soil = project(root[0], root[1], root[2]);
        const start = {
            x: grip.x + Math.sign(soil.x - grip.x) * 10,
            y: grip.y + 3,
        };
        for (let drop = 0; drop < 4; drop++) {
            const progress = (((drop + pulse * 0.29) % 4) + 0.42) / 4.5;
            const x = start.x + (soil.x - start.x) * progress;
            const y =
                start.y +
                (soil.y - start.y) * progress -
                Math.sin(progress * Math.PI) * 8;
            pixel({ x, y }, drop % 2 ? 0xa0d1c3 : 0xccede0, 0, 0, 2, 2, 0.82);
        }
        ink.lineStyle(1, 0xb7dbc5, 0.58).strokeEllipse(
            soil.x,
            soil.y,
            3 + pulse * 2,
            2 + pulse,
        );
    } else if (activity === 'eat') {
        const p = spot(c === 19 ? 0.65 : 0.26, 0.49, 23);
        pixel(p, 0xf3e3bb, -3, 0, 7, 3);
        pixel(
            p,
            0xc5875e,
            -2,
            -1,
            Math.max(1, 4 - Math.floor(elapsed / 1400)),
            2,
        );
    } else if (activity === 'clock') {
        const p = project(...receptionClock.position);
        ink.lineStyle(1, 0xeed89c, 0.85).strokeCircle(p.x, p.y, 8);
    }
}

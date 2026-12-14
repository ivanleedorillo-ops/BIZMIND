import type { RoleCode, State } from './activity';
import { box, front, line, panel, polygon, trim } from './office-geometry';
import type { Graphics, Palette } from './office-geometry';
import type { Tile } from './office-map';

type Display = 'screen' | 'board' | 'tv' | 'console' | 'opsMonitor';
const wood: Palette = [0xc6a077, 0x795744, 0xa57d56];
const frame: Palette = [0x48616b, 0x263a46, 0x354d58];
const brass: Palette = [0xd0ae78, 0x9a764d, 0xb89360];

export function displayLayout([c, r]: Tile, kind: Display) {
    const side =
        (kind !== 'board' && kind !== 'opsMonitor' && kind !== 'console') ||
        (kind === 'board' && c === 5);
    const edge = (side ? c : r) + 0.672;
    const along = side ? r : c;
    const base =
        kind === 'board'
            ? 23
            : kind === 'screen' || kind === 'opsMonitor'
              ? 22
              : 20;
    return {
        axis: side ? ('column' as const) : ('row' as const),
        surface: front(side ? 'column' : 'row', edge, along),
        base,
        top: base + (kind === 'board' ? 24 : 21),
        side,
        ground: [c + 0.93, r + 0.93] as Tile,
        facing: (side ? [1, 0] : [0, 1]) as Tile,
    };
}

export function drawDisplay(
    g: Graphics,
    tile: Tile,
    kind: Exclude<Display, 'opsMonitor'>,
) {
    const [c, r] = tile;
    const { side, axis, base, top } = displayLayout(tile, kind);
    const part = (
        u: number,
        v: number,
        w: number,
        length: number,
        z: number,
        h: number,
        material: Palette,
    ) => {
        if (side) box(g, c + v, r + u, length, w, z, h, material);
        else box(g, c + u, r + v, w, length, z, h, material);
    };
    if (kind === 'tv' || kind === 'console') {
        for (const u of [0.152, 0.787]) part(u, 0.23, 0.078, 0.49, 0, 3, frame);
        part(0.058, 0.15, 0.886, 0.663, 3, 11, wood);
        part(0.05, 0.134, 0.897, 0.706, 14, 2, wood);
        const fascia = front(axis, (side ? c : r) + 0.814, side ? r : c);
        panel(g, fascia, 0.11, 0.54, 6, 12, 0x30444d);
        trim(g, fascia, 9, 0x7ca798, 0.18, 0.222);
        panel(g, fascia, 0.61, 0.888, 5, 12, 0x9d7657);
        trim(g, fascia, 10, 0xd8b784, 0.704, 0.792);
        for (const u of [0.199, 0.732]) {
            part(u, 0.632, 0.063, 0.091, 16, 4, frame);
        }
    } else {
        const stand = kind === 'board' ? wood : frame;
        for (const u of [0.154, 0.79]) {
            part(u, 0.345, 0.076, 0.446, 0, 2.5, frame);
            part(u, 0.508, 0.066, 0.09, 2.5, base, stand);
        }
        part(0.211, 0.503, 0.56, 0.074, 11, 2, stand);
    }
    part(
        0.06,
        0.567,
        0.88,
        0.102,
        base,
        top - base,
        kind === 'board' ? wood : frame,
    );
    if (kind === 'board') {
        drawPlanningBoard(g, tile, 0);
        part(0.11, 0.632, 0.781, 0.111, base - 1.6, 1.5, wood);
        part(0.27, 0.699, 0.11, 0.029, base, 1, brass);
    } else if (kind === 'screen') drawPresentation(g, tile, 0, false);
    else drawTelevision(g, tile, kind, 0);
}

export function drawPlanningBoard(g: Graphics, tile: Tile, elapsed: number) {
    const { surface: s, base: z, top } = displayLayout(tile, 'board');
    panel(g, s, 0.095, 0.905, z + 2, top - 2, 0xdddcc7);
    panel(g, s, 0.118, 0.884, top - 8, top - 4, 0xb8ccbe);
    trim(g, s, top - 5.7, 0x526e66, 0.156, 0.255);
    trim(g, s, top - 5.7, 0x526e66, 0.388, 0.51);
    trim(g, s, top - 5.7, 0x526e66, 0.659, 0.777);
    for (const x of [0.358, 0.627])
        line(g, s(x, z + 3.5), s(x, top - 8), 0xb0b8a5);
    for (const [i, hue] of [0xe6c98c, 0xadc5ba, 0xdba791].entries()) {
        const x = 0.153 + i * 0.251;
        const y = z + 6 + (i % 2) * 3;
        panel(g, s, x, x + 0.135, y, y + 6, hue);
        trim(g, s, y + 4, 0x837b62, x + 0.025, x + 0.099);
        trim(g, s, y + 2, 0xa28e70, x + 0.025, x + 0.081);
    }
    const lines = Math.min(3, Math.floor(elapsed / 675));
    for (let index = 0; index < lines; index++) {
        const x = 0.153 + index * 0.251;
        trim(g, s, z + 4, 0x587c6d, x, x + 0.11);
    }
}

export function drawPresentation(
    g: Graphics,
    tile: Tile,
    elapsed: number,
    active = true,
) {
    const { surface: s, base: z, top } = displayLayout(tile, 'screen');
    panel(g, s, 0.096, 0.904, z + 2, top - 2, 0x24414b);
    panel(g, s, 0.121, 0.333, z + 3, top - 3, 0x375d66);
    trim(g, s, top - 5, 0xc6dfcd, 0.155, 0.275);
    for (const row of [0, 1, 2])
        trim(g, s, top - 8 - row * 2, 0x80a69d, 0.161, 0.283 - row * 0.022);
    const beat = active ? Math.floor(elapsed / 370) : 0;
    const slide = Math.floor(beat / 8) % 2;
    const marks = slide ? [4, 7, 8, 9, 12] : [4, 8, 6, 11, 9];
    trim(g, s, z + 4, 0x5a777c, 0.373, 0.858);
    for (const [index, value] of marks.entries()) {
        const left = 0.399 + index * 0.087;
        const h = value + (active && beat % 5 === index ? 1 : 0);
        panel(
            g,
            s,
            left,
            left + 0.048,
            z + 5,
            z + 5 + h,
            index === beat % 5 ? 0xd4b57d : 0x7fb0a5,
        );
    }
    trim(g, s, z + 1, active ? 0x9fd4ad : 0x719687, 0.813, 0.864);
}

export function drawTelevision(
    g: Graphics,
    tile: Tile,
    kind: 'tv' | 'console',
    elapsed: number,
) {
    const { surface: s, base: z, top } = displayLayout(tile, kind);
    const phase = (elapsed % 7500) / 7500;
    if (kind === 'console') {
        panel(g, s, 0.098, 0.902, z + 2, top - 2, 0x345563);
        for (const [left, y, width] of [
            [0.14, 5, 0.2],
            [0.39, 8, 0.2],
            [0.65, 12, 0.17],
        ])
            panel(g, s, left, left + width, z + y, z + y + 2, 0x829f8d);
        const jump = 0.18 + phase * 0.61;
        const lift = Math.sin(phase * Math.PI) * 3;
        panel(g, s, jump, jump + 0.055, z + 7 + lift, z + 10 + lift, 0xe0bb86);
        trim(g, s, z + 1, 0xb6c9ac, 0.792, 0.846);
        return;
    }
    panel(g, s, 0.098, 0.902, z + 2, top - 2, 0x829a9f);
    const ridge = [
        s(0.1, z + 7),
        s(0.27, z + 14),
        s(0.383, z + 9),
        s(0.51, z + 14),
        s(0.716, z + 10),
        s(0.9, z + 13),
        s(0.9, z + 2),
        s(0.1, z + 2),
    ];
    polygon(g, 0x577775, ridge);
    panel(g, s, 0.1, 0.9, z + 2, z + 6, 0x32575f);
    const cloud = 0.14 + phase * 0.52;
    trim(g, s, top - 5, 0xc5d2bf, cloud, cloud + 0.151);
    trim(g, s, top - 6, 0xcbd3c3, cloud + 0.028, cloud + 0.189);
    trim(g, s, z + 4, 0x83ada5, 0.28 + phase * 0.18, 0.49 + phase * 0.18);
    trim(g, s, z + 1, elapsed > 0 ? 0xb6dfae : 0x7a9d94, 0.792, 0.846);
}

const monitorTone: Record<State, number> = {
    idle: 0x5c7378,
    queued: 0xe6b96c,
    working: 0x7ae2b8,
    meeting: 0xb896eb,
    waiting: 0xe49d64,
    complete: 0x6ec991,
    error: 0xe27777,
    cancelled: 0x7e8a90,
};

const monitorHeight: Record<State, number> = {
    idle: 3,
    queued: 6,
    working: 11,
    meeting: 10,
    waiting: 7,
    complete: 12,
    error: 8,
    cancelled: 4,
};

export function drawOperationsConsole(g: Graphics, tile: Tile, span = 2) {
    const [c, r] = tile;
    // Low architectural credenza holding dual live workflow telemetry displays
    box(g, c + 0.08, r + 0.14, span - 0.16, 0.66, 0, 15, frame);
    box(g, c + 0.05, r + 0.11, span - 0.1, 0.72, 15, 2.5, wood);
    const frontFace = front('row', r + 0.8, c);
    for (let bay = 0; bay < span * 2; bay++) {
        const u = 0.12 + bay * 0.46;
        panel(g, frontFace, u, u + 0.36, 3, 13, 0x243640);
        trim(g, frontFace, 10, 0x688c8b, u + 0.06, u + 0.28);
        trim(g, frontFace, 6, 0x456065, u + 0.06, u + 0.24);
    }
    // Dual stand pedestals and monitor housing spanning both tiles
    for (const u of [0.42, span - 0.5]) {
        box(g, c + u, r + 0.36, 0.12, 0.16, 17.5, 5, frame);
    }
    box(g, c + 0.08, r + 0.48, span - 0.16, 0.14, 22, 22, frame);
    trim(g, front('row', r + 0.625, c), 43, 0x708b90, 0.1, span - 0.1);
}

export function drawOperationsTelemetry(
    g: Graphics,
    tile: Tile,
    agents?: Record<RoleCode, State>,
    span = 2,
) {
    const [c, r] = tile;
    const s = front('row', r + 0.625, c);
    g.clear();
    // Main bezel screen interior
    panel(g, s, 0.12, span - 0.12, 24, 42, 0x162b33);
    // Header status strip
    panel(g, s, 0.15, span - 0.15, 38.2, 41.2, 0x264b54);
    trim(g, s, 39.8, 0xcff0df, 0.19, 0.84);
    const roles: RoleCode[] = ['A01', 'A02', 'A03', 'A04', 'A05'];
    const anyActive = roles.some((role) => {
        const st = agents?.[role] ?? 'idle';
        return st === 'working' || st === 'meeting' || st === 'queued';
    });
    const anyError = roles.some((role) => agents?.[role] === 'error');
    const allComplete =
        agents !== undefined &&
        roles.every((role) => agents[role] === 'complete');
    const headerLamp = anyError
        ? 0xf08282
        : anyActive
          ? 0x86f2c7
          : allComplete
            ? 0x7cdca0
            : 0x85a9ad;
    panel(g, s, span - 0.28, span - 0.17, 39.0, 40.7, headerLamp);

    // 5 truthful agent telemetry bars (A01 Mira -> A05 Dev)
    const slotWidth = (span - 0.4) / 5;
    for (const [index, role] of roles.entries()) {
        const st: State = agents?.[role] ?? 'idle';
        const left = 0.2 + index * slotWidth;
        const barW = slotWidth - 0.07;
        // Backing track
        panel(g, s, left, left + barW, 25.5, 37.4, 0x22404a);
        // Live bar height & state color
        panel(
            g,
            s,
            left + 0.025,
            left + barW - 0.025,
            26,
            26 + monitorHeight[st] * 0.92,
            monitorTone[st],
        );
        // Agent badge pip beneath track
        trim(g, s, 24.7, monitorTone[st], left + 0.03, left + barW - 0.03);
    }
}

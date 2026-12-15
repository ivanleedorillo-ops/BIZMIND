import { box, front, line, panel, tile, trim } from './office-geometry';
import type { Graphics, Palette } from './office-geometry';
import { project } from './office-map';

const enamel: Palette = [0xe0daca, 0x9aa99c, 0xbbc5b6];
const brass: Palette = [0xe4c08c, 0x9c7653, 0xb99261];
const steel: Palette = [0xacbeb8, 0x657675, 0x8a9992];
const stone: Palette = [0x526161, 0x34484b, 0x425357];
const sage: Palette = [0xa9ba9e, 0x617e73, 0x8ca08c];
const dark: Palette = [0x536368, 0x2d4146, 0x395357];

export type Appliance =
    | 'fridge'
    | 'range'
    | 'prep'
    | 'coffee'
    | 'sink'
    | 'microwave'
    | 'water';

function counter(g: Graphics, c: number, r: number, w: number) {
    box(g, c + 0.05, r + 0.12, w - 0.1, 0.68, 0, 3, dark);
    box(g, c + 0.035, r + 0.1, w - 0.07, 0.74, 3, 18, sage);
    const f = front('row', r + 0.842, c);
    for (let i = 0; i < w * 2; i++) {
        const u = i * 0.5 + 0.065;
        panel(g, f, u, u + 0.37, 4, 19, 0x526d64);
        panel(g, f, u + 0.025, u + 0.345, 5, 18, 0x899e87);
        trim(g, f, 16, 0xe2c28e, u + 0.12, u + 0.24);
    }
    box(g, c + 0.012, r + 0.075, w - 0.024, 0.81, 21, 3, stone);
    trim(g, front('row', r + 0.886, c), 23, 0x90a096, 0.025, w - 0.026);
    box(g, c + 0.018, r + 0.075, w - 0.036, 0.055, 24, 4, stone);
}

export function drawKitchen(
    g: Graphics,
    kind: Appliance,
    c: number,
    r: number,
    span: number,
) {
    if (kind === 'fridge') {
        box(g, c + 0.09, r + 0.11, 0.82, 0.73, 0, 49, steel);
        const f = front('row', r + 0.844, c);
        for (const [bottom, top] of [
            [3, 17],
            [19, 47],
        ]) {
            panel(g, f, 0.105, 0.895, bottom, top, 0xd9d9c7);
            panel(g, f, 0.13, 0.87, bottom + 1, top - 1, 0xc4cebd);
            panel(
                g,
                f,
                0.18,
                0.205,
                bottom + 3,
                Math.min(top - 2, bottom + 12),
                0x546767,
            );
        }
        panel(g, f, 0.57, 0.715, 31, 36, 0xffe2ac);
        panel(g, f, 0.6, 0.643, 35, 37, 0xac705b);
        return;
    }
    counter(g, c, r, span);
    const f = front('row', r + 0.849, c);
    if (kind === 'range') {
        tile(g, c + 0.09, r + 0.14, 0.78, 0.6, 24.2, 0x263b40);
        for (const x of [0.28, 0.68])
            for (const y of [0.29, 0.58]) {
                const p = project(c + x, r + y, 25);
                g.fillStyle(0x75817a)
                    .fillEllipse(p.x, p.y, 9, 4)
                    .fillStyle(0x344648)
                    .fillEllipse(p.x, p.y, 6, 2);
            }
        panel(g, f, 0.125, 0.875, 4, 17, 0x3a484c);
        panel(g, f, 0.17, 0.83, 6, 14, 0x263b41);
        trim(g, f, 16, 0xe0c999, 0.16, 0.85);
        for (const u of [0.2, 0.39, 0.58, 0.77])
            panel(g, f, u, u + 0.055, 18, 20, 0xdeceb2);
        const p = project(c + 0.3, r + 0.47, 27);
        g.fillStyle(0x425250)
            .fillEllipse(p.x, p.y, 14, 6)
            .fillStyle(0xc9a274)
            .fillEllipse(p.x, p.y - 1, 10, 3);
        line(g, p, project(c + 0.68, r + 0.4, 29), 0x404347, 1, 2);
    } else if (kind === 'prep') {
        box(
            g,
            c + 0.14,
            r + 0.24,
            0.61,
            0.43,
            24,
            2,
            [0xd5aa77, 0xa07b57, 0xb79366],
        );
        for (const [i, color] of [0xd49b69, 0xae664c, 0xb7b578].entries()) {
            const p = project(c + 0.28 + i * 0.12, r + 0.39, 27);
            g.fillStyle(color).fillEllipse(p.x, p.y, 5, 3);
        }
        tile(g, c + 0.45, r + 0.55, 0.2, 0.075, 27, 0xd9ded0);
        tile(g, c + 0.64, r + 0.565, 0.14, 0.045, 27, 0x604b3f);
        box(g, c + 0.72, r + 0.14, 0.14, 0.15, 24, 7, enamel);
        for (const i of [0, 1, 2])
            line(
                g,
                project(c + 0.77, r + 0.2, 30),
                project(c + 0.7 + i * 0.07, r + 0.19, 35 + i),
                0xb89566,
            );
    } else if (kind === 'coffee') {
        for (let i = 0; i < span; i++) {
            const x = c + i;
            box(g, x + 0.14, r + 0.19, 0.72, 0.56, 24, 2, steel);
            box(g, x + 0.16, r + 0.19, 0.65, 0.23, 26, 14, dark);
            box(
                g,
                x + 0.16,
                r + 0.2,
                0.65,
                0.41,
                38,
                6,
                (x - c + c) % 2 === 0 ? brass : steel,
            );
            const controls = front('row', r + 0.612, x);
            panel(g, controls, 0.22, 0.39, 40, 43, 0x304744);
            trim(g, controls, 41, 0x9ccbb7, 0.245, 0.351);
            panel(g, controls, 0.54, 0.64, 40, 42, 0xecddb8);
            box(g, x + 0.43, r + 0.49, 0.1, 0.12, 35, 3, dark);
            for (let k = 0; k < 5; k++)
                tile(
                    g,
                    x + 0.27 + k * 0.085,
                    r + 0.5,
                    0.028,
                    0.19,
                    26.1,
                    0x596763,
                );
            box(g, x + 0.73, r + 0.23, 0.11, 0.13, 26, 9, steel);
            const hopper = project(x + 0.44, r + 0.3, 45);
            g.fillStyle(0x726251)
                .fillEllipse(hopper.x, hopper.y, 11, 5)
                .fillStyle(0x453c34)
                .fillEllipse(hopper.x, hopper.y - 3, 9, 4);
        }
    } else if (kind === 'sink') {
        tile(g, c + 0.15, r + 0.24, 0.65, 0.47, 24.1, 0xc4d0c4);
        tile(g, c + 0.19, r + 0.28, 0.57, 0.39, 24.2, 0x536c6e);
        tile(g, c + 0.25, r + 0.32, 0.45, 0.27, 24.3, 0x829997);
        tile(g, c + 0.43, r + 0.41, 0.095, 0.085, 24.4, 0x425c60);
        const pipe = [
            project(c + 0.46, r + 0.19, 24),
            project(c + 0.46, r + 0.19, 35),
            project(c + 0.46, r + 0.44, 35),
            project(c + 0.46, r + 0.44, 32),
        ];
        for (let i = 1; i < pipe.length; i++)
            line(g, pipe[i - 1], pipe[i], 0xd2ceaf, 1, 2);
        box(g, c + 0.76, r + 0.17, 0.09, 0.1, 24, 5, sage);
    } else if (kind === 'microwave') {
        box(g, c + 0.12, r + 0.16, 0.75, 0.58, 24, 15, enamel);
        const door = front('row', r + 0.743, c);
        panel(g, door, 0.16, 0.65, 26, 37, 0x374c50);
        trim(g, door, 33, 0x749393, 0.2, 0.43);
        panel(g, door, 0.68, 0.8, 32, 36, 0x405553);
        trim(g, door, 34, 0xb4ddb1, 0.7, 0.77);
        for (const u of [0.695, 0.755])
            for (const z of [27, 30])
                panel(g, door, u, u + 0.025, z, z + 1, 0x687972);
    } else {
        box(g, c + 0.23, r + 0.23, 0.48, 0.43, 24, 12, enamel);
        const tap = front('row', r + 0.662, c);
        panel(g, tap, 0.29, 0.65, 25, 33, 0x50696d);
        trim(g, tap, 32, 0x9ac9de, 0.39, 0.49);
        box(g, c + 0.31, r + 0.29, 0.31, 0.28, 36, 2, steel);
        box(
            g,
            c + 0.29,
            r + 0.27,
            0.35,
            0.32,
            38,
            10,
            [0xb5d9d5, 0x75a2aa, 0x8ebbc1],
        );
        tile(g, c + 0.32, r + 0.29, 0.25, 0.23, 48.1, 0xc9e2d7);
    }
}

export function drawFridgeOpening(
    g: Graphics,
    c: number,
    r: number,
    elapsed: number,
) {
    const open = Math.min(
        1,
        Math.max(0, (elapsed - 300) / 440),
        Math.max(0, (3600 - elapsed) / 480),
    );
    if (open === 0) return;
    const f = front('row', r + 0.85, c);
    panel(g, f, 0.11, 0.89, 19, 47, 0x5b7070);
    for (const z of [24, 34, 43]) {
        trim(g, f, z, 0xd5dcca, 0.17, 0.84);
        panel(g, f, 0.28, 0.41, z + 1, z + 4, 0xd9aa7c);
        panel(g, f, 0.49, 0.67, z + 1, z + 3, 0xb0bf8d);
    }
    const swing = open * Math.PI * 0.47;
    const hinge = c + 0.885;
    const edge = (z: number) =>
        project(
            hinge - 0.775 * Math.cos(swing),
            r + 0.854 + 0.36 * Math.sin(swing),
            z,
        );
    g.fillStyle(0xc4cebd).fillPoints(
        [f(0.885, 47), edge(47), edge(19), f(0.885, 19)],
        true,
    );
    line(g, edge(24), edge(39), 0x6a7b74, 1, 2);
}

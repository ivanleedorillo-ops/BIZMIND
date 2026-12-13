import type Phaser from 'phaser';
import { line, polygon } from './office-geometry';
import type { Graphics, Point } from './office-geometry';
import {
    dataWallArt,
    doorLeaf,
    groundDepth,
    project,
    receptionClock,
    sameTile,
    walls,
} from './office-map';
import type { Wall } from './office-map';

export type WallArt = {
    wall: Wall;
    body: Graphics;
    panel?: Graphics;
    angle?: number;
    opacity: number;
};

function face(p: Point, q: Point) {
    return (u: number, z: number) => ({
        x: p.x + (q.x - p.x) * u,
        y: p.y + (q.y - p.y) * u - z,
    });
}

type Face = ReturnType<typeof face>;

function band(
    g: Graphics,
    f: Face,
    left: number,
    right: number,
    bottom: number,
    top: number,
    color: number,
) {
    polygon(g, color, [
        f(left, top),
        f(right, top),
        f(right, bottom),
        f(left, bottom),
    ]);
}

const alongRow = (wall: Wall) => wall.start[1] === wall.end[1];

// Exterior rear walls always stand behind the floor's occupants. Interior faces
// need their own foot depth when a character walks around a return or doorway.
function shellRuns() {
    const runs: Wall[][] = walls
        .filter((w) => !w.rear || w.door)
        .map((w) => [w]);
    for (const horizontal of [true, false]) {
        const axis = horizontal ? 0 : 1;
        const rear = walls
            .filter((w) => w.rear && !w.door && alongRow(w) === horizontal)
            .sort((a, b) => a.start[axis] - b.start[axis]);
        let run: Wall[] = [];
        for (const w of rear) {
            if (!run.length || !sameTile(run[run.length - 1].end, w.start)) {
                run = [];
                runs.push(run);
            }
            run.push(w);
        }
    }
    return runs;
}

function windowBay(
    g: Graphics,
    f: Face,
    panes: number,
    interior: boolean,
    sill = interior ? 14 : 22,
) {
    band(g, f, 0.04, panes - 0.04, sill, 47, 0x968676);
    band(g, f, 0.09, panes - 0.09, sill + 2, 45, 0x394f56);
    band(
        g,
        f,
        0.14,
        panes - 0.14,
        sill + 4,
        43,
        interior ? 0x9fb7ae : 0xa8cbd0,
    );
    if (!interior && sill < 25) {
        // A distant roofline stays inside the glazing reveal.
        for (let i = 0; i < panes * 4; i++) {
            const u = 0.14 + (i * (panes - 0.28)) / (panes * 4);
            band(
                g,
                f,
                u,
                u + (panes - 0.28) / (panes * 4),
                sill + 4,
                29 + ((i * 7) % 6),
                0x88a6aa,
            );
        }
        band(g, f, 0.14, panes - 0.14, sill + 4, 28, 0x74939a);
    }
    for (let i = 1; i < panes; i++)
        band(g, f, i - 0.031, i + 0.031, sill + 2, 45, 0x536368);
    for (let i = 0; i < panes; i++)
        line(g, f(i + 0.24, sill + 8), f(i + 0.42, 41), 0xdde8db, 0.65, 1);
    band(g, f, 0.015, panes - 0.015, sill - 1, sill + 1, 0xeae0cb);
}

export function swingDoor(g: Graphics, w: Wall, step: number) {
    const { hinge, tip } = doorLeaf(w, step / 12);
    const f = face(project(...hinge), project(...tip));
    g.clear();
    band(g, f, 0, 1, 1, 49, 0x795840);
    band(g, f, 0.025, 0.966, 2, 48, 0xba9269);
    band(g, f, 0.17, 0.55, 28, 43, 0x645b51);
    band(g, f, 0.2, 0.52, 29, 42, 0x8ea9ab);
    band(g, f, 0.74, 0.84, 21, 26, 0x705d4a);
    line(g, f(0.68, 24), f(0.83, 24), 0xf0d5a2, 1, 2);
    line(g, f(0.04, 47), f(0.97, 47), 0xe2bf91);
}

export function drawWalls(scene: Phaser.Scene): WallArt[] {
    return shellRuns().map((run) => {
        const wall = run[0],
            count = run.length;
        const p = project(...wall.start),
            q = project(...wall.end),
            f = face(p, q);
        // The near edge must cover objects standing against its far face.
        const depth = wall.rear
            ? wall.door
                ? -8.7
                : -9
            : groundDepth(wall.end, 0.02);
        const base = scene.add.graphics().setDepth(depth);
        const body = scene.add.graphics().setDepth(depth + 0.01);
        const sunny = alongRow(wall);
        // Extend interior paint half a screen pixel below the neighboring slice.
        // The shared edge then stays opaque at fractional camera zoom.
        const left = wall.rear ? 0 : -0.012;
        const right = count + (wall.rear ? 0 : 0.012);
        band(
            base,
            f,
            left,
            right,
            0,
            wall.door ? 1 : 4,
            wall.door ? 0xb6a48e : 0xaa9987,
        );
        if (wall.door) {
            band(body, f, 0, 0.085, 0, 51, 0x927759);
            band(body, f, 0.915, 1, 0, 51, 0x927759);
            band(body, f, left, right, 49, 54, sunny ? 0xeee4d2 : 0xdbcfba);
            band(body, f, left, right, 52, 54, 0xf5ead6);
            const panel = scene.add.graphics().setDepth(depth + 0.02);
            swingDoor(panel, wall, 0);
            return { wall, body, panel, angle: 0, opacity: 1 };
        }
        band(body, f, left, right, 3, 53, sunny ? 0xeee4d2 : 0xdbcfba);
        band(body, f, left, right, 3, 5, sunny ? 0xcbbb9f : 0xb7a991);
        band(body, f, left, right, 52, 54, 0xf5ead6);
        for (let i = 0; i < count; i++) {
            const w = run[i];
            const local = face(project(...w.start), project(...w.end));
            if (w.kind === 'window' || w.kind === 'glass') {
                let panes = 1;
                while (
                    run[i + panes]?.kind === w.kind &&
                    run[i + panes]?.sill === w.sill
                )
                    panes++;
                windowBay(body, local, panes, w.kind === 'glass', w.sill);
                i += panes - 1;
            } else if (
                sameTile(w.a, receptionClock.edge[0]) &&
                sameTile(w.b, receptionClock.edge[1])
            ) {
                const [c, r, z] = receptionClock.position;
                const clockFace = (u: number, height: number) =>
                    project(c, r + u, z + height);
                const dial = (radius: number, height: number) =>
                    Array.from({ length: 12 }, (_, step) => {
                        const angle = (step * Math.PI) / 6;
                        return clockFace(
                            Math.cos(angle) * radius,
                            Math.sin(angle) * height,
                        );
                    });
                polygon(body, 0x775f43, dial(0.205, 8));
                polygon(body, 0xd3ba8e, dial(0.178, 7));
                polygon(body, 0x294d4d, dial(0.147, 5.9));
                for (const turn of [0, 1, 2, 3]) {
                    const angle = (turn * Math.PI) / 2;
                    line(
                        body,
                        clockFace(
                            Math.cos(angle) * 0.115,
                            Math.sin(angle) * 4.7,
                        ),
                        clockFace(
                            Math.cos(angle) * 0.091,
                            Math.sin(angle) * 3.7,
                        ),
                        0xe7ce98,
                    );
                }
            } else if (
                sameTile(w.a, dataWallArt.edge[0]) &&
                sameTile(w.b, dataWallArt.edge[1])
            ) {
                const z = dataWallArt.position[2];
                band(body, local, 0.12, 0.88, z - 10, z + 10, 0x775f48);
                band(body, local, 0.15, 0.85, 25, 43, 0xe9dbc1);
                band(body, local, 0.21, 0.79, 27, 41, 0x335e60);
                for (const h of [30, 33, 36]) {
                    line(body, local(0.25, h), local(0.42, h + 2), 0xb2c7a5);
                    line(body, local(0.42, h + 2), local(0.7, h + 1), 0xceb883);
                }
            }
        }
        return { wall, body, opacity: 1 };
    });
}

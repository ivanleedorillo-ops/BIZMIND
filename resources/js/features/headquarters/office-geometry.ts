import type Phaser from 'phaser';
import { project } from './office-map';

export type Point = ReturnType<typeof project>;
export type Palette = readonly [top: number, front: number, side: number];
export type Graphics = Phaser.GameObjects.Graphics;

export function polygon(
    g: Graphics,
    color: number,
    points: Point[],
    alpha = 1,
) {
    g.fillStyle(color, alpha).fillPoints(points, true, true);
}

export function tile(
    g: Graphics,
    c: number,
    r: number,
    width: number,
    length: number,
    height: number,
    color: number,
    alpha = 1,
) {
    polygon(
        g,
        color,
        [
            project(c, r, height),
            project(c + width, r, height),
            project(c + width, r + length, height),
            project(c, r + length, height),
        ],
        alpha,
    );
}

export function box(
    g: Graphics,
    c: number,
    r: number,
    width: number,
    length: number,
    base: number,
    height: number,
    colors: Palette,
) {
    const top = base + height;
    polygon(g, colors[1], [
        project(c, r + length, top),
        project(c + width, r + length, top),
        project(c + width, r + length, base),
        project(c, r + length, base),
    ]);
    polygon(g, colors[2], [
        project(c + width, r, top),
        project(c + width, r + length, top),
        project(c + width, r + length, base),
        project(c + width, r, base),
    ]);
    tile(g, c, r, width, length, top, colors[0]);
}

export function line(
    g: Graphics,
    from: Point,
    to: Point,
    color: number,
    alpha = 1,
    width = 1,
) {
    g.lineStyle(width, color, alpha).lineBetween(from.x, from.y, to.x, to.y);
}

export function front(axis: 'column' | 'row', edge: number, along: number) {
    return (u: number, z: number) =>
        axis === 'column'
            ? project(edge, along + u, z)
            : project(along + u, edge, z);
}

export function panel(
    g: Graphics,
    surface: ReturnType<typeof front>,
    left: number,
    right: number,
    bottom: number,
    top: number,
    tone: number,
) {
    polygon(g, tone, [
        surface(left, top),
        surface(right, top),
        surface(right, bottom),
        surface(left, bottom),
    ]);
}

export function trim(
    g: Graphics,
    surface: ReturnType<typeof front>,
    inches: number,
    shade: number,
    start: number,
    end: number,
) {
    line(g, surface(start, inches), surface(end, inches), shade);
}

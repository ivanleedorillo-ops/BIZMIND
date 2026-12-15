import type Phaser from 'phaser';
import type { Selection } from './activity';
import {
    drawAshFloor,
    drawDataChair,
    drawDataDesk,
    drawDataFloor,
    drawDataPlanter,
    drawDataStorage,
} from './office-data-art';
import { bookcaseAt, dataStudio, workstationAt } from './office-data-layout';
import {
    arrival,
    arrivalLanding,
    openings,
    columns,
    conference,
    fixtureKey,
    fixtures,
    gardenBed,
    groundDepth,
    operations,
    opsMonitor,
    plants,
    presentationDepth,
    presentationFace,
    project,
    roomAt,
    rooms,
    roomIds,
    rows,
    sameTile,
    seats,
    sofaCushions,
    sofaDepth,
    stations,
    viewHeight,
    viewWidth,
} from './office-map';
import type { Tile } from './office-map';

import { box, tile } from './office-geometry';
import type { Graphics } from './office-geometry';
import {
    drawBenchPart,
    drawChair,
    drawConferenceTable,
    drawDesk,
    drawFixture,
    drawGardenBedPart,
    drawGardenFoliage,
    drawPlant,
    drawSofa,
} from './office-interior-art';
export {
    drawChair,
    drawConferenceTable,
    drawDesk,
    drawFixture,
    drawPlant,
    drawSofa,
} from './office-interior-art';

export function drawFloor(g: Graphics) {
    g.fillStyle(0x282b27).fillRect(0, 0, viewWidth, viewHeight);
    for (let i = 0; i < 11; i++)
        g.fillStyle(0x4a4d44, 0.045).fillEllipse(
            viewWidth / 2,
            viewHeight * 0.59,
            1250 - i * 49,
            650 - i * 32,
        );

    tile(g, -0.12, -0.12, columns + 0.48, rows + 0.48, -17, 0x171916, 0.72);
    box(g, 0, 0, columns, rows, -11, 11, [0xaaa297, 0x453b37, 0x5f5148]);
    const [west, north, east, south] = arrivalLanding.bounds;
    box(
        g,
        west,
        north,
        east - west,
        south - north,
        -11,
        11,
        [0x8e918b, 0x4c5355, 0x6f7570],
    );
    for (const [c, r] of arrival) {
        tile(g, c + 0.035, r + 0.045, 0.929, 0.91, 0, 0xa9aaa0);
        for (const split of [0.31, 0.63])
            tile(g, c + 0.08, r + split, 0.856, 0.021, 0.02, 0x74776f);
    }
    for (const edge of [north + 0.048, south - 0.091])
        tile(g, west + 0.08, edge, east - west - 0.08, 0.045, 1, 0xc6b69b);
    for (const step of [0.087, 0.18])
        tile(g, west + step, north + 0.095, 0.029, 0.81, 1, 0x817b6e);
    tile(g, east - 0.98, north + 0.17, 0.8, 0.66, 1, 0x3b4447);
    for (let i = 1; i < 6; i++)
        tile(g, east - 0.93, north + 0.17 + i * 0.094, 0.7, 0.02, 1, 0x998062);
    tile(g, east - 0.113, north + 0.04, 0.113, 0.921, 1, 0xc1a786);

    for (let r = 0; r < rows; r++)
        for (let c = 0; c < columns; c++) {
            const id = roomAt([c, r]);
            const finish = id ? rooms[id].finish : 'tile';
            if (finish === 'oak' || id === 'data') continue;
            const base = id ? rooms[id].floor : 0xb9b4aa;
            const pattern = (c * 13 + r * 23 + c * r * 7) % 7;
            const shade =
                base +
                [0, 0x030303, -0x020202, 0x040303, -0x030303, 0x020101, 0][
                    pattern
                ];
            const border =
                finish === 'carpet' || finish === 'rubber' ? 0.008 : 0.021;
            tile(
                g,
                c + border,
                r + border,
                1 - border * 2,
                1 - border * 2,
                0,
                shade,
            );
            if (finish === 'tile' || finish === 'pavers') {
                const grout = finish === 'pavers' ? 0x6b6559 : 0xcfc9bd;
                tile(g, c + 0.02, r + 0.04, 0.93, 0.024, 0, grout, 0.7);
                tile(g, c + 0.02, r + 0.48, 0.93, 0.025, 0, grout, 0.43);
                tile(
                    g,
                    c + (pattern % 2 ? 0.33 : 0.64),
                    r + 0.04,
                    0.021,
                    0.43,
                    0,
                    grout,
                    0.47,
                );
                tile(
                    g,
                    c + (pattern % 2 ? 0.65 : 0.31),
                    r + 0.51,
                    0.021,
                    0.46,
                    0,
                    grout,
                    0.38,
                );
            } else {
                for (let fleck = 0; fleck < 4; fleck++) {
                    const p = project(
                        c + 0.12 + ((pattern + fleck * 3) % 9) * 0.084,
                        r + 0.12 + ((pattern * 3 + fleck * 2) % 8) * 0.097,
                    );
                    g.fillStyle(fleck % 2 ? 0x4a5365 : 0xe3d8c2, 0.35).fillRect(
                        Math.round(p.x),
                        Math.round(p.y),
                        1 + (fleck % 2),
                        1,
                    );
                }
            }
            if (!id && (r === 5 || r === 11))
                tile(g, c + 0.04, r + 0.82, 0.92, 0.058, 0, 0x9d846d, 0.65);
        }

    for (const room of roomIds) {
        const area = rooms[room];
        if (area.finish === 'oak') drawAshFloor(g, area.bounds, area.floor);
    }
    for (const [a, b] of openings) {
        const column = a[0] !== b[0];
        const c = column ? Math.max(a[0], b[0]) - 0.08 : a[0];
        const r = column ? a[1] : Math.max(a[1], b[1]) - 0.08;
        tile(
            g,
            c,
            r,
            column ? 0.16 : 1,
            column ? 1 : 0.16,
            0.3,
            0xb3997d,
            0.72,
        );
    }
    const runners = [
        // Operations & Reception arrival mat + waiting rug
        [0.22, 7.95, 1.67, 0.86, 0x54647b],
        [0.08, 8.95, 1.84, 1.96, 0x678078],
        // Back row professional office rugs: Jon, Lina, Amara, Dev
        [5.29, 0.82, 3.42, 2.26, 0x586f73],
        [9.29, 0.84, 3.36, 2.24, 0x916e7a],
        [13.28, 0.84, 3.42, 2.26, 0x666d65],
        [17.36, 0.82, 4.18, 2.48, 0x635a70],
        // Central Conference Room grand rug
        [6.65, 6.63, 4.65, 3.12, 0x4e6777],
        // Kitchen dining rug
        [16.85, 8.65, 3.65, 2.02, 0x8f9b82],
        // Employee Lounge rug (framing TV, coffee table, 3-seater sofa, and matching chairs)
        [7.72, 13.52, 4.12, 3.04, 0x916556],
        // Recreation Room coherent zone mats (Arcade, Console, Billiards, Chess)
        [13.08, 12.08, 2.04, 1.84, 0x525a70],
        [18.92, 12.08, 2.34, 1.84, 0x4b6069],
        [13.45, 14.38, 3.1, 2.24, 0x4e5b66],
        [18.88, 14.45, 2.94, 2.1, 0x5e546b],
    ];
    for (const [c, r, w, l, tint] of runners) {
        tile(g, c, r, w, l, 0.4, 0x594c45, 0.7);
        tile(g, c + 0.06, r + 0.06, w - 0.12, l - 0.12, 0.5, tint);
        for (const off of [0.13, l - 0.18]) {
            tile(g, c + 0.12, r + off, w - 0.24, 0.035, 0.6, 0xcdb791, 0.83);
            tile(
                g,
                c + 0.18,
                r + off + 0.045,
                w - 0.36,
                0.014,
                0.6,
                0xb49b7c,
                0.68,
            );
        }
        for (const edge of [0.128, w - 0.163])
            tile(g, c + edge, r + 0.154, 0.035, l - 0.31, 0.6, 0xcdb791, 0.63);
        for (let u = 0.2; u < w - 0.18; u += 0.14)
            tile(g, c + u, r + l - 0.048, 0.035, 0.076, 0.61, 0xd7c09a, 0.53);
    }
    drawDataFloor(g);
    for (const [c, r, length] of [
        [6.1, 0.09, 1.6],
        [10.1, 0.09, 1.5],
        [14.1, 0.09, 1.5],
        [18.1, 0.09, 1.6],
    ]) {
        tile(g, c, r, length, 1.25, 1, 0xffecc0, 0.16);
        tile(g, c, r + 0.08, length, 0.29, 1, 0xffecc0, 0.19);
        for (let i = 0; i < Math.floor(length * 2); i++)
            tile(g, c + i * 0.52, r + 0.12, 0.026, 1.15, 1, 0x526171, 0.17);
    }
}
export function drawFurniture(
    scene: Phaser.Scene,
    select: (item: Selection) => void,
) {
    const gardenFoliage: Graphics[] = [];
    const add = (cell: Tile, extra = 0) =>
        scene.add.graphics().setDepth(groundDepth(cell, extra));
    for (const station of stations) {
        const isData = station.room === 'data';
        if (isData) {
            drawDataDesk(add(dataStudio.workstation.keyboardGround), 0);
            drawDataDesk(add(dataStudio.workstation.ground), 1);
        } else
            drawDesk(
                add(workstationAt(station.desk).ground),
                station.desk,
                station.ink,
                false,
                station.role === 'A05',
            );
        const p = project(
            station.desk[0] + 0.51,
            station.desk[1] + (isData ? 0.9 : 0.46),
            22,
        );
        scene.add
            .zone(p.x, p.y, isData ? 76 : 51, isData ? 56 : 42)
            .setDepth(station.desk[0] + station.desk[1] + 1.16)
            .setInteractive({ useHandCursor: true })
            .on('pointerup', (pointer: Phaser.Input.Pointer) => {
                if (pointer.getDistance() < 8) select(station.role);
            });
    }
    for (const plant of plants) {
        const ink = add(plant, 1.55);
        if (sameTile(plant, dataStudio.planter)) drawDataPlanter(ink);
        else drawPlant(ink, plant);
    }
    for (const seat of seats) {
        if (sameTile(seat.tile, dataStudio.workstation.approach))
            drawDataChair(add(dataStudio.workstation.seat, -0.06));
        else if (seat.kind !== 'sofa' && seat.kind !== 'bench') {
            const dc = seat.face[0] - seat.tile[0];
            const dr = seat.face[1] - seat.tile[1];
            const side = Math.abs(dc) > Math.abs(dr);
            const flip = side ? dc > 0 : dr > 0;
            const splitNearBack =
                !flip &&
                (seat.kind === 'meeting' ||
                    seat.kind === 'lounge' ||
                    seat.kind === 'dining' ||
                    seat.kind === 'game');
            if (splitNearBack) {
                drawChair(
                    add(seat.position, -0.06),
                    seat.tile,
                    seat.face,
                    seat.kind,
                    seat.position,
                    'base',
                );
                drawChair(
                    add(seat.position, 0.18),
                    seat.tile,
                    seat.face,
                    seat.kind,
                    seat.position,
                    'back',
                );
            } else {
                drawChair(
                    add(seat.position, -0.06),
                    seat.tile,
                    seat.face,
                    seat.kind,
                    seat.position,
                    'all',
                );
            }
        }
    }
    const [c, r] = conference;
    // Center-plane depth (8+7+2.25 = 17.25) cleanly places far-side seat (Mira 15.25)
    // behind the tabletop while keeping all four near-side seats (17.84..18.86) in front.
    drawConferenceTable(add(conference, 2.25), conference);
    const meeting = project(c + 0.82, r + 0.8, 22);
    scene.add
        .zone(meeting.x, meeting.y, 83, 42)
        .setDepth(groundDepth(conference, 2.27))
        .setInteractive({ useHandCursor: true })
        .on('pointerup', (pointer: Phaser.Input.Pointer) => {
            if (pointer.getDistance() < 8) select('conference');
        });
    drawDesk(add(workstationAt(operations).ground), operations, 0x8ae5c2, true);
    const consolePosition = project(
        operations[0] + 0.7,
        operations[1] + 0.38,
        28,
    );
    scene.add
        .zone(consolePosition.x, consolePosition.y, 66, 42)
        .setDepth(operations[0] + operations[1] + 1.27)
        .setInteractive({ useHandCursor: true })
        .on('pointerup', (pointer: Phaser.Input.Pointer) => {
            if (pointer.getDistance() < 8) select('operations');
        });
    for (const fixture of fixtures) {
        const [c, r] = fixture.tile;
        const span = fixture.span ?? 1;
        const depth = fixture.depth ?? 1;
        const layer = span + depth - 0.17;
        const multiPart =
            fixture.kind === 'sofa' ||
            fixture.kind === 'bench' ||
            fixture.kind === 'garden' ||
            (fixture.kind === 'coffee' && span > 1);
        const g = multiPart ? undefined : add(fixture.tile, layer);
        if (g) {
            tile(
                g,
                c + 0.11,
                r + 0.13,
                span - 0.17,
                depth - 0.25,
                0,
                0x473a36,
                0.22,
            );
        }
        if (
            g &&
            fixture.room === 'data' &&
            (fixture.kind === 'shelf' ||
                fixture.kind === 'cabinet' ||
                fixture.kind === 'server')
        ) {
            drawDataStorage(
                g.setDepth(groundDepth(dataStudio[fixture.kind].ground)),
                fixture.kind,
            );
        } else if (fixture.kind === 'garden') {
            for (let i = 0; i < gardenBed.span; i++) {
                drawGardenBedPart(add([c + i, r], 1.83), i);
                const leaves = add([c + i, r], 1.88);
                drawGardenFoliage(leaves, i);
                gardenFoliage.push(leaves);
            }
        } else if (fixture.kind === 'coffee' && span > 1) {
            for (let i = 0; i < span; i++) {
                const seg = add([c + i, r], 1.83);
                tile(seg, c + i + 0.04, r + 0.12, 0.92, 0.76, 0, 0x473a36, 0.2);
                drawFixture(seg, 'coffee', c + i, r, 1, 1);
            }
        } else if (fixture.kind === 'sofa') {
            const vertical = depth > 1;
            for (const layer of ['base', 'back'] as const)
                for (const index of sofaCushions.keys())
                    drawSofa(
                        scene.add
                            .graphics()
                            .setDepth(
                                sofaDepth(fixture.tile, vertical, index, layer),
                            ),
                        c,
                        r,
                        vertical,
                        index,
                        layer,
                    );
        } else if (fixture.kind === 'bench') {
            const count = Math.max(span, depth);
            for (let i = 0; i < count; i++) {
                const partC = c + (span > 1 ? i : 0);
                const partR = r + (depth > 1 ? i : 0);
                const anchor: Tile =
                    depth > 1
                        ? [partC + 0.24, partR + 0.5]
                        : [partC + 0.5, partR + 0.23];
                drawBenchPart(
                    add(anchor, -0.18),
                    partC,
                    partR,
                    i === 0,
                    i === count - 1,
                    'base',
                );
                drawBenchPart(
                    add(anchor, 0.22),
                    partC,
                    partR,
                    i === 0,
                    i === count - 1,
                    'back',
                );
            }
        } else if (g) {
            if (fixture.kind === 'shelf')
                g.setDepth(groundDepth(bookcaseAt(fixture.tile).ground));
            else if (fixture.kind === 'table')
                // Center-plane table depth keeps near-side dining & lounge chairs cleanly in front
                g.setDepth(groundDepth(fixture.tile, span > 1 ? 1.85 : 1.5));
            else if (fixture.kind === 'pool' || fixture.kind === 'opsMonitor')
                // Center-plane depth sorts cleanly against all surrounding walkways & stands
                g.setDepth(groundDepth(fixture.tile, 1.85));
            else if (fixture.kind === 'screen')
                g.setDepth(groundDepth(fixture.tile, presentationDepth));
            drawFixture(g, fixture.kind, c, r, span, depth);
        }
        const screen = fixture.kind === 'screen';
        const p = screen
            ? project(c + presentationFace, r + depth / 2, 31)
            : project(c + span / 2, r + depth / 2, 13);
        scene.add
            .zone(
                p.x,
                p.y,
                screen ? 59 : 31 + (span + depth - 1) * 26,
                screen ? 54 : 37,
            )
            .setDepth(
                groundDepth(
                    fixture.tile,
                    (screen ? presentationDepth : layer) + 0.01,
                ),
            )
            .setInteractive({ useHandCursor: true })
            .on('pointerup', (pointer: Phaser.Input.Pointer) => {
                if (pointer.getDistance() < 8)
                    select(
                        fixture.kind === 'opsMonitor' &&
                            sameTile(fixture.tile, opsMonitor)
                            ? 'operations'
                            : fixtureKey(fixture),
                    );
            });
    }
    return gardenFoliage;
}

export function drawDeskDecoration(g: Graphics, desk: Tile, variant: number) {
    g.clear();
    if (variant === 0) return;
    const [c, r] = desk;
    const swatch = [0xf6bd84, 0xabd4aa, 0xd3aceb, 0x9fcde2][(variant - 1) % 4];
    box(g, c + 0.11, r + 0.67, 0.19, 0.15, 21, 4, [swatch, 0x776d63, 0xa9a897]);
    box(g, c + 0.14, r + 0.69, 0.13, 0.11, 25, 8, [swatch, 0x637b69, 0x839880]);
}

export function drawCelebration(g: Graphics, phase: number) {
    g.clear();
    g.fillStyle(0xf7cf7a).fillRect(-17, -31 - phase, 3, 3);
    g.fillStyle(0xb3e9c1).fillRect(17, -36 + phase, 3, 3);
}

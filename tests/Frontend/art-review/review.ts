import Phaser from 'phaser';
import {
    drawDesk,
    drawChair,
    drawPlant,
    drawFixture,
    drawConferenceTable,
} from '../../../resources/js/features/headquarters/office-art';
import {
    drawDataChair,
    drawDataDesk,
    drawDataPlanter,
    drawDataStorage,
} from '../../../resources/js/features/headquarters/office-data-art';
import { dataStudio } from '../../../resources/js/features/headquarters/office-data-layout';
import { drawWalls } from '../../../resources/js/features/headquarters/office-walls';
import {
    rooms,
    columns,
    rows,
    isFloor,
    roomAt,
    fixtureNames,
    fixtures,
    entryTile,
    connections,
    seats,
    placements,
    stations,
    walls,
    findPath,
    project,
} from '../../../resources/js/features/headquarters/office-map';
import { validateOffice } from '../../../resources/js/features/headquarters/office-validation';
import type { Tile } from '../../../resources/js/features/headquarters/office-map';
import type { Graphics } from '../../../resources/js/features/headquarters/office-geometry';

function floorPlan() {
    const ctx = document
        .querySelector<HTMLCanvasElement>('#plan')!
        .getContext('2d')!;
    const size = 34;
    ctx.fillStyle = '#f5f0e6';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const at = ([c, r]: Tile) => [14 + (c + 2) * size, 16 + r * size] as const;
    for (let r = 0; r < rows; r++)
        for (let c = -2; c < columns; c++) {
            if (!isFloor([c, r])) continue;
            const room = roomAt([c, r]);
            ctx.fillStyle =
                room === 'data' ? '#d3e4dc' : room ? '#e6dfd1' : '#fffcf3';
            ctx.fillRect(...at([c, r]), size, size);
        }
    for (const p of placements) {
        const [l, b, r, f] = p.bounds;
        ctx.fillStyle = p.room === 'data' ? '#58786e' : '#b5a88f';
        ctx.fillRect(
            ...at([l + 0.07, b + 0.07]),
            (r - l - 0.14) * size,
            (f - b - 0.14) * size,
        );
    }
    for (const w of walls) {
        ctx.strokeStyle = w.door
            ? '#b16a32'
            : w.kind === 'window' || w.kind === 'glass'
              ? '#85aeb2'
              : '#42514d';
        ctx.lineWidth = w.door ? 3 : 2;
        ctx.setLineDash(w.door ? [4, 3] : []);
        ctx.beginPath();
        ctx.moveTo(...at(w.start));
        ctx.lineTo(...at(w.end));
        ctx.stroke();
    }
    for (const { id, type, edges } of connections) {
        if (type === 'open') {
            for (const [a, b] of edges) {
                const [x, y] =
                    a[1] !== b[1]
                        ? [a[0], Math.max(a[1], b[1])]
                        : [Math.max(a[0], b[0]), a[1]];
                const to: Tile = a[1] !== b[1] ? [x + 1, y] : [x, y + 1];
                ctx.lineWidth = 3;
                ctx.strokeStyle = '#2a8877';
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(...at([x, y]));
                ctx.lineTo(...at(to));
                ctx.stroke();
            }
        }
        const [a, b] = edges[Math.floor(edges.length / 2)];
        const [x, y] = at([(a[0] + b[0]) / 2 + 0.5, (a[1] + b[1]) / 2 + 0.5]);
        ctx.font = 'bold 9px system-ui';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fbf7eb';
        ctx.fillRect(x - 11, y - 7, 22, 10);
        ctx.fillStyle = type === 'door' ? '#94511c' : '#2a6d60';
        ctx.fillText(id, x, y + 1);
    }
    for (const seat of seats) {
        ctx.fillStyle = '#477a71';
        ctx.beginPath();
        ctx.arc(...at(seat.position), 3.6, 0, Math.PI * 2);
        ctx.fill();
    }
    for (const station of stations) {
        const start = entryTile;
        ctx.strokeStyle = station.role === 'A01' ? '#307c71' : '#748e80';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        for (const [i, [c, r]] of [
            start,
            ...findPath(start, station.seat),
        ].entries()) {
            const p = at([c + 0.5, r + 0.5]);
            if (i === 0) ctx.moveTo(...p);
            else ctx.lineTo(...p);
        }
        ctx.stroke();
    }
    ctx.font = 'bold 12px system-ui';
    ctx.textAlign = 'center';
    for (const room of Object.values(rooms)) {
        const [l, b, w, d] = room.bounds;
        const [x, y] = at([l + w / 2, b + d - 0.35]);
        const width = ctx.measureText(room.title).width;
        ctx.fillStyle = '#fbf7eb';
        ctx.fillRect(x - width / 2 - 3, y - 12, width + 6, 16);
        ctx.fillStyle = '#26423e';
        ctx.fillText(room.title, x, y);
    }
}

class Review extends Phaser.Scene {
    create() {
        const group = document.querySelector('#sample')!;
        const inventory = document.querySelector('#inventory')!;
        const snapshot = (
            title: string,
            details: string,
            cell: Tile,
            draw: (g: Graphics) => void,
            parent: Element = group,
        ) => {
            const source = document.createElement('canvas');
            source.width = 256;
            source.height = 160;
            const g = this.make.graphics(undefined, false);
            const p = project(...cell);
            g.translateCanvas(122 - p.x, 85 - p.y);
            draw(g);
            g.generateTexture(source, 256, 160);
            g.destroy();
            const ctx = source.getContext('2d')!;
            const { data } = ctx.getImageData(0, 0, 256, 160);
            let l = 256,
                t = 160,
                r = -1,
                b = -1;
            for (let y = 0; y < 160; y++)
                for (let x = 0; x < 256; x++)
                    if (data[(y * 256 + x) * 4 + 3]) {
                        l = Math.min(l, x);
                        r = Math.max(r, x);
                        t = Math.min(t, y);
                        b = Math.max(b, y);
                    }
            if (r < l) throw new Error('Empty art preview ' + title);
            const crop = document.createElement('canvas');
            crop.width = r - l + 1;
            crop.height = b - t + 1;
            crop.getContext('2d')!.drawImage(
                source,
                l,
                t,
                crop.width,
                crop.height,
                0,
                0,
                crop.width,
                crop.height,
            );
            const card = document.createElement('article'),
                swatch = document.createElement('div');
            swatch.className = 'swatch';
            const uri = crop.toDataURL();
            for (const scale of [1, 2]) {
                const img = new Image();
                img.src = uri;
                img.alt = title + ' at ' + scale + '×';
                img.width = crop.width * scale;
                img.height = crop.height * scale;
                swatch.append(img);
            }
            const name = document.createElement('h3');
            name.textContent = title;
            const meta = document.createElement('small');
            meta.textContent =
                details + ' · ' + crop.width + ' × ' + crop.height + ' px';
            card.append(swatch, name, meta);
            parent.append(card);
        };
        snapshot(
            'Dual-monitor workstation',
            'Oak · task lamp · keyboard and mouse',
            [1.5, 1.9],
            (g) => {
                drawDataDesk(g, 0);
                drawDataDesk(g, 1);
            },
        );
        snapshot(
            'Mesh task chair',
            'Reserved seat · faces the keyboard',
            dataStudio.workstation.seat,
            drawDataChair,
        );
        for (const kind of ['shelf', 'cabinet', 'server'] as const) {
            const item = dataStudio[kind];
            snapshot(
                fixtureNames[kind],
                'Approach ' + item.approach.join(', '),
                item.tile,
                (g) => drawDataStorage(g, kind),
            );
        }
        snapshot(
            'Terracotta planter',
            'Corner planting',
            dataStudio.planter,
            drawDataPlanter,
        );
        const architecture = drawWalls(this);
        // Graphics commands for the wall and the leaf are authored in world space.
        const door = architecture.find((w) => w.wall.door)!;
        snapshot(
            'Hinged oak door',
            'Single opening · lever and vision panel',
            door.wall.start,
            (g) => {
                g.commandBuffer.push(
                    ...door.body.commandBuffer,
                    ...door.panel!.commandBuffer,
                );
            },
        );
        for (const w of architecture) {
            w.body.destroy();
            w.panel?.destroy();
        }
        snapshot(
            'Conference table',
            'Five reserved approaches',
            [7.7, 7.7],
            (g) => drawConferenceTable(g, [7, 7]),
            inventory,
        );
        for (const station of stations.filter((s) => s.role !== 'A01')) {
            snapshot(
                rooms[station.room].title + ' desk',
                'Assigned to ' + station.department,
                station.desk,
                (g) =>
                    drawDesk(
                        g,
                        station.desk,
                        station.ink,
                        false,
                        station.role === 'A05',
                    ),
                inventory,
            );
        }
        snapshot(
            'Reception desk',
            'Visitor entry',
            [2, 8],
            (g) => drawDesk(g, [2, 8], 0x8ae5c2, true),
            inventory,
        );
        snapshot(
            'Office chair',
            'Directional seat and arms',
            [1, 1],
            (g) => drawChair(g, [1, 1]),
            inventory,
        );
        snapshot(
            'Floor planter',
            'Freestanding accent',
            [1, 1],
            (g) => drawPlant(g, [1, 1]),
            inventory,
        );
        const seen = new Set<string>();
        for (const fixture of fixtures.filter((f) => f.room !== 'data')) {
            const span = fixture.span ?? 1,
                depth = fixture.depth ?? 1,
                key = fixture.kind + '-' + span + '-' + depth;
            if (seen.has(key)) continue;
            seen.add(key);
            const [c, r] = fixture.tile;
            snapshot(
                fixtureNames[fixture.kind],
                rooms[fixture.room].title +
                    ' · ' +
                    span +
                    ' × ' +
                    depth +
                    ' tiles',
                [c + span / 2, r + depth / 2],
                (g) => drawFixture(g, fixture.kind, c, r, span, depth),
                inventory,
            );
        }
        floorPlan();
        const { issues, reachableTiles, interactionTiles, roomsReached } =
            validateOffice();
        const problems = issues.map((issue) => issue.description);
        document.querySelector('#report')!.textContent =
            placements.length +
            ' furniture placements · ' +
            seats.length +
            ' seats · ' +
            walls.filter((w) => w.door).length +
            ' hinged doors · ' +
            connections.filter(({ type }) => type === 'open').length +
            ' open entrances · ' +
            roomsReached +
            ' reachable rooms · ' +
            reachableTiles +
            ' connected floor tiles · ' +
            interactionTiles +
            ' activity and seating positions · ' +
            problems.length +
            ' violations. ' +
            problems.join('\n');
        document.body.dataset.ready = problems.length ? 'invalid' : 'true';
    }
}
new Phaser.Game({
    type: Phaser.CANVAS,
    width: 1,
    height: 1,
    parent: 'engine',
    scene: Review,
    pixelArt: true,
    audio: { noAudio: true },
    banner: false,
});

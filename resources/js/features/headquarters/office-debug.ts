import type Phaser from 'phaser';
import { attachments, surfaces } from './office-environment';
import { validateOffice } from './office-validation';
import type { OfficeLife } from './office-life';
import {
    blockedKeys,
    columns,
    groundDepth,
    isFloor,
    connections,
    placements,
    project,
    rows,
    seats,
    stations,
    tileKey,
    walls,
} from './office-map';
import type { Tile } from './office-map';

export class OfficeDebug {
    private readonly map: Phaser.GameObjects.Graphics;
    private readonly motion: Phaser.GameObjects.Graphics;
    private readonly labels: Phaser.GameObjects.Text[] = [];
    private readonly agentLabels = new Map<string, Phaser.GameObjects.Text>();

    constructor(private readonly scene: Phaser.Scene) {
        this.map = scene.add.graphics().setDepth(100);
        this.motion = scene.add.graphics().setDepth(102);
        const diamond = (tile: Tile) => [
            project(tile[0], tile[1]),
            project(tile[0] + 1, tile[1]),
            project(tile[0] + 1, tile[1] + 1),
            project(tile[0], tile[1] + 1),
        ];
        for (let r = 0; r < rows; r++)
            for (let c = -2; c < columns; c++) {
                const tile = [c, r] as const;
                if (!isFloor(tile)) continue;
                const blocked = blockedKeys.has(tileKey(tile));
                this.map
                    .fillStyle(
                        blocked ? 0xed7a80 : 0x6be2b3,
                        blocked ? 0.3 : 0.12,
                    )
                    .fillPoints(diamond(tile), true);
                this.map
                    .lineStyle(1, blocked ? 0xb54550 : 0x5cac9e, 0.45)
                    .strokePoints(diamond(tile), true);
            }
        for (const wall of walls) {
            const a = project(...wall.start);
            const b = project(...wall.end);
            this.map
                .lineStyle(2, wall.door ? 0xf2cf6d : 0xf1888b, 0.9)
                .lineBetween(a.x, a.y, b.x, b.y);
        }
        for (const connection of connections) {
            const middle =
                connection.edges[Math.floor(connection.edges.length / 2)];
            const [a, b] = middle;
            const first = project(a[0] + 0.5, a[1] + 0.5, 1);
            const last = project(b[0] + 0.5, b[1] + 0.5, 1);
            this.map
                .lineStyle(
                    2,
                    connection.type === 'door' ? 0xf2cf6d : 0x77dfd0,
                    0.95,
                )
                .lineBetween(first.x, first.y, last.x, last.y);
            this.labels.push(
                scene.add
                    .text(
                        (first.x + last.x) / 2,
                        (first.y + last.y) / 2,
                        connection.id,
                        {
                            fontFamily: 'monospace',
                            fontSize: '8px',
                            color: '#faefbf',
                            backgroundColor: '#283238',
                        },
                    )
                    .setDepth(101),
            );
        }
        for (const surface of surfaces) {
            const [l, b, r, f] = surface.bounds;
            const z =
                surface.plane === 'top' ? surface.height : surface.elevation[0];
            this.map
                .lineStyle(1, 0x8adbc9, 0.85)
                .strokePoints(
                    [
                        project(l, b, z),
                        project(r, b, z),
                        project(r, f, z),
                        project(l, f, z),
                    ],
                    true,
                );
        }
        for (const prop of attachments) {
            const p = project(...prop.position);
            this.map.fillStyle(0x8adbc9, 1).fillCircle(p.x, p.y, 2);
        }
        for (const placement of placements) {
            const [l, b, r, f] = placement.bounds;
            this.map
                .lineStyle(1, 0xffcd72, 1)
                .strokePoints(
                    [
                        project(l, b),
                        project(r, b),
                        project(r, f),
                        project(l, f),
                    ],
                    true,
                );
            const mid = project((l + r) / 2, (b + f) / 2);
            const facing = project(
                (l + r) / 2 + (placement.facing[0] - placement.tile[0]) * 0.35,
                (b + f) / 2 + (placement.facing[1] - placement.tile[1]) * 0.35,
            );
            this.map
                .lineStyle(2, 0xffcd72, 1)
                .lineBetween(mid.x, mid.y, facing.x, facing.y);
            this.map.fillStyle(0xffcd72).fillCircle(facing.x, facing.y, 2);
            for (const { tile } of placement.approaches) {
                const p = project(tile[0] + 0.5, tile[1] + 0.5);
                this.map
                    .lineStyle(1, 0x91ebfd, 1)
                    .strokeEllipse(p.x, p.y, 11, 6);
            }
            const anchor = project(...placement.ground);
            this.map
                .fillStyle(0xf3b55a)
                .fillRect(anchor.x - 2, anchor.y - 2, 4, 4);
            this.labels.push(
                scene.add
                    .text(
                        anchor.x + 4,
                        anchor.y - 7,
                        `${placement.id.replace('object:', '')} · ${groundDepth(placement.ground)}`,
                        {
                            fontFamily: 'monospace',
                            fontSize: '8px',
                            color: '#fff0d1',
                            backgroundColor: '#252831',
                        },
                    )
                    .setDepth(101),
            );
        }
        for (const { position, height } of seats) {
            const p = project(...position, height);
            this.map.fillStyle(0xcc9bf1).fillCircle(p.x, p.y, 3);
        }
        for (const issue of validateOffice().issues) {
            console.warn(issue);
            const [c, r] = issue.coordinates;
            const p = project(c + 0.5, r + 0.5, 6);
            this.map.lineStyle(2, 0xf16667).strokeCircle(p.x, p.y, 6);
        }
    }

    show(visible: boolean, office: OfficeLife) {
        this.map.setVisible(visible);
        this.motion.setVisible(visible);
        for (const label of this.labels) label.setVisible(visible);
        for (const label of this.agentLabels.values())
            label.setVisible(visible);
        if (!visible) return;
        this.motion.clear();
        for (const agent of office.debugState()) {
            const ink =
                stations.find(({ role }) => agent.role === role)?.ink ??
                0xf9ead0;
            // Highlight live occupied tile & next reserved step
            const drawFootprint = (cell: Tile, alpha: number) => {
                this.motion
                    .fillStyle(ink, alpha)
                    .fillPoints(
                        [
                            project(cell[0] + 0.14, cell[1] + 0.14, 1),
                            project(cell[0] + 0.86, cell[1] + 0.14, 1),
                            project(cell[0] + 0.86, cell[1] + 0.86, 1),
                            project(cell[0] + 0.14, cell[1] + 0.86, 1),
                        ],
                        true,
                    );
            };
            drawFootprint(agent.tile, 0.28);
            if (agent.next) drawFootprint(agent.next, 0.18);
            const points = [agent.tile, ...agent.path].map(([c, r]) =>
                project(c + 0.5, r + 0.5, 2),
            );
            if (points.length > 1)
                this.motion.lineStyle(2, ink, 0.95).strokePoints(points);
            const destination = project(
                agent.goal[0] + 0.5,
                agent.goal[1] + 0.5,
                2,
            );
            this.motion
                .lineStyle(2, ink, 1)
                .strokeEllipse(destination.x, destination.y, 17, 9);
            const ground = agent.seat
                ? [
                      agent.tile[0] +
                          0.5 +
                          (agent.seat.position[0] - (agent.tile[0] + 0.5)) *
                              agent.posture,
                      agent.tile[1] +
                          0.5 +
                          (agent.seat.position[1] - (agent.tile[1] + 0.5)) *
                              agent.posture,
                  ]
                : [agent.tile[0] + 0.5, agent.tile[1] + 0.5];
            const origin = project(ground[0], ground[1], 2);
            this.motion
                .fillStyle(agent.blockedCount > 0 ? 0xf16667 : ink, 1)
                .fillCircle(origin.x, origin.y, 3);
            let badge = this.agentLabels.get(agent.role);
            if (!badge) {
                badge = this.scene.add
                    .text(0, 0, '', {
                        fontFamily: 'monospace',
                        fontSize: '8px',
                        color: '#f5f2e8',
                        backgroundColor: '#1f2624',
                    })
                    .setDepth(103);
                this.agentLabels.set(agent.role, badge);
            }
            const depthNum = groundDepth([ground[0], ground[1]], 0.11).toFixed(
                1,
            );
            badge
                .setPosition(Math.round(origin.x + 6), Math.round(origin.y - 9))
                .setText(
                    `${agent.role} d=${depthNum}${agent.seat ? ` sit:${Math.round(agent.posture * 100)}%` : ''}${agent.blockedCount > 0 ? ` blk:${agent.blockedCount}` : ''}`,
                )
                .setVisible(true);
        }
    }
}

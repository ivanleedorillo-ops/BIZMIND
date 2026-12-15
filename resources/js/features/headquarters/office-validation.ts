import {
    attachments,
    pointOnSurface,
    surfaces,
    architectureObjects,
} from './office-environment';
import type { Attachment } from './office-environment';
import {
    adjacentFloor,
    allSpots,
    arrival,
    barrierKey,
    blockedKeys,
    building,
    columns,
    connectionAt,
    connections,
    doorLeaf,
    entryTile,
    extraSocialSpot,
    fixtures,
    inside,
    isFloor,
    placementIssues,
    placements,
    roomAt,
    roomIds,
    rooms,
    rows,
    sameTile,
    seats,
    sharedSpots,
    sharedBreaks,
    stations,
    tileKey,
    wallBetween,
    walls,
} from './office-map';
import type { OfficeIssue, Room, Tile } from './office-map';

const offsets: readonly Tile[] = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
];
function reachableFloor() {
    const visits = new Set([tileKey(entryTile)]);
    const path: Tile[] = [entryTile];
    for (const tile of path)
        for (const next of adjacentFloor(tile)) {
            const key = tileKey(next);
            if (visits.has(key)) continue;
            visits.add(key);
            path.push(next);
        }
    return visits;
}

export function validateOffice(props: readonly Attachment[] = attachments) {
    const issues = placementIssues();
    const visit = reachableFloor();
    const roomsReached = new Set<Room>();
    const ids = new Set<string>();
    const groups = new Set<string>();
    const edges = new Set<string>();
    const report = (
        code: string,
        category: OfficeIssue['category'],
        object: string,
        coordinates: Tile,
        description: string,
        correction: string,
        severity: OfficeIssue['severity'] = 'error',
    ) => {
        issues.push({
            code,
            category,
            object,
            coordinates,
            description,
            correction,
            severity,
            room: roomAt([
                Math.floor(coordinates[0]),
                Math.floor(coordinates[1]),
            ]),
        });
    };
    const routes = new Set(allSpots.map(({ tile }) => tileKey(tile)));
    for (const [activity, pairs] of Object.entries({
        ...sharedSpots,
        ...sharedBreaks,
    })) {
        for (const pair of pairs) {
            const extra = extraSocialSpot(
                activity as keyof (typeof sharedSpots & typeof sharedBreaks),
                pair,
            );
            if (extra) routes.add(tileKey(extra.tile));
        }
    }
    for (const seat of seats) routes.add(tileKey(seat.tile));
    for (const station of stations) routes.add(tileKey(station.meeting));

    for (const room of roomIds) {
        const [x, y, width, length] = rooms[room].bounds;
        if (
            width <= 0 ||
            length <= 0 ||
            !inside([x, y]) ||
            !inside([x + width - 1, y + length - 1])
        ) {
            report(
                'room-envelope',
                'architecture',
                room,
                [x, y],
                'Room rectangle exceeds the building footprint',
                'Keep the entire room inside the envelope',
            );
        }
        for (let r = y; r < y + length; r++)
            for (let c = x; c < x + width; c++) {
                if (roomAt([c, r]) !== room)
                    report(
                        'room-overlap',
                        'architecture',
                        room,
                        [c, r],
                        'Room tiles overlap another room',
                        'Adjust the room rectangles',
                    );
            }
    }
    for (const connection of connections) {
        const first = connection.edges[0]?.[0] ?? entryTile;
        const pair = connection.room + ' / ' + connection.side;
        if (ids.has(connection.id) || groups.has(pair))
            report(
                'duplicate-connection',
                'architecture',
                connection.id,
                first,
                'An entrance duplicates the same room and circulation zone',
                'Combine adjacent opening tiles and give the connection one ID',
            );
        ids.add(connection.id);
        groups.add(pair);
        if (
            !connection.edges.length ||
            (connection.type === 'door' && connection.edges.length !== 1)
        )
            report(
                'connection-width',
                'architecture',
                connection.id,
                first,
                'Connection has an invalid span',
                'Define one hinged edge or one continuous clear opening',
            );

        for (const [index, [a, b]] of connection.edges.entries()) {
            const key = barrierKey(a, b);
            const roomSide = roomAt(a) === connection.room ? a : b;
            const opposite = sameTile(roomSide, a) ? b : a;
            const hall = inside(opposite) && !roomAt(opposite);
            const correctDestination =
                connection.side === 'arrival'
                    ? arrival.some((tile) => sameTile(tile, opposite))
                    : hall &&
                      opposite[1] ===
                          (connection.side === 'north hall' ? 5 : 11);
            if (
                edges.has(key) ||
                !correctDestination ||
                roomAt(roomSide) !== connection.room
            )
                report(
                    'connection-destination',
                    'architecture',
                    connection.id,
                    roomSide,
                    'An entrance repeats an edge or leads to an invalid space',
                    'Connect an owning room to its named hall or arrival landing',
                );
            edges.add(key);
            if (index > 0) {
                const previous = connection.edges[index - 1];
                const offset = [a[0] - previous[0][0], a[1] - previous[0][1]];
                const contiguous =
                    Math.abs(offset[0]) + Math.abs(offset[1]) === 1 &&
                    b[0] - previous[1][0] === offset[0] &&
                    b[1] - previous[1][1] === offset[1];
                if (!contiguous)
                    report(
                        'disjoint-opening',
                        'architecture',
                        connection.id,
                        a,
                        'Opening edges do not meet',
                        'Put the gap on one continuous wall run',
                    );
            }
            const wall = wallBetween(a, b);
            if (
                connection.type === 'door'
                    ? wall?.connection !== connection
                    : wall !== undefined
            )
                report(
                    'connection-rendering',
                    'architecture',
                    connection.id,
                    roomSide,
                    'The wall disagrees with the entrance register',
                    'Render the registered edge as a door or a clear threshold',
                );
            if (
                !adjacentFloor(a).some((tile) => sameTile(tile, b)) ||
                !adjacentFloor(b).some((tile) => sameTile(tile, a))
            )
                report(
                    'blocked-connection',
                    'navigation',
                    connection.id,
                    roomSide,
                    'This threshold cannot be crossed from both sides',
                    'Keep the two floor cells and the swing area unoccupied',
                );
        }
    }
    for (let r = 0; r < rows; r++)
        for (let c = 0; c < columns; c++) {
            const tile: Tile = [c, r];
            const room = roomAt(tile);
            const key = tileKey(tile);
            if (!blockedKeys.has(key)) {
                if (!visit.has(key))
                    report(
                        'isolated-floor',
                        'navigation',
                        room ?? 'circulation',
                        tile,
                        'Walkable floor is isolated',
                        'Open a route around the blocking fixtures',
                    );
                else if (room) roomsReached.add(room);
            }
            for (const [dx, dy] of offsets) {
                const next: Tile = [c + dx, r + dy];
                const exterior = !inside(next);
                if (!exterior && room === roomAt(next)) continue;
                const edge = barrierKey(tile, next);
                if (
                    !wallBetween(tile, next) &&
                    connectionAt.get(edge)?.type !== 'open'
                )
                    report(
                        'wall-gap',
                        'architecture',
                        edge,
                        tile,
                        'Room boundary has an undeclared opening',
                        'Close the gap or register an intentional connection',
                    );
            }
        }
    for (const room of roomIds)
        if (!roomsReached.has(room)) {
            const [c, r] = rooms[room].bounds;
            report(
                'isolated-room',
                'architecture',
                room,
                [c, r],
                'Room has no route from reception',
                'Add a usable hall entrance',
            );
        }
    for (const key of routes)
        if (!visit.has(key)) {
            const [c, r] = key.split(',').map(Number);
            report(
                'isolated-interaction',
                'interaction',
                key,
                [c, r],
                'A seat or activity cannot be reached',
                'Keep the interaction tile connected to the room route',
            );
        }

    for (const wall of walls) {
        if (wall.door) {
            const { roomTile } = doorLeaf(wall, 1);
            const [c, r] = roomTile;
            const swept = [0.25, 0.5, 0.75, 1].map(
                (open) => doorLeaf(wall, open).tip,
            );
            if (
                swept.some(
                    (tip) => !pointOnSurface(tip, [c, r, c + 1, r + 1], 0.001),
                )
            )
                report(
                    'door-sweep',
                    'architecture',
                    wall.key,
                    roomTile,
                    'Door leaf swings outside its reserved threshold',
                    'Turn the leaf toward its room and reserve its full swing',
                );
        }
        if (
            (wall.kind === 'window' && !wall.exterior) ||
            (wall.kind === 'glass' && wall.exterior)
        ) {
            report(
                'glazing-position',
                'architecture',
                wall.key,
                wall.start,
                'Glazing type is incompatible with its boundary',
                'Use an exterior window or an interior glass section as appropriate',
            );
        }
        if (wall.exterior && wall.door && wall.connection?.side !== 'arrival')
            report(
                'exterior-door',
                'architecture',
                wall.key,
                wall.start,
                'Door opens outside its landing',
                'Place the exterior door at the registered public approach',
            );
    }
    for (const { id, bounds, ground } of architectureObjects) {
        if (
            bounds[2] !== building[0] ||
            !pointOnSurface(ground, bounds) ||
            arrival.some(
                (tile) =>
                    !pointOnSurface(tile, bounds) ||
                    inside(tile) ||
                    !isFloor(tile),
            )
        )
            report(
                'landing-envelope',
                'architecture',
                id,
                ground,
                'Arrival navigation and exterior architecture are misaligned',
                'Attach the landing slabs to the west threshold',
            );
    }

    const surfacesById = new Map(
        surfaces.map((surface) => [surface.id, surface]),
    );
    for (const surface of surfaces) {
        const { bounds, owner, plane } = surface;
        const parent = placements.find((object) => object.id === owner);
        const wall =
            plane !== 'top' && surface.edge
                ? wallBetween(...surface.edge)
                : undefined;
        const validMount =
            wall && !wall.door && ['oak', 'plaster'].includes(wall.kind);
        if (
            !boundsWithin(bounds, building) ||
            (!parent && !validMount) ||
            (parent && !boundsWithin(bounds, parent.bounds, 0.03))
        ) {
            report(
                'invalid-surface',
                'support',
                owner,
                [bounds[0], bounds[1]],
                'The registered supporting surface has no valid owner',
                'Register an interior fixture or a structural wall face',
            );
        }
    }

    const seenProps = new Set<string>();
    for (const prop of props) {
        const [c, r, z] = prop.position;
        const tile: Tile = [c, r];
        const surface = surfacesById.get(prop.surface);
        if (seenProps.has(prop.id))
            report(
                'duplicate-attachment',
                'support',
                prop.id,
                tile,
                'Attachment is instantiated twice',
                'Use a unique prop instance ID',
            );
        seenProps.add(prop.id);
        if (!surface || !surface.accepts.includes(prop.kind)) {
            report(
                'unsupported-attachment',
                'support',
                prop.id,
                tile,
                'The object has an incompatible supporting surface',
                'Attach the prop to a surface that accepts its category',
            );
            continue;
        }
        if (
            !boundsWithin(prop.bounds, surface.bounds, 0.03) ||
            !pointOnSurface(tile, surface.bounds, 0.03)
        )
            report(
                'attachment-overhang',
                'support',
                prop.id,
                tile,
                'The prop extends outside its supporting surface',
                'Fit the prop footprint within its parent surface',
            );
        const elevationOK =
            surface.plane === 'top'
                ? Math.abs(z - surface.height) <= 0.08
                : z - prop.height / 2 >= surface.elevation[0] &&
                  z + prop.height / 2 <= surface.elevation[1];
        if (!elevationOK || !Number.isFinite(prop.height) || prop.height <= 0)
            report(
                'attachment-height',
                'support',
                prop.id,
                tile,
                'Prop height is inconsistent with its supporting surface',
                'Align the base or wall mount with the registered plane',
            );
    }
    for (const spot of allSpots) {
        if (blockedKeys.has(tileKey(spot.tile))) {
            report(
                'spot-inside-obstacle',
                'interaction',
                tileKey(spot.tile),
                spot.tile,
                'Interaction anchor sits inside a solid furniture footprint',
                'Move the standing or approach tile onto walkable floor',
            );
        }
        if (spot.face) {
            const wall = wallBetween(spot.tile, spot.face);
            if (wall && !wall.door && inside(spot.face)) {
                report(
                    'spot-wall-reach',
                    'interaction',
                    tileKey(spot.tile),
                    spot.tile,
                    'Interaction anchor faces through a solid wall',
                    'Align the approach tile on the accessible side of the fixture',
                );
            }
        }
    }
    const multiTileDepthSafe = new Set([
        'sofa',
        'bench',
        'garden',
        'coffee',
        'table',
        'pool',
        'opsMonitor',
        'screen',
    ]);
    for (const fixture of fixtures) {
        if (
            ((fixture.span ?? 1) > 1 || (fixture.depth ?? 1) > 1) &&
            !multiTileDepthSafe.has(fixture.kind)
        ) {
            report(
                'unhandled-multitile-depth',
                'placement',
                fixture.kind,
                fixture.tile,
                'Multi-tile fixture has no per-tile or center-plane isometric depth rule',
                'Add multi-part or center-plane depth sorting in office-art.ts',
            );
        }
    }
    for (const seat of seats) {
        const { kind, position, tile, face } = seat;
        const dx = position[0] - (tile[0] + 0.5);
        const dy = position[1] - (tile[1] + 0.5);
        if (
            !position.every(Number.isFinite) ||
            Math.hypot(dx, dy) > 1.5 ||
            sameTile(tile, face)
        ) {
            report(
                'invalid-seat-anchor',
                'interaction',
                kind,
                tile,
                'Seat anchor is too far from its approach tile or has an invalid facing',
                'Keep seated anchor within 1.5 tiles of its approach and face a valid target',
            );
        }
        const c = Math.floor(position[0]),
            r = Math.floor(position[1]);
        const support = placements.find(
            (object) =>
                pointOnSurface(position, object.bounds) &&
                object.collision.some((cell) => sameTile(cell, [c, r])),
        );
        const supportsSeat = kind === 'bench' || kind === 'sofa';
        if (
            (supportsSeat && !support?.id.startsWith('object:' + kind)) ||
            (!supportsSeat && (!sameTile([c, r], tile) || support))
        ) {
            report(
                'seat-support',
                'interaction',
                kind,
                tile,
                'Seat origin does not match its reserved support',
                'Place the sitting anchor on the correct chair, cushion or bench',
            );
        }
        if (kind === 'office') {
            const desk = placements.find((object) =>
                sameTile(object.tile, face),
            );
            if (!desk || !sameTile(desk.facing, tile))
                report(
                    'seat-facing',
                    'interaction',
                    desk?.id ?? kind,
                    tile,
                    'The assigned chair faces away from its work equipment',
                    'Align monitor, desk edge and seat together',
                );
        }
    }
    return {
        issues,
        reachableTiles: visit.size,
        interactionTiles: routes.size,
        roomsReached: roomsReached.size,
    };
}

function boundsWithin(
    inner: readonly [number, number, number, number],
    outer: readonly [number, number, number, number],
    margin = 0,
) {
    return (
        inner.every(Number.isFinite) &&
        inner[2] >= inner[0] &&
        inner[3] >= inner[1] &&
        pointOnSurface([inner[0], inner[1]], outer, margin) &&
        pointOnSurface([inner[2], inner[3]], outer, margin)
    );
}

import Phaser from 'phaser';
import type { RoleCode, Selection, State } from './activity';
import {
    drawDeskDecoration,
    drawFloor,
    drawFurniture,
    drawCelebration,
} from './office-art';
import { drawWalls, swingDoor } from './office-walls';
import type { WallArt } from './office-walls';
import { officeAction } from './office-actions';
import type { OfficeSound } from './office-audio';
import { OfficeBubbles } from './office-bubbles';
import type { DialogueAnchor } from './office-bubbles';
import {
    characterFrame,
    characters,
    createCharacterAtlas,
    propGrip,
} from './office-characters';
import type { Facing, Pose } from './office-characters';
import {
    drawDataStorageResponse,
    drawDataWorkResponse,
} from './office-data-art';
import { bookcaseAt, dataStudio, workstationAt } from './office-data-layout';
import { drawGardenFoliage } from './office-interior-art';
import { displayLayout, drawOperationsTelemetry } from './office-displays';
import { OfficeDebug } from './office-debug';
import { defaultDialogue, readingDuration } from './office-dialogue';
import type { BubbleCue, Prop } from './office-dialogue';
import { OfficeLife } from './office-life';
import type { OfficeInput, OfficeLifeSnapshot } from './office-life';
import {
    building,
    conference,
    gardenBed,
    kitchenCounterRow,
    receptionClock,
    fixtureKey,
    fixtures,
    groundDepth,
    operations,
    opsMonitor,
    presentationScreen,
    project,
    rooms,
    sameTile,
    stations,
    viewHeight,
    viewWidth,
    wallAlpha,
} from './office-map';
import type { Room, Tile, WallMode } from './office-map';
import type { Need } from './office-personalities';
import type { ActivityName } from './office-personalities';
import {
    drawHandProp,
    drawObjectResponse,
    drawWorkResponse,
} from './office-responses';
import type { WorkNote } from './office-work-notes';
import type { StageTransfer } from './workflow-stage';

export type OfficeState = OfficeInput & {
    selection: Selection;
    reducedMotion: boolean;
    wallMode?: WallMode;
    follow?: boolean;
    effects?: boolean;
    dayCycle?: boolean;
    notes?: Partial<Record<RoleCode, WorkNote>>;
    presentingRole?: RoleCode | null;
    workTransfers?: readonly StageTransfer[];
    workCelebration?: boolean;
    debug?: boolean;
};

export type CameraControl = 'in' | 'out' | 'fit';

type Avatar = {
    sprite: Phaser.GameObjects.Sprite;
    shadow: Phaser.GameObjects.Ellipse;
    indicator: Phaser.GameObjects.Arc;
    gesture: Phaser.GameObjects.Graphics;
    response: Phaser.GameObjects.Graphics;
    hand: Phaser.GameObjects.Graphics;
    held?: Prop;
    lastSound?: OfficeSound;
    decoration: Phaser.GameObjects.Graphics;
    desk: Tile;
    meetingSeat: Tile;
    facing: Facing;
    decorated: number;
    pose: Pose;
    responseKey: string;
};

function facing(from: Tile, to: Tile): Facing {
    if (to[0] > from[0]) return 'right';
    if (to[0] < from[0]) return 'back-left';
    return to[1] > from[1] ? 'left' : 'back-right';
}

const stateInk: Record<State, number> = {
    idle: 0xb8c5bf,
    queued: 0xefc376,
    working: 0x96ffd0,
    meeting: 0xbf9ffc,
    waiting: 0xf0b679,
    complete: 0x7cd9a3,
    error: 0xf0918f,
    cancelled: 0xb2b8bc,
};
const spriteScale = 1;

class HeadquartersScene extends Phaser.Scene {
    private readonly life = new OfficeLife();
    private readonly avatars = new Map<RoleCode, Avatar>();
    private marker?: Phaser.GameObjects.Graphics;
    private state?: OfficeState;
    private publishIn = 0;
    private motionTime = 0;
    private walls: WallArt[] = [];
    private doorPanels: WallArt[] = [];
    private readonly openingDoors = new Set<string>();
    private effects?: Phaser.GameObjects.Graphics;
    private foliage: Phaser.GameObjects.Graphics[] = [];
    private foliageBeat?: number;
    private light?: Phaser.GameObjects.Graphics;
    private opsTelemetry?: Phaser.GameObjects.Graphics;
    private effectIn = 0;
    private effectTime = 0;
    private bubbles?: OfficeBubbles;
    private readonly props = new Map<string, Phaser.GameObjects.Graphics>();
    private readonly notes = new Map<
        RoleCode,
        { note: WorkNote; readyAt: number | null; started: number | null }
    >();
    private readonly transferStarts = new Map<string, number>();
    private readonly settledStates = new Map<RoleCode, string>();
    private visualTime = 0;
    private placementDebug?: OfficeDebug;

    constructor(
        private readonly select: (selection: Selection) => void,
        private readonly ready: (scene: HeadquartersScene) => void,
        private readonly unavailable: () => void,
        private readonly publish: (snapshot: OfficeLifeSnapshot) => void,
        private readonly playSound: (sound: OfficeSound) => void,
    ) {
        super('headquarters');
    }

    create() {
        try {
            this.input.setTopOnly(true);
            this.game.canvas.setAttribute('aria-hidden', 'true');
            const floor = this.make.graphics(undefined, false);
            drawFloor(floor);
            floor.generateTexture('hq-floor', viewWidth, viewHeight);
            floor.destroy();
            this.add.image(0, 0, 'hq-floor').setOrigin(0).setDepth(-15);
            this.light = this.add.graphics().setDepth(-14);
            this.effects = this.add.graphics().setDepth(65);
            this.walls = drawWalls(this);
            this.doorPanels = this.walls.filter(({ panel }) => panel);
            this.foliage = drawFurniture(this, this.select);
            this.opsTelemetry = this.add
                .graphics()
                .setDepth(groundDepth(opsMonitor, 2.86));
            drawOperationsTelemetry(this.opsTelemetry, opsMonitor);
            createCharacterAtlas(this);
            this.marker = this.add.graphics().setDepth(-1);
            const host = this.game.canvas.parentElement;
            if (host) {
                const layer = new OfficeBubbles(host, this.game.canvas);
                this.bubbles = layer;
                const resize = () => layer.resize();
                this.scale.on(Phaser.Scale.Events.RESIZE, resize);
                this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
                    this.scale.off(Phaser.Scale.Events.RESIZE, resize);
                    layer.destroy();
                });
            }
            this.input.on('pointermove', (pointer: Phaser.Input.Pointer) =>
                this.dragCamera(pointer),
            );
            this.input.on(
                'wheel',
                (
                    _pointer: Phaser.Input.Pointer,
                    _targets: unknown[],
                    _dx: number,
                    dy: number,
                ) => {
                    if (dy) this.controlCamera(dy > 0 ? 'out' : 'in');
                },
            );
            for (const station of stations) {
                const [c, r] = station.seat;
                const p = project(c + 0.5, r + 0.5);
                const sprite = this.add
                    .sprite(
                        p.x,
                        p.y,
                        characters,
                        characterFrame(station.role, 'right', 'idle'),
                    )
                    .setOrigin(0.5, 1)
                    .setScale(spriteScale);
                sprite
                    .setInteractive({ useHandCursor: true })
                    .on('pointerup', (pointer: Phaser.Input.Pointer) => {
                        if (pointer.getDistance() < 8)
                            this.select(station.role);
                    });
                const shadow = this.add.ellipse(p.x, p.y, 21, 7, 0x182e2d, 0.4);
                const indicator = this.add
                    .circle(p.x + 9, p.y - 31, 2.75, stateInk.idle)
                    .setStrokeStyle(1, 0x243139);
                this.avatars.set(station.role, {
                    sprite,
                    shadow,
                    indicator,
                    gesture: this.add.graphics(),
                    response: this.add.graphics(),
                    hand: this.add.graphics().setVisible(false),
                    decoration: this.add
                        .graphics()
                        .setDepth(station.desk[0] + station.desk[1] + 1.18),
                    desk: station.desk,
                    meetingSeat: station.meeting,
                    facing: 'right',
                    decorated: 0,
                    pose: 'idle',
                    responseKey: '',
                });
            }
            this.ready(this);
        } catch {
            this.unavailable();
        }
    }

    setOfficeState(state: OfficeState, immediate = false) {
        const prior = this.state;
        this.state = state;
        this.life.apply(state, immediate);
        if (
            this.opsTelemetry &&
            (immediate || prior?.agents !== state.agents)
        ) {
            drawOperationsTelemetry(
                this.opsTelemetry,
                opsMonitor,
                state.agents,
            );
        }
        for (const { role } of stations) {
            const note = state.notes?.[role];
            if (!note || (immediate && note.kind === 'achievement')) {
                this.notes.delete(role);
                this.bubbles?.hideRole(role);
            } else if (note.key !== prior?.notes?.[role]?.key) {
                this.notes.set(role, {
                    note,
                    readyAt: null,
                    started: null,
                });
                this.bubbles?.hideRole(role);
            }
        }
        const activeTransferIds = new Set(
            (state.workTransfers ?? []).map((t) => t.id),
        );
        for (const id of this.transferStarts.keys()) {
            if (!activeTransferIds.has(id)) this.transferStarts.delete(id);
        }
        if (
            prior &&
            stations.some(
                ({ role }) =>
                    state.agents[role] === 'working' &&
                    prior.agents[role] !== 'working',
            )
        )
            this.playSound('assignment');
        if (
            !immediate &&
            state.selection !== prior?.selection &&
            !state.follow
        ) {
            const selected = state.selection;
            if (selected in rooms) {
                const [c, r, width, length] = rooms[selected as Room].bounds;
                const center = project(c + width / 2, r + length / 2, 21);
                const span = width + length;
                this.panTo(
                    center.x,
                    center.y,
                    Math.min(
                        2.55,
                        viewWidth / (span * 32 + 86),
                        viewHeight / (span * 16 + 96),
                    ),
                );
            } else {
                const tile = selectionTile(selected);
                if (tile) {
                    const p = project(tile[0] + 0.5, tile[1] + 0.5, 20);
                    this.panTo(p.x, p.y, 2.18);
                }
            }
        }
        if (
            immediate ||
            prior?.agents !== state.agents ||
            prior?.enabled !== state.enabled
        ) {
            this.publish(this.life.snapshot());
        }
    }

    setNeed(role: RoleCode, need: Need, value: number) {
        this.life.setNeed(role, need, value);
        this.publish(this.life.snapshot());
    }

    suggest(role: RoleCode, activity: ActivityName) {
        const accepted = this.life.suggest(role, activity);
        if (accepted) this.publish(this.life.snapshot());
        return accepted;
    }

    controlCamera(action: CameraControl) {
        const camera = this.cameras.main;
        if (action === 'fit') {
            camera.panEffect.reset();
            camera.zoomEffect.reset();
            camera.setZoom(1).setScroll(0, 0);
            return;
        }
        this.panTo(
            camera.scrollX + viewWidth / 2,
            camera.scrollY + viewHeight / 2,
            camera.zoom * (action === 'in' ? 1.3 : 1 / 1.3),
        );
    }

    private panTo(x: number, y: number, zoom: number) {
        const camera = this.cameras.main;
        const magnification = Phaser.Math.Clamp(zoom, 1, 3.2);
        const targetX = Phaser.Math.Clamp(
            x,
            viewWidth / (2 * magnification),
            viewWidth - viewWidth / (2 * magnification),
        );
        const targetY = Phaser.Math.Clamp(
            y,
            viewHeight / (2 * magnification),
            viewHeight - viewHeight / (2 * magnification),
        );
        if (this.state?.reducedMotion) {
            camera.setZoom(magnification).centerOn(targetX, targetY);
        } else {
            camera.pan(targetX, targetY, 260, 'Sine.easeOut', true);
            camera.zoomTo(magnification, 260, 'Sine.easeOut', true);
        }
    }

    private dragCamera(pointer: Phaser.Input.Pointer) {
        const camera = this.cameras.main;
        if (
            !pointer.isDown ||
            pointer.getDistance() < 8 ||
            this.state?.follow ||
            camera.zoom <= 1
        )
            return;
        camera.panEffect.reset();
        const x =
            camera.scrollX +
            viewWidth / 2 +
            (pointer.prevPosition.x - pointer.x) / camera.zoom;
        const y =
            camera.scrollY +
            viewHeight / 2 +
            (pointer.prevPosition.y - pointer.y) / camera.zoom;
        const limitX = viewWidth / (2 * camera.zoom);
        const limitY = viewHeight / (2 * camera.zoom);
        camera.centerOn(
            Phaser.Math.Clamp(x, limitX, viewWidth - limitX),
            Phaser.Math.Clamp(y, limitY, viewHeight - limitY),
        );
    }

    update(_time: number, delta: number) {
        const state = this.state;
        if (!state || !this.marker || document.hidden) return;
        const elapsed = Math.min(delta, 100);
        this.visualTime += elapsed;
        if (
            state.enabled ||
            Object.values(state.agents).some(
                (status) =>
                    status === 'working' ||
                    status === 'meeting' ||
                    status === 'complete',
            )
        )
            this.motionTime += elapsed;
        this.life.step(elapsed);
        this.marker.clear();
        const anchors: DialogueAnchor[] = [];
        const settings = state.dialogue ?? defaultDialogue;
        let wallFocus =
            state.selection in rooms ? (state.selection as Room) : undefined;
        const frames = [...this.life.frames(!state.reducedMotion)];
        const frameByRole = new Map(frames.map((entry) => [entry.role, entry]));
        const activeTransfers: {
            id: string;
            giver: RoleCode;
            receiver: RoleCode;
            prop: Prop;
            progress: number;
        }[] = [];
        const transferPoseByRole = new Map<RoleCode, 'giver' | 'receiver'>();
        for (const transfer of state.workTransfers ?? []) {
            const giverFrame = frameByRole.get(transfer.giver);
            const receiverFrame = frameByRole.get(transfer.receiver);
            const bothSeated =
                giverFrame &&
                receiverFrame &&
                giverFrame.posture >= 1 &&
                receiverFrame.posture >= 1 &&
                !giverFrame.next &&
                !receiverFrame.next &&
                giverFrame.location === 'conference' &&
                receiverFrame.location === 'conference';
            if (!bothSeated) continue;
            let started = this.transferStarts.get(transfer.id);
            if (started === undefined) {
                started = this.visualTime;
                this.transferStarts.set(transfer.id, started);
            }
            const progress = (this.visualTime - started - 260) / 920;
            if (progress >= 0 && progress <= 1) {
                activeTransfers.push({ ...transfer, progress });
                transferPoseByRole.set(transfer.giver, 'giver');
                transferPoseByRole.set(transfer.receiver, 'receiver');
            }
        }
        const presenterRole = state.presentingRole ?? 'A04';
        let settledChanged = false;
        for (const frame of frames) {
            const avatar = this.avatars.get(frame.role);
            if (!avatar) continue;
            const settledKey = `${frame.location ?? ''}:${frame.posture >= 1 ? 1 : 0}:${frame.phase}:${frame.next ? 1 : 0}`;
            if (this.settledStates.get(frame.role) !== settledKey) {
                this.settledStates.set(frame.role, settledKey);
                settledChanged = true;
            }
            const station = stations.find(({ role }) => role === frame.role);
            const animate =
                !state.reducedMotion &&
                (state.enabled ||
                    frame.phase === 'business' ||
                    frame.state === 'complete');
            const pace = Math.floor(this.motionTime / 140) % 2;
            const action = officeAction({
                ...frame,
                moving: frame.next !== null,
                settled: !!frame.seat && sameTile(frame.tile, frame.seat.tile),
                time: animate ? this.motionTime : 0,
                animate,
                reactions: settings.reactions,
                presentingRole: presenterRole,
                transferRole: transferPoseByRole.get(frame.role) ?? null,
            });
            const { pose } = action;
            const equipment =
                action.equipment &&
                frame.phase === 'activity' &&
                frame.activity;
            const settledFace =
                frame.posture > 0.55 &&
                frame.seat &&
                (frame.state === 'meeting' ||
                    frame.activity === 'tv' ||
                    (frame.activity === 'rest' && !frame.social))
                    ? frame.seat.face
                    : undefined;
            const face =
                settledFace ??
                (equipment &&
                frame.objectTile &&
                frame.activity !== 'eat' &&
                frame.activity !== 'rest' &&
                (frame.activity !== 'read' || frame.bookStage !== 'read')
                    ? frame.objectTile
                    : frame.face);
            if (!sameTile(frame.tile, face))
                avatar.facing = facing(frame.tile, face);
            avatar.pose = pose;
            const texture = characterFrame(frame.role, avatar.facing, pose);
            if (avatar.sprite.frame.name !== texture)
                avatar.sprite.setFrame(texture);

            const occupy = frame.seat?.position;
            const sit = frame.posture * frame.posture * (3 - 2 * frame.posture);
            const c = Phaser.Math.Linear(
                frame.column + 0.5,
                occupy?.[0] ?? frame.column + 0.5,
                sit,
            );
            const r = Phaser.Math.Linear(
                frame.row + 0.5,
                occupy?.[1] ?? frame.row + 0.5,
                sit,
            );
            const p = project(c, r, (frame.seat?.height ?? 0) * sit);
            const feetDepth = groundDepth([c, r], 0.11);
            const atKeyboard = frame.seat?.kind === 'office' && sit > 0;
            const depth = atKeyboard
                ? Math.max(
                      feetDepth,
                      groundDepth(
                          workstationAt(avatar.desk).keyboardGround,
                          0.04,
                      ),
                  )
                : feetDepth;
            avatar.sprite
                .setPosition(Math.round(p.x), Math.round(p.y))
                .setDepth(depth);
            const floor = project(c, r);
            avatar.shadow
                .setPosition(floor.x, floor.y)
                .setDepth(depth - 0.05)
                .setAlpha(1 - sit * 0.45);
            avatar.indicator
                .setPosition(p.x + 15, p.y - 46 + sit * 5)
                .setDepth(depth + 0.05)
                .setFillStyle(stateInk[frame.state]);

            const celebrating =
                settings.reactions &&
                ((frame.activity === 'celebrate' &&
                    frame.phase === 'activity') ||
                    (Boolean(state.workCelebration) &&
                        frame.location === 'conference' &&
                        frame.posture >= 1 &&
                        !frame.next));
            if (celebrating)
                drawCelebration(
                    avatar.gesture.setPosition(p.x, p.y).setDepth(depth + 0.08),
                    animate ? pace : 0,
                );
            avatar.gesture.setVisible(celebrating);
            if (animate && action.sound && action.sound !== avatar.lastSound)
                this.playSound(action.sound);
            avatar.lastSound = action.sound;
            let propPoint: ReturnType<typeof project> | undefined;
            if (action.prop) {
                const grip = propGrip(frame.role, avatar.facing, pose);
                propPoint = {
                    x: avatar.sprite.x + grip.x * spriteScale,
                    y: avatar.sprite.y + grip.y * spriteScale,
                };
                drawHandProp(
                    avatar.hand,
                    action.prop,
                    propPoint,
                    grip.side,
                    pose === 'pour' || pose === 'sip' || pose === 'sit-sip',
                );
                avatar.hand.setDepth(depth + 0.09);
            }
            avatar.held = action.prop;
            avatar.hand.setVisible(!!action.prop);

            const busy = frame.phase === 'business' && action.equipment;
            const responseAt =
                settings.environment === 'off'
                    ? undefined
                    : busy
                      ? frame.state === 'meeting'
                          ? frame.role === presenterRole
                              ? presentationScreen
                              : undefined
                          : avatar.desk
                      : equipment
                        ? frame.objectTile
                        : undefined;
            const responseInterval =
                settings.environment === 'less'
                    ? 460
                    : settings.environment === 'more'
                      ? 150
                      : 230;
            const responseBeat = Math.floor(
                frame.activityElapsed / responseInterval,
            );
            const responseKey = responseAt
                ? `${busy ? frame.state : frame.activity}:${responseAt.join(',')}:${busy ? Math.floor(frame.workElapsed / 190) : responseBeat}`
                : '';
            if (avatar.responseKey !== responseKey) {
                avatar.responseKey = responseKey;
                if (responseAt && (busy || frame.activity)) {
                    avatar.response.setDepth(groundDepth(responseAt, 1.91));
                    if (
                        busy &&
                        frame.role === 'A01' &&
                        frame.state !== 'meeting'
                    ) {
                        avatar.response.setDepth(
                            groundDepth(
                                dataStudio.workstation.keyboardGround,
                                0.015,
                            ),
                        );
                        drawDataWorkResponse(
                            avatar.response,
                            frame.workElapsed,
                        );
                    } else if (busy) {
                        if (frame.state === 'meeting')
                            avatar.response.setDepth(
                                groundDepth(
                                    displayLayout(responseAt, 'screen').ground,
                                    0.02,
                                ),
                            );
                        else
                            avatar.response.setDepth(
                                groundDepth(
                                    workstationAt(responseAt).ground,
                                    0.02,
                                ),
                            );
                        drawWorkResponse(
                            avatar.response,
                            responseAt,
                            frame.workElapsed,
                            frame.state === 'meeting',
                        );
                    } else if (frame.activity) {
                        const storage =
                            frame.activity === 'read' &&
                            sameTile(responseAt, dataStudio.shelf.tile)
                                ? 'shelf'
                                : frame.activity === 'organize' &&
                                    sameTile(
                                        responseAt,
                                        dataStudio.cabinet.tile,
                                    )
                                  ? 'cabinet'
                                  : null;
                        const elapsed = Math.min(
                            frame.activityElapsed,
                            responseBeat * responseInterval,
                        );
                        if (storage) {
                            avatar.response.setDepth(
                                groundDepth(dataStudio[storage].ground, 0.02),
                            );
                            drawDataStorageResponse(
                                avatar.response,
                                storage,
                                elapsed,
                            );
                        } else {
                            if (frame.activity === 'read')
                                avatar.response.setDepth(
                                    groundDepth(
                                        bookcaseAt(responseAt).ground,
                                        0.025,
                                    ),
                                );
                            if (
                                frame.activity === 'tv' ||
                                frame.activity === 'board' ||
                                frame.activity === 'console'
                            )
                                avatar.response.setDepth(
                                    groundDepth(
                                        displayLayout(
                                            responseAt,
                                            frame.activity,
                                        ).ground,
                                        0.03,
                                    ),
                                );
                            if (frame.activity === 'water')
                                avatar.response.setDepth(
                                    groundDepth(
                                        [
                                            gardenBed.tile[0] + gardenBed.span,
                                            gardenBed.tile[1] + 0.88,
                                        ],
                                        0.04,
                                    ),
                                );
                            drawObjectResponse(
                                avatar.response,
                                frame.activity,
                                responseAt,
                                elapsed,
                                propPoint,
                            );
                        }
                    }
                } else avatar.response.clear();
            }
            const inOwnOffice =
                station !== undefined &&
                frame.location === station.room &&
                frame.posture >= 1 &&
                !frame.next;
            const inConference =
                frame.location === 'conference' &&
                frame.posture >= 1 &&
                !frame.next &&
                frame.phase === 'business';
            const noteEntry = this.notes.get(frame.role);
            const noteReady = noteEntry
                ? noteEntry.note.require === 'conference'
                    ? inConference
                    : noteEntry.note.require === 'office'
                      ? inOwnOffice &&
                        (noteEntry.note.kind !== 'technical' ||
                            (frame.phase === 'business' &&
                                frame.state === 'working'))
                      : inOwnOffice || inConference
                : false;
            anchors.push({
                role: frame.role,
                x: p.x,
                head: p.y - (46 - sit * 7),
                feet: p.y,
                bubble:
                    this.workBubble(frame.role, noteReady) ??
                    (state.enabled ? frame.bubble : null),
            });
            if (frame.decorated !== avatar.decorated) {
                avatar.decorated = frame.decorated;
                drawDeskDecoration(
                    avatar.decoration,
                    avatar.desk,
                    frame.decorated,
                );
            }
            if (state.selection === frame.role) {
                wallFocus = frame.location ?? undefined;
                if (state.follow) {
                    const camera = this.cameras.main;
                    if (camera.zoom < 1.7 && !camera.zoomEffect.isRunning)
                        this.panTo(p.x, p.y - 18, 2);
                    const limitX = viewWidth / (2 * camera.zoom);
                    const limitY = viewHeight / (2 * camera.zoom);
                    const x = Phaser.Math.Clamp(
                        p.x,
                        limitX,
                        viewWidth - limitX,
                    );
                    const y = Phaser.Math.Clamp(
                        p.y - 18,
                        limitY,
                        viewHeight - limitY,
                    );
                    if (!camera.panEffect.isRunning) {
                        const amount = state.reducedMotion
                            ? 1
                            : Math.min(1, elapsed / 100);
                        camera.centerOn(
                            Phaser.Math.Linear(
                                camera.scrollX + viewWidth / 2,
                                x,
                                amount,
                            ),
                            Phaser.Math.Linear(
                                camera.scrollY + viewHeight / 2,
                                y,
                                amount,
                            ),
                        );
                    }
                }
                this.marker
                    .lineStyle(
                        2,
                        stations.find(({ role }) => role === frame.role)?.ink ??
                            0xc2ebbf,
                        0.94,
                    )
                    .strokeEllipse(p.x, p.y + 1, 32, 13);
            }
        }
        this.renderProps(activeTransfers);
        this.bubbles?.render(
            anchors,
            this.cameras.main,
            settings,
            state.selection,
            state.reducedMotion,
        );
        const selected = state.selection;
        const fixture = selected.startsWith('object:')
            ? fixtures.find((item) => fixtureKey(item) === selected)
            : undefined;
        if (fixture) wallFocus = fixture.room;
        this.renderWalls(
            state.wallMode ?? 'cutaway',
            wallFocus,
            state.reducedMotion ? 200 : elapsed,
        );
        if (import.meta.env.DEV) {
            if (state.debug) this.placementDebug ??= new OfficeDebug(this);
            this.placementDebug?.show(Boolean(state.debug), this.life);
        }
        const focus =
            selected === 'conference'
                ? conference
                : selected === 'operations'
                  ? operations
                  : fixture?.tile;
        if (focus) {
            const point = project(focus[0] + 0.7, focus[1] + 0.65);
            this.marker
                .lineStyle(2, 0xd4f1ae, 0.9)
                .strokeEllipse(point.x, point.y, 78, 37);
        }
        this.renderAtmosphere(state, elapsed);
        if (settledChanged) {
            this.publishIn = 260;
            this.publish(this.life.snapshot());
        } else if (
            state.enabled ||
            Object.values(state.agents).some(
                (status) =>
                    status === 'working' ||
                    status === 'meeting' ||
                    status === 'queued' ||
                    status === 'complete',
            )
        ) {
            this.publishIn -= elapsed;
            if (this.publishIn <= 0) {
                this.publishIn = 260;
                this.publish(this.life.snapshot());
            }
        }
    }

    private workBubble(role: RoleCode, ready: boolean): BubbleCue | null {
        const active = this.notes.get(role);
        if (!active || !ready) {
            if (active && !ready) active.readyAt = null;
            return null;
        }
        if (active.readyAt === null) {
            active.readyAt = this.visualTime;
            return null;
        }
        // Brief natural pause after sitting down so status cards & seat animation settle first
        if (this.visualTime - active.readyAt < 160) return null;
        if (active.started === null) {
            active.started = this.visualTime;
        }
        const elapsed = this.visualTime - active.started;
        const duration = readingDuration(active.note.text) + 950;
        if (elapsed > duration) {
            this.notes.delete(role);
            return null;
        }
        return { ...active.note, elapsed, duration, prepare: 0, actual: true };
    }

    private renderProps(
        workTransfers: readonly {
            id: string;
            giver: RoleCode;
            receiver: RoleCode;
            prop: Prop;
            progress: number;
        }[] = [],
    ) {
        const current = new Set<string>();
        for (const transfer of [...this.life.transfers(), ...workTransfers]) {
            const giver = this.avatars.get(transfer.giver);
            const receiver = this.avatars.get(transfer.receiver);
            if (!giver || !receiver) continue;
            current.add(transfer.id);
            let texture = this.props.get(transfer.id);
            if (!texture) {
                texture = this.add.graphics();
                this.props.set(transfer.id, texture);
            }
            const from = propGrip(transfer.giver, giver.facing, giver.pose);
            const to = propGrip(
                transfer.receiver,
                receiver.facing,
                receiver.pose,
            );
            if (giver.held === transfer.prop) giver.hand.setVisible(false);
            if (receiver.held === transfer.prop)
                receiver.hand.setVisible(false);
            const fraction =
                transfer.progress ** 2 * (3 - 2 * transfer.progress);
            texture.setDepth(
                Phaser.Math.Linear(
                    giver.sprite.depth,
                    receiver.sprite.depth,
                    fraction,
                ) + 0.17,
            );
            drawHandProp(texture, transfer.prop, {
                x:
                    Phaser.Math.Linear(
                        giver.sprite.x + from.x * spriteScale,
                        receiver.sprite.x + to.x * spriteScale,
                        fraction,
                    ) - 2,
                y:
                    Phaser.Math.Linear(
                        giver.sprite.y + from.y * spriteScale,
                        receiver.sprite.y + to.y * spriteScale,
                        fraction,
                    ) - 2,
            });
        }
        for (const [key, texture] of this.props)
            if (!current.has(key)) {
                texture.destroy();
                this.props.delete(key);
            }
    }

    private renderAtmosphere(state: OfficeState, delta: number) {
        if (!this.effects || !this.light) return;
        const enabled = state.effects && !state.reducedMotion;
        const foliageBeat = enabled ? Math.floor(this.effectTime / 260) : 0;
        if (this.foliageBeat !== foliageBeat) {
            this.foliageBeat = foliageBeat;
            this.foliage.forEach((leaves, index) =>
                drawGardenFoliage(
                    leaves.clear(),
                    index,
                    [0, 1, 1, 0, -1, -1][(foliageBeat + index * 2) % 6],
                ),
            );
        }
        this.effects.setVisible(Boolean(enabled));
        this.light.setVisible(Boolean(state.dayCycle && enabled));
        if (!enabled || !state.enabled) return;
        this.effectTime += delta;
        this.effectIn -= delta;
        if (this.effectIn > 0) return;
        this.effectIn = 180;
        const beat = Math.floor(this.effectTime / 180);
        const ink = this.effects.clear();
        const light = this.light.clear();
        if (state.dayCycle) {
            const sky = [0xeac387, 0xe4f2ce, 0xb9919d, 0x435b8a];
            const stage = Math.floor(this.effectTime / 35_000) % sky.length;
            light.fillStyle(sky[stage], [0.12, 0.075, 0.13, 0.29][stage]);
            const [left, back, right, front] = building;
            light.fillPoints(
                [
                    project(left, back),
                    project(right, back),
                    project(right, front),
                    project(left, front),
                ],
                true,
            );
        }
        for (const [index, station] of stations.entries()) {
            if (station.room === 'data') continue;
            const p = project(
                station.desk[0] + 0.42,
                station.desk[1] + 0.36,
                34,
            );
            if (beat % 6 === index)
                ink.fillStyle(station.ink, 0.84).fillRect(p.x, p.y, 3, 2);
        }
        // All ambient marks sit strictly inside their actual fixture screens/panels.
        const rack = project(dataStudio.server.tile[0] + 0.742, 0.722, 33);
        const clock = project(...receptionClock.position);
        const water = project(17.44, kitchenCounterRow + 0.43, 28);
        ink.fillStyle(beat % 3 === 0 ? 0xe8cc8c : 0x8ee0bc, 0.85)
            .fillRect(rack.x, rack.y + (beat % 4) * 3, 3, 2)
            .fillRect(water.x, water.y + (beat % 2), 2, 2);
        // Subtle in-screen arcade sprites locked strictly inside each north-wall arcade monitor
        for (const fixture of fixtures) {
            if (fixture.kind !== 'arcade') continue;
            const [ac, ar] = fixture.tile;
            const screenPt = project(
                ac + 0.34 + ((beat + ac) % 3) * 0.14,
                ar + 0.672,
                30 + ((beat + ac) % 2) * 2,
            );
            ink.fillStyle(
                (beat + ac) % 2 === 0 ? 0xd5b783 : 0x93b9ac,
                0.85,
            ).fillRect(Math.round(screenPt.x), Math.round(screenPt.y), 2, 2);
        }
        const angle = beat / 1.8;
        ink.lineStyle(1, 0xe8d49b, 0.9).lineBetween(
            clock.x,
            clock.y,
            clock.x + Math.cos(angle) * 4,
            clock.y + Math.sin(angle) * 4,
        );
    }

    private renderWalls(
        mode: WallMode,
        focus: Room | undefined,
        elapsed: number,
    ) {
        for (const art of this.walls) {
            const target = wallAlpha(art.wall, mode, focus);
            const current = art.opacity;
            if (current === target) continue;
            const step = elapsed / 115;
            const next =
                current < target
                    ? Math.min(target, current + step)
                    : Math.max(target, current - step);
            art.opacity = next;
            art.body.setVisible(next > 0).setAlpha(next);
        }
        for (const art of this.doorPanels) {
            const { wall, panel, opacity } = art;
            const open = this.life.doorOpenness(wall.key);
            if (open && !this.openingDoors.has(wall.key)) {
                this.openingDoors.add(wall.key);
                this.playSound('door');
            } else if (!open) {
                this.openingDoors.delete(wall.key);
            }
            if (panel) {
                panel.setAlpha(opacity).setVisible(opacity > 0);
                const step = Math.round(open * 12);
                if (step !== art.angle) {
                    swingDoor(panel, wall, step);
                    art.angle = step;
                }
            }
        }
    }
}

function selectionTile(selection: Selection) {
    if (selection === 'operations') return operations;
    return fixtures.find((fixture) => fixtureKey(fixture) === selection)?.tile;
}

export function mountOffice(
    parent: HTMLElement,
    select: (selection: Selection) => void,
    ready: (scene: HeadquartersScene) => void,
    unavailable: () => void,
    publish: (snapshot: OfficeLifeSnapshot) => void,
    playSound: (sound: OfficeSound) => void,
) {
    const game = new Phaser.Game({
        type: Phaser.CANVAS,
        width: viewWidth,
        height: viewHeight,
        parent,
        scene: new HeadquartersScene(
            select,
            ready,
            unavailable,
            publish,
            playSound,
        ),
        backgroundColor: '#222b37',
        pixelArt: true,
        roundPixels: true,
        banner: false,
        audio: { noAudio: true },
        scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    });

    let resizeFrame = 0;
    const resize = new ResizeObserver(() => {
        if (resizeFrame) cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => {
            resizeFrame = 0;
            if (!game.isBooted || !game.scale) return;
            const width = parent.clientWidth;
            const height = parent.clientHeight;
            if (width > 0 && height > 0) {
                game.scale.setParentSize(width, height);
            }
            game.scale.refresh();
        });
    });
    resize.observe(parent);
    return () => {
        if (resizeFrame) cancelAnimationFrame(resizeFrame);
        resize.disconnect();
        game.destroy(true);
    };
}

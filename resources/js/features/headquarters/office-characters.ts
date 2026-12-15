import type Phaser from 'phaser';
import type { RoleCode } from './activity';
import { stations } from './office-map';

export type Facing = 'left' | 'right' | 'back-left' | 'back-right';
export const poses = [
    'idle',
    'blink',
    'look',
    'walk-a',
    'walk-b',
    'walk-c',
    'walk-d',
    'sit',
    'type',
    'type-tap',
    'mouse',
    'read',
    'write',
    'think',
    'present',
    'listen',
    'talk',
    'wave',
    'stretch',
    'yawn',
    'cup',
    'sip',
    'eat',
    'cook',
    'reach',
    'game',
    'water',
    'carry',
    'speech-open',
    'speech-accent',
    'nod',
    'tilt',
    'shrug',
    'fold',
    'laugh',
    'point',
    'surprise',
    'offer',
    'receive',
    'shake',
    'high-five',
    'sit-talk',
    'sit-nod',
    'sit-tilt',
    'sit-offer',
    'sit-receive',
    'walk-e',
    'walk-f',
    'carry-walk-a',
    'carry-walk-b',
    'carry-walk-c',
    'carry-walk-d',
    'carry-walk-e',
    'carry-walk-f',
    'sit-prep',
    'sit-bend',
    'sit-lower',
    'sit-read',
    'sit-page',
    'sit-sip',
    'sit-chew',
    'sit-game',
    'sit-reach',
    'grip',
    'pour',
    'serve',
    'chew',
    'page',
    'aim',
    'strike',
    'arcade-left',
    'arcade-right',
    'idle-breath',
    'adjust',
    'watch',
    'raise-start',
    'sit-raise-start',
    'sit-present',
    'sit-point',
    'sit-wave',
] as const;
export type Pose = (typeof poses)[number];
export const characters = 'hq-characters';
const directions: Facing[] = ['left', 'right', 'back-left', 'back-right'];
export const characterWidth = 36;
export const characterHeight = 52;
const width = characterWidth;
const height = characterHeight;

export type Wardrobe = {
    cut: 'short' | 'swept' | 'long' | 'natural' | 'executive';
    skin: string;
    skinShade: string;
    hair: string;
    hairLight: string;
    temple?: string;
    glasses?: boolean;
    blazer: string;
    lapel: string;
    blazerShadow: string;
    tie: string;
    tieShade: string;
    trousers: string;
    trousersLight: string;
    tall: number;
    build: number;
};

export const wardrobe: Record<RoleCode, Wardrobe> = {
    A01: {
        cut: 'short',
        skin: '#ecc09d',
        skinShade: '#d5a27d',
        hair: '#2f2421',
        hairLight: '#4c3a35',
        glasses: true,
        blazer: '#2f4c73',
        lapel: '#466894',
        blazerShadow: '#223856',
        tie: '#5e7e82',
        tieShade: '#476367',
        trousers: '#2b3642',
        trousersLight: '#3c4a59',
        tall: 0,
        build: 0,
    },
    A02: {
        cut: 'swept',
        skin: '#c9956b',
        skinShade: '#ae7a52',
        hair: '#3e2b1f',
        hairLight: '#5a402f',
        blazer: '#556252',
        lapel: '#6f7f6b',
        blazerShadow: '#3e483c',
        tie: '#577378',
        tieShade: '#42595e',
        trousers: '#30393f',
        trousersLight: '#434e56',
        tall: 1,
        build: 1,
    },
    A03: {
        cut: 'long',
        skin: '#e8bfa0',
        skinShade: '#cf9f7d',
        hair: '#5a3d2e',
        hairLight: '#7a5542',
        blazer: '#6e4d69',
        lapel: '#8c6887',
        blazerShadow: '#52374f',
        tie: '#577d80',
        tieShade: '#426164',
        trousers: '#2d343e',
        trousersLight: '#414a57',
        tall: 0,
        build: 0,
    },
    A04: {
        cut: 'natural',
        skin: '#ad7852',
        skinShade: '#8f5f3d',
        hair: '#1f2228',
        hairLight: '#383d47',
        blazer: '#745d4a',
        lapel: '#927862',
        blazerShadow: '#584536',
        tie: '#5a7a7e',
        tieShade: '#445e62',
        trousers: '#2c333b',
        trousersLight: '#3f4852',
        tall: 1,
        build: 0,
    },
    A05: {
        cut: 'executive',
        skin: '#cfa281',
        skinShade: '#b38564',
        hair: '#343c47',
        hairLight: '#4d5766',
        temple: '#929ba3',
        blazer: '#2d3845',
        lapel: '#455466',
        blazerShadow: '#1e2630',
        tie: '#d2ad56',
        tieShade: '#a6853c',
        trousers: '#242d37',
        trousersLight: '#35414f',
        tall: 2,
        build: 1,
    },
};

type ArmPose = {
    shoulder: readonly [number, number];
    elbow: readonly [number, number];
    wrist: readonly [number, number];
};

function drawArticulatedArm(
    ctx: CanvasRenderingContext2D,
    arm: ArmPose,
    colors: {
        outline: string;
        upper: string;
        lower: string;
        shirt: string;
        skin: string;
        skinShade: string;
        cuffAccent?: string;
    },
) {
    const [sx, sy] = arm.shoulder;
    const [ex, ey] = arm.elbow;
    const [wx, wy] = arm.wrist;

    const strokeSegment = (
        x0: number,
        y0: number,
        x1: number,
        y1: number,
        size: number,
        color: string,
    ) => {
        const steps = Math.max(
            1,
            Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))),
        );
        const half = Math.floor(size / 2);
        ctx.fillStyle = color;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const x = Math.round(x0 + (x1 - x0) * t) - half;
            const y = Math.round(y0 + (y1 - y0) * t) - half;
            ctx.fillRect(x, y, size, size);
        }
    };

    // Pass 1: continuous 4px outline from shoulder -> elbow -> wrist (zero detached gaps)
    strokeSegment(sx, sy, ex, ey, 4, colors.outline);
    strokeSegment(ex, ey, wx, wy, 4, colors.outline);

    // Pass 2: tailored 2px inner sleeve (upper blazer + forearm highlight)
    strokeSegment(sx, sy, ex, ey, 2, colors.upper);
    strokeSegment(ex, ey, wx, wy, 2, colors.lower);

    // Pass 3: crisp shirt cuff right behind the wrist & proportionate 3x3 hand
    const dx = wx - ex;
    const dy = wy - ey;
    const len = Math.hypot(dx, dy) || 1;
    const cuffX = Math.round(wx - (dx / len) * 1.4);
    const cuffY = Math.round(wy - (dy / len) * 1.4);
    ctx.fillStyle = colors.shirt;
    ctx.fillRect(cuffX - 1, cuffY - 1, 2, 2);
    if (colors.cuffAccent) {
        ctx.fillStyle = colors.cuffAccent;
        ctx.fillRect(cuffX - 1, cuffY, 1, 1);
    }

    const hx = Math.round(wx) - 1;
    const hy = Math.round(wy) - 1;
    ctx.fillStyle = colors.outline;
    ctx.fillRect(hx - 1, hy - 1, 5, 5);
    ctx.fillStyle = colors.skin;
    ctx.fillRect(hx, hy, 3, 3);
    ctx.fillStyle = colors.skinShade;
    ctx.fillRect(hx, hy + 2, 3, 1);
}

function characterMotion(role: RoleCode, pose: Pose) {
    const bend =
        pose === 'sit-prep'
            ? 1
            : pose === 'sit-bend'
              ? 3
              : pose === 'sit-lower'
                ? 5
                : 0;
    const gesture = pose.startsWith('sit-') ? pose.slice(4) : pose;
    const seated =
        (pose.startsWith('sit-') && !bend) ||
        [
            'sit',
            'type',
            'type-tap',
            'mouse',
            'write',
            'listen',
            'eat',
            'chew',
        ].includes(pose);
    const carrying = pose.startsWith('carry-walk');
    const gait = carrying ? pose.slice(6) : pose;
    const walk = [
        'walk-a',
        'walk-b',
        'walk-c',
        'walk-d',
        'walk-e',
        'walk-f',
    ].indexOf(gait);
    const stride = [4, 2, 0, -4, -2, 0][walk] ?? 0;
    const bob = walk === 0 || walk === 3 || pose === 'idle-breath' ? 1 : 0;
    const torso = 24 - wardrobe[role].tall + bob + (seated ? 6 : bend);
    const head =
        torso - 14 + (gesture === 'nod' ? 2 : gesture === 'surprise' ? -2 : 0);
    const tilt = gesture === 'tilt' || pose === 'aim' ? -2 : bend;

    const build = wardrobe[role].build;
    const bodyX = 11 - build;
    const bodyW = 14 + build * 2;
    const fS: readonly [number, number] = [bodyX - 1, torso + 3];
    const nS: readonly [number, number] = [bodyX + bodyW, torso + 3];

    // Default relaxed arm poses (standing or seated)
    let farArm: ArmPose = seated
        ? {
              shoulder: fS,
              elbow: [fS[0] - 1, torso + 6],
              wrist: [fS[0] + 1, torso + 9],
          }
        : {
              shoulder: fS,
              elbow: [fS[0] - 1, torso + 7],
              wrist: [fS[0] - 1, torso + 11],
          };
    let nearArm: ArmPose = seated
        ? {
              shoulder: nS,
              elbow: [nS[0] + 1, torso + 6],
              wrist: [nS[0] - 1, torso + 9],
          }
        : {
              shoulder: nS,
              elbow: [nS[0] + 1, torso + 7],
              wrist: [nS[0] + 1, torso + 11],
          };

    if (carrying) {
        // Steady carrying arms while walking
        farArm = {
            shoulder: fS,
            elbow: [fS[0], torso + 7],
            wrist: [fS[0] + 3, torso + 6],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 1, torso + 7],
            wrist: [nS[0] + 2, torso + 6],
        };
    } else if (walk >= 0) {
        // Opposite arm-to-leg walking swing synced cleanly to the 6-frame gait
        const swing = Math.round(stride * 0.75);
        farArm = {
            shoulder: fS,
            elbow: [fS[0] - 1 + Math.round(swing * 0.45), torso + 7],
            wrist: [
                fS[0] - 1 + swing,
                torso + 11 - Math.round(Math.abs(swing) * 0.25),
            ],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 1 - Math.round(swing * 0.45), torso + 7],
            wrist: [
                nS[0] + 1 - swing,
                torso + 11 - Math.round(Math.abs(swing) * 0.25),
            ],
        };
    } else if (gesture === 'raise-start') {
        // Intermediate transition frame: shoulder lifts, elbow bends cleanly at chest height
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + 3, torso + 3],
        };
    } else if (gesture === 'wave' || gesture === 'high-five') {
        // Natural bent-elbow raised forearm cleanly beside shoulder (clear of head)
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 3, torso + 5],
            wrist: [nS[0] + 4, torso - 2],
        };
    } else if (gesture === 'present' || gesture === 'point') {
        // Confident diagonal presentation / pointing gesture toward display or audience
        farArm = {
            shoulder: fS,
            elbow: [fS[0] - 1, torso + 6],
            wrist: [fS[0] + 2, torso + 8],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 3, torso + 5],
            wrist: [nS[0] + 6, torso + 1],
        };
    } else if (gesture === 'talk') {
        // Subtle one-handed conversational gesture at mid-torso
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + 3, torso + 6],
        };
    } else if (gesture === 'speech-open' || gesture === 'laugh') {
        // Balanced open-hand explanation / warm laugh
        farArm = {
            shoulder: fS,
            elbow: [fS[0] - 2, torso + 6],
            wrist: [fS[0] - 2, torso + 7],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + 4, torso + 6],
        };
    } else if (gesture === 'speech-accent') {
        // Restrained emphatic gesture at upper chest (never shooting above head)
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + 5, torso + 3],
        };
    } else if (gesture === 'shrug') {
        farArm = {
            shoulder: fS,
            elbow: [fS[0] - 2, torso + 6],
            wrist: [fS[0] - 4, torso + 4],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + 4, torso + 4],
        };
    } else if (gesture === 'surprise') {
        farArm = {
            shoulder: fS,
            elbow: [fS[0] - 2, torso + 5],
            wrist: [fS[0] - 3, torso + 1],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 5],
            wrist: [nS[0] + 3, torso + 1],
        };
    } else if (gesture === 'stretch') {
        farArm = {
            shoulder: fS,
            elbow: [fS[0] - 2, torso + 1],
            wrist: [fS[0] - 2, torso - 4],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 1],
            wrist: [nS[0] + 2, torso - 4],
        };
    } else if (gesture === 'offer' || gesture === 'shake') {
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + 5, torso + 5],
        };
    } else if (gesture === 'receive') {
        farArm = {
            shoulder: fS,
            elbow: [fS[0], torso + 6],
            wrist: [fS[0] + 2, torso + 6],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + 4, torso + 6],
        };
    } else if (gesture === 'sip' || gesture === 'eat') {
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + 1, torso],
        };
    } else if (gesture === 'think' || gesture === 'adjust') {
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] - 1, torso + 1],
        };
    } else if (
        gesture === 'type' ||
        gesture === 'type-tap' ||
        gesture === 'mouse' ||
        gesture === 'write'
    ) {
        const tap = gesture === 'type-tap' ? -1 : 0;
        farArm = {
            shoulder: fS,
            elbow: [fS[0], torso + 6],
            wrist: [fS[0] + 3, torso + 6 + (gesture === 'mouse' ? 1 : tap)],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + 3, torso + 6 - tap],
        };
    } else if (gesture === 'read' || gesture === 'page') {
        farArm = {
            shoulder: fS,
            elbow: [fS[0], torso + 6],
            wrist: [fS[0] + 3, torso + 7],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + 2, torso + (gesture === 'page' ? 5 : 7)],
        };
    } else if (gesture === 'reach') {
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 5],
            wrist: [nS[0] + 5, torso + 2],
        };
    } else if (
        [
            'cup',
            'carry',
            'cook',
            'pour',
            'serve',
            'water',
            'grip',
            'chew',
            'game',
            'arcade-left',
            'arcade-right',
            'aim',
            'strike',
        ].includes(gesture)
    ) {
        const lift =
            gesture === 'pour' || gesture === 'water' || gesture === 'strike'
                ? 4
                : 6;
        const reachX =
            gesture === 'strike' || gesture === 'arcade-right' ? 5 : 3;
        farArm = {
            shoulder: fS,
            elbow: [fS[0], torso + 6],
            wrist: [fS[0] + 2, torso + 7],
        };
        nearArm = {
            shoulder: nS,
            elbow: [nS[0] + 2, torso + 6],
            wrist: [nS[0] + reachX, torso + lift],
        };
    }

    const handX = nearArm.wrist[0];
    const handY = nearArm.wrist[1];

    return {
        bend,
        gesture,
        seated,
        walk,
        stride,
        bob,
        torso,
        head,
        tilt,
        farArm,
        nearArm,
        handX,
        handY,
    };
}

export function drawCharacter(
    ctx: CanvasRenderingContext2D,
    role: RoleCode,
    direction: Facing,
    pose: Pose,
) {
    const style = wardrobe[role];
    const rear = direction.startsWith('back');
    const outline = '#172026';
    const shirt = '#eef2f5';
    const shirtShade = '#d4dde3';
    const {
        cut,
        skin,
        skinShade,
        hair,
        hairLight,
        temple,
        glasses,
        blazer,
        lapel,
        blazerShadow,
        tie,
        tieShade,
        trousers,
        trousersLight,
        build,
    } = style;
    const {
        bend,
        gesture,
        seated,
        walk,
        stride,
        bob,
        torso,
        head,
        tilt,
        farArm,
        nearArm,
    } = characterMotion(role, pose);

    ctx.save();
    if (direction.endsWith('left')) {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
    }
    const px = (x: number, y: number, w: number, h: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(
            Math.round(x),
            Math.round(y),
            Math.round(w),
            Math.round(h),
        );
    };

    // Back hair behind shoulders for Lina's shoulder-length silhouette
    if (cut === 'long' && !rear) {
        px(9, head + 5, 5, 13, outline);
        px(10, head + 6, 4, 11 + bob, hair);
        px(11, head + 7, 1, 8, hairLight);
    }

    // Far arm rendered BEHIND torso for authentic isometric depth layering
    const armPalette = {
        outline,
        upper: blazer,
        lower: lapel,
        shirt,
        skin,
        skinShade,
        cuffAccent: role === 'A05' ? tie : undefined,
    };
    const isRearDesk =
        rear && (pose === 'type' || pose === 'type-tap' || pose === 'mouse');
    if (!isRearDesk && !(gesture === 'fold' && !rear)) {
        drawArticulatedArm(ctx, farArm, {
            ...armPalette,
            upper: blazerShadow,
            lower: blazer,
            cuffAccent: undefined,
        });
    }

    // Legs & tailored trousers + dark leather shoes anchored cleanly at y = 51
    const shoe = (x: number, bottom: number) => {
        px(x, bottom - 3, 8, 3, outline);
        px(x + 1, bottom - 3, 5, 2, '#2a333b');
        px(x + 2, bottom - 3, 3, 1, '#586773');
    };
    const leftFoot = 10 - stride;
    const rightFoot = 18 + stride;
    const legTop = seated ? 41 : 37 + bend;
    px(leftFoot, legTop, seated ? 9 : 7, seated ? 7 : 12 - bend, outline);
    px(
        leftFoot + 1,
        legTop + 1,
        seated ? 7 : 5,
        seated ? 5 : 9 - bend,
        trousers,
    );
    px(leftFoot + 2, legTop + 1, 2, seated ? 4 : 8 - bend, trousersLight);

    px(rightFoot, legTop, 7, walk === 2 ? 9 : seated ? 7 : 12 - bend, outline);
    px(
        rightFoot + 1,
        legTop + 1,
        5,
        walk === 2 ? 6 : seated ? 5 : 9 - bend,
        trousersLight,
    );
    px(rightFoot + 4, legTop + 1, 1, seated ? 4 : 8 - bend, trousers);

    shoe(leftFoot, walk === 0 || walk === 1 ? 49 : 51);
    shoe(rightFoot + (seated ? 1 : 0), walk === 3 || walk === 4 ? 49 : 51);

    // Tailored professional blazer / jacket
    const bodyW = 14 + build * 2;
    const bodyH = seated ? 12 : 16;
    const bodyX = 11 - build;
    px(bodyX, torso, bodyW, bodyH, outline);
    px(bodyX + 1, torso + 1, bodyW - 2, bodyH - 2, blazer);
    // Shoulder highlight & side shadow for crisp isometric shading
    px(bodyX + 1, torso + 1, bodyW - 3, 2, lapel);
    px(bodyX + 1, torso + 3, 2, bodyH - 4, blazerShadow);
    px(bodyX + 2, torso + bodyH - 3, bodyW - 4, 1, blazerShadow);

    if (rear) {
        // Back vent & collar trim
        px(17, torso + 1, 2, bodyH - 4, lapel);
        px(13, torso + bodyH - 4, 10, 1, blazerShadow);
        if (role === 'A05') px(13, torso + 7, 10, 1, '#1a232d');
    } else {
        // White shirt V-neck, tailored notched lapels, and signature tie
        px(16, torso + 1, 6, 7, shirt);
        px(16, torso + 1, 1, 6, shirtShade);
        // Left & right jacket lapels framing shirt
        px(14, torso + 2, 2, 5, lapel);
        px(15, torso + 5, 1, 3, lapel);
        px(22, torso + 2, 2, 5, lapel);
        // Tie knot & blade
        px(18, torso + 2, 2, 2, tieShade);
        px(18, torso + 4, 2, seated ? 4 : 6, tie);
        px(19, torso + 4, 1, seated ? 3 : 5, tieShade);
        // Subtle blazer button & breast pocket detail
        px(16, torso + 9, 1, 1, blazerShadow);
        px(12, torso + 4, 2, 1, shirtShade);
    }

    // Near arm & hands (articulated shoulder -> elbow -> wrist; rear desk typing aligned to keyboard)
    if (isRearDesk) {
        const tap = pose === 'type-tap' ? 1 : 0;
        drawArticulatedArm(
            ctx,
            {
                shoulder: [bodyX + bodyW, torso + 3],
                elbow: [bodyX + bodyW + 3, torso],
                wrist: [bodyX + bodyW + 5, torso - 5 - tap],
            },
            armPalette,
        );
        if (pose === 'mouse') {
            drawArticulatedArm(
                ctx,
                {
                    shoulder: [bodyX - 1, torso + 3],
                    elbow: [bodyX - 2, torso - 1],
                    wrist: [bodyX, torso - 6],
                },
                {
                    ...armPalette,
                    upper: blazerShadow,
                    lower: blazer,
                    cuffAccent: undefined,
                },
            );
        }
    } else if (gesture === 'fold' && !rear) {
        // Upper sleeves bent cleanly into folded arms (no duplicate hanging hands)
        px(bodyX - 3, torso + 2, 4, 7, outline);
        px(bodyX - 2, torso + 2, 2, 5, blazerShadow);
        px(bodyX + bodyW - 1, torso + 2, 4, 7, outline);
        px(bodyX + bodyW, torso + 2, 2, 5, lapel);
        // Folded forearms resting neatly across waist below tie
        px(bodyX - 2, torso + 7, bodyW + 4, 4, outline);
        px(bodyX - 1, torso + 8, bodyW + 2, 2, blazer);
        px(bodyX + 2, torso + 8, bodyW - 4, 2, lapel);
        px(bodyX + bodyW - 6, torso + 8, 3, 2, skin);
    } else {
        drawArticulatedArm(ctx, nearArm, armPalette);
    }

    // Neck connecting torso and head
    px(15, torso - 2, 6, 3, skinShade);
    px(16, torso - 2, 4, 2, skin);

    // Expressive Head & Hair Silhouette
    ctx.save();
    ctx.translate(tilt, 0);
    const hx = 11;
    const crown =
        cut === 'natural'
            ? head - 4
            : cut === 'swept' || cut === 'executive'
              ? head - 2
              : head - 1;

    // Head outline & base
    px(hx - 1, head - 1, 16, 15, outline);
    px(hx, head, 14, 13, rear ? hair : skin);
    if (!rear) {
        // Soft chin/cheek shading and ear on trailing side
        px(hx, head + 10, 14, 3, skinShade);
        px(hx + 2, head + 10, 11, 2, skin);
        px(hx - 2, head + 6, 2, 4, outline);
        px(hx - 1, head + 7, 2, 2, skinShade);
    }

    // Hair base crown & hairstyle silhouette
    px(hx, crown, 14, head - crown + 3, outline);
    px(hx + 1, crown + 1, 12, head - crown + 3, hair);
    px(hx + 3, crown + 1, 6, 2, hairLight);

    if (cut === 'short') {
        // Mira: neat short hair framing temples cleanly
        px(hx, head, 5, 6, hair);
        px(hx, head + 5, 3, 4, hair);
        px(hx + 4, head, 9, 3, hair);
        px(hx + 12, head + 1, 2, 3, hair);
        if (rear) {
            px(hx, head + 2, 14, 10, hair);
            px(hx + 2, head + 3, 8, 2, hairLight);
        }
    } else if (cut === 'swept') {
        // Jon: asymmetric side-swept hair with slight front wave
        px(hx, crown, 9, 4, hair);
        px(hx + 1, crown + 1, 5, 2, hairLight);
        px(hx, head, 5, 7, hair);
        px(hx + 4, head, 10, 3, hair);
        px(hx + 5, head + 3, 4, 1, hair);
        if (rear) {
            px(hx, head + 2, 14, 10, hair);
            px(hx + 2, head + 3, 7, 2, hairLight);
        }
    } else if (cut === 'long') {
        // Lina: shoulder-length chestnut hair framing face and back
        px(hx - 1, head + 1, 4, 13, outline);
        px(hx, head + 1, 4, 12, hair);
        px(hx + 1, head + 3, 1, 8, hairLight);
        px(hx + 3, head, 10, 3, hair);
        px(hx + 12, head + 2, 3, 10, hair);
        if (rear) {
            px(hx - 1, head + 2, 16, 15, outline);
            px(hx, head + 2, 14, 14, hair);
            px(hx + 3, head + 4, 6, 3, hairLight);
            px(hx + 2, head + 10, 10, 2, hairLight);
        }
    } else if (cut === 'natural') {
        // Amara: tall sculpted natural afro crown with asymmetrical crest
        px(hx - 2, crown + 1, 17, 6, outline);
        px(hx - 1, crown + 2, 15, 5, hair);
        px(hx + 2, crown, 12, 3, hair);
        px(hx + 10, crown - 1, 5, 3, hair);
        px(hx + 2, crown + 2, 3, 1, hairLight);
        px(hx + 8, crown + 1, 4, 1, hairLight);
        px(hx, head, 4, 7, hair);
        if (rear) {
            px(hx - 1, head + 1, 15, 11, hair);
            px(hx + 2, head + 3, 8, 2, hairLight);
        }
    } else if (cut === 'executive') {
        // Dev: neat charcoal executive hair with signature silver-gray side temples
        px(hx, head, 5, 5, hair);
        px(hx + 4, head, 9, 3, hair);
        if (temple) {
            px(hx, head + 4, 3, 4, temple);
            px(hx + 12, head + 3, 2, 3, temple);
        }
        if (rear) {
            px(hx, head + 2, 14, 10, hair);
            px(hx + 2, head + 3, 8, 2, hairLight);
            if (temple) {
                px(hx, head + 5, 2, 4, temple);
                px(hx + 12, head + 5, 2, 4, temple);
            }
        }
    }

    if (rear) {
        // Clean nape visible below short cuts
        if (cut !== 'long') px(hx + 3, head + 11, 8, 2, skinShade);
    } else {
        // Front / 3/4 facial features (eyebrows, 2 crisp eyes, glasses for Mira, nose, expressive mouth)
        const lookShift = gesture === 'tilt' || pose === 'look' ? 1 : 0;
        const browColor = cut === 'executive' ? '#2c333d' : hair;

        // Eyebrows
        px(hx + 6, head + 4, 3, 1, browColor);
        px(hx + 11, head + 4, 2, 1, browColor);

        // Eyes (blinking vs open vs laughing/surprised)
        if (pose === 'blink') {
            px(hx + 6, head + 6, 3, 1, outline);
            px(hx + 11, head + 6, 2, 1, outline);
        } else if (gesture === 'laugh') {
            px(hx + 6, head + 6, 3, 1, outline);
            px(hx + 11, head + 6, 2, 1, outline);
        } else {
            const eyeH = gesture === 'surprise' ? 3 : 2;
            // Near eye
            px(hx + 6 + lookShift, head + 5, 2, eyeH, outline);
            px(hx + 6 + lookShift, head + 5, 1, 1, '#f4f7f8');
            // Far eye (3/4 perspective)
            px(hx + 11 + lookShift, head + 5, 2, eyeH, outline);
            px(hx + 11 + lookShift, head + 5, 1, 1, '#f4f7f8');
        }

        // Mira's signature dark rectangular glasses
        if (glasses) {
            const frame = '#2e3842';
            const glint = '#cfe4ea';
            // Temple arm
            px(hx + 2, head + 6, 4, 1, frame);
            // Near lens frame
            px(hx + 5, head + 5, 5, 1, frame);
            px(hx + 5, head + 8, 5, 1, frame);
            px(hx + 5, head + 5, 1, 4, frame);
            px(hx + 9, head + 5, 1, 4, frame);
            // Bridge
            px(hx + 10, head + 6, 1, 1, frame);
            // Far lens frame
            px(hx + 11, head + 5, 4, 1, frame);
            px(hx + 11, head + 8, 4, 1, frame);
            px(hx + 11, head + 5, 1, 4, frame);
            px(hx + 14, head + 5, 1, 4, frame);
            // Crisp lens glints
            px(hx + 8, head + 6, 1, 1, glint);
            px(hx + 13, head + 6, 1, 1, glint);
        }

        // Subtle nose shading
        px(hx + 10, head + 7, 1, 2, skinShade);

        // Mouth / expression
        const openMouth = [
            'speech-open',
            'speech-accent',
            'laugh',
            'surprise',
            'yawn',
            'chew',
            'eat',
            'sip',
        ].includes(gesture);
        if (gesture === 'laugh') {
            px(hx + 7, head + 10, 5, 2, '#7d4a44');
            px(hx + 8, head + 10, 3, 1, '#f4ead8');
        } else if (openMouth) {
            px(
                hx + 8,
                head + 10,
                3,
                gesture === 'surprise' || gesture === 'yawn' ? 3 : 2,
                '#7d4a44',
            );
        } else {
            px(hx + 8, head + 10, 4, 1, '#8c5a4a');
        }
    }
    ctx.restore();
    ctx.restore();
}

export const characterFrame = (role: RoleCode, direction: Facing, pose: Pose) =>
    `${role}-${direction}-${pose}`;

export function propGrip(role: RoleCode, direction: Facing, pose: Pose) {
    const side = direction.endsWith('left') ? -1 : 1;
    const { handX, handY, gesture } = characterMotion(role, pose);
    const behind =
        direction.startsWith('back') &&
        ![
            'wave',
            'high-five',
            'present',
            'point',
            'raise-start',
            'celebrate',
        ].includes(gesture);
    return {
        x: side * (handX + 1 - width / 2),
        y: handY + 1 - height,
        side,
        behind,
    };
}

export function createCharacterAtlas(scene: Phaser.Scene) {
    const sprites = stations.flatMap(({ role }) =>
        directions.flatMap((direction) =>
            poses.map((pose) => ({ role, direction, pose })),
        ),
    );
    const columns = 20;
    const texture = scene.textures.createCanvas(
        characters,
        columns * width,
        Math.ceil(sprites.length / columns) * height,
    );
    if (!texture)
        throw new Error('Could not allocate Headquarters character atlas');
    sprites.forEach(({ role, direction, pose }, index) => {
        const x = (index % columns) * width;
        const y = Math.floor(index / columns) * height;
        texture.context.save();
        texture.context.translate(x, y);
        drawCharacter(texture.context, role, direction, pose);
        texture.context.restore();
        texture.add(
            characterFrame(role, direction, pose),
            0,
            x,
            y,
            width,
            height,
        );
    });
    texture.refresh();
}

const portraits = new Map<string, string>();

export type PortraitBackground =
    | 'studio'
    | 'daylight'
    | 'night'
    | 'transparent';

export type PortraitOptions = {
    scale?: number;
    background?: PortraitBackground;
    blink?: boolean;
};

const portraitPalette: Record<
    Exclude<PortraitBackground, 'transparent'>,
    { wall: string; trim: string; floor: string; window: string; pane: string }
> = {
    studio: {
        wall: '#344139',
        trim: '#46544a',
        floor: '#29332d',
        window: '#3d4c43',
        pane: '#495a50',
    },
    daylight: {
        wall: '#eae3d4',
        trim: '#d9ceb8',
        floor: '#c9b492',
        window: '#dfe8e6',
        pane: '#f6f2e8',
    },
    night: {
        wall: '#343731',
        trim: '#464a42',
        floor: '#2b2c27',
        window: '#2a3235',
        pane: '#3c4648',
    },
};

// Dedicated 24x24 front-facing executive pixel-art portrait rendered at exact integer scale
// from the single Wardrobe source of truth for crisp workforce cards, landing, auth, and inspector.
export function drawPortrait(
    ctx: CanvasRenderingContext2D,
    role: RoleCode,
    options: PortraitOptions = {},
) {
    const style = wardrobe[role];
    const scale = Math.max(1, Math.round(options.scale ?? 2));
    const background = options.background ?? 'studio';
    const blink = Boolean(options.blink);
    const p = (x: number, y: number, w: number, h: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(x * scale, y * scale, w * scale, h * scale);
    };

    if (background !== 'transparent') {
        const bg = portraitPalette[background];
        p(0, 0, 24, 24, bg.wall);
        // Subtle architectural office window frame & warm wainscoting backdrop
        p(2, 1, 20, 12, bg.window);
        p(3, 2, 8, 10, bg.pane);
        p(13, 2, 8, 10, bg.pane);
        p(0, 13, 24, 1, bg.trim);
        p(0, 19, 24, 5, bg.floor);
        p(0, 19, 24, 1, bg.trim);
    }

    // Back hair layer for Lina's shoulder-length silhouette
    if (style.cut === 'long') {
        p(5, 4, 14, 11, style.hair);
        p(5, 11, 3, 5, style.hair);
        p(16, 11, 3, 5, style.hair);
    }

    // Shoulders & tailored blazer
    p(4, 15, 16, 7, style.blazer);
    p(5, 14, 14, 2, style.blazer);
    p(4, 16, 2, 5, style.blazerShadow);
    p(18, 16, 2, 5, style.blazerShadow);
    // Arms & hands at lower sides
    p(4, 20, 2, 2, style.skin);
    p(18, 20, 2, 2, style.skin);
    // Dark trousers/shoes peeking at base
    p(7, 22, 4, 2, style.trousers);
    p(13, 22, 4, 2, style.trousers);

    // Crisp white shirt collar & notched lapels
    p(9, 14, 6, 4, '#eef2f5');
    p(10, 17, 4, 2, '#dce4e9');
    // Left & right suit lapels
    p(7, 14, 2, 3, style.lapel);
    p(8, 16, 2, 2, style.lapel);
    p(15, 14, 2, 3, style.lapel);
    p(14, 16, 2, 2, style.lapel);
    // Subtle lapel inner fold line
    p(8, 15, 1, 1, style.blazerShadow);
    p(15, 15, 1, 1, style.blazerShadow);
    // Tie knot & blade
    p(11, 15, 2, 1, style.tieShade);
    p(11, 16, 2, 4, style.tie);
    p(11, 19, 2, 1, style.tieShade);

    // Neck & jawline shadow
    p(10, 13, 4, 2, style.skinShade);

    // Head & ears
    p(6, 8, 1, 3, style.skinShade);
    p(17, 8, 1, 3, style.skinShade);
    p(7, 6, 10, 7, style.skin);
    p(8, 12, 8, 2, style.skin);
    p(8, 13, 8, 1, style.skinShade);

    // Hairstyle crown & sides
    if (style.cut === 'short') {
        // Mira: neat short espresso cut
        p(7, 3, 10, 3, style.hair);
        p(6, 4, 12, 3, style.hair);
        p(8, 3, 6, 1, style.hairLight);
        p(6, 6, 1, 2, style.hair);
        p(17, 6, 1, 2, style.hair);
    } else if (style.cut === 'swept') {
        // Jon: asymmetric side-swept dark brown hair
        p(7, 2, 9, 4, style.hair);
        p(6, 4, 11, 3, style.hair);
        p(9, 2, 5, 1, style.hairLight);
        p(6, 6, 4, 2, style.hair);
        p(16, 5, 2, 2, style.hair);
    } else if (style.cut === 'long') {
        // Lina: shoulder-length chestnut hair framing cheeks & shoulders
        p(6, 3, 12, 3, style.hair);
        p(5, 4, 14, 3, style.hair);
        p(8, 3, 7, 1, style.hairLight);
        p(5, 6, 2, 8, style.hair);
        p(17, 6, 2, 8, style.hair);
        p(6, 6, 1, 3, style.hairLight);
    } else if (style.cut === 'natural') {
        // Amara: tall sculpted natural afro crown with right crest
        p(6, 2, 11, 4, style.hair);
        p(14, 1, 4, 4, style.hair);
        p(5, 4, 13, 3, style.hair);
        p(8, 2, 4, 1, style.hairLight);
        p(14, 2, 2, 1, style.hairLight);
        p(6, 6, 1, 2, style.hair);
        p(17, 6, 1, 2, style.hair);
    } else if (style.cut === 'executive') {
        // Dev: charcoal executive cut with distinctive silver-gray side temples
        p(7, 3, 10, 3, style.hair);
        p(6, 4, 12, 2, style.hair);
        p(8, 3, 7, 1, style.hairLight);
        if (style.temple) {
            p(6, 5, 1, 3, style.temple);
            p(17, 5, 1, 3, style.temple);
        }
    }

    // Eyebrows & eyes
    const brow = style.cut === 'executive' ? '#2c333d' : style.hair;
    p(8, 7, 2, 1, brow);
    p(14, 7, 2, 1, brow);
    if (blink) {
        p(8, 9, 2, 1, '#5d473d');
        p(14, 9, 2, 1, '#5d473d');
    } else {
        p(8, 9, 2, 1, '#1a2328');
        p(14, 9, 2, 1, '#1a2328');
    }

    // Mira's signature dark-frame rectangular glasses
    if (style.glasses) {
        const frame = '#37424c';
        // Left frame
        p(7, 8, 4, 1, frame);
        p(7, 10, 4, 1, frame);
        p(7, 8, 1, 3, frame);
        p(10, 8, 1, 3, frame);
        // Bridge
        p(11, 9, 2, 1, frame);
        // Right frame
        p(13, 8, 4, 1, frame);
        p(13, 10, 4, 1, frame);
        p(13, 8, 1, 3, frame);
        p(16, 8, 1, 3, frame);
        // Subtle lens highlight
        p(9, 9, 1, 1, '#c8dfe6');
        p(15, 9, 1, 1, '#c8dfe6');
    }

    // Subtle nose & composed mouth
    p(11, 10, 2, 1, style.skinShade);
    p(10, 12, 4, 1, '#8c5a4a');
}

export function characterPortrait(
    role: RoleCode,
    options: PortraitOptions = {},
) {
    const scale = Math.max(1, Math.round(options.scale ?? 2));
    const background = options.background ?? 'studio';
    const blink = Boolean(options.blink);
    const key = `${role}:${scale}:${background}:${blink ? 1 : 0}`;
    const cached = portraits.get(key);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = 24 * scale;
    canvas.height = 24 * scale;
    const context = canvas.getContext('2d');
    if (!context) return '';
    context.imageSmoothingEnabled = false;
    drawPortrait(context, role, { scale, background, blink });
    const url = canvas.toDataURL();
    portraits.set(key, url);
    return url;
}

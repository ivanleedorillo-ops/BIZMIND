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
] as const;
export type Pose = (typeof poses)[number];
export const characters = 'hq-characters';
const directions: Facing[] = ['left', 'right', 'back-left', 'back-right'];
const width = 30;
const height = 42;

const wardrobe = {
    A01: {
        cut: 'bob',
        fabric: '#345568',
        light: '#507d89',
        trim: '#8ac6ce',
        tall: 0,
        build: 0,
    },
    A02: {
        cut: 'fade',
        fabric: '#4b6557',
        light: '#708775',
        trim: '#d9ab6e',
        tall: 1,
        build: 1,
    },
    A03: {
        cut: 'ponytail',
        fabric: '#695078',
        light: '#94729b',
        trim: '#e7be85',
        tall: 0,
        build: 0,
    },
    A04: {
        cut: 'natural',
        fabric: '#804f49',
        light: '#ad7464',
        trim: '#dfb27c',
        tall: 1,
        build: 0,
    },
    A05: {
        cut: 'part',
        fabric: '#394655',
        light: '#536275',
        trim: '#ead08b',
        tall: 2,
        build: 1,
    },
} as const;

function characterMotion(role: RoleCode, pose: Pose) {
    const bend =
        pose === 'sit-prep'
            ? 1
            : pose === 'sit-bend'
              ? 2
              : pose === 'sit-lower'
                ? 4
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
    const stride = [3, 2, 0, -3, -2, 0][walk] ?? 0;
    const bob = walk === 0 || walk === 3 || pose === 'idle-breath' ? 1 : 0;
    const torso = 19 - wardrobe[role].tall + bob + (seated ? 5 : bend);
    const head =
        torso - 12 + (gesture === 'nod' ? 2 : gesture === 'surprise' ? -2 : 0);
    const tilt = gesture === 'tilt' || pose === 'aim' ? -2 : bend;
    const high = [
        'wave',
        'stretch',
        'reach',
        'present',
        'high-five',
        'surprise',
    ].includes(gesture);
    const extended = ['offer', 'receive', 'point', 'shake', 'strike'].includes(
        gesture,
    );
    const mid =
        carrying ||
        [
            'think',
            'sip',
            'eat',
            'talk',
            'write',
            'type',
            'mouse',
            'game',
            'cook',
            'cup',
            'read',
            'carry',
            'water',
            'speech-open',
            'speech-accent',
            'laugh',
            'grip',
            'pour',
            'serve',
            'chew',
            'page',
            'aim',
            'arcade-left',
            'arcade-right',
            'adjust',
            'watch',
        ].includes(gesture);
    const handX = extended
        ? gesture === 'receive'
            ? 24
            : 27
        : high || gesture === 'arcade-right'
          ? 24
          : mid
            ? 23
            : 20;
    const handY = high
        ? torso - 4
        : gesture === 'point' || gesture === 'speech-accent'
          ? torso + 1
          : extended
            ? torso + 4
            : ['sip', 'eat', 'think', 'adjust'].includes(gesture)
              ? torso - 3
              : mid
                ? torso + 5
                : torso + 9 - stride;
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
        handX,
        handY,
    };
}

function drawCharacter(
    ctx: CanvasRenderingContext2D,
    role: RoleCode,
    direction: Facing,
    pose: Pose,
) {
    const station = stations.find((entry) => entry.role === role);
    if (!station) return;
    const { cut, fabric, light, trim, build } = wardrobe[role];
    const rear = direction.startsWith('back');
    const outline = '#1b2932';
    const shirt = '#e5dbc4';
    const skin = station.skin;
    const hair = station.hair;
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
        handX,
        handY,
    } = characterMotion(role, pose);

    ctx.save();
    if (direction.endsWith('left')) {
        ctx.translate(width, 0);
        ctx.scale(-1, 1);
    }
    const px = (x: number, y: number, w: number, h: number, color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(x, y, w, h);
    };

    if (cut === 'ponytail') {
        px(6, head + 3, 5, 10, outline);
        px(6, head + 5, 4, 7 + bob, hair);
        px(7, head + 5, 3, 2, trim);
    }
    if (cut === 'bob') px(8, head + 4, 5, 11, hair);

    const shoe = (x: number, bottom: number) => {
        px(x, bottom - 2, 7, 3, outline);
        px(x + 1, bottom - 2, 4, 1, '#526267');
    };
    const leftFoot = 8 - stride;
    const rightFoot = 15 + stride;
    px(
        leftFoot,
        seated ? 34 : 30 + bend,
        seated ? 8 : 6,
        seated ? 5 : 9 - bend,
        outline,
    );
    px(
        leftFoot + 1,
        seated ? 34 : 31,
        seated ? 6 : 4,
        seated ? 4 : 7,
        '#4b5964',
    );
    px(rightFoot, seated ? 33 : 30, 6, walk === 2 ? 7 : 9, outline);
    px(rightFoot + 1, seated ? 34 : 31, 4, walk === 2 ? 4 : 7, '#596772');
    shoe(leftFoot, walk === 0 || walk === 1 ? 39 : 41);
    shoe(rightFoot + (seated ? 1 : 0), walk === 3 || walk === 4 ? 39 : 41);

    px(9 - build, torso, 12 + build * 2, 13 - (seated ? 3 : 0), outline);
    px(10 - build, torso + 1, 10 + build * 2, 10 - (seated ? 3 : 0), fabric);
    px(10 - build, torso + 1, 9 + build * 2, 2, light);
    px(11, torso + 9 - (seated ? 3 : 0), 7, 1, light);
    if (rear) {
        px(12, torso + 1, 2, 9 - (seated ? 3 : 0), light);
        if (role === 'A03') px(13, torso + 1, 5, 2, trim);
        if (role === 'A05') px(11, torso + 6, 9, 1, '#2c3945');
    } else {
        px(14, torso + 1, 5, 5, shirt);
        px(14, torso + 2, 2, 4, light);
        px(18, torso + 1, 1, 5, light);
        if (role === 'A02' || role === 'A05') {
            px(16, torso + 2, 2, role === 'A05' ? 7 : 5, trim);
            px(18, torso + 5, 1, 1, shirt);
        } else {
            if (role === 'A04') {
                px(12, torso + 1, 2, 6, trim);
                px(17, torso + 6, 2, 3, trim);
            }
            px(16, torso + 4, 2, 1, trim);
            px(11, torso + 7, 3, 1, trim);
        }
    }

    if (rear && (pose === 'type' || pose === 'type-tap' || pose === 'mouse')) {
        // Near forearm rises from the elbow to the desk. The far sleeve
        // disappears behind the torso as she faces the monitor.
        const tap = pose === 'type-tap' ? 1 : 0;
        px(20, torso + 1, 4, 6, outline);
        px(21, torso + 1, 3, 5, fabric);
        px(23, torso + 1, 3, 4, light);
        px(24, torso - 3, 3, 5, light);
        px(25, torso - 5 - tap, 3, 3, shirt);
        px(26, torso - 7 - tap, 3, 3, skin);
        if (pose === 'mouse') {
            px(8, torso - 2, 3, 6, fabric);
            px(9, torso - 6, 3, 5, light);
            px(10, torso - 9, 3, 4, skin);
        }
    } else {
        const farHand = torso + 9 + (walk >= 0 ? stride : 0);
        px(6 - build, torso + 2, 4, 7, outline);
        px(7 - build, torso + 2, 2, Math.max(3, farHand - torso - 2), light);
        px(7 - build, farHand, 2, 2, skin);
        px(19 + build, torso + 2, 4, 6, outline);
        px(20 + build, torso + 2, 2, 5, light);
        px(
            Math.min(21, handX),
            Math.min(torso + 5, handY),
            3,
            Math.abs(handY - torso - 5) + 2,
            fabric,
        );
        if (handX > 22) {
            px(22, handY + 1, handX - 21, 2, outline);
            px(22, handY, handX - 21, 1, light);
        }
        px(handX, handY, 3, 3, skin);
        if (role === 'A02' || role === 'A05') px(handX, handY, 2, 1, trim);
    }
    if (gesture === 'fold') {
        px(8, torso + 5, 13, 3, outline);
        px(9, torso + 5, 10, 2, light);
        px(15, torso + 6, 3, 2, skin);
    }
    if (gesture === 'shrug' || gesture === 'surprise') {
        px(5, torso + 3, 5, 3, light);
        px(4, torso + 2, 3, 3, skin);
        if (gesture === 'shrug') {
            px(21, torso + 3, 5, 3, light);
            px(25, torso + 2, 3, 3, skin);
        }
    }
    if (pose === 'stretch') {
        px(5, torso - 4, 3, 9, light);
        px(5, torso - 6, 3, 2, skin);
    }

    ctx.save();
    ctx.translate(tilt, 0);
    const crown =
        cut === 'natural'
            ? head - 3
            : cut === 'part' || cut === 'ponytail'
              ? head - 2
              : head - 1;
    px(9, head, 12, 11, outline);
    px(11, crown, 8, 3, hair);
    px(10, head, 10, 9, rear ? hair : skin);
    px(10, head, 6, cut === 'fade' ? 4 : 6, hair);
    px(15, head, 5, cut === 'part' ? 4 : 2, hair);
    px(12, crown + 1, 5, 1, '#727071');
    if (cut === 'natural') {
        px(8, head + 1, 3, 6, hair);
        px(9, crown + 2, 4, 3, hair);
        px(17, crown + 1, 4, 4, hair);
    }
    if (cut === 'bob') px(9, head + 3, 4, 8, hair);
    if (cut === 'fade') {
        px(10, head + 3, 3, 3, '#433b38');
        px(11, head + 3, 2, 1, '#71615a');
    }
    if (cut === 'part') {
        px(15, crown + 1, 3, 1, '#9f9b91');
        px(18, crown + 2, 1, 2, '#8e8b83');
    }
    if (rear) {
        px(11, head + 2, 6, 1, '#6a6565');
        px(17, head + 8, 3, 2, skin);
    } else {
        px(19, head + 5, 3, 3, skin);
        if (cut === 'natural' || cut === 'bob') {
            px(14, head + 4, 8, 1, outline);
            px(16, head + 5, 1, 2, outline);
            px(21, head + 5, 1, 2, outline);
        }
        if (pose !== 'blink')
            px(
                gesture === 'tilt' || pose === 'look' ? 19 : 18,
                head + 4,
                gesture === 'surprise' ? 2 : 1,
                gesture === 'laugh' ? 1 : 2,
                outline,
            );
        const open = [
            'speech-open',
            'speech-accent',
            'laugh',
            'surprise',
            'yawn',
            'chew',
            'eat',
            'sip',
        ].includes(gesture);
        px(
            18,
            head + 8,
            open ? 3 : 2,
            gesture === 'surprise' ? 3 : open ? 2 : 1,
            '#7a4846',
        );
        if (gesture === 'laugh') px(18, head + 8, 3, 1, '#f0d8b5');
        if (cut === 'ponytail' || cut === 'natural')
            px(13, head + 8, 2, 2, trim);
    }
    ctx.restore();

    ctx.restore();
}

export const characterFrame = (role: RoleCode, direction: Facing, pose: Pose) =>
    `${role}-${direction}-${pose}`;

export function propGrip(role: RoleCode, direction: Facing, pose: Pose) {
    const side = direction.endsWith('left') ? -1 : 1;
    const { handX, handY } = characterMotion(role, pose);
    return { x: side * (handX + 1 - width / 2), y: handY + 1 - height, side };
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

const portraits = new Map<RoleCode, string>();

export function characterPortrait(role: RoleCode) {
    const cached = portraits.get(role);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = 23;
    canvas.height = 24;
    const context = canvas.getContext('2d');
    if (!context) return '';
    context.translate(-4, 1);
    drawCharacter(context, role, 'right', 'idle');
    const url = canvas.toDataURL();
    portraits.set(role, url);
    return url;
}

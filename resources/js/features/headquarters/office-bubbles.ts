import type Phaser from 'phaser';
import type { RoleCode, Selection } from './activity';
import { placeBubbles } from './bubble-layout';
import type { BubbleBox, Rect } from './bubble-layout';
import type { BubbleCue, DialogueSettings } from './office-dialogue';
import { personalities } from './office-personalities';
import './office-bubbles.css';

export type DialogueAnchor = {
    role: RoleCode;
    x: number;
    head: number;
    feet: number;
    bubble: BubbleCue | null;
};
type Balloon = {
    node: HTMLDivElement;
    badge: HTMLSpanElement;
    measure: HTMLSpanElement;
    line: HTMLSpanElement;
    key: string;
    current: string;
    width: number;
    height: number;
    x: number;
    y: number;
};

const labels = {
    thought: 'Thought',
    achievement: 'Completed task',
    review: 'Workflow review',
    technical: 'Workflow status',
};

export class OfficeBubbles {
    private readonly layer = document.createElement('div');
    private readonly bubbles = new Map<RoleCode, Balloon>();
    private textSize = 0;
    private view = { width: 0, height: 0, x: 0, y: 0, scale: 1 };

    constructor(
        private readonly host: HTMLElement,
        private readonly canvas: HTMLCanvasElement,
    ) {
        this.layer.className = 'hq-dialogue-layer';
        this.layer.setAttribute('aria-hidden', 'true');
        host.appendChild(this.layer);
        this.resize();
    }

    resize() {
        const { host, canvas } = this;
        this.view = {
            width: host.clientWidth,
            height: host.clientHeight,
            x: canvas.offsetLeft,
            y: canvas.offsetTop,
            scale: canvas.clientWidth / canvas.width,
        };
        for (const balloon of this.bubbles.values()) balloon.width = 0;
    }

    private setup(role: RoleCode) {
        const node = document.createElement('div');
        node.className = 'hq-dialogue-balloon';
        node.dataset.speaker = role;
        const body = document.createElement('div');
        body.className = 'hq-dialogue-body';
        const badge = document.createElement('span');
        badge.className = 'hq-dialogue-speaker';
        const copy = document.createElement('div');
        copy.className = 'hq-dialogue-copy';
        const measure = document.createElement('span');
        measure.className = 'hq-dialogue-measure';
        const line = document.createElement('span');
        line.className = 'hq-dialogue-line';
        const tail = document.createElement('i');
        tail.className = 'hq-dialogue-tail';
        copy.append(measure, line);
        body.append(badge, copy);
        node.append(body, tail);
        this.layer.append(node);
        const state = {
            node,
            badge,
            measure,
            line,
            key: '',
            current: '',
            width: 0,
            height: 0,
            x: -400,
            y: -400,
        };
        this.bubbles.set(role, state);
        return state;
    }

    render(
        anchors: DialogueAnchor[],
        camera: Phaser.Cameras.Scene2D.Camera,
        settings: DialogueSettings,
        selected: Selection,
        reduced: boolean,
    ) {
        const { width, height, x: left, y: top, scale } = this.view;
        if (!width || !height || !scale) return;
        if (this.textSize !== settings.textSize) {
            this.textSize = settings.textSize;
            this.layer.style.setProperty(
                '--hq-dialogue-size',
                `${settings.textSize}px`,
            );
            for (const bubble of this.bubbles.values()) bubble.width = 0;
        }
        this.layer.dataset.motion =
            settings.animations && !reduced ? 'on' : 'off';
        const { zoom, scrollX, scrollY } = camera;
        const toX = (x: number) =>
            left +
            scale * (camera.centerX + (x - scrollX - camera.centerX) * zoom);
        const toY = (y: number) =>
            top +
            scale * (camera.centerY + (y - scrollY - camera.centerY) * zoom);
        const boxes: BubbleBox[] = [];
        const characters: Rect[] = [];
        for (const actor of anchors) {
            const x = toX(actor.x);
            const y = toY(actor.head);
            const feet = toY(actor.feet);
            const radius = Math.max(7, 13 * scale * zoom);
            if (x < 0 || x > width || feet < 0 || y > height) continue;
            characters.push({
                x: x - radius,
                y,
                width: radius * 2,
                height: Math.max(5, feet - y),
            });
            const cue = actor.bubble;
            if (
                !cue ||
                (cue.kind === 'thought' || cue.kind === 'confused'
                    ? !settings.thoughts
                    : !settings.speech)
            )
                continue;
            const entry =
                this.bubbles.get(actor.role) ?? this.setup(actor.role);
            const animated = settings.animations && !reduced;
            const preparing = animated && cue.elapsed < cue.prepare;
            if (entry.node.dataset.preparing !== String(preparing)) {
                entry.node.dataset.preparing = String(preparing);
                entry.width = 0;
            }
            if (entry.key !== cue.key) {
                entry.key = cue.key;
                entry.width = 0;
                entry.node.dataset.kind = cue.kind;
                entry.node.dataset.origin = cue.actual
                    ? 'workflow'
                    : 'simulation';
                const label =
                    labels[cue.kind as keyof typeof labels] ??
                    (cue.actual ? 'Workflow' : 'Office life');
                entry.badge.textContent = `${personalities[actor.role].name} · ${label}`;
                entry.measure.textContent = cue.text;
            }
            if (!entry.width) {
                entry.width = entry.node.offsetWidth;
                entry.height = entry.node.offsetHeight;
            }
            const letterCount =
                Math.floor((cue.elapsed - cue.prepare) / 22) + 1;
            const text = preparing
                ? '·'.repeat(1 + (Math.floor(cue.elapsed / 75) % 3))
                : animated && settings.typewriter
                  ? Array.from(cue.text).slice(0, letterCount).join('')
                  : cue.text;
            if (entry.current !== text) {
                entry.current = text;
                entry.line.textContent = text;
            }
            entry.node.style.setProperty(
                '--hq-dialogue-emphasis',
                cue.elapsed > cue.duration - 150 && animated ? '0.7' : '1',
            );
            boxes.push({
                id: actor.role,
                head: { x, y: Math.max(0, y) },
                feet,
                width: entry.width,
                height: entry.height,
                priority:
                    (cue.actual ? 20 : 0) +
                    (cue.kind === 'achievement' ? 4 : 0) +
                    (selected === actor.role ? 5 : 0) +
                    (cue.kind === 'thought' ? 0 : 2) +
                    Math.min(1, cue.elapsed / cue.duration),
            });
        }
        const laidOut = placeBubbles(boxes, { width, height }, characters);
        for (const position of laidOut) {
            const entry = this.bubbles.get(position.id as RoleCode);
            if (!entry) continue;
            if (entry.x !== position.x || entry.y !== position.y) {
                entry.x = position.x;
                entry.y = position.y;
                entry.node.style.transform = `translate(${position.x}px, ${position.y}px)`;
            }
            entry.node.style.setProperty(
                '--hq-dialogue-tail',
                `${position.tail}px`,
            );
            entry.node.dataset.below = String(position.below);
            entry.node.dataset.visible = 'true';
        }
        for (const [role, entry] of this.bubbles) {
            if (!laidOut.some(({ id }) => id === role)) {
                entry.node.dataset.visible = 'false';
            }
        }
    }

    hideRole(role: RoleCode) {
        const entry = this.bubbles.get(role);
        if (entry) {
            entry.node.dataset.visible = 'false';
        }
    }

    destroy() {
        this.layer.remove();
        this.bubbles.clear();
    }
}

export type Rect = { x: number; y: number; width: number; height: number };
type Anchor = { x: number; y: number };
export type BubbleBox = {
    id: string;
    head: Anchor;
    width: number;
    height: number;
    priority: number;
    feet?: number;
};
export type BubblePosition = Rect & {
    id: string;
    tail: number;
    below: boolean;
};

function overlaps(a: Rect, b: Rect, gap = 0) {
    return (
        a.x < b.x + b.width + gap &&
        a.x + a.width + gap > b.x &&
        a.y < b.y + b.height + gap &&
        a.y + a.height + gap > b.y
    );
}

export function placeBubbles(
    boxes: BubbleBox[],
    viewport: Pick<Rect, 'width' | 'height'>,
    characters: Rect[],
) {
    const placed: BubblePosition[] = [];
    const gap = 5;
    const maximum = viewport.width < 460 ? 2 : 3;
    for (const box of [...boxes].sort((a, b) => b.priority - a.priority)) {
        if (placed.length >= maximum) break;
        const { head, width, height } = box;
        if (
            width + gap * 2 > viewport.width ||
            head.x < 0 ||
            head.x > viewport.width ||
            head.y < 0 ||
            head.y > viewport.height
        )
            continue;
        const baseX = Math.min(
            viewport.width - gap - width,
            Math.max(gap, Math.round(head.x - width / 2)),
        );
        const candidates: BubblePosition[] = [];
        const shifts = [0, -22, 22, -44, 44];
        for (const [below, shift] of [false, true].flatMap((side) =>
            shifts.map((offset) => [side, offset] as const),
        )) {
            const x = Math.min(
                viewport.width - gap - width,
                Math.max(gap, baseX + shift),
            );
            const tail = Math.round(
                Math.min(width - 10, Math.max(10, head.x - x)),
            );
            candidates.push({
                id: box.id,
                x,
                y: Math.round(
                    below
                        ? (box.feet ?? head.y + 33) + 12
                        : head.y - height - 12,
                ),
                width,
                height,
                tail,
                below,
            });
        }
        const free = candidates.find(
            (point) =>
                point.y >= gap &&
                point.y + point.height <= viewport.height - gap &&
                !placed.some((other) => overlaps(other, point, 7)) &&
                !characters.some((actor) => overlaps(actor, point, 3)),
        );
        if (free) placed.push(free);
    }
    return placed;
}

import { useEffect, useRef, useState } from 'react';
import type { RoleCode } from '@/features/headquarters/activity';
import {
    characterHeight,
    characterWidth,
    drawCharacter,
    drawPortrait,
    wardrobe,
} from '@/features/headquarters/office-characters';
import type { Facing, Pose } from '@/features/headquarters/office-characters';
import { useAppearance } from '@/hooks/use-appearance';
import { cn } from '@/lib/utils';

export type WorkforceAgentMeta = {
    role: RoleCode;
    name: string;
    department: string;
    title: string;
    accent: string;
    blazer: string;
    detail: string;
};

export const WORKFORCE_AGENTS: readonly WorkforceAgentMeta[] = [
    {
        role: 'A01',
        name: 'Mira',
        department: 'Data Intelligence',
        title: 'Data Engineer',
        accent: '#5b82a8',
        blazer: wardrobe.A01.blazer,
        detail: 'Validates CSV imports, decimal ledgers, coverage ranges, and prepares grounded forecast baselines.',
    },
    {
        role: 'A02',
        name: 'Jon',
        department: 'Sales Intelligence',
        title: 'Sales and Financial Analyst',
        accent: '#598268',
        blazer: wardrobe.A02.blazer,
        detail: 'Analyzes revenue trends, product performance, margins, and recurring weekly sales patterns.',
    },
    {
        role: 'A03',
        name: 'Lina',
        department: 'Marketing Intelligence',
        title: 'Marketing and Growth Analyst',
        accent: '#8a6b8c',
        blazer: wardrobe.A03.blazer,
        detail: 'Identifies catalog-backed growth opportunities and flags unsupported marketing assumptions.',
    },
    {
        role: 'A04',
        name: 'Amara',
        department: 'Strategic Intelligence',
        title: 'Chief Analyst',
        accent: '#b07b57',
        blazer: wardrobe.A04.blazer,
        detail: 'Chairs Conference Room reviews to reconcile findings, verify evidence, and request targeted revisions.',
    },
    {
        role: 'A05',
        name: 'Dev',
        department: 'Executive Office',
        title: 'Executive Business Strategist',
        accent: '#c29b50',
        blazer: wardrobe.A05.blazer,
        detail: 'Synthesizes approved analyses into prioritized strategic plans with owners, timelines, and decision rules.',
    },
];

type GroupMember = {
    role: RoleCode;
    xCenter: number;
    footY: number;
    direction: Facing;
    basePose: Pose;
    idleAlt: Pose;
};

const GROUP_MEMBERS: readonly GroupMember[] = [
    {
        role: 'A01',
        xCenter: 48,
        footY: 152,
        direction: 'right',
        basePose: 'idle',
        idleAlt: 'idle-breath',
    },
    {
        role: 'A02',
        xCenter: 104,
        footY: 151,
        direction: 'right',
        basePose: 'idle',
        idleAlt: 'nod',
    },
    {
        role: 'A05',
        xCenter: 160,
        footY: 156,
        direction: 'right',
        basePose: 'idle',
        idleAlt: 'idle-breath',
    },
    {
        role: 'A03',
        xCenter: 216,
        footY: 151,
        direction: 'left',
        basePose: 'idle',
        idleAlt: 'idle-breath',
    },
    {
        role: 'A04',
        xCenter: 272,
        footY: 152,
        direction: 'left',
        basePose: 'idle',
        idleAlt: 'nod',
    },
];

function useReducedMotion(): boolean {
    const [reduced, setReduced] = useState(() =>
        typeof window !== 'undefined'
            ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
            : false,
    );

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        const onChange = () => setReduced(mq.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);

    return reduced;
}

function drawOfficeBackdrop(
    ctx: CanvasRenderingContext2D,
    dark: boolean,
    w: number,
) {
    const px = (
        x: number,
        y: number,
        rw: number,
        rh: number,
        color: string,
    ) => {
        ctx.fillStyle = color;
        ctx.fillRect(
            Math.round(x),
            Math.round(y),
            Math.round(rw),
            Math.round(rh),
        );
    };

    const wall = dark ? '#343731' : '#ebe4d6';
    const wallTop = dark ? '#2d302b' : '#e2d9c8';
    const crown = dark ? '#4a4d44' : '#cfc3ae';
    const wainscot = dark ? '#423a31' : '#cbb292';
    const wainscotPanel = dark ? '#39322a' : '#c0a380';
    const woodTrim = dark ? '#5a4c3e' : '#a88764';
    const woodDark = dark ? '#2c251f' : '#856548';
    const floorA = dark ? '#4b4034' : '#cfa97e';
    const floorB = dark ? '#443a2f' : '#c69f73';
    const floorSeam = dark ? '#372f26' : '#b28a60';
    const skyTop = dark ? '#263038' : '#d5e4e6';
    const skyMid = dark ? '#2e3a42' : '#e3ede9';
    const skyGlow = dark ? '#3b4549' : '#f5f0e2';
    const treeSilhouette = dark ? '#24312d' : '#9fb8a4';
    const treeHighlight = dark ? '#2e3e38' : '#b4cab7';
    const windowFrame = dark ? '#56493c' : '#8f7255';
    const windowSill = dark ? '#6c5c4b' : '#b5936e';

    // Upper plaster wall & subtle ceiling crown molding
    px(0, 0, w, 122, wall);
    px(0, 0, w, 6, wallTop);
    px(0, 6, w, 2, crown);

    // Three tall sunlit architectural office windows across the back wall
    const windows = [46, 126, 206];
    for (const wx of windows) {
        // Outer oak window casing
        px(wx - 2, 16, 68, 66, windowFrame);
        px(wx, 18, 64, 62, skyTop);
        px(wx, 40, 64, 24, skyMid);
        px(wx, 64, 64, 16, skyGlow);

        // Soft distant treetops outside window
        px(wx + 2, 62, 16, 18, treeSilhouette);
        px(wx + 6, 57, 10, 8, treeHighlight);
        px(wx + 22, 66, 20, 14, treeSilhouette);
        px(wx + 44, 60, 18, 20, treeSilhouette);
        px(wx + 48, 56, 10, 6, treeHighlight);

        // Subtle warm stars/distant city glow in nighttime mode, or soft diagonal glass shine in daytime
        if (dark) {
            px(wx + 12, 26, 1, 1, '#e8dfc5');
            px(wx + 48, 30, 1, 1, '#e8dfc5');
            px(wx + 28, 22, 1, 1, '#d9cfba');
            px(wx + 50, 72, 2, 2, '#d8b274');
            px(wx + 18, 74, 2, 1, '#cfa468');
        } else {
            px(wx + 6, 20, 4, 42, '#f9f6ee');
            px(wx + 12, 20, 2, 34, '#f5f1e6');
            px(wx + 38, 20, 3, 46, '#f9f6ee');
        }

        // Window mullions (2x2 clean pane division)
        px(wx + 31, 18, 2, 62, windowFrame);
        px(wx, 48, 64, 2, windowFrame);
        // Sill
        px(wx - 4, 82, 72, 3, windowSill);
        px(wx - 4, 85, 72, 2, woodDark);
    }

    // Subtle warm oak wainscoting & baseboard along lower wall
    px(0, 92, w, 30, wainscot);
    px(0, 91, w, 2, woodTrim);
    px(0, 93, w, 1, woodDark);
    for (let x = 8; x < w - 8; x += 28) {
        px(x, 97, 22, 19, wainscotPanel);
        px(x, 97, 22, 1, woodDark);
        px(x, 115, 22, 1, woodTrim);
    }
    px(0, 119, w, 4, woodTrim);
    px(0, 123, w, 2, woodDark);

    // Warm oak hardwood plank flooring (y = 125..180)
    for (let row = 0; row < 11; row++) {
        const y = 125 + row * 5;
        px(0, y, w, 4, row % 2 === 0 ? floorA : floorB);
        px(0, y + 4, w, 1, floorSeam);
        const offset = (row % 3) * 23;
        for (let sx = offset; sx < w; sx += 44) {
            px(sx, y, 1, 4, floorSeam);
        }
    }

    // Soft daylight floor reflections (or warm lamp pools in nighttime mode)
    ctx.save();
    ctx.globalAlpha = dark ? 0.1 : 0.18;
    for (const wx of windows) {
        px(wx + 4, 126, 56, 16, dark ? '#e4be82' : '#fff9ea');
        px(wx + 12, 142, 48, 14, dark ? '#d9b072' : '#fff9ea');
    }
    ctx.restore();

    // Left oak bookshelf with tidy office binders & plants
    px(4, 52, 34, 72, woodDark);
    px(6, 54, 30, 68, woodTrim);
    for (const sy of [60, 76, 92, 108]) {
        px(8, sy, 26, 12, dark ? '#2a241f' : '#73573f');
        px(8, sy + 11, 26, 2, woodTrim);
    }
    // Books & folders on shelves
    const books: [number, number, number, number, string][] = [
        [9, 63, 4, 8, '#54705b'],
        [14, 62, 3, 9, '#a57c56'],
        [18, 64, 4, 7, '#607a8e'],
        [24, 63, 5, 8, '#96655a'],
        [10, 79, 5, 8, '#7a637c'],
        [16, 78, 4, 9, '#5e816b'],
        [22, 80, 7, 7, '#d3c2a1'],
        [9, 95, 4, 8, '#4e687c'],
        [15, 96, 6, 7, '#b58e62'],
        [23, 94, 4, 9, '#5d7a64'],
        [10, 111, 10, 8, '#c9b899'],
        [22, 112, 8, 7, '#647d6a'],
    ];
    for (const [bx, by, bw, bh, bc] of books) px(bx, by, bw, bh, bc);

    // Right wooden credenza + cozy office desk lamp + framed board
    px(280, 96, 36, 28, woodDark);
    px(282, 98, 32, 24, woodTrim);
    px(284, 102, 13, 16, wainscotPanel);
    px(299, 102, 13, 16, wainscotPanel);
    px(289, 109, 3, 1, dark ? '#d2b27c' : '#73573f');
    px(304, 109, 3, 1, dark ? '#d2b27c' : '#73573f');

    // Warm desk lamp on right credenza
    px(292, 92, 8, 4, '#6e5742');
    px(295, 85, 2, 7, '#997a58');
    px(289, 77, 14, 8, dark ? '#e8c486' : '#f2e8d2');
    px(290, 76, 12, 2, dark ? '#c49d62' : '#d6c8ad');
    if (dark) {
        ctx.save();
        ctx.globalAlpha = 0.16;
        px(280, 70, 32, 26, '#f2ca82');
        ctx.restore();
    }

    // Framed office chart plaque on right wall
    px(282, 26, 32, 28, woodTrim);
    px(284, 28, 28, 24, dark ? '#2d312c' : '#fbf7ee');
    // Subtle minimalist bar chart inside frame
    px(287, 45, 22, 1, dark ? '#5b6156' : '#c8c0b1');
    px(289, 41, 3, 4, '#7d9b85');
    px(294, 38, 3, 7, '#5c8168');
    px(299, 35, 3, 10, '#c29c64');
    px(304, 32, 3, 13, '#54705b');

    // Potted botanical office plants flanking left & right
    const drawPottedPlant = (cx: number, baseY: number) => {
        // Ceramic sage/terracotta planter
        px(cx - 6, baseY - 12, 12, 12, dark ? '#7e594a' : '#b87f67');
        px(cx - 7, baseY - 14, 14, 3, dark ? '#966c5a' : '#cc9178');
        px(cx - 5, baseY - 11, 3, 9, dark ? '#966c5a' : '#d7a189');
        // Botanical foliage layers
        px(cx - 2, baseY - 22, 4, 8, '#3f6349');
        px(cx - 9, baseY - 24, 7, 7, '#4d7557');
        px(cx + 2, baseY - 25, 7, 7, '#4d7557');
        px(cx - 6, baseY - 31, 12, 8, '#5e8a67');
        px(cx - 3, baseY - 35, 6, 5, '#76a37d');
        px(cx - 7, baseY - 29, 3, 3, '#76a37d');
        px(cx + 5, baseY - 23, 3, 3, '#76a37d');
    };
    drawPottedPlant(24, 134);
    drawPottedPlant(298, 134);

    // Subtle woven office rug anchoring the five employees together
    px(16, 141, 288, 30, dark ? '#353d36' : '#d8cdb8');
    px(20, 143, 280, 26, dark ? '#3e473f' : '#e4dbc9');
    px(24, 146, 272, 20, dark ? '#455147' : '#d0dacd');
    // Woven rug border trim
    px(24, 146, 272, 1, dark ? '#677867' : '#8fa692');
    px(24, 165, 272, 1, dark ? '#677867' : '#8fa692');

    // Warm wall sconce accents in nighttime mode
    if (dark) {
        for (const sx of [118, 198]) {
            px(sx, 36, 4, 8, '#6f5c47');
            px(sx - 1, 32, 6, 5, '#e6c385');
            ctx.save();
            ctx.globalAlpha = 0.14;
            px(sx - 6, 27, 16, 16, '#f0ca86');
            ctx.restore();
        }
    }
}

export function PixelWorkforceGroup({
    animated = true,
    className,
    selectedRole,
    onSelectRole,
    showNameplates = false,
}: {
    animated?: boolean;
    className?: string;
    selectedRole?: RoleCode | null;
    onSelectRole?: (role: RoleCode) => void;
    showNameplates?: boolean;
}) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const { resolvedAppearance } = useAppearance();
    const dark = resolvedAppearance === 'dark';
    const reducedMotion = useReducedMotion();
    const [tick, setTick] = useState(0);

    useEffect(() => {
        if (!animated || reducedMotion) return;
        const timer = window.setInterval(() => {
            setTick((prev) => (prev + 1) % 24);
        }, 650);
        return () => window.clearInterval(timer);
    }, [animated, reducedMotion]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const logicalW = 320;
        const logicalH = 180;
        const backingScale = 2;
        if (
            canvas.width !== logicalW * backingScale ||
            canvas.height !== logicalH * backingScale
        ) {
            canvas.width = logicalW * backingScale;
            canvas.height = logicalH * backingScale;
        }

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.scale(backingScale, backingScale);

        drawOfficeBackdrop(ctx, dark, logicalW);

        // Draw back row first (Mira, Jon, Lina, Amara), then Dev centered slightly forward
        const drawOrder = [
            GROUP_MEMBERS[0],
            GROUP_MEMBERS[1],
            GROUP_MEMBERS[3],
            GROUP_MEMBERS[4],
            GROUP_MEMBERS[2],
        ];

        const spriteScale = 2;
        for (const member of drawOrder) {
            const idx = GROUP_MEMBERS.indexOf(member);
            // Staggered subtle blink / gentle breathing when animated
            let pose: Pose = member.basePose;
            if (animated && !reducedMotion) {
                const phase = (tick + idx * 5) % 24;
                if (phase === 3) pose = 'blink';
                else if (phase === 11 || phase === 12) pose = member.idleAlt;
            }

            // Ground contact shadow aligned cleanly beneath shoes
            ctx.fillStyle = dark
                ? 'rgba(18, 20, 18, 0.48)'
                : 'rgba(66, 54, 42, 0.24)';
            ctx.fillRect(member.xCenter - 16, member.footY - 2, 32, 5);
            ctx.fillRect(member.xCenter - 12, member.footY - 3, 24, 7);

            // Subtle selection underline beneath selected agent
            if (selectedRole === member.role) {
                ctx.fillStyle = dark ? '#a6bd99' : '#44644e';
                ctx.fillRect(member.xCenter - 18, member.footY + 4, 36, 2);
            }

            // Render actual in-game 36x52 BIZMIND sprite at exact 2x integer pixel scale
            const drawX = Math.round(
                member.xCenter - (characterWidth * spriteScale) / 2,
            );
            const drawY = Math.round(member.footY - 51 * spriteScale);
            ctx.save();
            ctx.translate(drawX, drawY);
            ctx.scale(spriteScale, spriteScale);
            drawCharacter(ctx, member.role, member.direction, pose);
            ctx.restore();
        }

        ctx.restore();
    }, [dark, tick, animated, reducedMotion, selectedRole]);

    return (
        <div
            className={cn(
                'overflow-hidden rounded-lg border bg-card',
                className,
            )}
            data-pixel-workforce-group="true"
        >
            <div className="relative aspect-[16/9] w-full bg-muted">
                <canvas
                    ref={canvasRef}
                    width={640}
                    height={360}
                    role="img"
                    aria-label="BIZMIND pixel-art AI workforce group portrait featuring Mira, Jon, Dev, Lina, and Amara inside their modern office"
                    className="block h-full w-full [image-rendering:pixelated]"
                />
            </div>
            {showNameplates && (
                <div className="grid grid-cols-5 divide-x border-t bg-card/95 text-center">
                    {GROUP_MEMBERS.map((member) => {
                        const meta = WORKFORCE_AGENTS.find(
                            (a) => a.role === member.role,
                        )!;
                        const active = selectedRole === member.role;
                        const Tag = onSelectRole ? 'button' : 'div';
                        return (
                            <Tag
                                key={member.role}
                                type={onSelectRole ? 'button' : undefined}
                                onClick={
                                    onSelectRole
                                        ? () => onSelectRole(member.role)
                                        : undefined
                                }
                                className={cn(
                                    'px-1.5 py-2 transition-colors',
                                    onSelectRole &&
                                        'cursor-pointer hover:bg-accent/60',
                                    active && 'bg-accent',
                                )}
                            >
                                <span className="flex items-center justify-center gap-1 text-xs font-semibold text-foreground">
                                    <span
                                        aria-hidden="true"
                                        className="size-1.5 shrink-0 rounded-full"
                                        style={{
                                            backgroundColor: meta.accent,
                                        }}
                                    />
                                    {meta.name}
                                </span>
                                <span className="mt-0.5 hidden truncate text-[10px] text-muted-foreground sm:block">
                                    {meta.department}
                                </span>
                            </Tag>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export function PixelAgentPortrait({
    role,
    variant = 'portrait',
    scale = 6,
    animated = false,
    direction = 'right',
    pose = 'idle',
    className,
    alt,
}: {
    role: RoleCode;
    variant?: 'portrait' | 'full-body';
    scale?: number;
    animated?: boolean;
    direction?: Facing;
    pose?: Pose;
    className?: string;
    alt?: string;
}) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const { resolvedAppearance } = useAppearance();
    const dark = resolvedAppearance === 'dark';
    const reducedMotion = useReducedMotion();
    const [blink, setBlink] = useState(false);

    useEffect(() => {
        if (!animated || reducedMotion) {
            setBlink(false);
            return;
        }
        const offsetMs = (Number(role.slice(1)) % 5) * 900;
        let blinkTimer: number | undefined;
        let interval: number | undefined;
        const start = window.setTimeout(() => {
            const trigger = () => {
                setBlink(true);
                blinkTimer = window.setTimeout(() => setBlink(false), 180);
            };
            interval = window.setInterval(trigger, 4600);
        }, offsetMs);
        return () => {
            window.clearTimeout(start);
            if (interval) window.clearInterval(interval);
            if (blinkTimer) window.clearTimeout(blinkTimer);
        };
    }, [animated, reducedMotion, role]);

    const meta = WORKFORCE_AGENTS.find((a) => a.role === role);
    const integerScale = Math.max(1, Math.round(scale));
    const canvasW =
        variant === 'full-body'
            ? (characterWidth + 12) * integerScale
            : 24 * integerScale;
    const canvasH =
        variant === 'full-body'
            ? (characterHeight + 8) * integerScale
            : 24 * integerScale;

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (variant === 'portrait') {
            drawPortrait(ctx, role, {
                scale: integerScale,
                background: dark ? 'night' : 'daylight',
                blink,
            });
            return;
        }

        // Full-body crisp pixel preview on subtle office vignette
        const s = integerScale;
        const w = characterWidth + 12;
        const h = characterHeight + 8;
        ctx.save();
        ctx.scale(s, s);
        ctx.fillStyle = dark ? '#343731' : '#eae3d4';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = dark ? '#453b31' : '#cbb292';
        ctx.fillRect(0, h - 14, w, 14);
        ctx.fillStyle = dark ? '#332b24' : '#b28a60';
        ctx.fillRect(0, h - 14, w, 1);
        ctx.fillStyle = dark
            ? 'rgba(18, 20, 18, 0.45)'
            : 'rgba(66, 54, 42, 0.22)';
        ctx.fillRect(14, h - 7, 20, 3);
        ctx.translate(6, 3);
        drawCharacter(ctx, role, direction, blink ? 'blink' : pose);
        ctx.restore();
    }, [role, variant, integerScale, dark, blink, direction, pose]);

    return (
        <canvas
            ref={canvasRef}
            width={canvasW}
            height={canvasH}
            role="img"
            aria-label={
                alt ??
                (meta
                    ? `${meta.name} — ${meta.department}`
                    : `BIZMIND agent ${role}`)
            }
            data-pixel-agent-portrait={role}
            className={cn('block [image-rendering:pixelated]', className)}
        />
    );
}

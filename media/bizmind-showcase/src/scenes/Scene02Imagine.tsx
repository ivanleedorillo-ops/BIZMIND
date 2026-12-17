import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import {
    EASE_EDITORIAL,
    EASE_IMPACT,
    progressBetween,
    useLayout,
} from '../components/motion';
import { PixelAgentAvatar } from '../components/PixelAgent';
import {
    EditorialRule,
    MaskedReveal,
    MicroBadge,
    MottoWord,
} from '../components/Typography';

const { palette, typography, copy } = SHOWCASE_CONFIG;

const IDEA_BLOCKS = [
    {
        id: 'csv',
        label: 'sale_date, sku, revenue',
        x0: -320,
        y0: -180,
        rot0: -14,
        x1: 0,
        y1: 0,
        w: 250,
        accent: '#45654E',
    },
    {
        id: 'metric',
        label: 'NET REVENUE · PHP',
        x0: 360,
        y0: -210,
        rot0: 11,
        x1: 270,
        y1: 0,
        w: 230,
        accent: '#5B82A8',
    },
    {
        id: 'chart',
        label: 'TREND & MARGIN',
        x0: -290,
        y0: 210,
        rot0: 16,
        x1: 0,
        y1: 112,
        w: 250,
        accent: '#B07B57',
    },
    {
        id: 'agent',
        label: 'PIXEL WORKFORCE',
        x0: 340,
        y0: 200,
        rot0: -12,
        x1: 270,
        y1: 112,
        w: 230,
        accent: '#42B585',
    },
    {
        id: 'plan',
        label: 'STRATEGIC PLAN',
        x0: 40,
        y0: 300,
        rot0: 8,
        x1: 0,
        y1: 224,
        w: 500,
        accent: '#15382C',
    },
];

const PIXEL_SEEDS = [
    { sx: -160, sy: -140, tx: 16, ty: 16, col: '#42B585' },
    { sx: 220, sy: -110, tx: 36, ty: 16, col: '#77D9AE' },
    { sx: -210, sy: 130, tx: 16, ty: 36, col: '#5B82A8' },
    { sx: 190, sy: 160, tx: 36, ty: 36, col: '#C9A775' },
    { sx: 40, sy: -200, tx: 56, ty: 16, col: '#1D4A3B' },
    { sx: -60, sy: 190, tx: 56, ty: 36, col: '#8A6B8C' },
];

/**
 * SCENE 02 — IMAGINE (4–10s)
 * Light warm office paper canvas -> bold dominant "IMAGINE." ->
 * scattered CSV cells, wireframe blocks & pixel seeds coalesce into structured BIZMIND components.
 */
export const Scene02Imagine: React.FC = () => {
    const frame = useCurrentFrame();
    const { isVertical, safe } = useLayout();

    const assembleP = progressBetween(frame, 42, 110, EASE_EDITORIAL);
    const frameSnap = progressBetween(frame, 130, 36, EASE_IMPACT);
    const subtleDrift = interpolate(frame, [0, 360], [0, -14]);

    return (
        <AbsoluteFill
            style={{
                backgroundColor: palette.paper,
                overflow: 'hidden',
            }}
        >
            {/* Refined drafting blueprint paper grid */}
            <div
                style={{
                    position: 'absolute',
                    inset: -24,
                    backgroundImage:
                        'linear-gradient(to right, rgba(30,42,35,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,42,35,0.06) 1px, transparent 1px)',
                    backgroundSize: '48px 48px',
                    transform: `translate3d(0, ${subtleDrift}px, 0)`,
                }}
            />

            <AbsoluteFill
                style={{
                    padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                    display: 'flex',
                    flexDirection: isVertical ? 'column' : 'row',
                    justifyContent: isVertical
                        ? 'space-between'
                        : 'space-between',
                    alignItems: isVertical ? 'stretch' : 'center',
                    gap: isVertical ? 48 : 72,
                }}
            >
                {/* Left / Top Editorial Typography Column */}
                <div
                    style={{
                        flex: isVertical ? '0 0 auto' : '1 1 48%',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 22,
                    }}
                >
                    <MicroBadge
                        label="01 / MOTTO"
                        tone="light"
                        startFrame={6}
                    />

                    <MottoWord
                        word="IMAGINE."
                        color={palette.inkDark}
                        accentColor={palette.emerald}
                        size={isVertical ? 132 : 158}
                        startFrame={10}
                    />

                    <EditorialRule
                        width={isVertical ? 240 : 340}
                        color={palette.sage}
                        startFrame={36}
                        durationFrames={28}
                        height={3}
                    />

                    <MaskedReveal startFrame={95} durationFrames={30}>
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: isVertical ? 34 : 36,
                                fontWeight: 600,
                                color: palette.inkMuted,
                                letterSpacing: '-0.015em',
                                lineHeight: 1.25,
                                maxWidth: 620,
                            }}
                        >
                            {copy.imagineSub}
                        </div>
                    </MaskedReveal>
                </div>

                {/* Right / Bottom Converging Blueprint Canvas */}
                <div
                    style={{
                        flex: isVertical ? '1 1 auto' : '1 1 52%',
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                    }}
                >
                    <div
                        style={{
                            position: 'relative',
                            width: isVertical ? 760 : 620,
                            height: isVertical ? 640 : 500,
                            borderRadius: 22,
                            backgroundColor: `rgba(255, 253, 248, ${interpolate(frameSnap, [0, 1], [0.45, 0.96])})`,
                            border: `2px ${frameSnap > 0.6 ? 'solid' : 'dashed'} ${frameSnap > 0.6 ? palette.paperBorder : 'rgba(69,101,78,0.35)'}`,
                            boxShadow: `0 28px 70px rgba(24, 34, 27, ${0.12 * frameSnap})`,
                            padding: 46,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                        }}
                    >
                        {/* Blueprint header bar with pixel seed convergence */}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                position: 'relative',
                                height: 56,
                            }}
                        >
                            <div
                                style={{
                                    position: 'relative',
                                    width: 90,
                                    height: 56,
                                }}
                            >
                                {PIXEL_SEEDS.map((seed, i) => {
                                    const x = interpolate(
                                        assembleP,
                                        [0, 1],
                                        [seed.sx, seed.tx],
                                    );
                                    const y = interpolate(
                                        assembleP,
                                        [0, 1],
                                        [seed.sy, seed.ty],
                                    );
                                    return (
                                        <div
                                            key={i}
                                            style={{
                                                position: 'absolute',
                                                left: x,
                                                top: y,
                                                width: 16,
                                                height: 16,
                                                borderRadius: 3,
                                                backgroundColor: seed.col,
                                            }}
                                        />
                                    );
                                })}
                            </div>
                            <div
                                style={{
                                    fontFamily: typography.mono,
                                    fontSize: 13,
                                    fontWeight: 600,
                                    color: palette.sage,
                                    letterSpacing: '0.12em',
                                    opacity: frameSnap,
                                }}
                            >
                                CONCEPT → ARCHITECTURE
                            </div>
                        </div>

                        {/* Converging Modular UI Blocks */}
                        <div
                            style={{
                                position: 'relative',
                                height: 320,
                                width: 500,
                                alignSelf: 'center',
                            }}
                        >
                            {IDEA_BLOCKS.map((blk, i) => {
                                const p = progressBetween(
                                    frame,
                                    36 + i * 10,
                                    86,
                                    EASE_EDITORIAL,
                                );
                                const x = interpolate(
                                    p,
                                    [0, 1],
                                    [blk.x0, blk.x1],
                                );
                                const y = interpolate(
                                    p,
                                    [0, 1],
                                    [blk.y0, blk.y1],
                                );
                                const rot = interpolate(
                                    p,
                                    [0, 1],
                                    [blk.rot0, 0],
                                );
                                const opacity = interpolate(
                                    p,
                                    [0, 0.25, 1],
                                    [0, 1, 1],
                                );

                                return (
                                    <div
                                        key={blk.id}
                                        style={{
                                            position: 'absolute',
                                            left: x,
                                            top: y,
                                            width: blk.w,
                                            height: 92,
                                            borderRadius: 12,
                                            backgroundColor:
                                                blk.id === 'plan'
                                                    ? palette.forestDeep
                                                    : palette.paperCard,
                                            border: `1.5px solid ${blk.id === 'plan' ? palette.forest : palette.paperBorder}`,
                                            boxShadow:
                                                '0 10px 26px rgba(24,34,27,0.08)',
                                            padding: '14px 18px',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            justifyContent: 'space-between',
                                            transform: `rotate(${rot}deg)`,
                                            opacity,
                                        }}
                                    >
                                        <div
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                            }}
                                        >
                                            <span
                                                style={{
                                                    fontFamily: typography.mono,
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                    letterSpacing: '0.08em',
                                                    color:
                                                        blk.id === 'plan'
                                                            ? palette.mintBright
                                                            : blk.accent,
                                                }}
                                            >
                                                {blk.label}
                                            </span>
                                            <span
                                                style={{
                                                    width: 10,
                                                    height: 10,
                                                    borderRadius: 2,
                                                    backgroundColor:
                                                        blk.id === 'plan'
                                                            ? palette.emerald
                                                            : blk.accent,
                                                }}
                                            />
                                        </div>

                                        {blk.id === 'agent' ? (
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    gap: 6,
                                                    alignItems: 'center',
                                                }}
                                            >
                                                {(
                                                    [
                                                        'A01',
                                                        'A02',
                                                        'A03',
                                                        'A04',
                                                        'A05',
                                                    ] as const
                                                ).map((r) => (
                                                    <div
                                                        key={r}
                                                        style={{
                                                            borderRadius: 4,
                                                            overflow: 'hidden',
                                                            border: '1px solid #DCD6CA',
                                                        }}
                                                    >
                                                        <PixelAgentAvatar
                                                            role={r}
                                                            size={32}
                                                            theme="daylight"
                                                        />
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    gap: 8,
                                                    alignItems: 'center',
                                                }}
                                            >
                                                <div
                                                    style={{
                                                        height: 8,
                                                        flex: 1,
                                                        borderRadius: 99,
                                                        backgroundColor:
                                                            blk.id === 'plan'
                                                                ? 'rgba(166,238,202,0.28)'
                                                                : '#EAE5DA',
                                                        overflow: 'hidden',
                                                    }}
                                                >
                                                    <div
                                                        style={{
                                                            width: `${interpolate(frameSnap, [0, 1], [25, 86])}%`,
                                                            height: '100%',
                                                            backgroundColor:
                                                                blk.id ===
                                                                'plan'
                                                                    ? palette.emerald
                                                                    : blk.accent,
                                                        }}
                                                    />
                                                </div>
                                                <div
                                                    style={{
                                                        width: 44,
                                                        height: 8,
                                                        borderRadius: 99,
                                                        backgroundColor:
                                                            blk.id === 'plan'
                                                                ? 'rgba(255,255,255,0.22)'
                                                                : '#DDD7CA',
                                                    }}
                                                />
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>

                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontFamily: typography.mono,
                                fontSize: 12,
                                color: palette.inkMuted,
                                opacity: frameSnap,
                            }}
                        >
                            <span>MODULAR ARCHITECTURE</span>
                            <span>PIXEL WORKFORCE · DETERMINISTIC ENGINE</span>
                        </div>
                    </div>
                </div>
            </AbsoluteFill>
        </AbsoluteFill>
    );
};

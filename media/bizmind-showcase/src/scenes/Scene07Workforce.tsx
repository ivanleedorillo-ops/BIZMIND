import React from 'react';
import {
    AbsoluteFill,
    Img,
    interpolate,
    staticFile,
    useCurrentFrame,
} from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import {
    EASE_EDITORIAL,
    EASE_IMPACT,
    progressBetween,
    useLayout,
} from '../components/motion';
import { PixelAgentSprite, SHOWCASE_AGENTS } from '../components/PixelAgent';
import {
    EditorialRule,
    MaskedReveal,
    MicroBadge,
} from '../components/Typography';

const { palette, typography, copy } = SHOWCASE_CONFIG;

const ROLE_WORKFLOW_TASKS = [
    {
        role: 'A01' as const,
        stageLabel: '01 · DATA PREP',
        outputLabel: 'Validated Ledger & Coverage',
        poses: ['type', 'type-tap', 'read'] as const,
        activeFrom: 25,
    },
    {
        role: 'A02' as const,
        stageLabel: '02 · FINANCIALS',
        outputLabel: 'Revenue, Profit & Drivers',
        poses: ['write', 'type', 'nod'] as const,
        activeFrom: 95,
    },
    {
        role: 'A03' as const,
        stageLabel: '02 · GROWTH',
        outputLabel: 'Product & Campaign Signals',
        poses: ['present', 'point', 'speech-open'] as const,
        activeFrom: 115,
    },
    {
        role: 'A04' as const,
        stageLabel: '03 · REVIEW',
        outputLabel: 'Evidence Audit & Disposition',
        poses: ['sit-talk', 'sit-offer', 'sit-nod'] as const,
        activeFrom: 185,
    },
    {
        role: 'A05' as const,
        stageLabel: '04 · SYNTHESIS',
        outputLabel: 'Prioritized Strategic Plan',
        poses: ['sit-receive', 'present', 'nod'] as const,
        activeFrom: 245,
    },
];

/**
 * SCENE 07 — A COLLABORATIVE AI WORKFORCE (39–47s)
 * Returns to BIZMIND Headquarters -> animates the real 5-specialist workflow handoff
 * (Mira -> Jon & Lina -> Amara -> Dev) converging into a unified evidence-backed report.
 */
export const Scene07Workforce: React.FC = () => {
    const frame = useCurrentFrame();
    const { isVertical, safe } = useLayout();

    // Packet handoff flow progress (0..1 from frame 50 to 290)
    const handoffP = progressBetween(frame, 48, 240, EASE_EDITORIAL);
    const reportAssembleP = progressBetween(frame, 265, 55, EASE_IMPACT);

    const line1P = progressBetween(frame, 315, 22, EASE_IMPACT);
    const line2P = progressBetween(frame, 355, 22, EASE_IMPACT);
    const line3P = progressBetween(frame, 395, 24, EASE_IMPACT);

    return (
        <AbsoluteFill
            style={{
                backgroundColor: palette.charcoalDeep,
                overflow: 'hidden',
            }}
        >
            {/* Subtle authentic Headquarters backdrop grounding the workforce */}
            <Img
                src={staticFile('assets/captures/hq-office-canvas.png')}
                style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    imageRendering: 'pixelated',
                    opacity: 0.14,
                    transform: `scale(${interpolate(frame, [0, 480], [1.06, 1.14])})`,
                }}
            />

            <AbsoluteFill
                style={{
                    padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: isVertical ? 26 : 26,
                }}
            >
                {/* Header */}
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 14,
                    }}
                >
                    <MicroBadge
                        label="COLLABORATIVE AI WORKFORCE"
                        tone="emerald"
                        startFrame={4}
                    />
                    <div
                        style={{
                            fontFamily: typography.mono,
                            fontSize: 13,
                            color: palette.creamMuted,
                            letterSpacing: '0.1em',
                        }}
                    >
                        STRUCTURED MULTI-STAGE PIPELINE · SINGLE EVIDENCE LEDGER
                    </div>
                </div>

                {/* 5 Authentic Animated Specialists Connected by Data Flow */}
                <div
                    style={{
                        position: 'relative',
                        flex: isVertical ? 1.15 : 1,
                    }}
                >
                    {/* Connecting energy spine */}
                    {!isVertical && (
                        <div
                            style={{
                                position: 'absolute',
                                left: '8%',
                                right: '8%',
                                top: '44%',
                                height: 3,
                                backgroundColor: 'rgba(166,187,152,0.18)',
                                zIndex: 1,
                            }}
                        >
                            <div
                                style={{
                                    height: '100%',
                                    width: `${handoffP * 100}%`,
                                    backgroundColor: palette.emerald,
                                }}
                            />
                        </div>
                    )}

                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: isVertical
                                ? '1fr'
                                : 'repeat(5, 1fr)',
                            gap: isVertical ? 12 : 18,
                            height: '100%',
                            position: 'relative',
                            zIndex: 2,
                        }}
                    >
                        {ROLE_WORKFLOW_TASKS.map((item, idx) => {
                            const agent = SHOWCASE_AGENTS[idx];
                            const enterP = progressBetween(
                                frame,
                                10 + idx * 10,
                                26,
                                EASE_EDITORIAL,
                            );
                            const activeP = progressBetween(
                                frame,
                                item.activeFrom,
                                28,
                                EASE_EDITORIAL,
                            );
                            const completed = frame >= item.activeFrom + 42;

                            return (
                                <div
                                    key={agent.role}
                                    style={{
                                        backgroundColor:
                                            activeP > 0.4
                                                ? palette.charcoalElevated
                                                : 'rgba(27, 32, 29, 0.85)',
                                        borderRadius: 18,
                                        border: `2px solid ${
                                            completed
                                                ? palette.emerald
                                                : activeP > 0.2
                                                  ? agent.accent
                                                  : 'rgba(166,187,152,0.18)'
                                        }`,
                                        padding: isVertical
                                            ? '14px 20px'
                                            : '22px 18px',
                                        display: 'flex',
                                        flexDirection: isVertical
                                            ? 'row'
                                            : 'column',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: isVertical ? 18 : 14,
                                        opacity: enterP,
                                        transform: `translate3d(0, ${(1 - enterP) * 28}px, 0) scale(${1 + (activeP - (completed ? 0.6 : 0)) * 0.025})`,
                                        boxShadow:
                                            activeP > 0.5
                                                ? `0 18px 40px rgba(0,0,0,0.42)`
                                                : 'none',
                                    }}
                                >
                                    <div
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            width: isVertical ? 'auto' : '100%',
                                        }}
                                    >
                                        {!isVertical && (
                                            <span
                                                style={{
                                                    fontFamily: typography.mono,
                                                    fontSize: 12,
                                                    fontWeight: 700,
                                                    color: completed
                                                        ? palette.mintBright
                                                        : agent.accent,
                                                    letterSpacing: '0.08em',
                                                }}
                                            >
                                                {item.stageLabel}
                                            </span>
                                        )}
                                        {!isVertical && (
                                            <span
                                                style={{
                                                    fontFamily: typography.mono,
                                                    fontSize: 11,
                                                    fontWeight: 700,
                                                    padding: '3px 8px',
                                                    borderRadius: 99,
                                                    backgroundColor: completed
                                                        ? 'rgba(66,181,133,0.2)'
                                                        : 'rgba(255,255,255,0.06)',
                                                    color: completed
                                                        ? palette.mintBright
                                                        : palette.creamMuted,
                                                }}
                                            >
                                                {completed
                                                    ? 'VERIFIED'
                                                    : activeP > 0.2
                                                      ? 'ACTIVE'
                                                      : 'QUEUED'}
                                            </span>
                                        )}
                                    </div>

                                    <PixelAgentSprite
                                        role={agent.role}
                                        facing={idx < 3 ? 'right' : 'left'}
                                        poses={item.poses}
                                        framesPerPose={14}
                                        scale={isVertical ? 3 : 4}
                                    />

                                    <div
                                        style={{
                                            textAlign: isVertical
                                                ? 'left'
                                                : 'center',
                                            flex: isVertical ? 1 : '0 0 auto',
                                        }}
                                    >
                                        <div
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: isVertical
                                                    ? 'space-between'
                                                    : 'center',
                                                gap: 8,
                                            }}
                                        >
                                            <span
                                                style={{
                                                    fontFamily:
                                                        typography.display,
                                                    fontSize: isVertical
                                                        ? 24
                                                        : 26,
                                                    fontWeight: 700,
                                                    color: palette.cream,
                                                }}
                                            >
                                                {agent.name}
                                            </span>
                                            {isVertical && (
                                                <span
                                                    style={{
                                                        fontFamily:
                                                            typography.mono,
                                                        fontSize: 11,
                                                        fontWeight: 700,
                                                        color: completed
                                                            ? palette.mintBright
                                                            : agent.accent,
                                                    }}
                                                >
                                                    {completed
                                                        ? '● VERIFIED'
                                                        : item.stageLabel}
                                                </span>
                                            )}
                                        </div>
                                        <div
                                            style={{
                                                fontFamily: typography.mono,
                                                fontSize: 12,
                                                color: palette.mint,
                                                marginTop: 2,
                                            }}
                                        >
                                            {agent.title}
                                        </div>
                                        <div
                                            style={{
                                                fontFamily: typography.display,
                                                fontSize: isVertical ? 16 : 15,
                                                color: palette.creamMuted,
                                                marginTop: 8,
                                                opacity: activeP,
                                            }}
                                        >
                                            {item.outputLabel}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Converged Report Assembly Strip + 3-Part Manifesto */}
                <div
                    style={{
                        display: 'flex',
                        flexDirection: isVertical ? 'column' : 'row',
                        alignItems: isVertical ? 'stretch' : 'center',
                        justifyContent: 'space-between',
                        gap: 24,
                        backgroundColor: 'rgba(29, 74, 59, 0.34)',
                        border: '1.5px solid rgba(119, 217, 174, 0.32)',
                        borderRadius: 18,
                        padding: isVertical ? '24px 26px' : '22px 32px',
                        opacity: Math.max(0.2, reportAssembleP),
                        transform: `translate3d(0, ${(1 - reportAssembleP) * 20}px, 0)`,
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: isVertical ? 10 : 20,
                                alignItems: 'baseline',
                            }}
                        >
                            <MaskedReveal startFrame={315} durationFrames={20}>
                                <span
                                    style={{
                                        fontFamily: typography.display,
                                        fontSize: isVertical ? 34 : 38,
                                        fontWeight: 700,
                                        color: palette.cream,
                                        opacity: line1P,
                                    }}
                                >
                                    {copy.workforceLines[0]}
                                </span>
                            </MaskedReveal>
                            <MaskedReveal startFrame={355} durationFrames={20}>
                                <span
                                    style={{
                                        fontFamily: typography.display,
                                        fontSize: isVertical ? 34 : 38,
                                        fontWeight: 700,
                                        color: palette.mint,
                                        opacity: line2P,
                                    }}
                                >
                                    {copy.workforceLines[1]}
                                </span>
                            </MaskedReveal>
                        </div>
                        <EditorialRule
                            width={isVertical ? 240 : 420}
                            color={palette.emerald}
                            startFrame={385}
                            durationFrames={24}
                            height={2}
                        />
                        <MaskedReveal startFrame={395} durationFrames={24}>
                            <div
                                style={{
                                    fontFamily: typography.display,
                                    fontSize: isVertical ? 36 : 42,
                                    fontWeight: 700,
                                    color: palette.mintBright,
                                    opacity: line3P,
                                }}
                            >
                                {copy.workforceLines[2]}
                            </div>
                        </MaskedReveal>
                    </div>

                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                            backgroundColor: palette.paperCard,
                            borderRadius: 12,
                            padding: '14px 20px',
                            minWidth: isVertical ? 'auto' : 300,
                        }}
                    >
                        <div
                            style={{
                                fontFamily: typography.mono,
                                fontSize: 11,
                                fontWeight: 700,
                                color: palette.forest,
                                letterSpacing: '0.1em',
                            }}
                        >
                            MERGED REPORT OUTPUT
                        </div>
                        {[
                            'Deterministic Financials',
                            'Evidence-Verified Review',
                            '30-60-90 Action Roadmap',
                        ].map((row, rIdx) => {
                            const checkP = progressBetween(
                                frame,
                                280 + rIdx * 16,
                                18,
                            );
                            return (
                                <div
                                    key={row}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 10,
                                        opacity: checkP,
                                    }}
                                >
                                    <span
                                        style={{
                                            color: palette.emerald,
                                            fontWeight: 800,
                                            fontSize: 15,
                                        }}
                                    >
                                        ✓
                                    </span>
                                    <span
                                        style={{
                                            fontFamily: typography.display,
                                            fontSize: 15,
                                            fontWeight: 600,
                                            color: palette.inkDark,
                                        }}
                                    >
                                        {row}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </AbsoluteFill>
        </AbsoluteFill>
    );
};

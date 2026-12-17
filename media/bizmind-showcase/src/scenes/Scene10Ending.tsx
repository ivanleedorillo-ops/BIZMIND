import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import { BrandMark } from '../components/BrandMark';
import {
    EASE_EDITORIAL,
    EASE_IMPACT,
    progressBetween,
    useLayout,
} from '../components/motion';
import { EditorialRule, MaskedReveal } from '../components/Typography';

const { palette, typography, copy } = SHOWCASE_CONFIG;

/**
 * SCENE 10 — THE SIGNATURE ENDING (67–75s)
 * Distinct individual kinetic reveals for IMAGINE. -> PLAN. -> BUILD.
 * Followed by the unified lockup: BIZMIND mark + IMAGINE. PLAN. BUILD.
 * + "BUILDING THE FUTURE OF BUSINESS INTELLIGENCE." + "Currently in development."
 * Held cleanly for >2.5 seconds on the final frame.
 */
export const Scene10Ending: React.FC = () => {
    const frame = useCurrentFrame();
    const { isVertical, safe, fps } = useLayout();

    // 8.0s = 480 frames @ 60fps
    // 0.00–1.25s (0..75):   IMAGINE. solo reveal (vertical rise)
    // 1.25–2.45s (75..147): PLAN. solo reveal (horizontal precision lock + rule)
    // 2.45–3.65s (147..219): BUILD. solo reveal (architectural scale lock)
    // 3.65–8.00s (219..480): Final Brand + Combined Motto Lockup (held cleanly from ~320..480 = 2.67s!)
    const t1End = Math.round(1.25 * fps);
    const t2End = Math.round(2.45 * fps);
    const t3End = Math.round(3.65 * fps);

    const soloSize = isVertical ? 128 : 178;

    // Beat 1: IMAGINE.
    const b1In = progressBetween(frame, 8, 22, EASE_IMPACT);
    const b1Out = progressBetween(frame, t1End - 10, 10, EASE_EDITORIAL);
    const showB1 = frame < t1End;

    // Beat 2: PLAN.
    const b2In = progressBetween(frame, t1End + 4, 22, EASE_IMPACT);
    const b2Out = progressBetween(frame, t2End - 10, 10, EASE_EDITORIAL);
    const showB2 = frame >= t1End && frame < t2End;

    // Beat 3: BUILD.
    const b3In = progressBetween(frame, t2End + 4, 22, EASE_IMPACT);
    const b3Out = progressBetween(frame, t3End - 10, 10, EASE_EDITORIAL);
    const showB3 = frame >= t2End && frame < t3End;

    // Beat 4: Final Unified Lockup
    const showFinal = frame >= t3End;
    const finalIn = progressBetween(frame, t3End + 4, 34, EASE_IMPACT);
    const mottoLockP = progressBetween(frame, t3End + 28, 30, EASE_EDITORIAL);
    const subP = progressBetween(frame, t3End + 54, 28, EASE_EDITORIAL);
    const statusP = progressBetween(frame, t3End + 74, 24, EASE_EDITORIAL);

    return (
        <AbsoluteFill
            style={{
                background: `radial-gradient(circle at 50% 44%, #1E2C25 0%, ${palette.charcoalDeep} 72%)`,
                overflow: 'hidden',
            }}
        >
            {/* Subtle framing corner ticks */}
            <div
                style={{
                    position: 'absolute',
                    inset: isVertical ? 44 : 40,
                    border: '1px solid rgba(166,187,152,0.12)',
                    borderRadius: 20,
                    pointerEvents: 'none',
                }}
            />

            {/* BEAT 1 — IMAGINE. (Masked Rise + Expanding Letter Spacing) */}
            {showB1 && (
                <AbsoluteFill
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <div style={{ overflow: 'hidden' }}>
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: soloSize,
                                fontWeight: 700,
                                color: palette.cream,
                                letterSpacing: `${interpolate(b1In, [0, 1], [0.18, -0.03])}em`,
                                transform: `translate3d(0, ${(1 - b1In) * 100}%, 0)`,
                                opacity:
                                    (1 - b1Out) *
                                    interpolate(b1In, [0, 0.25, 1], [0, 1, 1]),
                            }}
                        >
                            IMAGINE
                            <span style={{ color: palette.emerald }}>.</span>
                        </div>
                    </div>
                </AbsoluteFill>
            )}

            {/* BEAT 2 — PLAN. (Precision Horizontal Slide + Architectural Ruler) */}
            {showB2 && (
                <AbsoluteFill
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 18,
                    }}
                >
                    <div
                        style={{
                            fontFamily: typography.display,
                            fontSize: soloSize,
                            fontWeight: 700,
                            color: palette.sageSoft,
                            letterSpacing: '-0.03em',
                            transform: `translate3d(${(1 - b2In) * -90}px, 0, 0)`,
                            opacity: b2In * (1 - b2Out),
                        }}
                    >
                        PLAN<span style={{ color: palette.emerald }}>.</span>
                    </div>
                    <div
                        style={{
                            width: isVertical ? 320 : 520,
                            height: 3,
                            backgroundColor: palette.emerald,
                            transform: `scaleX(${b2In * (1 - b2Out)})`,
                        }}
                    />
                </AbsoluteFill>
            )}

            {/* BEAT 3 — BUILD. (Confident Architectural Scale-In Lock) */}
            {showB3 && (
                <AbsoluteFill
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                    }}
                >
                    <div
                        style={{
                            fontFamily: typography.display,
                            fontSize: soloSize,
                            fontWeight: 700,
                            color: palette.mintBright,
                            letterSpacing: '-0.035em',
                            transform: `scale(${interpolate(b3In, [0, 1], [1.22, 1])})`,
                            opacity: b3In * (1 - b3Out),
                        }}
                    >
                        BUILD<span style={{ color: palette.cream }}>.</span>
                    </div>
                </AbsoluteFill>
            )}

            {/* BEAT 4 — FINAL BRAND LOCKUP (Held Cleanly >2.5 Seconds) */}
            {showFinal && (
                <AbsoluteFill
                    style={{
                        padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                        gap: isVertical ? 34 : 30,
                        opacity: finalIn,
                    }}
                >
                    <BrandMark
                        size={isVertical ? 88 : 98}
                        startFrame={t3End + 6}
                        showWordmark
                        variant="dark"
                    />

                    <EditorialRule
                        width={isVertical ? 260 : 420}
                        color="rgba(119, 217, 174, 0.45)"
                        startFrame={t3End + 24}
                        durationFrames={26}
                        height={2}
                    />

                    <MaskedReveal startFrame={t3End + 28} durationFrames={28}>
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: isVertical ? 66 : 86,
                                fontWeight: 700,
                                letterSpacing: '0.04em',
                                color: palette.cream,
                                lineHeight: 1.08,
                                opacity: mottoLockP,
                            }}
                        >
                            IMAGINE
                            <span style={{ color: palette.emerald }}>
                                .
                            </span>{' '}
                            PLAN
                            <span style={{ color: palette.emerald }}>
                                .
                            </span>{' '}
                            BUILD
                            <span style={{ color: palette.emerald }}>.</span>
                        </div>
                    </MaskedReveal>

                    <div
                        style={{
                            fontFamily: typography.mono,
                            fontSize: isVertical ? 21 : 22,
                            fontWeight: 600,
                            letterSpacing: '0.16em',
                            color: palette.mint,
                            maxWidth: isVertical ? 820 : 960,
                            lineHeight: 1.4,
                            opacity: subP,
                            transform: `translate3d(0, ${(1 - subP) * 14}px, 0)`,
                        }}
                    >
                        {copy.endingSub}
                    </div>

                    <div
                        style={{
                            marginTop: 8,
                            padding: '8px 20px',
                            borderRadius: 999,
                            border: '1px solid rgba(184, 192, 185, 0.24)',
                            backgroundColor: 'rgba(255, 255, 255, 0.04)',
                            fontFamily: typography.mono,
                            fontSize: isVertical ? 16 : 15,
                            fontWeight: 500,
                            letterSpacing: '0.12em',
                            color: palette.creamMuted,
                            opacity: statusP,
                        }}
                    >
                        {copy.endingStatus}
                    </div>
                </AbsoluteFill>
            )}
        </AbsoluteFill>
    );
};

import React from 'react';
import {
    AbsoluteFill,
    Img,
    interpolate,
    staticFile,
    useCurrentFrame,
} from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import { MonthlyRevenueChart } from '../components/DataViz';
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

/**
 * SCENE 01 — THE HOOK (0–4s)
 * Immediate dark minimal canvas -> kinetic headline within first second ->
 * rapid rhythmic 4-beat visual burst (Data / Charts / 5 Pixel Agents / HQ Office / Workflow).
 */
export const Scene01Hook: React.FC = () => {
    const frame = useCurrentFrame();
    const { isVertical, safe, fps } = useLayout();

    // Beat timing relative to 4.0s default (scales naturally if fps changes)
    const burstStart = Math.round(1.55 * fps); // ~frame 93
    const beatLen = Math.round(0.56 * fps); // ~34 frames per visual flash

    const inBurst = frame >= burstStart;
    const burstIndex = inBurst
        ? Math.min(3, Math.floor((frame - burstStart) / beatLen))
        : -1;
    const beatLocalFrame = inBurst ? (frame - burstStart) % beatLen : 0;

    // Headline compresses smoothly out when burst begins
    const headlineExit = progressBetween(
        frame,
        burstStart - 10,
        14,
        EASE_IMPACT,
    );
    const headlineScale = interpolate(headlineExit, [0, 1], [1, 0.88]);
    const headlineOpacity = interpolate(headlineExit, [0, 1], [1, 0]);

    // Subtle impact flash on each rapid beat cut
    const flashOpacity =
        inBurst && beatLocalFrame < 5
            ? interpolate(beatLocalFrame, [0, 5], [0.16, 0])
            : 0;

    const beatScale = interpolate(
        progressBetween(beatLocalFrame, 0, beatLen, EASE_EDITORIAL),
        [0, 1],
        [1.06, 1.0],
    );

    const headlineSize = isVertical ? 82 : 104;

    return (
        <AbsoluteFill
            style={{
                backgroundColor: palette.charcoalDeep,
                overflow: 'hidden',
            }}
        >
            {/* Subtle architectural grid lines */}
            <div
                style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage:
                        'linear-gradient(to right, rgba(166,187,152,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(166,187,152,0.05) 1px, transparent 1px)',
                    backgroundSize: isVertical ? '72px 72px' : '96px 96px',
                    opacity: inBurst ? 0.35 : 0.7,
                }}
            />

            {/* PHASE A (0–1.55s): Immediate Kinetic Headline */}
            <AbsoluteFill
                style={{
                    padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    alignItems: isVertical ? 'flex-start' : 'center',
                    textAlign: isVertical ? 'left' : 'center',
                    transform: `scale(${headlineScale})`,
                    opacity: headlineOpacity,
                    pointerEvents: 'none',
                }}
            >
                <MicroBadge
                    label="BIZMIND · PROJECT PREVIEW"
                    tone="emerald"
                    startFrame={2}
                    style={{
                        marginBottom: 28,
                        alignSelf: isVertical ? 'flex-start' : 'center',
                    }}
                />

                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: isVertical ? 14 : 10,
                        alignItems: isVertical ? 'flex-start' : 'center',
                    }}
                >
                    <MaskedReveal startFrame={6} durationFrames={22}>
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: headlineSize,
                                fontWeight: 700,
                                letterSpacing: '-0.035em',
                                lineHeight: 0.98,
                                color: palette.cream,
                            }}
                        >
                            {copy.hookHeadline[0]}
                        </div>
                    </MaskedReveal>
                    <MaskedReveal startFrame={18} durationFrames={24}>
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: headlineSize,
                                fontWeight: 700,
                                letterSpacing: '-0.035em',
                                lineHeight: 0.98,
                                color: palette.mintBright,
                            }}
                        >
                            {copy.hookHeadline[1]}
                        </div>
                    </MaskedReveal>
                </div>

                <EditorialRule
                    width={isVertical ? 260 : 420}
                    color={palette.emerald}
                    startFrame={36}
                    durationFrames={26}
                    height={3}
                    style={{ marginTop: 34 }}
                />
            </AbsoluteFill>

            {/* PHASE B (1.55–4.0s): Rapid 4-Beat Visual Hook Montage */}
            {inBurst && (
                <AbsoluteFill
                    style={{
                        padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                        transform: `scale(${beatScale})`,
                    }}
                >
                    {/* Beat 0: Live Business Sales Data & Animated Chart */}
                    {burstIndex === 0 && (
                        <div
                            style={{
                                width: '100%',
                                maxWidth: isVertical ? 920 : 1260,
                                backgroundColor: palette.paperCard,
                                borderRadius: 20,
                                padding: isVertical ? 36 : 46,
                                border: `1px solid ${palette.paperBorder}`,
                                boxShadow: '0 32px 90px rgba(0,0,0,0.5)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 24,
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    gap: 12,
                                }}
                            >
                                <div>
                                    <div
                                        style={{
                                            fontFamily: typography.mono,
                                            fontSize: 14,
                                            color: palette.sage,
                                            fontWeight: 600,
                                            letterSpacing: '0.12em',
                                        }}
                                    >
                                        DETERMINISTIC SALES LEDGER · SYNTHETIC
                                        DEMO
                                    </div>
                                    <div
                                        style={{
                                            fontFamily: typography.display,
                                            fontSize: isVertical ? 44 : 52,
                                            fontWeight: 700,
                                            color: palette.inkDark,
                                            marginTop: 4,
                                        }}
                                    >
                                        PHP 713,601.55
                                    </div>
                                </div>
                                <div
                                    style={{
                                        fontFamily: typography.mono,
                                        fontSize: 16,
                                        fontWeight: 700,
                                        color: palette.forest,
                                        backgroundColor: '#E5ECE2',
                                        padding: '10px 18px',
                                        borderRadius: 99,
                                    }}
                                >
                                    21.14% GROSS MARGIN · 365/365 DAYS
                                </div>
                            </div>
                            <MonthlyRevenueChart
                                startFrame={burstStart - 12}
                                width={isVertical ? 840 : 1140}
                                height={isVertical ? 360 : 320}
                            />
                        </div>
                    )}

                    {/* Beat 1: All 5 Authentic Pixel AI Subagents */}
                    {burstIndex === 1 && (
                        <div
                            style={{
                                width: '100%',
                                maxWidth: isVertical ? 940 : 1480,
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                gap: 36,
                            }}
                        >
                            <MicroBadge
                                label="FIVE SPECIALIZED AI AGENTS"
                                tone="emerald"
                                startFrame={burstStart + beatLen}
                                style={{ alignSelf: 'center' }}
                            />
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: isVertical
                                        ? 'repeat(3, 1fr)'
                                        : 'repeat(5, 1fr)',
                                    gap: isVertical ? 20 : 24,
                                    width: '100%',
                                }}
                            >
                                {SHOWCASE_AGENTS.map((agent, idx) => (
                                    <div
                                        key={agent.role}
                                        style={{
                                            backgroundColor:
                                                palette.charcoalSurface,
                                            border: `1px solid ${agent.accent}66`,
                                            borderRadius: 16,
                                            padding: isVertical
                                                ? '22px 14px'
                                                : '28px 20px',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            alignItems: 'center',
                                            gap: 12,
                                        }}
                                    >
                                        <PixelAgentSprite
                                            role={agent.role}
                                            facing={idx < 3 ? 'right' : 'left'}
                                            poses={['wave', 'present', 'talk']}
                                            framesPerPose={8}
                                            scale={isVertical ? 3 : 4}
                                        />
                                        <div
                                            style={{
                                                fontFamily: typography.display,
                                                fontSize: 24,
                                                fontWeight: 700,
                                                color: palette.cream,
                                            }}
                                        >
                                            {agent.name}
                                        </div>
                                        <div
                                            style={{
                                                fontFamily: typography.mono,
                                                fontSize: 12,
                                                color: palette.mint,
                                                letterSpacing: '0.08em',
                                                textAlign: 'center',
                                            }}
                                        >
                                            {agent.department.toUpperCase()}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Beat 2: Living Isometric Pixel AI Headquarters */}
                    {burstIndex === 2 && (
                        <div
                            style={{
                                width: '100%',
                                height: isVertical ? '54%' : '82%',
                                borderRadius: 20,
                                overflow: 'hidden',
                                border: `1px solid rgba(166, 187, 152, 0.35)`,
                                position: 'relative',
                                boxShadow: '0 32px 90px rgba(0,0,0,0.6)',
                            }}
                        >
                            <Img
                                src={staticFile(
                                    'assets/captures/hq-office-canvas.png',
                                )}
                                style={{
                                    width: '100%',
                                    height: '100%',
                                    objectFit: 'cover',
                                    imageRendering: 'pixelated',
                                    transform: 'scale(1.16)',
                                }}
                            />
                            <div
                                style={{
                                    position: 'absolute',
                                    bottom: 24,
                                    left: 24,
                                    backgroundColor: 'rgba(20, 25, 22, 0.88)',
                                    border: `1px solid rgba(119, 217, 174, 0.4)`,
                                    padding: '10px 18px',
                                    borderRadius: 10,
                                    fontFamily: typography.mono,
                                    fontSize: 15,
                                    fontWeight: 600,
                                    color: palette.mintBright,
                                    letterSpacing: '0.12em',
                                }}
                            >
                                INTERACTIVE PIXEL AI HEADQUARTERS
                            </div>
                        </div>
                    )}

                    {/* Beat 3: Connected Workflow & Strategic Intelligence Flash */}
                    {burstIndex === 3 && (
                        <div
                            style={{
                                width: '100%',
                                maxWidth: isVertical ? 920 : 1400,
                                display: 'flex',
                                flexDirection: isVertical ? 'column' : 'row',
                                gap: 24,
                                alignItems: 'stretch',
                            }}
                        >
                            <div
                                style={{
                                    flex: 1.25,
                                    borderRadius: 18,
                                    overflow: 'hidden',
                                    border: `1px solid rgba(166,187,152,0.3)`,
                                    height: isVertical ? 540 : 620,
                                }}
                            >
                                <Img
                                    src={staticFile(
                                        'assets/captures/ui-report-cover.png',
                                    )}
                                    style={{
                                        width: '100%',
                                        height: '100%',
                                        objectFit: 'cover',
                                        objectPosition: 'top left',
                                    }}
                                />
                            </div>
                            <div
                                style={{
                                    flex: 0.75,
                                    backgroundColor: palette.forestDeep,
                                    borderRadius: 18,
                                    padding: 36,
                                    border: `1px solid rgba(119,217,174,0.35)`,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'center',
                                    gap: 18,
                                }}
                            >
                                <div
                                    style={{
                                        fontFamily: typography.mono,
                                        fontSize: 14,
                                        color: palette.mint,
                                        letterSpacing: '0.14em',
                                    }}
                                >
                                    EVIDENCE-LINKED WORKFLOW
                                </div>
                                <div
                                    style={{
                                        fontFamily: typography.display,
                                        fontSize: isVertical ? 44 : 52,
                                        fontWeight: 700,
                                        color: palette.cream,
                                        lineHeight: 1.04,
                                    }}
                                >
                                    FROM RAW DATA TO STRATEGY.
                                </div>
                                <div
                                    style={{
                                        display: 'flex',
                                        gap: 10,
                                        flexWrap: 'wrap',
                                        marginTop: 8,
                                    }}
                                >
                                    {[
                                        'CSV INGESTION',
                                        'ANALYTICS',
                                        'FORECASTS',
                                        '20-SECTION REPORT',
                                    ].map((t) => (
                                        <span
                                            key={t}
                                            style={{
                                                fontFamily: typography.mono,
                                                fontSize: 12,
                                                fontWeight: 600,
                                                color: palette.mintBright,
                                                border: '1px solid rgba(166,238,202,0.3)',
                                                padding: '6px 12px',
                                                borderRadius: 6,
                                            }}
                                        >
                                            {t}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </AbsoluteFill>
            )}

            {/* Controlled editorial cut flash */}
            {flashOpacity > 0 && (
                <AbsoluteFill
                    style={{
                        backgroundColor: palette.cream,
                        opacity: flashOpacity,
                        pointerEvents: 'none',
                    }}
                />
            )}
        </AbsoluteFill>
    );
};

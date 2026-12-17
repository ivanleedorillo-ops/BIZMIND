import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import { BrandMark } from '../components/BrandMark';
import { BrowserFrame } from '../components/BrowserFrame';
import {
    EASE_EDITORIAL,
    EASE_IMPACT,
    progressBetween,
    useLayout,
} from '../components/motion';
import {
    EditorialRule,
    MaskedReveal,
    MicroBadge,
    MottoWord,
} from '../components/Typography';

const { palette, typography, copy } = SHOWCASE_CONFIG;

/**
 * SCENE 04 — BUILD (16–23s)
 * Conceptual architecture becomes tangible working software:
 * Real BIZMIND screens (AI Headquarters Dark, Sales Analytics, Strategic Report) cascade in
 * layered editorial depth, followed by the authoritative BIZMIND monogram reveal.
 */
export const Scene04Build: React.FC = () => {
    const frame = useCurrentFrame();
    const { isVertical, safe } = useLayout();

    const leftCardP = progressBetween(frame, 48, 36, EASE_EDITORIAL);
    const rightCardP = progressBetween(frame, 64, 36, EASE_EDITORIAL);
    const heroCardP = progressBetween(frame, 88, 42, EASE_IMPACT);
    const logoOverlayP = progressBetween(frame, 290, 44, EASE_IMPACT);

    // Subtle slow cinema drift on the layered screens
    const parallaxDrift = interpolate(frame, [90, 420], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
    });

    return (
        <AbsoluteFill
            style={{
                background: `radial-gradient(circle at 50% 25%, #223028 0%, ${palette.charcoalDeep} 74%)`,
                overflow: 'hidden',
            }}
        >
            <AbsoluteFill
                style={{
                    padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: isVertical ? 28 : 26,
                }}
            >
                {/* Header */}
                <div
                    style={{
                        display: 'flex',
                        flexDirection: isVertical ? 'column' : 'row',
                        justifyContent: 'space-between',
                        alignItems: isVertical ? 'flex-start' : 'flex-end',
                        gap: 18,
                        opacity: interpolate(logoOverlayP, [0, 0.7], [1, 0.2]),
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 14,
                        }}
                    >
                        <MicroBadge
                            label="03 / WORKING SYSTEM"
                            tone="emerald"
                            startFrame={4}
                        />
                        <MottoWord
                            word="BUILD."
                            color={palette.cream}
                            accentColor={palette.emerald}
                            size={isVertical ? 124 : 138}
                            startFrame={8}
                        />
                    </div>
                    <div
                        style={{
                            maxWidth: 520,
                            paddingBottom: isVertical ? 0 : 10,
                        }}
                    >
                        <EditorialRule
                            width={isVertical ? 220 : 320}
                            color={palette.emerald}
                            startFrame={26}
                            durationFrames={24}
                            height={3}
                            style={{ marginBottom: 12 }}
                        />
                        <MaskedReveal startFrame={32} durationFrames={26}>
                            <div
                                style={{
                                    fontFamily: typography.display,
                                    fontSize: isVertical ? 32 : 30,
                                    fontWeight: 600,
                                    color: palette.creamMuted,
                                }}
                            >
                                {copy.buildSub}
                            </div>
                        </MaskedReveal>
                    </div>
                </div>

                {/* Layered Real Application Showcase */}
                <div
                    style={{
                        flex: 1,
                        position: 'relative',
                        transform: `scale(${interpolate(logoOverlayP, [0, 1], [1, 0.92])})`,
                        filter: `brightness(${interpolate(logoOverlayP, [0, 1], [1, 0.34])})`,
                    }}
                >
                    {isVertical ? (
                        <div
                            style={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 22,
                                height: '100%',
                            }}
                        >
                            <div
                                style={{
                                    flex: 1.15,
                                    transform: `translate3d(0, ${(1 - heroCardP) * 60}px, 0) scale(${interpolate(heroCardP, [0, 1], [0.94, 1])})`,
                                    opacity: heroCardP,
                                }}
                            >
                                <BrowserFrame
                                    src="assets/captures/hq-workspace-dark.png"
                                    title="AI Headquarters · Interactive Office"
                                    badge="NIGHTTIME THEME"
                                    theme="dark"
                                    objectPosition="center center"
                                    imageScale={1.04 + parallaxDrift * 0.04}
                                />
                            </div>
                            <div
                                style={{ display: 'flex', gap: 18, flex: 0.85 }}
                            >
                                <div
                                    style={{
                                        flex: 1,
                                        transform: `translate3d(${(1 - leftCardP) * -40}px, 0, 0)`,
                                        opacity: leftCardP,
                                    }}
                                >
                                    <BrowserFrame
                                        src="assets/captures/ui-analytics.png"
                                        title="Sales Analytics"
                                        theme="light"
                                    />
                                </div>
                                <div
                                    style={{
                                        flex: 1,
                                        transform: `translate3d(${(1 - rightCardP) * 40}px, 0, 0)`,
                                        opacity: rightCardP,
                                    }}
                                >
                                    <BrowserFrame
                                        src="assets/captures/ui-report-cover.png"
                                        title="Strategic Report"
                                        theme="light"
                                    />
                                </div>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Back Left: Real Sales Analytics */}
                            <div
                                style={{
                                    position: 'absolute',
                                    left: 0,
                                    top: 44,
                                    width: '44%',
                                    height: '78%',
                                    transform: `translate3d(${(1 - leftCardP) * -90 - parallaxDrift * 14}px, ${(1 - leftCardP) * 30}px, 0)`,
                                    opacity: leftCardP * 0.92,
                                    zIndex: 1,
                                }}
                            >
                                <BrowserFrame
                                    src="assets/captures/ui-analytics.png"
                                    title="Sales Analytics · Confirmed Coverage"
                                    badge="DAYTIME THEME"
                                    theme="light"
                                />
                            </div>

                            {/* Back Right: Real 20-Section Strategic Report */}
                            <div
                                style={{
                                    position: 'absolute',
                                    right: 0,
                                    top: 44,
                                    width: '44%',
                                    height: '78%',
                                    transform: `translate3d(${(1 - rightCardP) * 90 + parallaxDrift * 14}px, ${(1 - rightCardP) * 30}px, 0)`,
                                    opacity: rightCardP * 0.92,
                                    zIndex: 1,
                                }}
                            >
                                <BrowserFrame
                                    src="assets/captures/ui-report-cover.png"
                                    title="Strategic Consultancy Report"
                                    badge="20 SECTIONS"
                                    theme="light"
                                />
                            </div>

                            {/* Center Hero: Actual AI Headquarters Workspace */}
                            <div
                                style={{
                                    position: 'absolute',
                                    left: '14%',
                                    right: '14%',
                                    top: 0,
                                    bottom: 0,
                                    transform: `translate3d(0, ${(1 - heroCardP) * 70}px, 0) scale(${interpolate(heroCardP, [0, 1], [0.92, 1]) + parallaxDrift * 0.025})`,
                                    opacity: heroCardP,
                                    zIndex: 3,
                                }}
                            >
                                <BrowserFrame
                                    src="assets/captures/hq-workspace-dark.png"
                                    title="BIZMIND AI Headquarters · Single-Page Workspace"
                                    badge="LIVE PHASER.JS"
                                    theme="dark"
                                    objectPosition="center center"
                                />
                            </div>
                        </>
                    )}
                </div>
            </AbsoluteFill>

            {/* Authoritative BIZMIND Logo Reveal over dimmed product stack */}
            {frame >= 280 && (
                <AbsoluteFill
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 24,
                        opacity: logoOverlayP,
                        pointerEvents: 'none',
                    }}
                >
                    <div
                        style={{
                            padding: isVertical ? '38px 46px' : '44px 68px',
                            borderRadius: 24,
                            backgroundColor: 'rgba(20, 25, 22, 0.92)',
                            border: '1.5px solid rgba(119, 217, 174, 0.42)',
                            boxShadow: '0 36px 100px rgba(0,0,0,0.65)',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 18,
                        }}
                    >
                        <BrandMark
                            size={isVertical ? 82 : 96}
                            startFrame={294}
                            showWordmark
                            variant="dark"
                        />
                        <div
                            style={{
                                fontFamily: typography.mono,
                                fontSize: isVertical ? 16 : 18,
                                letterSpacing: '0.2em',
                                color: palette.mint,
                                textTransform: 'uppercase',
                            }}
                        >
                            BUILT FROM SCRATCH · REAL CODE
                        </div>
                    </div>
                </AbsoluteFill>
            )}
        </AbsoluteFill>
    );
};

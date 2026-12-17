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
    EASE_CINEMA,
    EASE_EDITORIAL,
    progressBetween,
    useLayout,
} from '../components/motion';
import { PixelAgentSprite, SHOWCASE_AGENTS } from '../components/PixelAgent';
import { MaskedReveal, MicroBadge } from '../components/Typography';

const { palette, typography, copy } = SHOWCASE_CONFIG;

const AGENT_POSES = [
    ['type', 'type-tap', 'read'] as const,
    ['write', 'type', 'nod'] as const,
    ['present', 'point', 'speech-open'] as const,
    ['sit-talk', 'sit-nod', 'sit-present'] as const,
    ['idle', 'nod', 'wave'] as const,
];

/**
 * SCENE 05 — MEET BIZMIND (23–30s)
 * Cinematic overview of the actual interactive isometric Pixel AI Headquarters
 * with smooth multi-keyframe camera glide + live animated code-rendered pixel workforce.
 */
export const Scene05MeetBizmind: React.FC = () => {
    const frame = useCurrentFrame();
    const { isVertical, safe } = useLayout();

    // Smooth cinematic camera pan/zoom across the real isometric Phaser office capture
    // 0..140: Wide overview -> push toward Data Studio & Operations
    // 140..290: Glide across Central Conference Room (5 agents)
    // 290..420: Gentle pull-back framing the full living headquarters
    const leg1 = progressBetween(frame, 18, 130, EASE_CINEMA);
    const leg2 = progressBetween(frame, 148, 145, EASE_CINEMA);
    const leg3 = progressBetween(frame, 293, 120, EASE_CINEMA);

    const camScale =
        (isVertical ? 1.55 : 1.08) +
        leg1 * (isVertical ? 0.32 : 0.28) +
        leg2 * (isVertical ? 0.08 : 0.08) -
        leg3 * (isVertical ? 0.28 : 0.24);

    const camX =
        interpolate(leg1, [0, 1], [0, isVertical ? 8 : 5]) +
        interpolate(leg2, [0, 1], [0, isVertical ? -14 : -9]) +
        interpolate(leg3, [0, 1], [0, isVertical ? 6 : 4]);

    const camY =
        interpolate(leg1, [0, 1], [0, 6]) +
        interpolate(leg2, [0, 1], [0, -7]) +
        interpolate(leg3, [0, 1], [0, 1]);

    const pin1P =
        progressBetween(frame, 95, 24, EASE_EDITORIAL) *
        (1 - progressBetween(frame, 215, 20));
    const pin2P =
        progressBetween(frame, 195, 24, EASE_EDITORIAL) *
        (1 - progressBetween(frame, 330, 20));
    const footerP = progressBetween(frame, 290, 34, EASE_EDITORIAL);

    return (
        <AbsoluteFill
            style={{
                backgroundColor: '#1B1E1B',
                overflow: 'hidden',
            }}
        >
            {/* Full-Bleed Crisp Pixel Office Canvas Layer */}
            <AbsoluteFill style={{ overflow: 'hidden' }}>
                <Img
                    src={staticFile('assets/captures/hq-office-canvas.png')}
                    style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        imageRendering: 'pixelated',
                        transform: `translate3d(${camX}%, ${camY}%, 0) scale(${camScale})`,
                        transformOrigin: '50% 48%',
                    }}
                />
                {/* Controlled vignette for editorial title readability */}
                <div
                    style={{
                        position: 'absolute',
                        inset: 0,
                        background:
                            'linear-gradient(180deg, rgba(16,20,17,0.92) 0%, rgba(16,20,17,0.52) 22%, rgba(16,20,17,0.08) 42%, rgba(16,20,17,0.08) 70%, rgba(16,20,17,0.94) 100%)',
                    }}
                />
            </AbsoluteFill>

            {/* Subtle floating room inspection pins */}
            {pin1P > 0.02 && (
                <div
                    style={{
                        position: 'absolute',
                        top: isVertical ? '36%' : '30%',
                        left: isVertical ? '12%' : '26%',
                        opacity: pin1P,
                        transform: `translate3d(0, ${(1 - pin1P) * 14}px, 0)`,
                        backgroundColor: 'rgba(20, 25, 22, 0.9)',
                        border: `1px solid ${palette.emerald}`,
                        borderRadius: 10,
                        padding: '10px 16px',
                        fontFamily: typography.mono,
                        fontSize: 14,
                        color: palette.mintBright,
                        boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
                    }}
                >
                    ● DATA ENGINEERING & OPERATIONS SUITES
                </div>
            )}

            {pin2P > 0.02 && (
                <div
                    style={{
                        position: 'absolute',
                        top: isVertical ? '48%' : '45%',
                        right: isVertical ? '10%' : '22%',
                        opacity: pin2P,
                        transform: `translate3d(0, ${(1 - pin2P) * 14}px, 0)`,
                        backgroundColor: 'rgba(20, 25, 22, 0.9)',
                        border: `1px solid ${palette.sand}`,
                        borderRadius: 10,
                        padding: '10px 16px',
                        fontFamily: typography.mono,
                        fontSize: 14,
                        color: '#F0DFBF',
                        boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
                    }}
                >
                    ● CENTRAL CONFERENCE & PLANNING DISPLAY
                </div>
            )}

            {/* Editorial Overlay: Top Title + Bottom Live Animated Pixel Agents Strip */}
            <AbsoluteFill
                style={{
                    padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 12,
                    }}
                >
                    <MicroBadge
                        label="MEET THE SYSTEM"
                        tone="emerald"
                        startFrame={6}
                    />
                    <MaskedReveal startFrame={12} durationFrames={24}>
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: isVertical ? 84 : 88,
                                fontWeight: 700,
                                letterSpacing: '-0.03em',
                                color: palette.cream,
                                lineHeight: 0.98,
                            }}
                        >
                            {copy.brand}
                        </div>
                    </MaskedReveal>
                    <MaskedReveal startFrame={24} durationFrames={24}>
                        <div
                            style={{
                                fontFamily: typography.mono,
                                fontSize: isVertical ? 22 : 20,
                                fontWeight: 600,
                                letterSpacing: '0.16em',
                                color: palette.mint,
                            }}
                        >
                            {copy.tagline}
                        </div>
                    </MaskedReveal>
                </div>

                {/* Bottom Live Workforce Dock & Closing Statement */}
                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 18,
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'flex-end',
                            flexWrap: 'wrap',
                            gap: 16,
                        }}
                    >
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: isVertical ? 40 : 42,
                                fontWeight: 700,
                                color: palette.cream,
                                letterSpacing: '-0.02em',
                                opacity: footerP,
                                transform: `translate3d(0, ${(1 - footerP) * 18}px, 0)`,
                            }}
                        >
                            {copy.meetSub}
                        </div>
                        <div
                            style={{
                                fontFamily: typography.mono,
                                fontSize: 13,
                                color: palette.creamMuted,
                                letterSpacing: '0.12em',
                                opacity: footerP,
                            }}
                        >
                            11 ROOMS · 5 SPECIALISTS · REAL-TIME WORKFLOW SYNC
                        </div>
                    </div>

                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(5, 1fr)',
                            gap: isVertical ? 10 : 16,
                            backgroundColor: 'rgba(20, 25, 22, 0.86)',
                            border: '1px solid rgba(166, 187, 152, 0.25)',
                            borderRadius: 16,
                            padding: isVertical ? '14px 10px' : '14px 20px',
                        }}
                    >
                        {SHOWCASE_AGENTS.map((agent, i) => {
                            const p = progressBetween(
                                frame,
                                48 + i * 8,
                                22,
                                EASE_EDITORIAL,
                            );
                            return (
                                <div
                                    key={agent.role}
                                    style={{
                                        display: 'flex',
                                        flexDirection: isVertical
                                            ? 'column'
                                            : 'row',
                                        alignItems: 'center',
                                        gap: isVertical ? 6 : 14,
                                        opacity: p,
                                        transform: `translate3d(0, ${(1 - p) * 16}px, 0)`,
                                    }}
                                >
                                    <PixelAgentSprite
                                        role={agent.role}
                                        facing={i < 3 ? 'right' : 'left'}
                                        poses={AGENT_POSES[i]}
                                        framesPerPose={16}
                                        scale={isVertical ? 2 : 2}
                                    />
                                    <div
                                        style={{
                                            textAlign: isVertical
                                                ? 'center'
                                                : 'left',
                                        }}
                                    >
                                        <div
                                            style={{
                                                fontFamily: typography.display,
                                                fontSize: isVertical ? 16 : 19,
                                                fontWeight: 700,
                                                color: palette.cream,
                                            }}
                                        >
                                            {agent.name}
                                        </div>
                                        {!isVertical && (
                                            <div
                                                style={{
                                                    fontFamily: typography.mono,
                                                    fontSize: 11,
                                                    color: palette.mint,
                                                    letterSpacing: '0.06em',
                                                }}
                                            >
                                                {agent.department}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </AbsoluteFill>
        </AbsoluteFill>
    );
};

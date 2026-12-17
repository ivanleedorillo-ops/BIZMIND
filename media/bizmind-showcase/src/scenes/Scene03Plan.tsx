import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import {
    EASE_EDITORIAL,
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

const PIPELINE_STAGES = [
    {
        step: '01',
        title: 'Business Data',
        detail: 'CSV sales ledgers & summaries',
        tag: 'INGESTION',
        roles: [] as const,
        accent: '#45654E',
    },
    {
        step: '02',
        title: 'Data Processing',
        detail: 'Validation, decimals & coverage',
        tag: 'MIRA · DATA',
        roles: ['A01'] as const,
        accent: '#5B82A8',
    },
    {
        step: '03',
        title: 'AI Analysis',
        detail: 'Sales, margins & growth signals',
        tag: 'JON & LINA',
        roles: ['A02', 'A03'] as const,
        accent: '#598268',
    },
    {
        step: '04',
        title: 'Collaborative Intelligence',
        detail: 'Cross-agent evidence review',
        tag: 'AMARA · REVIEW',
        roles: ['A04'] as const,
        accent: '#B07B57',
    },
    {
        step: '05',
        title: 'Strategic Insights',
        detail: 'Actionable 20-section plan',
        tag: 'DEV · STRATEGY',
        roles: ['A05'] as const,
        accent: '#15382C',
    },
];

/**
 * SCENE 03 — PLAN (10–16s)
 * Organized editorial system architecture:
 * Business Data -> Data Processing -> AI Analysis -> Collaborative Intelligence -> Strategic Insights
 * Animated vector flowlines + moving emerald signal packet + agent coordination avatars.
 */
export const Scene03Plan: React.FC = () => {
    const frame = useCurrentFrame();
    const { isVertical, safe } = useLayout();

    // Signal pulse sweeping smoothly from Stage 0 -> Stage 4 between frames 115..290
    const pulseProgress = progressBetween(frame, 115, 175, EASE_EDITORIAL);
    const activeStageFloat = pulseProgress * (PIPELINE_STAGES.length - 1);

    return (
        <AbsoluteFill
            style={{
                backgroundColor: '#FAF7F0',
                overflow: 'hidden',
            }}
        >
            <AbsoluteFill
                style={{
                    padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: isVertical ? 34 : 36,
                }}
            >
                {/* Header Row */}
                <div
                    style={{
                        display: 'flex',
                        flexDirection: isVertical ? 'column' : 'row',
                        justifyContent: 'space-between',
                        alignItems: isVertical ? 'flex-start' : 'flex-end',
                        gap: 20,
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 16,
                        }}
                    >
                        <MicroBadge
                            label="02 / SYSTEM ARCHITECTURE"
                            tone="light"
                            startFrame={4}
                        />
                        <MottoWord
                            word="PLAN."
                            color={palette.forestDeep}
                            accentColor={palette.emerald}
                            size={isVertical ? 128 : 144}
                            startFrame={8}
                        />
                    </div>

                    <div
                        style={{
                            maxWidth: isVertical ? '100%' : 520,
                            paddingBottom: isVertical ? 0 : 14,
                        }}
                    >
                        <EditorialRule
                            width={isVertical ? 220 : 320}
                            color={palette.emerald}
                            startFrame={26}
                            durationFrames={24}
                            height={3}
                            style={{ marginBottom: 14 }}
                        />
                        <MaskedReveal startFrame={32} durationFrames={26}>
                            <div
                                style={{
                                    fontFamily: typography.display,
                                    fontSize: isVertical ? 32 : 30,
                                    fontWeight: 600,
                                    color: palette.inkMuted,
                                    letterSpacing: '-0.015em',
                                    lineHeight: 1.25,
                                }}
                            >
                                {copy.planSub}
                            </div>
                        </MaskedReveal>
                    </div>
                </div>

                {/* Animated 5-Stage System Architecture Pipeline */}
                <div
                    style={{
                        flex: isVertical ? 1 : '0 0 auto',
                        height: isVertical ? 'auto' : 430,
                        display: 'flex',
                        flexDirection: isVertical ? 'column' : 'row',
                        alignItems: 'stretch',
                        justifyContent: 'space-between',
                        gap: isVertical ? 18 : 20,
                        position: 'relative',
                        margin: isVertical ? '0' : '16px 0',
                    }}
                >
                    {/* Animated Spine Connector Line */}
                    <div
                        style={
                            isVertical
                                ? {
                                      position: 'absolute',
                                      left: 48,
                                      top: 40,
                                      bottom: 40,
                                      width: 4,
                                      backgroundColor: '#E3DDD0',
                                      borderRadius: 99,
                                  }
                                : {
                                      position: 'absolute',
                                      left: 60,
                                      right: 60,
                                      top: '50%',
                                      height: 4,
                                      transform: 'translateY(-50%)',
                                      backgroundColor: '#E3DDD0',
                                      borderRadius: 99,
                                  }
                        }
                    >
                        <div
                            style={
                                isVertical
                                    ? {
                                          width: '100%',
                                          height: `${pulseProgress * 100}%`,
                                          backgroundColor: palette.emerald,
                                          borderRadius: 99,
                                      }
                                    : {
                                          height: '100%',
                                          width: `${pulseProgress * 100}%`,
                                          backgroundColor: palette.emerald,
                                          borderRadius: 99,
                                      }
                            }
                        />
                    </div>

                    {PIPELINE_STAGES.map((stage, i) => {
                        const enterP = progressBetween(
                            frame,
                            36 + i * 14,
                            28,
                            EASE_EDITORIAL,
                        );
                        const lit = Math.max(
                            0,
                            1 - Math.abs(activeStageFloat - i) * 1.1,
                        );
                        const passed =
                            pulseProgress > 0 && activeStageFloat >= i - 0.15;
                        const isFinal = i === PIPELINE_STAGES.length - 1;

                        return (
                            <div
                                key={stage.step}
                                style={{
                                    flex: 1,
                                    position: 'relative',
                                    zIndex: 2,
                                    backgroundColor:
                                        isFinal && passed
                                            ? palette.forestDeep
                                            : palette.paperCard,
                                    borderRadius: 18,
                                    border: `2px solid ${
                                        passed
                                            ? isFinal
                                                ? palette.emerald
                                                : palette.sage
                                            : palette.paperBorder
                                    }`,
                                    padding: isVertical
                                        ? '22px 26px'
                                        : '28px 24px',
                                    display: 'flex',
                                    flexDirection: isVertical
                                        ? 'row'
                                        : 'column',
                                    justifyContent: 'space-between',
                                    alignItems: isVertical
                                        ? 'center'
                                        : 'stretch',
                                    gap: 16,
                                    boxShadow:
                                        lit > 0.25
                                            ? `0 22px 46px rgba(21, 56, 44, ${0.16 * lit})`
                                            : '0 8px 24px rgba(24,34,27,0.06)',
                                    transform: isVertical
                                        ? `translate3d(${(1 - enterP) * 44}px, 0, 0) scale(${1 + lit * 0.025})`
                                        : `translate3d(0, ${(1 - enterP) * 44}px, 0) scale(${1 + lit * 0.03})`,
                                    opacity: enterP,
                                }}
                            >
                                <div
                                    style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 10,
                                        flex: 1,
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
                                                fontSize: 14,
                                                fontWeight: 700,
                                                letterSpacing: '0.12em',
                                                color:
                                                    isFinal && passed
                                                        ? palette.mintBright
                                                        : stage.accent,
                                            }}
                                        >
                                            STAGE {stage.step}
                                        </span>
                                        <span
                                            style={{
                                                width: 12,
                                                height: 12,
                                                borderRadius: 99,
                                                backgroundColor: passed
                                                    ? palette.emerald
                                                    : '#D8D1C4',
                                                transform: `scale(${interpolate(lit, [0, 1], [1, 1.35])})`,
                                            }}
                                        />
                                    </div>

                                    <div
                                        style={{
                                            fontFamily: typography.display,
                                            fontSize: isVertical ? 30 : 28,
                                            fontWeight: 700,
                                            color:
                                                isFinal && passed
                                                    ? palette.cream
                                                    : palette.inkDark,
                                            lineHeight: 1.12,
                                        }}
                                    >
                                        {stage.title}
                                    </div>

                                    <div
                                        style={{
                                            fontFamily: typography.display,
                                            fontSize: isVertical ? 20 : 18,
                                            color:
                                                isFinal && passed
                                                    ? '#B8D4C5'
                                                    : palette.inkMuted,
                                            lineHeight: 1.35,
                                        }}
                                    >
                                        {stage.detail}
                                    </div>

                                    {!isVertical && (
                                        <div
                                            style={{
                                                marginTop: 'auto',
                                                paddingTop: 12,
                                                fontFamily: typography.mono,
                                                fontSize: 12,
                                                fontWeight: 600,
                                                letterSpacing: '0.1em',
                                                color:
                                                    isFinal && passed
                                                        ? palette.mint
                                                        : stage.accent,
                                            }}
                                        >
                                            {stage.tag}
                                        </div>
                                    )}
                                </div>

                                {/* Assigned Agent Avatars */}
                                <div
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        paddingTop: isVertical ? 0 : 14,
                                        borderTop: isVertical
                                            ? 'none'
                                            : `1px solid ${isFinal && passed ? 'rgba(166,238,202,0.22)' : '#EAE5DA'}`,
                                    }}
                                >
                                    {stage.roles.length > 0 ? (
                                        stage.roles.map((role) => (
                                            <div
                                                key={role}
                                                style={{
                                                    borderRadius: 8,
                                                    overflow: 'hidden',
                                                    border: `1.5px solid ${passed ? palette.emerald : palette.paperBorder}`,
                                                }}
                                            >
                                                <PixelAgentAvatar
                                                    role={role}
                                                    size={isVertical ? 54 : 52}
                                                    theme="studio"
                                                />
                                            </div>
                                        ))
                                    ) : (
                                        <div
                                            style={{
                                                fontFamily: typography.mono,
                                                fontSize: 13,
                                                fontWeight: 600,
                                                color: palette.sage,
                                                backgroundColor: '#E8EFE6',
                                                padding: '8px 12px',
                                                borderRadius: 8,
                                            }}
                                        >
                                            RAW LEDGER
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Footer Coordination Legend */}
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontFamily: typography.mono,
                        fontSize: isVertical ? 14 : 15,
                        color: palette.inkMuted,
                        opacity: progressBetween(frame, 180, 30),
                        flexWrap: 'wrap',
                        gap: 12,
                    }}
                >
                    <span>
                        DETERMINISTIC ANALYTICS CORE · STRUCTURED MULTI-AGENT
                        HANDOFF
                    </span>
                    <span style={{ color: palette.forest, fontWeight: 700 }}>
                        EVIDENCE-BOUND · ZERO FABRICATION
                    </span>
                </div>
            </AbsoluteFill>
        </AbsoluteFill>
    );
};

import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import { BrowserFrame } from '../components/BrowserFrame';
import {
    EASE_EDITORIAL,
    progressBetween,
    useLayout,
} from '../components/motion';
import {
    EditorialRule,
    MaskedReveal,
    MicroBadge,
} from '../components/Typography';

const { palette, typography, copy } = SHOWCASE_CONFIG;

const CODE_LINES = [
    '// app/Services/Analytics/BusinessIntelligenceEngine.php',
    '$grossProfit = $netRevenue->minus($cogs);',
    '$margin = $grossProfit->dividedBy($netRevenue, 4, RoundingMode::HalfUp);',
    '// StrategicReportValidator: verify every metric against deterministic evidence',
    '✓ 204 SQLite feature tests   ✓ 38 frontend unit tests   ✓ 29 office sim checks',
];

/**
 * SCENE 09 — STILL BUILDING (61–67s)
 * Slower, reflective craftsmanship montage: real code, testing, debugging, and UI iterations.
 * Honest ongoing development philosophy — never claims perfection.
 */
export const Scene09StillBuilding: React.FC = () => {
    const frame = useCurrentFrame();
    const { isVertical, safe } = useLayout();

    const slowDrift = interpolate(frame, [0, 360], [0, -16]);
    const closeP = progressBetween(frame, 238, 36, EASE_EDITORIAL);

    return (
        <AbsoluteFill
            style={{
                backgroundColor: '#EFECE4',
                overflow: 'hidden',
            }}
        >
            <AbsoluteFill
                style={{
                    padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                    display: 'flex',
                    flexDirection: isVertical ? 'column' : 'row',
                    justifyContent: 'space-between',
                    alignItems: isVertical ? 'stretch' : 'center',
                    gap: isVertical ? 36 : 56,
                }}
            >
                {/* Left / Top Reflective Statement Column */}
                <div
                    style={{
                        flex: isVertical ? '0 0 auto' : '1 1 46%',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 20,
                    }}
                >
                    <MicroBadge
                        label="ACTIVE DEVELOPMENT"
                        tone="light"
                        startFrame={6}
                    />

                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 10,
                        }}
                    >
                        {copy.stillBuildingLines.map((line, i) => {
                            const start = 24 + i * 56;
                            const isLast =
                                i === copy.stillBuildingLines.length - 1;
                            return (
                                <MaskedReveal
                                    key={line}
                                    startFrame={start}
                                    durationFrames={32}
                                >
                                    <div
                                        style={{
                                            fontFamily: typography.display,
                                            fontSize: isVertical ? 68 : 74,
                                            fontWeight: 700,
                                            letterSpacing: '-0.03em',
                                            lineHeight: 1.02,
                                            color: isLast
                                                ? palette.forestDeep
                                                : palette.inkDark,
                                        }}
                                    >
                                        {line}
                                    </div>
                                </MaskedReveal>
                            );
                        })}
                    </div>

                    <EditorialRule
                        width={isVertical ? 260 : 340}
                        color={palette.emerald}
                        startFrame={200}
                        durationFrames={32}
                        height={3}
                    />

                    <div
                        style={{
                            fontFamily: typography.mono,
                            fontSize: isVertical ? 22 : 21,
                            fontWeight: 700,
                            letterSpacing: '0.12em',
                            color: palette.sage,
                            opacity: closeP,
                            transform: `translate3d(0, ${(1 - closeP) * 14}px, 0)`,
                        }}
                    >
                        {copy.stillBuildingClose}
                    </div>
                </div>

                {/* Right / Bottom Engineering & Iteration Montage */}
                <div
                    style={{
                        flex: isVertical ? '1 1 auto' : '1 1 54%',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 18,
                        transform: `translate3d(0, ${slowDrift}px, 0)`,
                    }}
                >
                    {/* Real Code & Deterministic Test Terminal Card */}
                    <div
                        style={{
                            backgroundColor: '#1B201D',
                            borderRadius: 16,
                            border: '1px solid #353D37',
                            padding: isVertical ? 22 : 24,
                            boxShadow: '0 20px 50px rgba(24,34,27,0.16)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 10,
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginBottom: 4,
                            }}
                        >
                            <span
                                style={{
                                    fontFamily: typography.mono,
                                    fontSize: 12,
                                    color: palette.mint,
                                    letterSpacing: '0.1em',
                                }}
                            >
                                TESTING · DEBUGGING · OPTIMIZATION
                            </span>
                            <span
                                style={{
                                    fontFamily: typography.mono,
                                    fontSize: 11,
                                    color: palette.creamMuted,
                                }}
                            >
                                LARAVEL + REACT + PHASER
                            </span>
                        </div>
                        {CODE_LINES.map((code, idx) => {
                            const lp = progressBetween(
                                frame,
                                18 + idx * 24,
                                22,
                                EASE_EDITORIAL,
                            );
                            const isCheck = code.startsWith('✓');
                            return (
                                <div
                                    key={idx}
                                    style={{
                                        fontFamily: typography.mono,
                                        fontSize: isVertical ? 14 : 13.5,
                                        color: isCheck
                                            ? palette.mintBright
                                            : code.startsWith('//')
                                              ? '#8D9B90'
                                              : palette.cream,
                                        opacity: lp,
                                        transform: `translate3d(${(1 - lp) * 14}px, 0, 0)`,
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                    }}
                                >
                                    {code}
                                </div>
                            );
                        })}
                    </div>

                    {/* Side-by-side Authentic Interface Refinement Pair */}
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: 16,
                            flex: 1,
                            minHeight: isVertical ? 320 : 280,
                        }}
                    >
                        <BrowserFrame
                            src="assets/captures/ui-import.png"
                            title="Mira CSV Intelligence"
                            theme="light"
                        />
                        <BrowserFrame
                            src="assets/captures/ui-overview.png"
                            title="Workspace Overview"
                            theme="light"
                        />
                    </div>
                </div>
            </AbsoluteFill>
        </AbsoluteFill>
    );
};

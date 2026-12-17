import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import metricsData from '../data/captured-metrics.json';
import { BrowserFrame } from '../components/BrowserFrame';
import {
    ForecastProjectionChart,
    MonthlyRevenueChart,
    TopProductBars,
} from '../components/DataViz';
import {
    EASE_EDITORIAL,
    EASE_IMPACT,
    formatPhp,
    progressBetween,
    useLayout,
} from '../components/motion';
import { MaskedReveal, MicroBadge } from '../components/Typography';

const { palette, typography, copy } = SHOWCASE_CONFIG;

const STEPS = [
    'RAW SALES DATA',
    'ORGANIZED INFORMATION',
    'BUSINESS ANALYTICS',
    'STRATEGIC INSIGHTS',
];

/**
 * SCENE 06 — FROM DATA TO INSIGHTS (30–39s)
 * Real HarvestMart Demo synthetic metrics transformed cleanly from CSV -> Analytics -> Forecast -> Report.
 * Transparently labels demonstration data and non-guaranteed statistical forecasts.
 */
export const Scene06DataToInsights: React.FC = () => {
    const frame = useCurrentFrame();
    const { isVertical, safe } = useLayout();

    // 9.0s = 540 frames at 60fps
    // Stage progression:
    // 0..140:   CSV drop + KPI count-up
    // 140..310: Monthly Revenue & Top Product Margins
    // 310..440: Statistical Forecast Band + Report Page Slide
    // 395..540: Strong closing statement ("MORE THAN NUMBERS." / "UNDERSTAND YOUR BUSINESS.")
    const activeStep = frame < 95 ? 0 : frame < 200 ? 1 : frame < 340 ? 2 : 3;

    const kpiCountP = progressBetween(frame, 28, 72, EASE_EDITORIAL);
    const revDisplay = Number(metricsData.netRevenue) * kpiCountP;
    const profitDisplay = Number(metricsData.grossProfit) * kpiCountP;
    const marginDisplay = Number(metricsData.grossMargin) * kpiCountP;

    const showForecastPhase = frame >= 285;
    const forecastPhaseP = progressBetween(frame, 285, 32, EASE_EDITORIAL);
    const analyticsExitP = progressBetween(frame, 275, 24, EASE_EDITORIAL);

    const punch1P = progressBetween(frame, 388, 24, EASE_IMPACT);
    const punch2P = progressBetween(frame, 448, 26, EASE_IMPACT);

    return (
        <AbsoluteFill
            style={{
                backgroundColor: palette.paper,
                overflow: 'hidden',
            }}
        >
            <AbsoluteFill
                style={{
                    padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: isVertical ? 24 : 22,
                }}
            >
                {/* Top Transformation Step Rail */}
                <div
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 14,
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
                        <MicroBadge
                            label="FROM DATA TO INSIGHTS"
                            tone="light"
                            startFrame={4}
                        />
                        <span
                            style={{
                                fontFamily: typography.mono,
                                fontSize: 13,
                                fontWeight: 600,
                                color: palette.inkMuted,
                                letterSpacing: '0.08em',
                            }}
                        >
                            SYNTHETIC DEMO ·{' '}
                            {metricsData.businessName.toUpperCase()} (
                            {metricsData.period})
                        </span>
                    </div>

                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: isVertical
                                ? 'repeat(2, 1fr)'
                                : 'repeat(4, 1fr)',
                            gap: 12,
                        }}
                    >
                        {STEPS.map((label, idx) => {
                            const active = idx <= activeStep;
                            const isCurrent = idx === activeStep;
                            return (
                                <div
                                    key={label}
                                    style={{
                                        padding: '12px 16px',
                                        borderRadius: 10,
                                        backgroundColor: isCurrent
                                            ? palette.forestDeep
                                            : palette.paperCard,
                                        border: `1.5px solid ${active ? palette.sage : palette.paperBorder}`,
                                        fontFamily: typography.mono,
                                        fontSize: isVertical ? 13 : 13,
                                        fontWeight: 700,
                                        letterSpacing: '0.08em',
                                        color: isCurrent
                                            ? palette.mintBright
                                            : active
                                              ? palette.inkDark
                                              : palette.inkMuted,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                    }}
                                >
                                    <span style={{ opacity: 0.65 }}>
                                        0{idx + 1}
                                    </span>
                                    <span>{label}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* KPI Strip — Live Deterministic Count-up */}
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: isVertical
                            ? 'repeat(2, 1fr)'
                            : 'repeat(4, 1fr)',
                        gap: 16,
                    }}
                >
                    {[
                        {
                            label: 'NET REVENUE (DEMO)',
                            value: formatPhp(revDisplay),
                            sub: `${metricsData.receipts} verified receipts`,
                        },
                        {
                            label: 'GROSS PROFIT',
                            value: formatPhp(profitDisplay),
                            sub: 'Before operating expenses',
                        },
                        {
                            label: 'GROSS MARGIN',
                            value: `${marginDisplay.toFixed(2)}%`,
                            sub: `${metricsData.lineCount}/${metricsData.lineCount} costed lines`,
                        },
                        {
                            label: 'COVERAGE',
                            value: `${metricsData.confirmedDays}/${metricsData.totalDays} days`,
                            sub: 'Confirmed 12-month ledger',
                        },
                    ].map((card, i) => {
                        const p = progressBetween(
                            frame,
                            18 + i * 7,
                            24,
                            EASE_EDITORIAL,
                        );
                        return (
                            <div
                                key={card.label}
                                style={{
                                    backgroundColor: palette.paperCard,
                                    borderRadius: 14,
                                    border: `1px solid ${palette.paperBorder}`,
                                    padding: isVertical
                                        ? '18px 20px'
                                        : '18px 22px',
                                    boxShadow: '0 8px 22px rgba(24,34,27,0.05)',
                                    opacity: p,
                                    transform: `translate3d(0, ${(1 - p) * 20}px, 0)`,
                                }}
                            >
                                <div
                                    style={{
                                        fontFamily: typography.mono,
                                        fontSize: 12,
                                        fontWeight: 600,
                                        color: palette.inkMuted,
                                        letterSpacing: '0.1em',
                                    }}
                                >
                                    {card.label}
                                </div>
                                <div
                                    style={{
                                        fontFamily: typography.display,
                                        fontSize: isVertical ? 30 : 32,
                                        fontWeight: 700,
                                        color: palette.inkDark,
                                        marginTop: 6,
                                        fontVariantNumeric: 'tabular-nums',
                                    }}
                                >
                                    {card.value}
                                </div>
                                <div
                                    style={{
                                        fontFamily: typography.display,
                                        fontSize: 14,
                                        color: palette.sage,
                                        marginTop: 4,
                                    }}
                                >
                                    {card.sub}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Main Analytical Visual Area (Morphs cleanly from Revenue/Products -> Forecast/Report) */}
                <div style={{ flex: 1, position: 'relative', minHeight: 0 }}>
                    {/* Phase A: Monthly Revenue Trend + Product Performance */}
                    {!showForecastPhase && (
                        <div
                            style={{
                                position: 'absolute',
                                inset: 0,
                                display: 'flex',
                                flexDirection: isVertical ? 'column' : 'row',
                                gap: 20,
                                opacity: 1 - analyticsExitP,
                                transform: `translate3d(0, ${analyticsExitP * -18}px, 0)`,
                            }}
                        >
                            <div
                                style={{
                                    flex: isVertical ? 1.1 : 1.45,
                                    backgroundColor: palette.paperCard,
                                    borderRadius: 18,
                                    border: `1px solid ${palette.paperBorder}`,
                                    padding: isVertical ? 24 : 28,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                }}
                            >
                                <div
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                    }}
                                >
                                    <div>
                                        <div
                                            style={{
                                                fontFamily: typography.display,
                                                fontSize: 22,
                                                fontWeight: 700,
                                                color: palette.inkDark,
                                            }}
                                        >
                                            12-Month Net Revenue & Gross Profit
                                        </div>
                                        <div
                                            style={{
                                                fontFamily: typography.mono,
                                                fontSize: 12,
                                                color: palette.inkMuted,
                                                marginTop: 2,
                                            }}
                                        >
                                            CSV INGESTED · NORMALIZED WITH EXACT
                                            DECIMAL PRECISION
                                        </div>
                                    </div>
                                    <div
                                        style={{
                                            display: 'flex',
                                            gap: 14,
                                            fontFamily: typography.mono,
                                            fontSize: 12,
                                            color: palette.inkMuted,
                                        }}
                                    >
                                        <span>■ REVENUE</span>
                                        <span
                                            style={{ color: palette.emerald }}
                                        >
                                            ■ GROSS PROFIT
                                        </span>
                                    </div>
                                </div>
                                <MonthlyRevenueChart
                                    startFrame={42}
                                    width={isVertical ? 840 : 940}
                                    height={isVertical ? 360 : 375}
                                />
                            </div>

                            <div
                                style={{
                                    flex: 0.9,
                                    backgroundColor: palette.paperCard,
                                    borderRadius: 18,
                                    border: `1px solid ${palette.paperBorder}`,
                                    padding: isVertical ? 24 : 28,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                }}
                            >
                                <div>
                                    <div
                                        style={{
                                            fontFamily: typography.display,
                                            fontSize: 22,
                                            fontWeight: 700,
                                            color: palette.inkDark,
                                        }}
                                    >
                                        Product Performance Matrix
                                    </div>
                                    <div
                                        style={{
                                            fontFamily: typography.mono,
                                            fontSize: 12,
                                            color: palette.inkMuted,
                                            marginTop: 2,
                                        }}
                                    >
                                        REVENUE VS. PROFIT MARGIN (DEMO CATALOG)
                                    </div>
                                </div>
                                <TopProductBars startFrame={72} />
                            </div>
                        </div>
                    )}

                    {/* Phase B: Statistical Forecast Band + Real Strategic Report Reveal */}
                    {showForecastPhase && (
                        <div
                            style={{
                                position: 'absolute',
                                inset: 0,
                                display: 'flex',
                                flexDirection: isVertical ? 'column' : 'row',
                                gap: 20,
                                opacity: forecastPhaseP,
                                transform: `translate3d(0, ${(1 - forecastPhaseP) * 26}px, 0)`,
                            }}
                        >
                            <div
                                style={{
                                    flex: 1.15,
                                    backgroundColor: palette.paperCard,
                                    borderRadius: 18,
                                    border: `1px solid ${palette.paperBorder}`,
                                    padding: isVertical ? 22 : 28,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    justifyContent: 'space-between',
                                }}
                            >
                                <div>
                                    <div
                                        style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            gap: 10,
                                        }}
                                    >
                                        <div
                                            style={{
                                                fontFamily: typography.display,
                                                fontSize: 22,
                                                fontWeight: 700,
                                                color: palette.inkDark,
                                            }}
                                        >
                                            Weekly Statistical Forecast Baseline
                                        </div>
                                        <span
                                            style={{
                                                fontFamily: typography.mono,
                                                fontSize: 11,
                                                fontWeight: 700,
                                                color: palette.forest,
                                                backgroundColor: '#E5ECE2',
                                                padding: '4px 10px',
                                                borderRadius: 99,
                                            }}
                                        >
                                            NOT GUARANTEED
                                        </span>
                                    </div>
                                    <div
                                        style={{
                                            fontFamily: typography.mono,
                                            fontSize: 12,
                                            color: palette.inkMuted,
                                            marginTop: 4,
                                        }}
                                    >
                                        {metricsData.forecast.modelLabel.toUpperCase()}{' '}
                                        · {metricsData.forecast.eligibleWeeks}{' '}
                                        CONFIRMED WEEKS · HOLDOUT ERROR RANGE
                                    </div>
                                </div>
                                <ForecastProjectionChart
                                    startFrame={295}
                                    width={isVertical ? 840 : 820}
                                    height={isVertical ? 290 : 335}
                                />
                            </div>

                            <div style={{ flex: 0.95 }}>
                                <BrowserFrame
                                    src="assets/captures/ui-report-matrix.png"
                                    title="Strategic Report · Section 07"
                                    badge="PUBLISHED PLAN"
                                    theme="light"
                                />
                            </div>
                        </div>
                    )}
                </div>

                {/* Bottom Punch Headlines */}
                <div
                    style={{
                        backgroundColor: palette.forestDeep,
                        borderRadius: 16,
                        padding: isVertical ? '22px 26px' : '18px 30px',
                        display: 'flex',
                        flexDirection: isVertical ? 'column' : 'row',
                        justifyContent: 'space-between',
                        alignItems: isVertical ? 'flex-start' : 'center',
                        gap: 12,
                        opacity: punch1P,
                        transform: `translate3d(0, ${(1 - punch1P) * 18}px, 0)`,
                    }}
                >
                    <MaskedReveal startFrame={390} durationFrames={22}>
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: isVertical ? 34 : 36,
                                fontWeight: 700,
                                color: palette.cream,
                                letterSpacing: '-0.02em',
                            }}
                        >
                            {copy.dataTextA}
                        </div>
                    </MaskedReveal>
                    <MaskedReveal startFrame={448} durationFrames={24}>
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: isVertical ? 36 : 38,
                                fontWeight: 700,
                                color: palette.mintBright,
                                letterSpacing: '-0.02em',
                                opacity: punch2P,
                            }}
                        >
                            {copy.dataTextB}
                        </div>
                    </MaskedReveal>
                </div>
            </AbsoluteFill>
        </AbsoluteFill>
    );
};

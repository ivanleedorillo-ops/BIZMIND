import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import metricsData from '../data/captured-metrics.json';
import { EASE_EDITORIAL, progressBetween } from './motion';

const { palette, typography } = SHOWCASE_CONFIG;

export const MonthlyRevenueChart: React.FC<{
    startFrame?: number;
    width?: number;
    height?: number;
    dark?: boolean;
}> = ({ startFrame = 0, width = 760, height = 280, dark = false }) => {
    const frame = useCurrentFrame();
    const series = metricsData.monthlySeries;
    const maxVal = Math.max(...series.map((s) => s.revenue), 85000);
    const padL = 56;
    const padR = 20;
    const padT = 22;
    const padB = 34;
    const chartW = width - padL - padR;
    const chartH = height - padT - padB;
    const gap = 10;
    const barW = (chartW - gap * (series.length - 1)) / series.length;

    const gridColor = dark
        ? 'rgba(184, 192, 185, 0.14)'
        : 'rgba(30, 42, 35, 0.09)';
    const labelColor = dark ? palette.creamMuted : palette.inkMuted;

    // Animated trendline path connecting revenue tops
    const lineProgress = progressBetween(
        frame,
        startFrame + 16,
        40,
        EASE_EDITORIAL,
    );
    const points = series.map((d, i) => {
        const x = padL + i * (barW + gap) + barW / 2;
        const y = padT + chartH * (1 - d.revenue / maxVal);
        return { x, y, ...d };
    });
    const pathD = points
        .map(
            (pt, i) =>
                `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
        )
        .join(' ');

    return (
        <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            style={{ display: 'block', overflow: 'visible' }}
        >
            {[0, 0.25, 0.5, 0.75, 1].map((t, idx) => {
                const y = padT + chartH * (1 - t);
                const valK = Math.round((maxVal * t) / 1000);
                return (
                    <g key={idx}>
                        <line
                            x1={padL}
                            y1={y}
                            x2={width - padR}
                            y2={y}
                            stroke={gridColor}
                            strokeWidth="1"
                        />
                        <text
                            x={padL - 10}
                            y={y + 4}
                            textAnchor="end"
                            fill={labelColor}
                            fontFamily={typography.mono}
                            fontSize={11}
                        >
                            {valK}K
                        </text>
                    </g>
                );
            })}

            {series.map((d, i) => {
                const barP = progressBetween(
                    frame,
                    startFrame + i * 2.2,
                    24,
                    EASE_EDITORIAL,
                );
                const revH = (d.revenue / maxVal) * chartH * barP;
                const profH = (d.grossProfit / maxVal) * chartH * barP;
                const x = padL + i * (barW + gap);
                const yRev = padT + chartH - revH;
                const yProf = padT + chartH - profH;
                const monthShort = d.month.slice(5);
                return (
                    <g key={d.month}>
                        <rect
                            x={x}
                            y={yRev}
                            width={barW}
                            height={Math.max(0, revH)}
                            rx={4}
                            fill={dark ? '#3F654E' : '#45654E'}
                            opacity={0.92}
                        />
                        <rect
                            x={x + barW * 0.22}
                            y={yProf}
                            width={barW * 0.56}
                            height={Math.max(0, profH)}
                            rx={3}
                            fill={palette.emerald}
                        />
                        <text
                            x={x + barW / 2}
                            y={height - 10}
                            textAnchor="middle"
                            fill={labelColor}
                            fontFamily={typography.mono}
                            fontSize={11}
                        >
                            M{monthShort}
                        </text>
                    </g>
                );
            })}

            <path
                d={pathD}
                fill="none"
                stroke={palette.sand}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={100 * (1 - lineProgress)}
            />
        </svg>
    );
};

export const ForecastProjectionChart: React.FC<{
    startFrame?: number;
    width?: number;
    height?: number;
    dark?: boolean;
}> = ({ startFrame = 0, width = 760, height = 220, dark = false }) => {
    const frame = useCurrentFrame();
    const hist = metricsData.forecast.recentHistory;
    const proj = metricsData.forecast.projection;
    const totalPts = hist.length + proj.length;
    const maxVal = 15000;
    const padL = 52;
    const padR = 20;
    const padT = 18;
    const padB = 30;
    const chartW = width - padL - padR;
    const chartH = height - padT - padB;
    const stepX = chartW / (totalPts - 1);

    const histP = progressBetween(frame, startFrame, 28, EASE_EDITORIAL);
    const bandP = progressBetween(frame, startFrame + 22, 26, EASE_EDITORIAL);

    const xAt = (idx: number) => padL + idx * stepX;
    const yAt = (val: number) =>
        padT + chartH * (1 - Math.min(val, maxVal) / maxVal);

    const histPath = hist
        .map(
            (pt, i) =>
                `${i === 0 ? 'M' : 'L'} ${xAt(i).toFixed(1)} ${yAt(pt.value).toFixed(1)}`,
        )
        .join(' ');

    const lastHistIdx = hist.length - 1;
    const projPath = [
        `M ${xAt(lastHistIdx).toFixed(1)} ${yAt(hist[lastHistIdx].value).toFixed(1)}`,
        ...proj.map(
            (pt, i) =>
                `L ${xAt(hist.length + i).toFixed(1)} ${yAt(pt.value).toFixed(1)}`,
        ),
    ].join(' ');

    // Upper + lower holdout error band polygon
    const upperPts = [
        `${xAt(lastHistIdx).toFixed(1)},${yAt(hist[lastHistIdx].value).toFixed(1)}`,
        ...proj.map(
            (pt, i) =>
                `${xAt(hist.length + i).toFixed(1)},${yAt(pt.upper ?? pt.value).toFixed(1)}`,
        ),
    ];
    const lowerPts = [...proj].reverse().map((pt, revIdx) => {
        const idx = hist.length + (proj.length - 1 - revIdx);
        return `${xAt(idx).toFixed(1)},${yAt(pt.lower ?? pt.value).toFixed(1)}`;
    });
    const bandPolygon = [...upperPts, ...lowerPts].join(' ');
    const gridColor = dark ? 'rgba(184,192,185,0.14)' : 'rgba(30,42,35,0.09)';
    const labelColor = dark ? palette.creamMuted : palette.inkMuted;

    return (
        <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            style={{ display: 'block' }}
        >
            {[0, 5000, 10000, 15000].map((v) => {
                const y = yAt(v);
                return (
                    <g key={v}>
                        <line
                            x1={padL}
                            y1={y}
                            x2={width - padR}
                            y2={y}
                            stroke={gridColor}
                            strokeWidth="1"
                        />
                        <text
                            x={padL - 8}
                            y={y + 4}
                            textAnchor="end"
                            fill={labelColor}
                            fontFamily={typography.mono}
                            fontSize={11}
                        >
                            {v / 1000}K
                        </text>
                    </g>
                );
            })}

            {/* Cutoff vertical guide */}
            <line
                x1={xAt(lastHistIdx)}
                y1={padT}
                x2={xAt(lastHistIdx)}
                y2={padT + chartH}
                stroke={palette.sand}
                strokeDasharray="4 4"
                strokeWidth="1.5"
                opacity={bandP}
            />

            {/* Holdout error band */}
            <polygon
                points={bandPolygon}
                fill={palette.emerald}
                opacity={0.18 * bandP}
            />

            {/* Confirmed actuals */}
            <path
                d={histPath}
                fill="none"
                stroke={dark ? palette.mint : palette.forest}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
                pathLength={100}
                strokeDasharray="100"
                strokeDashoffset={100 * (1 - histP)}
            />

            {/* Statistical projection (dashed — clearly non-guaranteed baseline) */}
            <path
                d={projPath}
                fill="none"
                stroke={palette.emerald}
                strokeWidth="3"
                strokeDasharray="7 5"
                opacity={bandP}
            />

            {proj.map((pt, i) => (
                <circle
                    key={pt.label}
                    cx={xAt(hist.length + i)}
                    cy={yAt(pt.value)}
                    r={interpolate(bandP, [0, 1], [0, 4.5])}
                    fill={palette.emerald}
                />
            ))}

            <text
                x={xAt(lastHistIdx) + 8}
                y={padT + 12}
                fill={palette.emerald}
                fontFamily={typography.mono}
                fontSize={11}
                fontWeight={600}
                opacity={bandP}
            >
                4-WK BASELINE + HOLDOUT ERROR RANGE
            </text>
        </svg>
    );
};

export const TopProductBars: React.FC<{
    startFrame?: number;
    dark?: boolean;
}> = ({ startFrame = 0, dark = false }) => {
    const frame = useCurrentFrame();
    const products = metricsData.topProducts.slice(0, 4);
    const maxRev = Math.max(...products.map((p) => p.revenue), 200000);

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 22,
                flex: 1,
                justifyContent: 'center',
            }}
        >
            {products.map((p, idx) => {
                const prog = progressBetween(
                    frame,
                    startFrame + idx * 5,
                    22,
                    EASE_EDITORIAL,
                );
                const revPct = (p.revenue / maxRev) * 100 * prog;
                const profPct = (p.grossProfit / maxRev) * 100 * prog;
                return (
                    <div
                        key={p.name}
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 4,
                        }}
                    >
                        <div
                            style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontFamily: typography.display,
                                fontSize: 15,
                                fontWeight: 600,
                                color: dark ? palette.cream : palette.inkDark,
                            }}
                        >
                            <span>{p.name}</span>
                            <span
                                style={{
                                    fontFamily: typography.mono,
                                    fontSize: 13,
                                    color: dark ? palette.mint : palette.sage,
                                }}
                            >
                                {p.marginPct.toFixed(1)}% margin
                            </span>
                        </div>
                        <div
                            style={{
                                height: 10,
                                borderRadius: 99,
                                backgroundColor: dark
                                    ? 'rgba(255,255,255,0.08)'
                                    : '#E5E0D5',
                                overflow: 'hidden',
                                position: 'relative',
                            }}
                        >
                            <div
                                style={{
                                    position: 'absolute',
                                    inset: 0,
                                    width: `${revPct}%`,
                                    backgroundColor: dark
                                        ? '#4E755D'
                                        : '#45654E',
                                    borderRadius: 99,
                                }}
                            />
                            <div
                                style={{
                                    position: 'absolute',
                                    inset: 0,
                                    width: `${profPct}%`,
                                    backgroundColor: palette.emerald,
                                    borderRadius: 99,
                                }}
                            />
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

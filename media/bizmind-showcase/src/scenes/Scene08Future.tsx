import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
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
} from '../components/Typography';

const { palette, typography, copy } = SHOWCASE_CONFIG;

interface FutureChapter {
    statement: string;
    domain: string;
    pills: readonly string[];
    accent: string;
    visualKind: 'ingestion' | 'research' | 'predict' | 'strategy' | 'connect';
}

const FUTURE_CHAPTERS: readonly FutureChapter[] = [
    {
        statement: 'UNDERSTAND MORE.',
        domain: 'UNIVERSAL BUSINESS DATA INTELLIGENCE',
        pills: [
            'CSV & SPREADSHEETS',
            'PDF DOCUMENTS',
            'IMAGE EXTRACTION',
            'AUTO-STRUCTURING',
        ],
        accent: '#77D9AE',
        visualKind: 'ingestion',
    },
    {
        statement: 'RESEARCH SMARTER.',
        domain: 'EXPANDED AI WORKFORCE & MARKET INTELLIGENCE',
        pills: [
            'SALES TEAMS',
            'MARKET RESEARCH',
            'TREND MONITORING',
            'COMPETITOR INSIGHTS',
        ],
        accent: '#82A8C9',
        visualKind: 'research',
    },
    {
        statement: 'ANALYZE DEEPER.',
        domain: 'ADVANCED PREDICTIVE ANALYTICS',
        pills: [
            'SEASONAL PATTERNS',
            'RISK DETECTION',
            'SCENARIO MODELING',
            'PROFITABILITY DEPTH',
        ],
        accent: '#D6B47E',
        visualKind: 'predict',
    },
    {
        statement: 'PLAN BETTER.',
        domain: 'INTELLIGENT STRATEGY & DECISION SUPPORT',
        pills: [
            'MODEL-AWARE PLANS',
            'CUSTOMER RETENTION',
            'CONCENTRATION RISK',
            'TRANSPARENT LIMITS',
        ],
        accent: '#B797BD',
        visualKind: 'strategy',
    },
    {
        statement: 'CONNECT EVERYTHING.',
        domain: 'CONNECTED INTELLIGENCE & LIVING HEADQUARTERS',
        pills: [
            'DATABASE SYNC',
            'CONTINUOUS MONITORING',
            'EXPANDED PIXEL HQ',
            'REAL-TIME VISIBILITY',
        ],
        accent: '#42B585',
        visualKind: 'connect',
    },
];

const ConceptVisual: React.FC<{
    kind: FutureChapter['visualKind'];
    localFrame: number;
    accent: string;
    isVertical: boolean;
}> = ({ kind, localFrame, accent, isVertical }) => {
    const p = progressBetween(localFrame, 8, 36, EASE_EDITORIAL);
    const pulse = progressBetween(localFrame, 32, 68, EASE_EDITORIAL);
    const boxH = isVertical ? 'auto' : 380;

    if (kind === 'ingestion') {
        const sources = [
            { tag: 'CSV', desc: 'Sales Ledger' },
            { tag: 'XLSX', desc: 'Workbook' },
            { tag: 'PDF', desc: 'Invoice / Statement' },
            { tag: 'IMG', desc: 'Receipt Capture' },
        ];
        return (
            <div
                style={{
                    minHeight: isVertical ? 480 : 380,
                    display: 'flex',
                    flexDirection: isVertical ? 'column' : 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 24,
                    padding: 28,
                }}
            >
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(2, 1fr)',
                        gap: 14,
                        flex: 1,
                        width: '100%',
                    }}
                >
                    {sources.map((s, i) => {
                        const sp = progressBetween(localFrame, 6 + i * 7, 22);
                        return (
                            <div
                                key={s.tag}
                                style={{
                                    backgroundColor: 'rgba(255,255,255,0.05)',
                                    border: `1.5px solid ${accent}55`,
                                    borderRadius: 14,
                                    padding: '18px 20px',
                                    opacity: sp,
                                    transform: `translate3d(${(1 - sp) * -20}px, 0, 0)`,
                                }}
                            >
                                <div
                                    style={{
                                        fontFamily: typography.mono,
                                        fontSize: 20,
                                        fontWeight: 700,
                                        color: accent,
                                    }}
                                >
                                    {s.tag}
                                </div>
                                <div
                                    style={{
                                        fontFamily: typography.display,
                                        fontSize: 16,
                                        color: palette.creamMuted,
                                        marginTop: 4,
                                    }}
                                >
                                    {s.desc}
                                </div>
                            </div>
                        );
                    })}
                </div>
                <div
                    style={{
                        fontFamily: typography.mono,
                        fontSize: 28,
                        color: accent,
                        opacity: pulse,
                    }}
                >
                    {isVertical ? '↓' : '→'}
                </div>
                <div
                    style={{
                        flex: 0.9,
                        width: '100%',
                        backgroundColor: 'rgba(29,74,59,0.55)',
                        border: `2px solid ${accent}`,
                        borderRadius: 16,
                        padding: 24,
                        opacity: pulse,
                        transform: `scale(${interpolate(pulse, [0, 1], [0.92, 1])})`,
                    }}
                >
                    <div
                        style={{
                            fontFamily: typography.mono,
                            fontSize: 13,
                            color: palette.mintBright,
                            letterSpacing: '0.12em',
                        }}
                    >
                        UNIFIED BUSINESS SCHEMA
                    </div>
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 10,
                            marginTop: 16,
                        }}
                    >
                        {[
                            'Normalized Records',
                            'Verified Provenance',
                            'Ready for Analysis',
                        ].map((line) => (
                            <div
                                key={line}
                                style={{
                                    height: 34,
                                    borderRadius: 8,
                                    backgroundColor: 'rgba(255,255,255,0.08)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    padding: '0 14px',
                                    fontFamily: typography.display,
                                    fontSize: 15,
                                    color: palette.cream,
                                }}
                            >
                                ✓ &nbsp;{line}
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        );
    }

    if (kind === 'research') {
        const teams = [
            { name: 'Sales Intelligence', sub: 'Internal revenue & margins' },
            { name: 'Market Research', sub: 'Industry shifts & demand' },
            { name: 'Marketing Strategy', sub: 'Positioning & campaigns' },
            { name: 'Competitor Watch', sub: 'Opportunity discovery' },
        ];
        return (
            <div
                style={{
                    height: boxH,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: 18,
                    padding: 28,
                    alignContent: 'center',
                }}
            >
                {teams.map((t, i) => {
                    const tp = progressBetween(localFrame, 8 + i * 8, 24);
                    return (
                        <div
                            key={t.name}
                            style={{
                                backgroundColor: 'rgba(255,255,255,0.05)',
                                border: `1.5px solid ${i === 1 ? accent : 'rgba(166,187,152,0.28)'}`,
                                borderRadius: 16,
                                padding: 22,
                                opacity: tp,
                                transform: `translate3d(0, ${(1 - tp) * 24}px, 0)`,
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                }}
                            >
                                <span
                                    style={{
                                        fontFamily: typography.mono,
                                        fontSize: 12,
                                        color: accent,
                                        letterSpacing: '0.1em',
                                    }}
                                >
                                    TEAM 0{i + 1}
                                </span>
                                <span
                                    style={{
                                        width: 9,
                                        height: 9,
                                        borderRadius: 99,
                                        backgroundColor: accent,
                                    }}
                                />
                            </div>
                            <div
                                style={{
                                    fontFamily: typography.display,
                                    fontSize: 22,
                                    fontWeight: 700,
                                    color: palette.cream,
                                    marginTop: 8,
                                }}
                            >
                                {t.name}
                            </div>
                            <div
                                style={{
                                    fontFamily: typography.display,
                                    fontSize: 15,
                                    color: palette.creamMuted,
                                    marginTop: 4,
                                }}
                            >
                                {t.sub}
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    }

    if (kind === 'predict') {
        return (
            <div
                style={{
                    height: boxH,
                    padding: 28,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontFamily: typography.mono,
                        fontSize: 13,
                        color: accent,
                    }}
                >
                    <span>SEASONAL WAVE & SCENARIO ENVELOPE (CONCEPT)</span>
                    <span>RISK · MARGIN · UNCERTAINTY</span>
                </div>
                <svg
                    width="100%"
                    height="230"
                    viewBox="0 0 760 230"
                    preserveAspectRatio="none"
                >
                    {/* Upper growth scenario */}
                    <path
                        d="M 20 170 C 120 130, 180 155, 280 110 C 370 72, 460 115, 560 55 C 630 28, 690 42, 740 24"
                        fill="none"
                        stroke={palette.mintBright}
                        strokeWidth="3"
                        strokeDasharray="6 6"
                        opacity={pulse}
                    />
                    {/* Baseline seasonal curve */}
                    <path
                        d="M 20 170 C 120 130, 180 155, 280 120 C 370 92, 460 132, 560 92 C 630 74, 690 88, 740 72"
                        fill="none"
                        stroke={accent}
                        strokeWidth="4"
                        pathLength={100}
                        strokeDasharray="100"
                        strokeDashoffset={100 * (1 - p)}
                    />
                    {/* Conservative floor */}
                    <path
                        d="M 20 170 C 120 130, 180 155, 280 136 C 370 122, 460 156, 560 136 C 630 128, 690 142, 740 132"
                        fill="none"
                        stroke="rgba(184,192,185,0.55)"
                        strokeWidth="2.5"
                        strokeDasharray="4 6"
                        opacity={pulse}
                    />
                </svg>
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, 1fr)',
                        gap: 14,
                    }}
                >
                    {[
                        'Seasonal Recognition',
                        'Early Risk Signals',
                        'Scenario Bounds',
                    ].map((k) => (
                        <div
                            key={k}
                            style={{
                                backgroundColor: 'rgba(255,255,255,0.05)',
                                borderRadius: 10,
                                padding: '10px 14px',
                                fontFamily: typography.mono,
                                fontSize: 12,
                                color: palette.cream,
                                textAlign: 'center',
                            }}
                        >
                            {k}
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (kind === 'strategy') {
        const pillars = [
            {
                title: 'Business-Model Awareness',
                desc: 'Tailored to retail, F&B, services & commerce',
            },
            {
                title: 'Customer & Product Segments',
                desc: 'Retention tracking & concentration risk flags',
            },
            {
                title: 'Evidence-First Validation',
                desc: 'Explicit limitations & uncertainty disclosure',
            },
        ];
        return (
            <div
                style={{
                    height: boxH,
                    padding: 28,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 16,
                }}
            >
                {pillars.map((pil, i) => {
                    const pp = progressBetween(localFrame, 8 + i * 10, 24);
                    return (
                        <div
                            key={pil.title}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                backgroundColor: 'rgba(255,255,255,0.05)',
                                borderLeft: `4px solid ${accent}`,
                                borderRadius: '0 14px 14px 0',
                                padding: '18px 22px',
                                opacity: pp,
                                transform: `translate3d(${(1 - pp) * 28}px, 0, 0)`,
                            }}
                        >
                            <div>
                                <div
                                    style={{
                                        fontFamily: typography.display,
                                        fontSize: 22,
                                        fontWeight: 700,
                                        color: palette.cream,
                                    }}
                                >
                                    {pil.title}
                                </div>
                                <div
                                    style={{
                                        fontFamily: typography.display,
                                        fontSize: 16,
                                        color: palette.creamMuted,
                                        marginTop: 4,
                                    }}
                                >
                                    {pil.desc}
                                </div>
                            </div>
                            <span
                                style={{
                                    fontFamily: typography.mono,
                                    fontSize: 12,
                                    color: accent,
                                    fontWeight: 700,
                                }}
                            >
                                CONCEPT
                            </span>
                        </div>
                    );
                })}
            </div>
        );
    }

    // kind === 'connect'
    const nodes = [
        'POS Systems',
        'Business Databases',
        'Automated Sync',
        'Expanded Living HQ',
    ];
    return (
        <div
            style={{
                height: boxH,
                padding: 28,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                gap: 22,
            }}
        >
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, 1fr)',
                    gap: 16,
                }}
            >
                {nodes.map((node, i) => {
                    const np = progressBetween(localFrame, 8 + i * 8, 22);
                    return (
                        <div
                            key={node}
                            style={{
                                backgroundColor:
                                    i === 3
                                        ? 'rgba(66,181,133,0.18)'
                                        : 'rgba(255,255,255,0.05)',
                                border: `1.5px solid ${i === 3 ? accent : 'rgba(166,187,152,0.28)'}`,
                                borderRadius: 14,
                                padding: '22px 20px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                opacity: np,
                                transform: `scale(${interpolate(np, [0, 1], [0.94, 1])})`,
                            }}
                        >
                            <span
                                style={{
                                    fontFamily: typography.display,
                                    fontSize: 20,
                                    fontWeight: 700,
                                    color: palette.cream,
                                }}
                            >
                                {node}
                            </span>
                            <span
                                style={{
                                    width: 10,
                                    height: 10,
                                    borderRadius: 99,
                                    backgroundColor: accent,
                                }}
                            />
                        </div>
                    );
                })}
            </div>
            <div
                style={{
                    height: 4,
                    borderRadius: 99,
                    backgroundColor: 'rgba(255,255,255,0.1)',
                    overflow: 'hidden',
                }}
            >
                <div
                    style={{
                        width: `${pulse * 100}%`,
                        height: '100%',
                        backgroundColor: accent,
                    }}
                />
            </div>
            <div
                style={{
                    fontFamily: typography.mono,
                    fontSize: 13,
                    color: palette.mint,
                    textAlign: 'center',
                    letterSpacing: '0.12em',
                    opacity: pulse,
                }}
            >
                CONTINUOUS MONITORING · LESS MANUAL WORK · DEEPER VISIBILITY
            </div>
        </div>
    );
};

/**
 * SCENE 08 — THE FUTURE OF BIZMIND (47–61s)
 * Bold ambitious vision clearly marked FUTURE CONCEPT · EXPLORING THE POSSIBILITIES.
 * ZERO version numbers, ZERO release dates, ZERO roadmap language.
 */
export const Scene08Future: React.FC = () => {
    const frame = useCurrentFrame();
    const { isVertical, safe, fps } = useLayout();

    const introEnd = Math.round(2.15 * fps); // ~129 frames
    const chapterLen = Math.round(2.35 * fps); // ~141 frames per concept chapter
    const inChapters = frame >= introEnd;
    const chapterIdx = inChapters
        ? Math.min(
              FUTURE_CHAPTERS.length - 1,
              Math.floor((frame - introEnd) / chapterLen),
          )
        : -1;
    const chapterLocal = inChapters ? (frame - introEnd) % chapterLen : 0;

    const introOut = progressBetween(frame, introEnd - 14, 14, EASE_EDITORIAL);
    const chapter = chapterIdx >= 0 ? FUTURE_CHAPTERS[chapterIdx] : null;
    const chapterEnter = progressBetween(chapterLocal, 0, 22, EASE_IMPACT);

    return (
        <AbsoluteFill
            style={{
                background: `radial-gradient(circle at 78% 22%, #1D2D25 0%, #111815 72%)`,
                overflow: 'hidden',
            }}
        >
            <AbsoluteFill
                style={{
                    padding: `${safe.top}px ${safe.right}px ${safe.bottom}px ${safe.left}px`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: 24,
                }}
            >
                {/* Persistent Honest Concept Header */}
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
                        label={copy.futureBadge}
                        tone="concept"
                        startFrame={2}
                    />
                    {inChapters && (
                        <div style={{ display: 'flex', gap: 8 }}>
                            {FUTURE_CHAPTERS.map((c, idx) => (
                                <div
                                    key={c.statement}
                                    style={{
                                        width: idx === chapterIdx ? 42 : 16,
                                        height: 6,
                                        borderRadius: 99,
                                        backgroundColor:
                                            idx === chapterIdx
                                                ? c.accent
                                                : 'rgba(255,255,255,0.2)',
                                    }}
                                />
                            ))}
                        </div>
                    )}
                </div>

                {/* PHASE A (0–2.15s): Vision Question */}
                {!inChapters && (
                    <div
                        style={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                            alignItems: isVertical ? 'flex-start' : 'center',
                            textAlign: isVertical ? 'left' : 'center',
                            gap: 24,
                            opacity: 1 - introOut,
                            transform: `scale(${interpolate(introOut, [0, 1], [1, 0.94])})`,
                        }}
                    >
                        <MaskedReveal startFrame={8} durationFrames={26}>
                            <div
                                style={{
                                    fontFamily: typography.display,
                                    fontSize: isVertical ? 84 : 102,
                                    fontWeight: 700,
                                    color: palette.cream,
                                    letterSpacing: '-0.03em',
                                    lineHeight: 1.02,
                                }}
                            >
                                {copy.futureIntro}
                            </div>
                        </MaskedReveal>
                        <EditorialRule
                            width={isVertical ? 240 : 380}
                            color={palette.sand}
                            startFrame={32}
                            durationFrames={24}
                            height={3}
                        />
                        <MaskedReveal startFrame={38} durationFrames={24}>
                            <div
                                style={{
                                    fontFamily: typography.mono,
                                    fontSize: isVertical ? 18 : 19,
                                    color: '#D6C6A8',
                                    letterSpacing: '0.14em',
                                }}
                            >
                                CONCEPTUAL DIRECTIONS · NOT YET BUILT
                            </div>
                        </MaskedReveal>
                    </div>
                )}

                {/* PHASE B (2.15–14s): 5 Focused Cinematic Concept Chapters */}
                {inChapters && chapter && (
                    <div
                        style={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: isVertical ? 'column' : 'row',
                            alignItems: 'center',
                            justifyContent: isVertical
                                ? 'center'
                                : 'space-between',
                            gap: isVertical ? 40 : 52,
                            opacity: chapterEnter,
                            transform: `translate3d(0, ${(1 - chapterEnter) * 22}px, 0)`,
                        }}
                    >
                        <div
                            style={{
                                flex: isVertical ? '0 0 auto' : '1 1 46%',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 20,
                                width: '100%',
                            }}
                        >
                            <div
                                style={{
                                    fontFamily: typography.mono,
                                    fontSize: 15,
                                    fontWeight: 700,
                                    color: chapter.accent,
                                    letterSpacing: '0.14em',
                                }}
                            >
                                {chapter.domain}
                            </div>
                            <div
                                style={{
                                    fontFamily: typography.display,
                                    fontSize: isVertical ? 82 : 94,
                                    fontWeight: 700,
                                    color: palette.cream,
                                    letterSpacing: '-0.035em',
                                    lineHeight: 0.96,
                                }}
                            >
                                {chapter.statement}
                            </div>
                            <div
                                style={{
                                    width: 220,
                                    height: 3,
                                    backgroundColor: chapter.accent,
                                }}
                            />
                            <div
                                style={{
                                    display: 'flex',
                                    flexWrap: 'wrap',
                                    gap: 10,
                                    marginTop: 6,
                                }}
                            >
                                {chapter.pills.map((pill) => (
                                    <span
                                        key={pill}
                                        style={{
                                            fontFamily: typography.mono,
                                            fontSize: isVertical ? 14 : 13,
                                            fontWeight: 600,
                                            color: palette.cream,
                                            backgroundColor:
                                                'rgba(255,255,255,0.06)',
                                            border: `1px solid ${chapter.accent}55`,
                                            padding: '8px 14px',
                                            borderRadius: 8,
                                            letterSpacing: '0.08em',
                                        }}
                                    >
                                        {pill}
                                    </span>
                                ))}
                            </div>
                        </div>

                        <div
                            style={{
                                flex: isVertical ? '0 0 auto' : '1 1 54%',
                                width: '100%',
                                backgroundColor: 'rgba(20, 27, 23, 0.85)',
                                border: `1.5px solid ${chapter.accent}44`,
                                borderRadius: 22,
                                boxShadow: '0 28px 80px rgba(0,0,0,0.45)',
                            }}
                        >
                            <ConceptVisual
                                kind={chapter.visualKind}
                                localFrame={chapterLocal}
                                accent={chapter.accent}
                                isVertical={isVertical}
                            />
                        </div>
                    </div>
                )}

                {/* Grounded Disclaimer Footer */}
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontFamily: typography.mono,
                        fontSize: 13,
                        color: 'rgba(230, 207, 168, 0.78)',
                        letterSpacing: '0.1em',
                        flexWrap: 'wrap',
                        gap: 10,
                    }}
                >
                    <span>FUTURE CONCEPT PREVIEW</span>
                    <span>
                        EXPLORING DIRECTIONS · SUBJECT TO RESEARCH & VALIDATION
                    </span>
                </div>
            </AbsoluteFill>
        </AbsoluteFill>
    );
};

import React from 'react';
import { AbsoluteFill, Img, staticFile } from 'remotion';
import { BrandMark } from '../components/BrandMark';
import { PixelAgentAvatar, SHOWCASE_AGENTS } from '../components/PixelAgent';
import { SHOWCASE_CONFIG } from '../config/showcase.config';

const { palette, typography } = SHOWCASE_CONFIG;

/**
 * Custom 1920x1080 branded poster thumbnail for the BIZMIND landing page video player.
 * Keeps the exact center clear for the prominent Play button overlay.
 */
export const PosterThumbnail: React.FC = () => {
    return (
        <AbsoluteFill
            style={{
                backgroundColor: palette.charcoalDeep,
                overflow: 'hidden',
            }}
        >
            {/* Authentic Isometric Pixel AI Headquarters background */}
            <Img
                src={staticFile('assets/captures/hq-office-canvas.png')}
                style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    imageRendering: 'pixelated',
                    transform: 'scale(1.12) translate3d(3%, 2%, 0)',
                }}
            />

            {/* Editorial contrast gradient keeping top-left branding & bottom strip ultra-crisp */}
            <div
                style={{
                    position: 'absolute',
                    inset: 0,
                    background:
                        'linear-gradient(180deg, rgba(18,24,20,0.92) 0%, rgba(18,24,20,0.48) 34%, rgba(18,24,20,0.38) 64%, rgba(18,24,20,0.94) 100%)',
                }}
            />

            <AbsoluteFill
                style={{
                    padding: '62px 76px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                }}
            >
                {/* Top Branding Bar */}
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 18,
                        }}
                    >
                        <BrandMark
                            size={64}
                            startFrame={-60}
                            showWordmark
                            variant="dark"
                        />
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: 64,
                                fontWeight: 700,
                                letterSpacing: '-0.025em',
                                color: palette.cream,
                                lineHeight: 1.0,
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
                    </div>

                    <div
                        style={{
                            padding: '10px 20px',
                            borderRadius: 999,
                            backgroundColor: 'rgba(20, 25, 22, 0.84)',
                            border: '1px solid rgba(119, 217, 174, 0.36)',
                            fontFamily: typography.mono,
                            fontSize: 15,
                            fontWeight: 600,
                            letterSpacing: '0.14em',
                            color: palette.mintBright,
                            textTransform: 'uppercase',
                        }}
                    >
                        PRODUCT SHOWCASE · 1:12
                    </div>
                </div>

                {/* Bottom Authentic Workforce & Identity Strip */}
                <div
                    style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-end',
                        gap: 24,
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
                                fontFamily: typography.mono,
                                fontSize: 16,
                                fontWeight: 600,
                                letterSpacing: '0.16em',
                                color: palette.mint,
                                textTransform: 'uppercase',
                            }}
                        >
                            AI-POWERED BUSINESS STRATEGIST · PIXEL AI
                            HEADQUARTERS
                        </div>
                        <div
                            style={{
                                fontFamily: typography.display,
                                fontSize: 22,
                                color: palette.creamMuted,
                            }}
                        >
                            From raw sales data to verified analytics,
                            forecasts, and strategic insight.
                        </div>
                    </div>

                    <div
                        style={{
                            display: 'flex',
                            gap: 10,
                            alignItems: 'center',
                        }}
                    >
                        {SHOWCASE_AGENTS.map((agent) => (
                            <div
                                key={agent.role}
                                style={{
                                    borderRadius: 10,
                                    overflow: 'hidden',
                                    border: `2px solid ${agent.accent}`,
                                    boxShadow: '0 8px 20px rgba(0,0,0,0.4)',
                                }}
                            >
                                <PixelAgentAvatar
                                    role={agent.role}
                                    size={58}
                                    theme="studio"
                                />
                            </div>
                        ))}
                    </div>
                </div>
            </AbsoluteFill>
        </AbsoluteFill>
    );
};

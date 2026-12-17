import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import { EASE_EDITORIAL, EASE_IMPACT, progressBetween } from './motion';

const { palette, typography } = SHOWCASE_CONFIG;

/**
 * Exact programmatic vector reconstruction of public/images/brand/bizmind-mark.svg
 * with animated assembly of the connected-grid "B" monogram and 5 intelligence nodes.
 */
export const BrandMark: React.FC<{
    size?: number;
    startFrame?: number;
    showWordmark?: boolean;
    variant?: 'dark' | 'light';
    style?: React.CSSProperties;
}> = ({
    size = 88,
    startFrame = 0,
    showWordmark = true,
    variant = 'dark',
    style,
}) => {
    const frame = useCurrentFrame();
    const shell = progressBetween(frame, startFrame, 22, EASE_IMPACT);
    const letter = progressBetween(frame, startFrame + 8, 22, EASE_EDITORIAL);
    const node1 = progressBetween(frame, startFrame + 14, 14, EASE_IMPACT);
    const node2 = progressBetween(frame, startFrame + 18, 14, EASE_IMPACT);
    const node3 = progressBetween(frame, startFrame + 22, 14, EASE_IMPACT);
    const node4 = progressBetween(frame, startFrame + 26, 14, EASE_IMPACT);
    const spark = progressBetween(frame, startFrame + 30, 18, EASE_IMPACT);
    const wordP = progressBetween(frame, startFrame + 18, 24, EASE_EDITORIAL);

    const bgFill = variant === 'dark' ? '#1D4A3B' : '#15382C';
    const borderStroke = variant === 'dark' ? '#42826B' : '#2D624F';
    const textColor = variant === 'dark' ? palette.cream : palette.forestDeep;

    return (
        <div
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: Math.round(size * 0.28),
                ...style,
            }}
        >
            <svg
                width={size}
                height={size}
                viewBox="0 0 32 32"
                fill="none"
                style={{
                    transform: `scale(${interpolate(shell, [0, 1], [0.76, 1])})`,
                    opacity: shell,
                    filter: 'drop-shadow(0 14px 28px rgba(0,0,0,0.28))',
                }}
            >
                <rect width="32" height="32" rx="6" fill={bgFill} />
                <rect
                    x="0.75"
                    y="0.75"
                    width="30.5"
                    height="30.5"
                    rx="5.25"
                    stroke={borderStroke}
                    strokeWidth="1.5"
                />
                <path
                    fill="#F4F1E6"
                    fillRule="evenodd"
                    clipRule="evenodd"
                    opacity={letter}
                    d="M7 7H17.5C19.985 7 22 9.015 22 11.5C22 13.09 21.175 14.487 19.93 15.285C21.74 16.055 23 17.85 23 19.95C23 22.74 20.74 25 17.95 25H7V7ZM11 10.5V14H16.8C17.794 14 18.6 13.216 18.6 12.25C18.6 11.284 17.794 10.5 16.8 10.5H11ZM11 17.5V21.5H17.4C18.505 21.5 19.4 20.605 19.4 19.5C19.4 18.395 18.505 17.5 17.4 17.5H11Z"
                />
                <rect
                    x="12.5"
                    y="18.25"
                    width="2.5"
                    height="2.5"
                    rx="0.5"
                    fill="#42B585"
                    opacity={node1}
                />
                <rect
                    x="15.75"
                    y="18.25"
                    width="2.5"
                    height="2.5"
                    rx="0.5"
                    fill="#77D9AE"
                    opacity={node2}
                />
                <rect
                    x="12.5"
                    y="11"
                    width="2.5"
                    height="2.5"
                    rx="0.5"
                    fill="#42B585"
                    opacity={node3}
                />
                <rect
                    x="15.75"
                    y="11"
                    width="2.25"
                    height="2.5"
                    rx="0.5"
                    fill="#77D9AE"
                    opacity={node4}
                />
                <rect
                    x="20.5"
                    y="8.5"
                    width="2.2"
                    height="2.2"
                    rx="0.4"
                    fill="#59C99B"
                    opacity={spark}
                />
                <rect
                    x="23"
                    y="5"
                    width="4"
                    height="4"
                    rx="1"
                    fill="#A6EECA"
                    opacity={spark}
                />
            </svg>
            {showWordmark && (
                <div style={{ overflow: 'hidden' }}>
                    <div
                        style={{
                            fontFamily: typography.mono,
                            fontSize: Math.round(size * 0.62),
                            fontWeight: 700,
                            letterSpacing: '0.16em',
                            color: textColor,
                            transform: `translate3d(${(1 - wordP) * -28}px, 0, 0)`,
                            opacity: wordP,
                            lineHeight: 1,
                        }}
                    >
                        BIZMIND
                    </div>
                </div>
            )}
        </div>
    );
};

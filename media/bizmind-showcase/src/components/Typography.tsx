import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';
import { EASE_EDITORIAL, EASE_IMPACT, progressBetween } from './motion';

const { palette, typography } = SHOWCASE_CONFIG;

export const MaskedReveal: React.FC<{
    children: React.ReactNode;
    startFrame?: number;
    durationFrames?: number;
    direction?: 'up' | 'down' | 'left';
    distance?: number;
    style?: React.CSSProperties;
}> = ({
    children,
    startFrame = 0,
    durationFrames = 26,
    direction = 'up',
    distance = 110,
    style,
}) => {
    const frame = useCurrentFrame();
    const p = progressBetween(
        frame,
        startFrame,
        durationFrames,
        EASE_EDITORIAL,
    );
    const offset = interpolate(p, [0, 1], [distance, 0]);
    const transform =
        direction === 'up'
            ? `translate3d(0, ${offset}%, 0)`
            : direction === 'down'
              ? `translate3d(0, ${-offset}%, 0)`
              : `translate3d(${offset}%, 0, 0)`;

    return (
        <div
            style={{
                overflow: 'hidden',
                display: 'inline-block',
                verticalAlign: 'bottom',
                ...style,
            }}
        >
            <div
                style={{
                    transform,
                    opacity: interpolate(p, [0, 0.25, 1], [0, 1, 1]),
                    willChange: 'transform, opacity',
                }}
            >
                {children}
            </div>
        </div>
    );
};

export const MicroBadge: React.FC<{
    label: string;
    tone?: 'dark' | 'light' | 'emerald' | 'concept';
    startFrame?: number;
    dot?: boolean;
    style?: React.CSSProperties;
}> = ({ label, tone = 'dark', startFrame = 0, dot = true, style }) => {
    const frame = useCurrentFrame();
    const p = progressBetween(frame, startFrame, 18, EASE_EDITORIAL);

    const stylesByTone: Record<
        string,
        { bg: string; border: string; text: string; dotColor: string }
    > = {
        dark: {
            bg: 'rgba(45, 51, 46, 0.86)',
            border: 'rgba(166, 187, 152, 0.28)',
            text: palette.cream,
            dotColor: palette.emerald,
        },
        light: {
            bg: palette.paperCard,
            border: palette.paperBorder,
            text: palette.inkDark,
            dotColor: palette.sage,
        },
        emerald: {
            bg: 'rgba(29, 74, 59, 0.92)',
            border: 'rgba(119, 217, 174, 0.45)',
            text: palette.mintBright,
            dotColor: palette.mintBright,
        },
        concept: {
            bg: 'rgba(201, 167, 117, 0.14)',
            border: 'rgba(201, 167, 117, 0.5)',
            text: '#E6CFA8',
            dotColor: palette.sand,
        },
    };

    const s = stylesByTone[tone];
    return (
        <div
            style={{
                display: 'inline-flex',
                alignSelf: 'flex-start',
                width: 'fit-content',
                alignItems: 'center',
                gap: 10,
                padding: '8px 16px',
                borderRadius: 999,
                backgroundColor: s.bg,
                border: `1px solid ${s.border}`,
                fontFamily: typography.mono,
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                color: s.text,
                opacity: p,
                transform: `translate3d(0, ${(1 - p) * 10}px, 0)`,
                ...style,
            }}
        >
            {dot && (
                <span
                    style={{
                        width: 8,
                        height: 8,
                        borderRadius: 2,
                        backgroundColor: s.dotColor,
                        display: 'inline-block',
                        flexShrink: 0,
                    }}
                />
            )}
            <span>{label}</span>
        </div>
    );
};

export const MottoWord: React.FC<{
    word: string;
    color?: string;
    accentColor?: string;
    size: number;
    startFrame?: number;
    style?: React.CSSProperties;
}> = ({
    word,
    color = palette.inkDark,
    accentColor = palette.emerald,
    size,
    startFrame = 0,
    style,
}) => {
    const frame = useCurrentFrame();
    const p = progressBetween(frame, startFrame, 26, EASE_IMPACT);
    const letterSpacing = interpolate(p, [0, 1], [0.16, -0.035]);
    const scale = interpolate(p, [0, 1], [1.08, 1]);
    const baseWord = word.endsWith('.') ? word.slice(0, -1) : word;
    const hasDot = word.endsWith('.');

    return (
        <div style={{ overflow: 'hidden', lineHeight: 0.94, ...style }}>
            <div
                style={{
                    fontFamily: typography.display,
                    fontSize: size,
                    fontWeight: 700,
                    letterSpacing: `${letterSpacing}em`,
                    color,
                    transform: `translate3d(0, ${(1 - p) * 100}%, 0) scale(${scale})`,
                    transformOrigin: 'left bottom',
                    opacity: interpolate(p, [0, 0.2, 1], [0, 1, 1]),
                }}
            >
                {baseWord}
                {hasDot && <span style={{ color: accentColor }}>.</span>}
            </div>
        </div>
    );
};

export const EditorialRule: React.FC<{
    color?: string;
    width?: number | string;
    startFrame?: number;
    durationFrames?: number;
    height?: number;
    style?: React.CSSProperties;
}> = ({
    color = palette.emerald,
    width = '100%',
    startFrame = 0,
    durationFrames = 28,
    height = 2,
    style,
}) => {
    const frame = useCurrentFrame();
    const p = progressBetween(
        frame,
        startFrame,
        durationFrames,
        EASE_EDITORIAL,
    );
    return (
        <div
            style={{
                width,
                height,
                backgroundColor: color,
                transform: `scaleX(${p})`,
                transformOrigin: 'left center',
                ...style,
            }}
        />
    );
};

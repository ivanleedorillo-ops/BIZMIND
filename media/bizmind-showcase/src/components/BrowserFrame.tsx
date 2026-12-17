import React from 'react';
import { Img, staticFile } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';

const { palette, typography } = SHOWCASE_CONFIG;

export const BrowserFrame: React.FC<{
    src: string;
    title: string;
    badge?: string;
    theme?: 'dark' | 'light';
    pixelated?: boolean;
    objectPosition?: string;
    imageScale?: number;
    imageTranslate?: [number, number];
    style?: React.CSSProperties;
    height?: number | string;
}> = ({
    src,
    title,
    badge,
    theme = 'dark',
    pixelated = false,
    objectPosition = 'top left',
    imageScale = 1,
    imageTranslate = [0, 0],
    style,
    height = '100%',
}) => {
    const isDark = theme === 'dark';
    const chromeBg = isDark ? '#212622' : '#EAE5DA';
    const borderCol = isDark ? 'rgba(166, 187, 152, 0.24)' : '#D5CEC0';
    const textCol = isDark ? '#C9D1C7' : palette.inkMuted;

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                borderRadius: 16,
                overflow: 'hidden',
                border: `1px solid ${borderCol}`,
                backgroundColor: isDark ? '#181B18' : palette.paperCard,
                boxShadow: isDark
                    ? '0 28px 70px rgba(0, 0, 0, 0.48), 0 4px 16px rgba(0, 0, 0, 0.26)'
                    : '0 24px 56px rgba(24, 34, 27, 0.14), 0 4px 14px rgba(24, 34, 27, 0.06)',
                height,
                ...style,
            }}
        >
            <div
                style={{
                    height: 36,
                    padding: '0 14px',
                    backgroundColor: chromeBg,
                    borderBottom: `1px solid ${borderCol}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexShrink: 0,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                        <span
                            style={{
                                width: 9,
                                height: 9,
                                borderRadius: 99,
                                backgroundColor: isDark ? '#49524A' : '#C8C0B2',
                            }}
                        />
                        <span
                            style={{
                                width: 9,
                                height: 9,
                                borderRadius: 99,
                                backgroundColor: isDark ? '#49524A' : '#C8C0B2',
                            }}
                        />
                        <span
                            style={{
                                width: 9,
                                height: 9,
                                borderRadius: 99,
                                backgroundColor: palette.emerald,
                            }}
                        />
                    </div>
                    <span
                        style={{
                            fontFamily: typography.mono,
                            fontSize: 12,
                            fontWeight: 600,
                            color: textCol,
                            letterSpacing: '0.06em',
                            textTransform: 'uppercase',
                        }}
                    >
                        {title}
                    </span>
                </div>
                {badge && (
                    <span
                        style={{
                            fontFamily: typography.mono,
                            fontSize: 11,
                            fontWeight: 600,
                            color: isDark ? palette.mint : palette.forest,
                            backgroundColor: isDark
                                ? 'rgba(66, 181, 133, 0.14)'
                                : 'rgba(69, 101, 78, 0.12)',
                            padding: '3px 9px',
                            borderRadius: 99,
                            letterSpacing: '0.06em',
                        }}
                    >
                        {badge}
                    </span>
                )}
            </div>
            <div
                style={{
                    position: 'relative',
                    flex: 1,
                    overflow: 'hidden',
                    backgroundColor: isDark ? '#191C19' : palette.paper,
                }}
            >
                <Img
                    src={staticFile(src)}
                    style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        objectPosition,
                        imageRendering: pixelated ? 'pixelated' : 'auto',
                        transform: `translate3d(${imageTranslate[0]}%, ${imageTranslate[1]}%, 0) scale(${imageScale})`,
                        transformOrigin: 'center center',
                    }}
                />
            </div>
        </div>
    );
};

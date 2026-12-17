import React, { useEffect, useRef } from 'react';
import { useCurrentFrame } from 'remotion';
import type { RoleCode } from '@bizmind/features/headquarters/activity';
import {
    characterHeight,
    characterWidth,
    drawCharacter,
    drawPortrait,
    wardrobe,
} from '@bizmind/features/headquarters/office-characters';
import type {
    Facing,
    Pose,
} from '@bizmind/features/headquarters/office-characters';

export interface ShowcaseAgentInfo {
    role: RoleCode;
    name: string;
    department: string;
    title: string;
    stage: string;
    accent: string;
    blazer: string;
}

export const SHOWCASE_AGENTS: readonly ShowcaseAgentInfo[] = [
    {
        role: 'A01',
        name: 'Mira',
        department: 'Data Intelligence',
        title: 'Data Engineer',
        stage: 'Data Preparation & Coverage',
        accent: '#5B82A8',
        blazer: wardrobe.A01.blazer,
    },
    {
        role: 'A02',
        name: 'Jon',
        department: 'Sales Intelligence',
        title: 'Sales & Financial Analyst',
        stage: 'Revenue & Margin Analysis',
        accent: '#598268',
        blazer: wardrobe.A02.blazer,
    },
    {
        role: 'A03',
        name: 'Lina',
        department: 'Marketing Intelligence',
        title: 'Marketing & Growth Analyst',
        stage: 'Product & Growth Signals',
        accent: '#8A6B8C',
        blazer: wardrobe.A03.blazer,
    },
    {
        role: 'A04',
        name: 'Amara',
        department: 'Strategic Intelligence',
        title: 'Chief Analyst',
        stage: 'Cross-Agent Evidence Review',
        accent: '#B07B57',
        blazer: wardrobe.A04.blazer,
    },
    {
        role: 'A05',
        name: 'Dev',
        department: 'Executive Office',
        title: 'Executive Strategist',
        stage: 'Strategic Plan Synthesis',
        accent: '#C29B50',
        blazer: wardrobe.A05.blazer,
    },
];

/**
 * Renders the authentic BIZMIND pixel-art character directly from
 * resources/js/features/headquarters/office-characters.ts at exact integer scale.
 * Animation cycles deterministically with Remotion's frame clock.
 */
export const PixelAgentSprite: React.FC<{
    role: RoleCode;
    facing?: Facing;
    poses: readonly Pose[];
    framesPerPose?: number;
    scale?: number;
    style?: React.CSSProperties;
}> = ({
    role,
    facing = 'right',
    poses,
    framesPerPose = 14,
    scale = 4,
    style,
}) => {
    const frame = useCurrentFrame();
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const poseIndex =
        Math.floor(frame / Math.max(1, framesPerPose)) % poses.length;
    const pose = poses[poseIndex] ?? 'idle';

    const w = characterWidth * scale;
    const h = characterHeight * scale;

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Render onto native 36x52 pixel buffer first, then blit nearest-neighbor for crisp edges
        const off = document.createElement('canvas');
        off.width = characterWidth;
        off.height = characterHeight;
        const octx = off.getContext('2d');
        if (!octx) return;
        octx.imageSmoothingEnabled = false;
        drawCharacter(octx, role, facing, pose);

        ctx.clearRect(0, 0, w, h);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(off, 0, 0, characterWidth, characterHeight, 0, 0, w, h);
    }, [role, facing, pose, scale, w, h]);

    return (
        <canvas
            ref={canvasRef}
            width={w}
            height={h}
            style={{
                width: w,
                height: h,
                imageRendering: 'pixelated',
                display: 'block',
                ...style,
            }}
        />
    );
};

/**
 * Renders the authentic 48x48 pixel studio portrait directly from office-characters.ts.
 */
export const PixelAgentAvatar: React.FC<{
    role: RoleCode;
    size?: number;
    theme?: 'daylight' | 'night' | 'studio';
    style?: React.CSSProperties;
}> = ({ role, size = 96, theme = 'studio', style }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const nativeSize = 48;

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const off = document.createElement('canvas');
        off.width = nativeSize;
        off.height = nativeSize;
        const octx = off.getContext('2d');
        if (!octx) return;
        octx.imageSmoothingEnabled = false;
        drawPortrait(octx, role, { scale: 2, background: theme });

        ctx.clearRect(0, 0, size, size);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(off, 0, 0, nativeSize, nativeSize, 0, 0, size, size);
    }, [role, size, theme]);

    return (
        <canvas
            ref={canvasRef}
            width={size}
            height={size}
            style={{
                width: size,
                height: size,
                imageRendering: 'pixelated',
                display: 'block',
                ...style,
            }}
        />
    );
};

import { Easing, interpolate, spring, useVideoConfig } from 'remotion';
import { SHOWCASE_CONFIG } from '../config/showcase.config';

export function useLayout() {
    const { width, height, fps } = useVideoConfig();
    const isVertical = height > width;
    const safe = isVertical
        ? SHOWCASE_CONFIG.safeAreas.vertical
        : SHOWCASE_CONFIG.safeAreas.landscape;

    return {
        width,
        height,
        fps,
        isVertical,
        safe,
        innerWidth: width - safe.left - safe.right,
        innerHeight: height - safe.top - safe.bottom,
    };
}

/** Smooth editorial ease-out curve (no bouncy cartoon overshoot) */
export const EASE_EDITORIAL = Easing.bezier(0.22, 1, 0.36, 1);

/** Energetic punch-in / impact curve */
export const EASE_IMPACT = Easing.bezier(0.16, 1, 0.3, 1);

/** Smooth cinema camera glide */
export const EASE_CINEMA = Easing.inOut((t) => Easing.cubic(t));

export function clamp01(value: number): number {
    return Math.max(0, Math.min(1, value));
}

export function progressBetween(
    frame: number,
    startFrame: number,
    durationFrames: number,
    easing: (t: number) => number = EASE_EDITORIAL,
): number {
    if (durationFrames <= 0) return frame >= startFrame ? 1 : 0;
    return interpolate(
        frame,
        [startFrame, startFrame + durationFrames],
        [0, 1],
        {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
            easing,
        },
    );
}

export function crispSpring(
    frame: number,
    fps: number,
    delayFrames = 0,
    config: { damping?: number; stiffness?: number; mass?: number } = {},
): number {
    return spring({
        frame: Math.max(0, frame - delayFrames),
        fps,
        config: {
            damping: config.damping ?? 20,
            stiffness: config.stiffness ?? 180,
            mass: config.mass ?? 0.9,
        },
    });
}

export function formatPhp(value: number, compact = false): string {
    if (compact) {
        if (Math.abs(value) >= 1_000_000) {
            return `PHP ${(value / 1_000_000).toFixed(2)}M`;
        }
        if (Math.abs(value) >= 1_000) {
            return `PHP ${(value / 1_000).toFixed(1)}K`;
        }
    }
    return `PHP ${value.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

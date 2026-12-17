import React from 'react';
import { Audio, Sequence, staticFile } from 'remotion';
import { resolveSfxTimeline } from '../config/sfx.config';
import { computeTimeline, SHOWCASE_CONFIG } from '../config/showcase.config';

/**
 * Modular, editable Sound Effects track for Remotion Studio & renders.
 * Strictly SFX-only (no background music, no narration, no fixed BPM).
 * Automatically re-syncs whenever scene durations change in showcase.config.ts.
 */
export const ShowcaseAudio: React.FC<{ enabled?: boolean }> = ({
    enabled = true,
}) => {
    if (!enabled) return null;

    const { scenes } = computeTimeline();
    const cues = resolveSfxTimeline(
        scenes,
        SHOWCASE_CONFIG.fps,
        SHOWCASE_CONFIG.playbackSpeed,
    );

    return (
        <>
            {cues.map((cue, idx) => (
                <Sequence
                    key={`${cue.sceneId}-${cue.sfx}-${idx}`}
                    from={cue.absoluteFrame}
                    name={`SFX: ${cue.sfx} (${cue.note})`}
                >
                    <Audio
                        src={staticFile(cue.filePath)}
                        volume={cue.volume * 0.88}
                    />
                </Sequence>
            ))}
        </>
    );
};

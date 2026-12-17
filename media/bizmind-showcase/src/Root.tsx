import React from 'react';
import { Composition } from 'remotion';
import { BizmindShowcase } from './BizmindShowcase';
import { computeTimeline, SHOWCASE_CONFIG } from './config/showcase.config';
import { PosterThumbnail } from './scenes/PosterThumbnail';

export const RemotionRoot: React.FC = () => {
    const { totalFrames } = computeTimeline();
    const { fps, resolutions } = SHOWCASE_CONFIG;

    return (
        <>
            <Composition
                id="BizmindShowcaseLandscape"
                component={BizmindShowcase}
                durationInFrames={totalFrames}
                fps={fps}
                width={resolutions.landscape.width}
                height={resolutions.landscape.height}
            />
            <Composition
                id="BizmindShowcaseVertical"
                component={BizmindShowcase}
                durationInFrames={totalFrames}
                fps={fps}
                width={resolutions.vertical.width}
                height={resolutions.vertical.height}
            />
            <Composition
                id="BizmindShowcasePoster"
                component={PosterThumbnail}
                durationInFrames={1}
                fps={fps}
                width={resolutions.landscape.width}
                height={resolutions.landscape.height}
            />
        </>
    );
};

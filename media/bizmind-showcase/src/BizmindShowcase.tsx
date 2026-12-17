import React from 'react';
import { AbsoluteFill } from 'remotion';
import { linearTiming, TransitionSeries } from '@remotion/transitions';
import { fade } from '@remotion/transitions/fade';
import { slide } from '@remotion/transitions/slide';
import { wipe } from '@remotion/transitions/wipe';
import { computeTimeline, SHOWCASE_CONFIG } from './config/showcase.config';
import { ShowcaseAudio } from './components/ShowcaseAudio';
import { Scene01Hook } from './scenes/Scene01Hook';
import { Scene02Imagine } from './scenes/Scene02Imagine';
import { Scene03Plan } from './scenes/Scene03Plan';
import { Scene04Build } from './scenes/Scene04Build';
import { Scene05MeetBizmind } from './scenes/Scene05MeetBizmind';
import { Scene06DataToInsights } from './scenes/Scene06DataToInsights';
import { Scene07Workforce } from './scenes/Scene07Workforce';
import { Scene08Future } from './scenes/Scene08Future';
import { Scene09StillBuilding } from './scenes/Scene09StillBuilding';
import { Scene10Ending } from './scenes/Scene10Ending';

const SCENE_COMPONENTS = {
    scene01_hook: Scene01Hook,
    scene02_imagine: Scene02Imagine,
    scene03_plan: Scene03Plan,
    scene04_build: Scene04Build,
    scene05_meet_bizmind: Scene05MeetBizmind,
    scene06_data_to_insights: Scene06DataToInsights,
    scene07_workforce: Scene07Workforce,
    scene08_future: Scene08Future,
    scene09_still_building: Scene09StillBuilding,
    scene10_ending: Scene10Ending,
} as const;

export const BizmindShowcase: React.FC = () => {
    const { scenes } = computeTimeline();

    return (
        <AbsoluteFill
            style={{ backgroundColor: SHOWCASE_CONFIG.palette.charcoalDeep }}
        >
            <ShowcaseAudio />
            <TransitionSeries>
                {scenes.map((item, index) => {
                    const SceneComponent = SCENE_COMPONENTS[item.scene.id];
                    const nextTransitionFrames = item.transitionAfterFrames;

                    const timing = linearTiming({
                        durationInFrames: nextTransitionFrames,
                    });

                    return (
                        <React.Fragment key={item.scene.id}>
                            <TransitionSeries.Sequence
                                durationInFrames={item.durationFrames}
                            >
                                <SceneComponent />
                            </TransitionSeries.Sequence>
                            {nextTransitionFrames > 0 && index === 0 && (
                                <TransitionSeries.Transition
                                    presentation={wipe({
                                        direction: 'from-left',
                                    })}
                                    timing={timing}
                                />
                            )}
                            {nextTransitionFrames > 0 &&
                                (index === 2 || index === 5) && (
                                    <TransitionSeries.Transition
                                        presentation={slide({
                                            direction: 'from-right',
                                        })}
                                        timing={timing}
                                    />
                                )}
                            {nextTransitionFrames > 0 &&
                                index !== 0 &&
                                index !== 2 &&
                                index !== 5 && (
                                    <TransitionSeries.Transition
                                        presentation={fade()}
                                        timing={timing}
                                    />
                                )}
                        </React.Fragment>
                    );
                })}
            </TransitionSeries>
        </AbsoluteFill>
    );
};

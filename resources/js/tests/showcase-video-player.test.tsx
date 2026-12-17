import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ShowcaseVideoPlayer } from '@/components/showcase-video-player';

describe('ShowcaseVideoPlayer', () => {
    it('defers video loading until the visitor clicks Watch showcase and keeps silent mode free of audio controls', () => {
        const playSpy = vi
            .spyOn(HTMLMediaElement.prototype, 'play')
            .mockImplementation(() => Promise.resolve());
        const pauseSpy = vi
            .spyOn(HTMLMediaElement.prototype, 'pause')
            .mockImplementation(() => {});

        const { container } = render(
            <ShowcaseVideoPlayer
                mp4Src="/videos/bizmind-showcase-16x9-web.mp4"
                webmSrc="/videos/bizmind-showcase-16x9-web.webm"
                posterSrc="/images/bizmind-showcase-poster.webp"
                posterAlt="BIZMIND Showcase Poster"
                title="BIZMIND — Imagine. Plan. Build."
                durationLabel="1:12"
                hasAudio={false}
            />,
        );

        // Before interaction: poster renders, ZERO <video> element mounted!
        expect(
            screen.getByAltText('BIZMIND Showcase Poster'),
        ).toBeInTheDocument();
        expect(container.querySelector('video')).toBeNull();

        // Click prominent play button -> mounts <video> with WebM + MP4 sources and muted=true
        fireEvent.click(
            screen.getByRole('button', {
                name: /Play BIZMIND — Imagine\. Plan\. Build\./i,
            }),
        );

        const video = container.querySelector('video');
        expect(video).not.toBeNull();
        expect(video?.muted).toBe(true);
        const sources = Array.from(container.querySelectorAll('source')).map(
            (s) => ({
                src: s.getAttribute('src'),
                type: s.getAttribute('type'),
            }),
        );
        expect(sources).toEqual([
            { src: '/videos/bizmind-showcase-16x9-web.mp4', type: 'video/mp4' },
            {
                src: '/videos/bizmind-showcase-16x9-web.webm',
                type: 'video/webm',
            },
        ]);

        // Controls present: Play/Pause, Seek slider, Replay, Fullscreen
        expect(
            screen.getByRole('slider', { name: 'Seek video timeline' }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'Replay from start' }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'Enter fullscreen' }),
        ).toBeInTheDocument();
        // Silent landing video omits misleading volume/mute controls
        expect(screen.queryByRole('button', { name: /mute/i })).toBeNull();
        expect(screen.queryByRole('slider', { name: 'Volume' })).toBeNull();

        // Playback error shows graceful fallback with MP4 download
        fireEvent.error(video as HTMLVideoElement);
        expect(
            screen.getByText(/Unable to play embedded video in this browser/i),
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: /Download MP4/i }),
        ).toHaveAttribute('href', '/videos/bizmind-showcase-16x9-web.mp4');

        playSpy.mockRestore();
        pauseSpy.mockRestore();
    });

    it('renders mute and volume controls when hasAudio is enabled', () => {
        const playSpy = vi
            .spyOn(HTMLMediaElement.prototype, 'play')
            .mockImplementation(() => Promise.resolve());

        render(
            <ShowcaseVideoPlayer
                mp4Src="/videos/sample.mp4"
                posterSrc="/images/bizmind-showcase-poster.webp"
                posterAlt="Poster"
                title="BIZMIND"
                hasAudio
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: /Play BIZMIND/i }));
        expect(
            screen.getByRole('button', { name: /Mute video/i }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole('slider', { name: 'Volume' }),
        ).toBeInTheDocument();

        playSpy.mockRestore();
    });
});

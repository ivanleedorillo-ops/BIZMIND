import {
    Maximize,
    Minimize,
    Pause,
    Play,
    RotateCcw,
    Volume2,
    VolumeX,
} from 'lucide-react';
import type { KeyboardEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

export interface ShowcaseVideoPlayerProps {
    mp4Src: string;
    webmSrc?: string;
    posterSrc: string;
    posterAlt: string;
    title: string;
    durationLabel?: string;
    /** Whether the provided video file contains an audio track. Keep false for silent showcase embeds. */
    hasAudio?: boolean;
    className?: string;
}

function formatClock(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const whole = Math.floor(seconds);
    const mins = Math.floor(whole / 60);
    const secs = whole % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function ShowcaseVideoPlayer({
    mp4Src,
    webmSrc,
    posterSrc,
    posterAlt,
    title,
    durationLabel = '1:12',
    hasAudio = false,
    className,
}: ShowcaseVideoPlayerProps) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);

    // Deferred video loading: zero video bytes downloaded until visitor clicks Play!
    const [activated, setActivated] = useState(false);
    const [playing, setPlaying] = useState(false);
    const [ended, setEnded] = useState(false);
    const [buffering, setBuffering] = useState(false);
    const [loadError, setLoadError] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [bufferedEnd, setBufferedEnd] = useState(0);
    const [muted, setMuted] = useState(!hasAudio);
    const [volume, setVolume] = useState(hasAudio ? 0.85 : 0);
    const [isFullscreen, setIsFullscreen] = useState(false);

    useEffect(() => {
        const onFsChange = () => {
            setIsFullscreen(
                document.fullscreenElement === containerRef.current,
            );
        };
        document.addEventListener('fullscreenchange', onFsChange);
        return () =>
            document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    // Trigger playback smoothly immediately after first mount
    useEffect(() => {
        if (!activated) return;
        const video = videoRef.current;
        if (!video) return;
        video.muted = !hasAudio || muted;
        if (hasAudio) {
            video.volume = volume;
        }
        const playPromise = video.play();
        if (playPromise) {
            playPromise
                .then(() => {
                    setPlaying(true);
                    setEnded(false);
                })
                .catch(() => {
                    setPlaying(false);
                });
        }
        // Run only when first activated
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activated]);

    const handleStart = useCallback(() => {
        setLoadError(false);
        setEnded(false);
        setBuffering(true);
        setActivated(true);
    }, []);

    const togglePlay = useCallback(() => {
        if (!activated) {
            handleStart();
            return;
        }
        const video = videoRef.current;
        if (!video) return;
        if (video.ended || ended) {
            video.currentTime = 0;
            setCurrentTime(0);
            setEnded(false);
            void video.play().catch(() => {});
            setPlaying(true);
            return;
        }
        if (video.paused) {
            void video.play().catch(() => {});
            setPlaying(true);
        } else {
            video.pause();
            setPlaying(false);
        }
    }, [activated, ended, handleStart]);

    const handleReplay = useCallback(() => {
        if (!activated) {
            handleStart();
            return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.currentTime = 0;
        setCurrentTime(0);
        setEnded(false);
        void video.play().catch(() => {});
        setPlaying(true);
    }, [activated, handleStart]);

    const seekTo = useCallback(
        (nextTime: number) => {
            const video = videoRef.current;
            if (!video) return;
            const max = video.duration || duration || 0;
            const clamped = Math.max(0, Math.min(max, nextTime));
            video.currentTime = clamped;
            setCurrentTime(clamped);
            if (clamped < max) {
                setEnded(false);
            }
        },
        [duration],
    );

    const toggleMute = useCallback(() => {
        if (!hasAudio) return;
        const nextMuted = !muted;
        setMuted(nextMuted);
        if (videoRef.current) {
            videoRef.current.muted = nextMuted;
            if (!nextMuted && volume === 0) {
                setVolume(0.75);
                videoRef.current.volume = 0.75;
            }
        }
    }, [hasAudio, muted, volume]);

    const handleVolumeChange = useCallback(
        (nextVol: number) => {
            if (!hasAudio) return;
            const clamped = Math.max(0, Math.min(1, nextVol));
            setVolume(clamped);
            const nextMuted = clamped === 0;
            setMuted(nextMuted);
            if (videoRef.current) {
                videoRef.current.volume = clamped;
                videoRef.current.muted = nextMuted;
            }
        },
        [hasAudio],
    );

    const toggleFullscreen = useCallback(() => {
        const el = containerRef.current;
        if (!el) return;
        if (document.fullscreenElement === el) {
            void document.exitFullscreen?.().catch(() => {});
        } else if (el.requestFullscreen) {
            void el.requestFullscreen().catch(() => {});
        }
    }, []);

    const handleKeyDown = useCallback(
        (event: KeyboardEvent<HTMLDivElement>) => {
            // Allow range sliders to handle their own arrow keys without double-seeking
            if (
                event.target instanceof HTMLInputElement &&
                event.target.type === 'range'
            ) {
                return;
            }
            const key = event.key.toLowerCase();
            if (event.key === ' ' || key === 'k') {
                event.preventDefault();
                togglePlay();
            } else if (event.key === 'ArrowRight') {
                event.preventDefault();
                seekTo(currentTime + 5);
            } else if (event.key === 'ArrowLeft') {
                event.preventDefault();
                seekTo(currentTime - 5);
            } else if (event.key === 'Home') {
                event.preventDefault();
                seekTo(0);
            } else if (event.key === 'End' && duration > 0) {
                event.preventDefault();
                seekTo(duration);
            } else if (key === 'f') {
                event.preventDefault();
                toggleFullscreen();
            } else if (key === 'r') {
                event.preventDefault();
                handleReplay();
            } else if (key === 'm' && hasAudio) {
                event.preventDefault();
                toggleMute();
            }
        },
        [
            currentTime,
            duration,
            handleReplay,
            hasAudio,
            seekTo,
            toggleFullscreen,
            toggleMute,
            togglePlay,
        ],
    );

    const progressPct =
        duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
    const bufferedPct =
        duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

    return (
        <div
            ref={containerRef}
            role="region"
            aria-label={`${title} video player`}
            tabIndex={0}
            onKeyDown={handleKeyDown}
            className={cn(
                'group relative aspect-video w-full overflow-hidden rounded-lg border bg-[#141916] shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                isFullscreen && 'rounded-none border-0',
                className,
            )}
        >
            {/* Deferred Poster State — Zero video downloaded until user chooses to watch */}
            {!activated && (
                <div className="relative h-full w-full">
                    <img
                        src={posterSrc}
                        alt={posterAlt}
                        width={1920}
                        height={1080}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/15">
                        <button
                            type="button"
                            onClick={handleStart}
                            aria-label={`Play ${title} (${durationLabel})`}
                            className="inline-flex items-center gap-3 rounded-full border border-[#77D9AE]/60 bg-[#15382C]/92 px-6 py-3.5 text-sm font-semibold text-[#F4F1E6] shadow-lg backdrop-blur-xs transition-all hover:scale-[1.03] hover:bg-[#1D4A3B] focus-visible:ring-2 focus-visible:ring-[#A6EECA] focus-visible:ring-offset-2 focus-visible:ring-offset-[#141916] sm:px-7 sm:py-4 sm:text-base"
                        >
                            <span className="inline-flex size-9 items-center justify-center rounded-full bg-[#42B585] text-[#141916] sm:size-10">
                                <Play
                                    aria-hidden="true"
                                    className="ml-0.5 size-4 fill-current sm:size-5"
                                />
                            </span>
                            <span>Watch showcase</span>
                            <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-xs text-[#A6EECA]">
                                {durationLabel}
                            </span>
                        </button>
                    </div>
                </div>
            )}

            {/* Active Native HTML5 Video Layer */}
            {activated && !loadError && (
                <>
                    <video
                        ref={videoRef}
                        poster={posterSrc}
                        playsInline
                        preload="metadata"
                        muted={!hasAudio || muted}
                        aria-label={title}
                        onClick={togglePlay}
                        onPlay={() => {
                            setPlaying(true);
                            setEnded(false);
                        }}
                        onPause={() => setPlaying(false)}
                        onWaiting={() => setBuffering(true)}
                        onCanPlay={() => setBuffering(false)}
                        onPlaying={() => setBuffering(false)}
                        onLoadedMetadata={(e) => {
                            setDuration(e.currentTarget.duration || 0);
                            setBuffering(false);
                        }}
                        onTimeUpdate={(e) => {
                            const v = e.currentTarget;
                            setCurrentTime(v.currentTime);
                            if (v.buffered.length > 0) {
                                setBufferedEnd(
                                    v.buffered.end(v.buffered.length - 1),
                                );
                            }
                        }}
                        onEnded={() => {
                            setPlaying(false);
                            setEnded(true);
                        }}
                        onError={() => {
                            setBuffering(false);
                            setPlaying(false);
                            setLoadError(true);
                        }}
                        className="h-full w-full cursor-pointer bg-[#141916] object-contain"
                    >
                        <source src={mp4Src} type="video/mp4" />
                        {webmSrc && <source src={webmSrc} type="video/webm" />}
                        <p className="p-6 text-sm text-[#F4F1E6]">
                            Your browser does not support embedded HTML5 video.{' '}
                            <a href={mp4Src} className="underline">
                                Download the showcase MP4
                            </a>
                            .
                        </p>
                    </video>

                    {/* Subtle Buffering Indicator for Slow Connections */}
                    {buffering && (
                        <div
                            aria-live="polite"
                            className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30"
                        >
                            <div className="rounded-full border border-white/20 bg-[#141916]/90 px-4 py-2 font-mono text-xs text-[#F4F1E6]">
                                Loading video…
                            </div>
                        </div>
                    )}

                    {/* Prominent Centered Replay Overlay on End */}
                    {ended && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                            <button
                                type="button"
                                onClick={handleReplay}
                                className="inline-flex items-center gap-2.5 rounded-full border border-[#77D9AE]/60 bg-[#15382C]/95 px-6 py-3 text-sm font-semibold text-[#F4F1E6] shadow-lg transition-transform hover:scale-[1.03] hover:bg-[#1D4A3B]"
                            >
                                <RotateCcw
                                    aria-hidden="true"
                                    className="size-4"
                                />
                                Replay showcase
                            </button>
                        </div>
                    )}

                    {/* Accessible Custom Controls Bar */}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-3 pt-8 pb-3 sm:px-4 sm:pb-3.5">
                        {/* Seekable Progress Slider */}
                        <div className="relative mb-2.5 flex h-4 items-center">
                            <div className="pointer-events-none relative h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                                <div
                                    className="absolute inset-y-0 left-0 bg-white/30"
                                    style={{ width: `${bufferedPct}%` }}
                                />
                                <div
                                    className="absolute inset-y-0 left-0 bg-[#42B585]"
                                    style={{ width: `${progressPct}%` }}
                                />
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={duration || 100}
                                step={0.1}
                                value={currentTime}
                                aria-label="Seek video timeline"
                                aria-valuetext={`${formatClock(currentTime)} of ${formatClock(duration)}`}
                                onChange={(e) => seekTo(Number(e.target.value))}
                                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                            />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#F4F1E6]">
                            <div className="flex items-center gap-1.5 sm:gap-2">
                                <button
                                    type="button"
                                    onClick={togglePlay}
                                    aria-label={
                                        playing ? 'Pause video' : 'Play video'
                                    }
                                    className="inline-flex size-8 items-center justify-center rounded-md bg-white/10 transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-[#A6EECA]"
                                >
                                    {playing ? (
                                        <Pause
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                    ) : (
                                        <Play
                                            aria-hidden="true"
                                            className="ml-0.5 size-4"
                                        />
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleReplay}
                                    aria-label="Replay from start"
                                    className="inline-flex size-8 items-center justify-center rounded-md bg-white/10 transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-[#A6EECA]"
                                >
                                    <RotateCcw
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                </button>
                                <span className="ml-1 font-mono text-[11px] text-[#F4F1E6]/90 tabular-nums sm:text-xs">
                                    {formatClock(currentTime)} /{' '}
                                    {duration > 0
                                        ? formatClock(duration)
                                        : durationLabel}
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                {hasAudio ? (
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={toggleMute}
                                            aria-label={
                                                muted
                                                    ? 'Unmute video'
                                                    : 'Mute video'
                                            }
                                            aria-pressed={muted}
                                            className="inline-flex size-8 items-center justify-center rounded-md bg-white/10 transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-[#A6EECA]"
                                        >
                                            {muted ? (
                                                <VolumeX
                                                    aria-hidden="true"
                                                    className="size-4"
                                                />
                                            ) : (
                                                <Volume2
                                                    aria-hidden="true"
                                                    className="size-4"
                                                />
                                            )}
                                        </button>
                                        <input
                                            type="range"
                                            min={0}
                                            max={1}
                                            step={0.05}
                                            value={muted ? 0 : volume}
                                            aria-label="Volume"
                                            onChange={(e) =>
                                                handleVolumeChange(
                                                    Number(e.target.value),
                                                )
                                            }
                                            className="hidden h-1.5 w-20 cursor-pointer accent-[#42B585] sm:block"
                                        />
                                    </div>
                                ) : (
                                    <span className="hidden font-mono text-[11px] tracking-wide text-[#B8C0B9] sm:inline">
                                        Silent showcase
                                    </span>
                                )}

                                <button
                                    type="button"
                                    onClick={toggleFullscreen}
                                    aria-label={
                                        isFullscreen
                                            ? 'Exit fullscreen'
                                            : 'Enter fullscreen'
                                    }
                                    className="inline-flex size-8 items-center justify-center rounded-md bg-white/10 transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-[#A6EECA]"
                                >
                                    {isFullscreen ? (
                                        <Minimize
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                    ) : (
                                        <Maximize
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </>
            )}

            {/* Graceful Browser Fallback */}
            {loadError && (
                <div className="relative flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-[#F4F1E6]">
                    <img
                        src={posterSrc}
                        alt={posterAlt}
                        className="absolute inset-0 h-full w-full object-cover opacity-25"
                    />
                    <div className="relative z-10 max-w-md space-y-2.5 rounded-lg border border-white/15 bg-[#141916]/90 p-5">
                        <p className="text-sm font-semibold">
                            Unable to play embedded video in this browser
                        </p>
                        <p className="text-xs text-[#B8C0B9]">
                            You can retry playback or download the optimized MP4
                            directly.
                        </p>
                        <div className="flex flex-wrap justify-center gap-2 pt-1">
                            <button
                                type="button"
                                onClick={handleStart}
                                className="rounded-md bg-[#42B585] px-3.5 py-1.5 text-xs font-semibold text-[#141916]"
                            >
                                Try again
                            </button>
                            <a
                                href={mp4Src}
                                download
                                className="rounded-md border border-white/20 px-3.5 py-1.5 text-xs font-medium text-[#F4F1E6]"
                            >
                                Download MP4
                            </a>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

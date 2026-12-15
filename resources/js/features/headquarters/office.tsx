import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
    Expand,
    LocateFixed,
    Minus,
    Plus,
    Scan,
    Shrink,
    SlidersHorizontal,
    Volume2,
    VolumeX,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { RoleCode, Selection } from './activity';
import { OfficeAudio } from './office-audio';
import type { AudioLevels } from './office-audio';
import { defaultDialogue } from './office-dialogue';
import OfficeDialogueSettings from './office-dialogue-settings';
import type { OfficeLifeSnapshot } from './office-life';
import { stations, viewHeight, viewWidth } from './office-map';
import type { WallMode } from './office-map';
import type { ActivityName, Need } from './office-personalities';
import type { CameraControl, OfficeState } from './office-scene';

type Renderer = {
    setOfficeState(state: OfficeState, immediate?: boolean): void;
    setNeed(role: RoleCode, need: Need, value: number): void;
    controlCamera(action: CameraControl): void;
    suggest(role: RoleCode, activity: ActivityName): boolean;
};

export type NeedEdit = { role: RoleCode; need: Need; value: number };
export type OfficeSuggestion = { role: RoleCode; activity: ActivityName };

export default function Office({
    state,
    onSelect,
    onLife,
    needEdit,
    suggestion,
    fillViewport = false,
    toolbarExtra,
    statusNote,
}: {
    state: Omit<OfficeState, 'reducedMotion'>;
    onSelect: (selection: Selection) => void;
    onLife: (snapshot: OfficeLifeSnapshot) => void;
    needEdit: NeedEdit | null;
    suggestion: OfficeSuggestion | null;
    fillViewport?: boolean;
    toolbarExtra?: ReactNode;
    statusNote?: ReactNode;
}) {
    const host = useRef<HTMLDivElement>(null);
    const panel = useRef<HTMLDivElement>(null);
    const effectsRef = useRef<HTMLDivElement>(null);
    const renderer = useRef<Renderer>(null);
    const audio = useRef<OfficeAudio>(null);
    const latest = useRef<Omit<OfficeState, 'reducedMotion'>>(state);
    const select = useRef(onSelect);
    const publish = useRef(onLife);
    const [screen, setScreen] = useState<'loading' | 'ready' | 'failed'>(
        'loading',
    );
    const [wallMode, setWallMode] = useState<WallMode>('cutaway');
    const [debug, setDebug] = useState(false);
    const [follow, setFollow] = useState(false);
    const [effects, setEffects] = useState(true);
    const [dayCycle, setDayCycle] = useState(false);
    const [dialogue, setDialogue] = useState(defaultDialogue);
    const [openMenu, setOpenMenu] = useState<'effects' | 'dialogue' | null>(
        null,
    );
    const [fullscreen, setFullscreen] = useState(false);
    const [expanded, setExpanded] = useState(false);
    const [audioError, setAudioError] = useState(false);
    const [levels, setLevels] = useState<AudioLevels>({
        enabled: false,
        master: 0.45,
        effects: 0.55,
        ambience: 0.3,
    });
    const agentSelected = stations.some(
        (station) => station.role === state.selection,
    );

    useEffect(() => {
        publish.current = onLife;
    }, [onLife]);

    useEffect(() => {
        if (openMenu !== 'effects') return;
        const onPointerDown = (event: PointerEvent) => {
            if (
                effectsRef.current &&
                !effectsRef.current.contains(event.target as Node)
            ) {
                setOpenMenu(null);
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setOpenMenu(null);
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [openMenu]);

    useEffect(() => {
        if (needEdit)
            renderer.current?.setNeed(
                needEdit.role,
                needEdit.need,
                needEdit.value,
            );
    }, [needEdit]);

    useEffect(() => {
        if (suggestion)
            renderer.current?.suggest(suggestion.role, suggestion.activity);
    }, [suggestion]);

    useLayoutEffect(() => {
        latest.current = {
            ...state,
            wallMode,
            follow: follow && agentSelected,
            effects,
            dayCycle,
            dialogue,
            debug,
        };
        select.current = onSelect;
        renderer.current?.setOfficeState({
            ...latest.current,
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)')
                .matches,
        });
    }, [
        state,
        onSelect,
        wallMode,
        follow,
        agentSelected,
        effects,
        dayCycle,
        dialogue,
        debug,
    ]);

    useEffect(() => {
        const sync = () =>
            setFullscreen(document.fullscreenElement === panel.current);
        document.addEventListener('fullscreenchange', sync);
        return () => document.removeEventListener('fullscreenchange', sync);
    }, []);

    useEffect(() => {
        if (!expanded) return;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setExpanded(false);
            if (event.key !== 'Tab') return;
            const controls = Array.from(
                panel.current?.querySelectorAll<HTMLElement>(
                    'button:not(:disabled), select, input:not(:disabled), summary',
                ) ?? [],
            ).filter((control) => control.getClientRects().length > 0);
            const first = controls[0];
            const last = controls.at(-1);
            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first?.focus();
            }
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = overflow;
            document.removeEventListener('keydown', onKey);
        };
    }, [expanded]);

    useEffect(() => {
        const apply = () =>
            audio.current?.setLevels({
                ...levels,
                enabled: levels.enabled && !document.hidden,
            });
        apply();
        document.addEventListener('visibilitychange', apply);
        return () => document.removeEventListener('visibilitychange', apply);
    }, [levels]);

    async function toggleAudio() {
        setAudioError(false);
        if (levels.enabled) {
            audio.current?.close();
            audio.current = null;
            setLevels({ ...levels, enabled: false });
            return;
        }
        try {
            audio.current ??= new OfficeAudio();
            await audio.current.enable();
            setLevels((current) => ({ ...current, enabled: true }));
        } catch {
            audio.current?.close();
            audio.current = null;
            setAudioError(true);
        }
    }

    function camera(action: CameraControl) {
        if (action === 'fit') setFollow(false);
        renderer.current?.controlCamera(action);
    }

    async function toggleFullscreen() {
        if (expanded) {
            setExpanded(false);
            return;
        }
        try {
            if (document.fullscreenElement === panel.current)
                await document.exitFullscreen();
            else if (
                panel.current?.requestFullscreen &&
                document.fullscreenEnabled
            )
                await panel.current.requestFullscreen();
            else setExpanded(true);
        } catch {
            setExpanded(true);
        }
    }

    const immersive = fullscreen || expanded;

    useEffect(() => {
        const target = host.current;
        if (!target) return;
        let active = true;
        let dispose: (() => void) | undefined;
        const media = window.matchMedia('(prefers-reduced-motion: reduce)');
        const reset = () =>
            renderer.current?.setOfficeState({
                ...latest.current,
                reducedMotion: media.matches,
            });
        media.addEventListener('change', reset);
        void import('./office-scene')
            .then(({ mountOffice }) => {
                if (!active) return;
                dispose = mountOffice(
                    target,
                    (selection) => select.current(selection),
                    (scene) => {
                        if (!active) return;
                        renderer.current = scene;
                        scene.setOfficeState(
                            { ...latest.current, reducedMotion: media.matches },
                            true,
                        );
                        setScreen('ready');
                    },
                    () => {
                        if (active) setScreen('failed');
                    },
                    (snapshot) => {
                        if (active) publish.current(snapshot);
                    },
                    (sound) => audio.current?.play(sound),
                );
            })
            .catch(() => {
                if (active) setScreen('failed');
            });

        return () => {
            active = false;
            renderer.current = null;
            media.removeEventListener('change', reset);
            dispose?.();
            audio.current?.close();
            audio.current = null;
        };
    }, []);

    return (
        <div
            ref={panel}
            className={cn(
                'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border border-border bg-[var(--office-frame)] text-[var(--office-ink)]',
                expanded ? 'fixed inset-0 z-50' : 'relative rounded-md',
                fillViewport && !expanded && 'lg:h-full',
            )}
            role={expanded ? 'dialog' : 'group'}
            aria-modal={expanded || undefined}
            aria-label="Interactive isometric office"
        >
            <div className="z-10 flex shrink-0 flex-wrap items-center gap-x-1 gap-y-1 border-b border-white/10 bg-[var(--office-toolbar)] px-2 py-1 text-xs text-[var(--office-ink)]">
                <div className="flex items-center gap-0.5">
                    <CameraButton
                        label="Zoom out"
                        disabled={screen !== 'ready'}
                        onClick={() => camera('out')}
                    >
                        <Minus className="size-3.5" />
                    </CameraButton>
                    <CameraButton
                        label="Zoom in"
                        disabled={screen !== 'ready'}
                        onClick={() => camera('in')}
                    >
                        <Plus className="size-3.5" />
                    </CameraButton>
                    <CameraButton
                        label="Fit office"
                        disabled={screen !== 'ready'}
                        onClick={() => camera('fit')}
                    >
                        <Scan className="size-3.5" />
                        <span className="hidden sm:inline">Fit</span>
                    </CameraButton>
                    <CameraButton
                        label={
                            agentSelected
                                ? 'Follow selected agent'
                                : 'Select an agent to follow'
                        }
                        disabled={!agentSelected || screen !== 'ready'}
                        pressed={follow && agentSelected}
                        onClick={() => setFollow(!follow)}
                    >
                        <LocateFixed className="size-3.5" />
                        <span className="hidden sm:inline">Follow</span>
                    </CameraButton>
                </div>

                <span
                    aria-hidden="true"
                    className="mx-0.5 hidden h-4 w-px bg-white/15 sm:block"
                />

                <label className="flex items-center gap-1">
                    <span className="hidden text-[#c2beb2] xl:inline">
                        Walls
                    </span>
                    <select
                        aria-label="Wall visibility"
                        value={wallMode}
                        className="rounded border border-white/15 bg-[#262925] px-1.5 py-0.5 text-xs text-[var(--office-ink)]"
                        onChange={(event) =>
                            setWallMode(event.target.value as WallMode)
                        }
                    >
                        <option value="auto">Auto</option>
                        <option value="full">Full</option>
                        <option value="cutaway">Cutaway</option>
                    </select>
                </label>

                {toolbarExtra && (
                    <>
                        <span
                            aria-hidden="true"
                            className="mx-0.5 hidden h-4 w-px bg-white/15 sm:block"
                        />
                        <div className="flex flex-wrap items-center gap-1">
                            {toolbarExtra}
                        </div>
                    </>
                )}

                <div className="ml-auto flex items-center gap-0.5">
                    {statusNote && (
                        <span className="mr-1.5 hidden text-[11px] text-[#c2beb2] 2xl:inline">
                            {statusNote}
                        </span>
                    )}
                    <CameraButton
                        label={
                            levels.enabled
                                ? 'Mute office sound'
                                : 'Play office sound'
                        }
                        pressed={levels.enabled}
                        onClick={() => void toggleAudio()}
                    >
                        {levels.enabled ? (
                            <Volume2 className="size-3.5 text-[var(--office-mint)]" />
                        ) : (
                            <VolumeX className="size-3.5" />
                        )}
                    </CameraButton>
                    <div ref={effectsRef} className="relative">
                        <button
                            type="button"
                            aria-expanded={openMenu === 'effects'}
                            onClick={() =>
                                setOpenMenu(
                                    openMenu === 'effects' ? null : 'effects',
                                )
                            }
                            className="flex cursor-pointer items-center gap-1 rounded border border-transparent px-1.5 py-1 hover:bg-white/10 aria-expanded:border-[var(--office-mint)]/60 aria-expanded:bg-white/10"
                        >
                            <SlidersHorizontal
                                aria-hidden="true"
                                className="size-3.5"
                            />
                            <span className="hidden md:inline">Effects</span>
                        </button>
                        {openMenu === 'effects' && (
                            <div className="absolute right-0 z-20 mt-1 w-max space-y-2 rounded-md border border-white/15 bg-[#2b2e29] p-3 text-[var(--office-ink)] shadow-xl">
                                <label className="flex cursor-pointer gap-2">
                                    <input
                                        type="checkbox"
                                        className="accent-[var(--office-mint)]"
                                        checked={effects}
                                        onChange={(event) =>
                                            setEffects(event.target.checked)
                                        }
                                    />
                                    Environmental effects
                                </label>
                                <label className="flex cursor-pointer gap-2">
                                    <input
                                        type="checkbox"
                                        className="accent-[var(--office-mint)]"
                                        checked={dayCycle}
                                        disabled={!effects}
                                        onChange={(event) =>
                                            setDayCycle(event.target.checked)
                                        }
                                    />
                                    Day and night cycle
                                </label>
                                <label className="flex cursor-pointer gap-2 border-t border-white/12 pt-2">
                                    <input
                                        type="checkbox"
                                        className="accent-[var(--office-mint)]"
                                        checked={levels.enabled}
                                        onChange={() => void toggleAudio()}
                                    />
                                    Play office sound
                                </label>
                                {(
                                    [
                                        ['master', 'Master volume'],
                                        ['effects', 'Effects volume'],
                                        ['ambience', 'Ambient volume'],
                                    ] as const
                                ).map(([channel, label]) => (
                                    <label
                                        className="flex items-center justify-between gap-3"
                                        key={channel}
                                    >
                                        {label}
                                        <input
                                            type="range"
                                            min={0}
                                            max={1}
                                            step={0.05}
                                            value={levels[channel]}
                                            className="w-20 accent-[var(--office-mint)]"
                                            onChange={(event) =>
                                                setLevels({
                                                    ...levels,
                                                    [channel]:
                                                        event.target
                                                            .valueAsNumber,
                                                })
                                            }
                                        />
                                    </label>
                                ))}
                                {audioError && (
                                    <p role="status" className="text-amber-200">
                                        Sound is unavailable in this browser.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                    <OfficeDialogueSettings
                        value={dialogue}
                        change={setDialogue}
                        open={openMenu === 'dialogue'}
                        onToggle={() =>
                            setOpenMenu(
                                openMenu === 'dialogue' ? null : 'dialogue',
                            )
                        }
                        onClose={() => setOpenMenu(null)}
                    />
                    {import.meta.env.DEV && (
                        <CameraButton
                            label="Show office layout diagnostics"
                            pressed={debug}
                            onClick={() => setDebug(!debug)}
                        >
                            Layout
                        </CameraButton>
                    )}
                    <CameraButton
                        label={
                            immersive ? 'Exit fullscreen' : 'Enter fullscreen'
                        }
                        onClick={() => void toggleFullscreen()}
                    >
                        {immersive ? (
                            <Shrink className="size-3.5" />
                        ) : (
                            <Expand className="size-3.5" />
                        )}
                    </CameraButton>
                </div>
            </div>
            <div
                className={cn(
                    'relative min-h-0 w-full',
                    immersive
                        ? 'flex-1'
                        : fillViewport
                          ? 'aspect-[1336/740] min-h-[260px] lg:aspect-auto lg:min-h-0 lg:flex-1'
                          : '',
                )}
                style={
                    immersive || fillViewport
                        ? undefined
                        : { aspectRatio: `${viewWidth} / ${viewHeight}` }
                }
            >
                <div
                    ref={host}
                    data-office-scene={screen}
                    className="absolute inset-0 touch-none [&_canvas]:[image-rendering:pixelated]"
                />
                {screen !== 'ready' && (
                    <p
                        className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center text-sm text-[var(--office-ink)]/85"
                        role="status"
                    >
                        {screen === 'loading'
                            ? 'Loading the office…'
                            : 'The office canvas is unavailable. Use the agent and room controls.'}
                    </p>
                )}
            </div>
        </div>
    );
}

function CameraButton({
    label,
    pressed,
    disabled,
    onClick,
    children,
}: {
    label: string;
    pressed?: boolean;
    disabled?: boolean;
    onClick: () => void;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            title={label}
            aria-label={label}
            aria-pressed={pressed}
            disabled={disabled}
            onClick={onClick}
            className="flex items-center gap-1 rounded border border-transparent px-1.5 py-1 hover:bg-white/10 focus-visible:outline-2 disabled:opacity-45 aria-pressed:border-[var(--office-mint)]/60 aria-pressed:bg-white/10"
        >
            {children}
        </button>
    );
}

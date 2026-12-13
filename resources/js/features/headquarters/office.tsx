import { useEffect, useRef, useState } from 'react';
import { Expand, LocateFixed, Minus, Plus, Scan, Shrink } from 'lucide-react';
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
}: {
    state: Omit<OfficeState, 'reducedMotion'>;
    onSelect: (selection: Selection) => void;
    onLife: (snapshot: OfficeLifeSnapshot) => void;
    needEdit: NeedEdit | null;
    suggestion: OfficeSuggestion | null;
}) {
    const host = useRef<HTMLDivElement>(null);
    const panel = useRef<HTMLDivElement>(null);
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

    useEffect(() => {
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
            className={`fullscreen:justify-center flex min-w-0 flex-col overflow-hidden border border-[#3c5752] bg-[#132627] ${expanded ? 'fixed inset-0 z-50' : 'relative rounded-xl'}`}
            role={expanded ? 'dialog' : 'group'}
            aria-modal={expanded || undefined}
            aria-label="Interactive isometric office"
        >
            <div className="z-10 flex flex-wrap items-center gap-x-1 gap-y-1 border-b border-[#3c5752] bg-[#173132] px-2 py-1.5 text-xs text-[#d9e9df]">
                <CameraButton
                    label="Zoom out"
                    disabled={screen !== 'ready'}
                    onClick={() => camera('out')}
                >
                    <Minus className="size-4" />
                </CameraButton>
                <CameraButton
                    label="Zoom in"
                    disabled={screen !== 'ready'}
                    onClick={() => camera('in')}
                >
                    <Plus className="size-4" />
                </CameraButton>
                <CameraButton
                    label="Fit office"
                    disabled={screen !== 'ready'}
                    onClick={() => camera('fit')}
                >
                    <Scan className="size-4" />
                    <span>Fit</span>
                </CameraButton>
                <CameraButton
                    label="Follow selected agent"
                    disabled={!agentSelected || screen !== 'ready'}
                    pressed={follow && agentSelected}
                    onClick={() => setFollow(!follow)}
                >
                    <LocateFixed className="size-4" />
                    <span>Follow</span>
                </CameraButton>
                <label className="ml-1 flex items-center gap-1">
                    <span>Walls</span>
                    <select
                        value={wallMode}
                        className="rounded border border-[#536e68] bg-[#183330] px-1 py-1"
                        onChange={(event) =>
                            setWallMode(event.target.value as WallMode)
                        }
                    >
                        <option value="auto">Auto</option>
                        <option value="full">Full</option>
                        <option value="cutaway">Cutaway</option>
                    </select>
                </label>
                <details className="relative ml-auto">
                    <summary className="cursor-pointer rounded px-1.5 py-1">
                        Effects
                    </summary>
                    <div className="absolute right-0 mt-1 w-max space-y-2 rounded-md border border-[#567870] bg-[#183330] p-3 shadow-lg">
                        <label className="flex gap-2">
                            <input
                                type="checkbox"
                                checked={effects}
                                onChange={(event) =>
                                    setEffects(event.target.checked)
                                }
                            />
                            Environmental effects
                        </label>
                        <label className="flex gap-2">
                            <input
                                type="checkbox"
                                checked={dayCycle}
                                disabled={!effects}
                                onChange={(event) =>
                                    setDayCycle(event.target.checked)
                                }
                            />
                            Day and night cycle
                        </label>
                        <label className="flex gap-2 border-t border-[#567870] pt-2">
                            <input
                                type="checkbox"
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
                                    className="w-20 accent-emerald-400"
                                    onChange={(event) =>
                                        setLevels({
                                            ...levels,
                                            [channel]:
                                                event.target.valueAsNumber,
                                        })
                                    }
                                />
                            </label>
                        ))}
                        {audioError && (
                            <p role="status">
                                Sound is unavailable in this browser.
                            </p>
                        )}
                    </div>
                </details>
                <OfficeDialogueSettings value={dialogue} change={setDialogue} />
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
                    label={immersive ? 'Exit fullscreen' : 'Enter fullscreen'}
                    onClick={() => void toggleFullscreen()}
                >
                    {immersive ? (
                        <Shrink className="size-4" />
                    ) : (
                        <Expand className="size-4" />
                    )}
                </CameraButton>
            </div>
            <div
                className={immersive ? 'relative min-h-0 flex-1' : 'relative'}
                style={
                    immersive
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
                        className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center text-sm text-emerald-100/85"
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
            className="flex items-center gap-1 rounded border border-transparent p-1.5 hover:bg-[#2b4b46] focus-visible:outline-2 disabled:opacity-50 aria-pressed:border-[#84af98] aria-pressed:bg-[#2b4b46]"
        >
            {children}
        </button>
    );
}

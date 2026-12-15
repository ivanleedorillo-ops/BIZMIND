import { useEffect, useRef } from 'react';
import type { DialogueSettings, Frequency } from './office-dialogue';

const toggles = [
    ['speech', 'Show speech bubbles'],
    ['thoughts', 'Show thought bubbles'],
    ['typewriter', 'Typewriter text'],
    ['animations', 'Bubble animations'],
    ['reactions', 'Emotional reactions'],
] as const;

const rates = [
    ['dialogue', 'Dialogue frequency'],
    ['social', 'Social activity frequency'],
    ['environment', 'Furniture interaction frequency'],
] as const;

export default function OfficeDialogueSettings({
    value,
    change,
    open,
    onToggle,
    onClose,
}: {
    value: DialogueSettings;
    change: (settings: DialogueSettings) => void;
    open: boolean;
    onToggle: () => void;
    onClose: () => void;
}) {
    const container = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const onPointerDown = (event: PointerEvent) => {
            if (
                container.current &&
                !container.current.contains(event.target as Node)
            ) {
                onClose();
            }
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') onClose();
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [open, onClose]);

    return (
        <div ref={container} className="relative">
            <button
                type="button"
                aria-expanded={open}
                onClick={onToggle}
                className="cursor-pointer rounded border border-transparent px-2 py-1 hover:bg-white/10 aria-expanded:border-[var(--office-mint)]/60 aria-expanded:bg-white/10"
            >
                Dialogue
            </button>
            {open && (
                <div className="absolute right-0 z-20 mt-1 max-h-[min(60vh,22rem)] w-60 space-y-2 overflow-y-auto rounded-md border border-white/15 bg-[#2b2e29] p-3 text-[var(--office-ink)] shadow-xl">
                    {toggles.map(([key, label]) => (
                        <label
                            key={key}
                            className="flex cursor-pointer items-center gap-2"
                        >
                            <input
                                type="checkbox"
                                className="accent-[var(--office-mint)]"
                                checked={value[key]}
                                onChange={(event) =>
                                    change({
                                        ...value,
                                        [key]: event.target.checked,
                                    })
                                }
                            />
                            {label}
                        </label>
                    ))}
                    <label className="flex items-center justify-between gap-2 border-t border-white/12 pt-2">
                        Dialogue text size
                        <input
                            type="range"
                            min={11}
                            max={17}
                            step={1}
                            className="w-16 accent-[var(--office-mint)]"
                            value={value.textSize}
                            onChange={(event) =>
                                change({
                                    ...value,
                                    textSize: event.target.valueAsNumber,
                                })
                            }
                        />
                    </label>
                    {rates.map(([key, label]) => (
                        <label
                            key={key}
                            className="flex items-center justify-between gap-2"
                        >
                            {label}
                            <select
                                value={value[key]}
                                className="rounded border border-white/15 bg-[#262925] px-1.5 py-1 text-[var(--office-ink)]"
                                onChange={(event) =>
                                    change({
                                        ...value,
                                        [key]: event.target.value as Frequency,
                                    })
                                }
                            >
                                <option value="off">Off</option>
                                <option value="less">Less</option>
                                <option value="normal">Normal</option>
                                <option value="more">More</option>
                            </select>
                        </label>
                    ))}
                </div>
            )}
        </div>
    );
}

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
}: {
    value: DialogueSettings;
    change: (settings: DialogueSettings) => void;
}) {
    return (
        <details className="relative">
            <summary className="cursor-pointer rounded px-1.5 py-1">
                Dialogue
            </summary>
            <div className="absolute right-0 mt-1 max-h-[min(60vh,22rem)] w-56 space-y-2 overflow-y-auto rounded-md border border-[#567870] bg-[#183330] p-3 shadow-lg">
                {toggles.map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2">
                        <input
                            type="checkbox"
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
                <label className="flex items-center justify-between gap-2 border-t border-[#567870] pt-2">
                    Dialogue text size
                    <input
                        type="range"
                        min={11}
                        max={17}
                        step={1}
                        className="w-16 accent-emerald-400"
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
                            className="rounded border border-[#536e68] bg-[#183330] px-1 py-1"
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
        </details>
    );
}

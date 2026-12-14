import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Keyboard } from 'lucide-react';
import { cn } from '@/lib/utils';

export type CommandItem = {
    id: string;
    label: string;
    description?: string;
    shortcut?: string;
    icon?: React.ReactNode;
    action: () => void;
    keywords?: string[];
    section?: string;
};

type CommandPaletteProps = {
    isOpen: boolean;
    onClose: () => void;
    items: CommandItem[];
};

export function CommandPalette({
    isOpen,
    onClose,
    items,
}: CommandPaletteProps) {
    const [query, setQuery] = useState('');
    const [selectedIndex, setSelectedIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    const filteredItems = items
        .filter((item) => {
            if (!query) return true;
            const searchText = [
                item.label,
                item.description,
                item.keywords?.join(' '),
                item.section,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return searchText.includes(query.toLowerCase());
        })
        .map((item, index) => ({ ...item, filteredIndex: index }));

    useEffect(() => {
        if (isOpen) {
            setQuery('');
            setSelectedIndex(0);
            setTimeout(() => inputRef.current?.focus(), 0);

            const handleKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'Escape') {
                    onClose();
                }
            };
            document.addEventListener('keydown', handleKeyDown);
            document.body.style.overflow = 'hidden';
            return () => {
                document.removeEventListener('keydown', handleKeyDown);
                document.body.style.overflow = '';
            };
        }
    }, [isOpen, onClose]);

    useEffect(() => {
        if (isOpen && listRef.current) {
            const selectedItem = listRef.current.querySelector(
                '[data-selected="true"]',
            );
            selectedItem?.scrollIntoView({ block: 'nearest' });
        }
    }, [selectedIndex, isOpen]);

    const handleKeyDown = (e: React.KeyboardEvent) => {
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setSelectedIndex((prev) =>
                    prev < filteredItems.length - 1 ? prev + 1 : 0,
                );
                break;
            case 'ArrowUp':
                e.preventDefault();
                setSelectedIndex((prev) =>
                    prev > 0 ? prev - 1 : filteredItems.length - 1,
                );
                break;
            case 'Enter':
                e.preventDefault();
                if (filteredItems[selectedIndex]) {
                    filteredItems[selectedIndex].action();
                    onClose();
                }
                break;
            case 'Escape':
                onClose();
                break;
        }
    };

    if (!isOpen) return null;

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-start justify-center pt-16"
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
        >
            <div
                className="fixed inset-0 bg-black/30 backdrop-blur-sm"
                onClick={onClose}
                aria-hidden="true"
            />
            <div className="relative w-full max-w-2xl overflow-hidden rounded-xl border border-border bg-popover shadow-2xl">
                <div className="flex items-center gap-2 border-b border-border px-4 py-3">
                    <Search
                        className="size-5 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                    />
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setSelectedIndex(0);
                        }}
                        onKeyDown={handleKeyDown}
                        placeholder="Type a command or search..."
                        className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none"
                        aria-label="Command palette search"
                        autoComplete="off"
                    />
                    <Keyboard
                        className="size-4 shrink-0 text-muted-foreground/50"
                        aria-hidden="true"
                    />
                    <button
                        onClick={onClose}
                        className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                        aria-label="Close command palette"
                    >
                        <X className="size-4" />
                    </button>
                </div>
                <div
                    ref={listRef}
                    className="max-h-[60vh] overflow-y-auto p-2"
                    role="listbox"
                    aria-label="Available commands"
                >
                    {filteredItems.length === 0 ? (
                        <div className="py-8 text-center text-sm text-muted-foreground">
                            No commands found
                        </div>
                    ) : (
                        <>
                            {Object.entries(
                                filteredItems.reduce(
                                    (acc, item) => {
                                        const section =
                                            item.section || 'Commands';
                                        if (!acc[section]) acc[section] = [];
                                        acc[section].push(item);
                                        return acc;
                                    },
                                    {} as Record<string, typeof filteredItems>,
                                ),
                            ).map(([sectionName, sectionItems]) => (
                                <div key={sectionName}>
                                    <div className="px-3 py-1.5 font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
                                        {sectionName}
                                    </div>
                                    {sectionItems.map((item) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            onClick={() => {
                                                item.action();
                                                onClose();
                                            }}
                                            onMouseEnter={() =>
                                                setSelectedIndex(
                                                    item.filteredIndex,
                                                )
                                            }
                                            data-selected={
                                                item.filteredIndex ===
                                                selectedIndex
                                            }
                                            className={cn(
                                                'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors',
                                                item.filteredIndex ===
                                                    selectedIndex
                                                    ? 'bg-accent text-accent-foreground'
                                                    : 'text-foreground hover:bg-accent hover:text-accent-foreground',
                                            )}
                                            role="option"
                                            aria-selected={
                                                item.filteredIndex ===
                                                selectedIndex
                                            }
                                        >
                                            {item.icon && (
                                                <span
                                                    className="flex size-4 shrink-0 items-center justify-center"
                                                    aria-hidden="true"
                                                >
                                                    {item.icon}
                                                </span>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <span className="block truncate font-medium">
                                                    {item.label}
                                                </span>
                                                {item.description && (
                                                    <span className="block truncate text-xs text-muted-foreground/70">
                                                        {item.description}
                                                    </span>
                                                )}
                                            </div>
                                            {item.shortcut && (
                                                <kbd
                                                    className="flex items-center gap-1 rounded border border-border bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                                                    aria-hidden="true"
                                                >
                                                    {(() => {
                                                        const shortcut =
                                                            item.shortcut!;
                                                        return shortcut
                                                            .split('+')
                                                            .map((key, i) => (
                                                                <span key={i}>
                                                                    {key.trim()}
                                                                    {i <
                                                                        shortcut.split(
                                                                            '+',
                                                                        )
                                                                            .length -
                                                                            1 && (
                                                                        <span className="mx-0.5">
                                                                            +
                                                                        </span>
                                                                    )}
                                                                </span>
                                                            ));
                                                    })()}
                                                </kbd>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            ))}
                        </>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
}

export function useCommandPalette() {
    const [isOpen, setIsOpen] = useState(false);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
                e.preventDefault();
                setIsOpen(true);
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, []);

    return { isOpen, setIsOpen };
}

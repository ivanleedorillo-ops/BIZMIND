import { Moon, Sun } from 'lucide-react';
import { useAppearance } from '@/hooks/use-appearance';
import type { Appearance } from '@/hooks/use-appearance';

const meta: Record<Appearance, { label: string; Icon: typeof Sun }> = {
    light: { label: 'Light mode', Icon: Sun },
    dark: { label: 'Dark mode', Icon: Moon },
};

export function ThemeToggle({ className = '' }: { className?: string }) {
    const { appearance, updateAppearance } = useAppearance();
    const next: Appearance = appearance === 'dark' ? 'light' : 'dark';
    const { label, Icon } = meta[appearance];

    return (
        <button
            type="button"
            data-theme-toggle={appearance}
            onClick={() => updateAppearance(next)}
            aria-label={`${label}. Switch to ${meta[next].label.toLowerCase()}`}
            title={`Switch to ${meta[next].label.toLowerCase()}`}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground ${className}`}
        >
            <Icon aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">{label}</span>
        </button>
    );
}

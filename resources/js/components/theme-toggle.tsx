import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { useAppearance } from '@/hooks/use-appearance';
import type { Appearance } from '@/hooks/use-appearance';

const meta: Record<Appearance, { label: string; Icon: typeof Sun }> = {
    light: { label: 'Light mode', Icon: Sun },
    dark: { label: 'Dark mode', Icon: Moon },
};

export function ThemeToggle({ className }: { className?: string }) {
    const { appearance, updateAppearance } = useAppearance();
    const next: Appearance = appearance === 'dark' ? 'light' : 'dark';
    const { label, Icon } = meta[appearance];

    return (
        <Tooltip>
            <TooltipTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    data-theme-toggle={appearance}
                    onClick={() => updateAppearance(next)}
                    aria-label={`${label}. Switch to ${meta[next].label.toLowerCase()}`}
                    className={className}
                >
                    <Icon aria-hidden="true" className="size-4" />
                    <span className="hidden text-xs sm:inline">{label}</span>
                </Button>
            </TooltipTrigger>
            <TooltipContent>
                <p>Switch to {meta[next].label.toLowerCase()}</p>
            </TooltipContent>
        </Tooltip>
    );
}

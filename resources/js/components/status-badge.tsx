import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'success' | 'info' | 'warning' | 'danger' | 'review';

const toneClasses: Record<Tone, string> = {
    neutral: 'border-border bg-muted/70 text-foreground',
    success:
        'border-emerald-600/30 bg-emerald-500/12 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200',
    info: 'border-sky-600/30 bg-sky-500/12 text-sky-800 dark:border-sky-400/30 dark:bg-sky-500/15 dark:text-sky-200',
    warning:
        'border-amber-600/35 bg-amber-500/12 text-amber-900 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-200',
    danger: 'border-destructive/40 bg-destructive/10 text-destructive dark:border-destructive/50 dark:bg-destructive/20 dark:text-destructive-foreground',
    review: 'border-violet-600/30 bg-violet-500/12 text-violet-800 dark:border-violet-400/30 dark:bg-violet-500/15 dark:text-violet-200',
};

const dotClasses: Record<Tone, string> = {
    neutral: 'bg-muted-foreground',
    success: 'bg-emerald-600 dark:bg-emerald-400',
    info: 'bg-sky-600 dark:bg-sky-400',
    warning: 'bg-amber-600 dark:bg-amber-400',
    danger: 'bg-destructive dark:bg-red-400',
    review: 'bg-violet-600 dark:bg-violet-400',
};

const statusToneMap: Record<string, Tone> = {
    completed: 'success',
    complete: 'success',
    committed: 'success',
    ready: 'success',
    live: 'success',
    owner: 'success',
    running: 'info',
    working: 'info',
    previewed: 'info',
    validated: 'info',
    staff: 'info',
    reviewing: 'review',
    meeting: 'review',
    queued: 'warning',
    waiting: 'warning',
    uploaded: 'warning',
    draft: 'warning',
    insufficient_history: 'warning',
    failed: 'danger',
    error: 'danger',
    cancelled: 'neutral',
    cancelling: 'warning',
    archived: 'neutral',
    viewer: 'neutral',
    idle: 'neutral',
    mock: 'neutral',
    openai: 'info',
    gemini: 'success',
};

export function toneForStatus(status: string | null | undefined): Tone {
    if (!status) return 'neutral';
    return statusToneMap[status.toLowerCase()] ?? 'neutral';
}

export function StatusBadge({
    label,
    tone,
    status,
    dot = false,
    pulse = false,
    className,
}: {
    label: string;
    tone?: Tone;
    status?: string | null;
    dot?: boolean;
    pulse?: boolean;
    className?: string;
}) {
    const resolved = tone ?? toneForStatus(status ?? label);

    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium whitespace-nowrap capitalize',
                toneClasses[resolved],
                className,
            )}
        >
            {dot && (
                <span
                    aria-hidden="true"
                    className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        dotClasses[resolved],
                        pulse && 'animate-pulse motion-reduce:animate-none',
                    )}
                />
            )}
            {label}
        </span>
    );
}

import { cn } from '@/lib/utils';

interface IconProps {
    className?: string;
}

type EmptyStateVariant = 'no-data' | 'no-permission' | 'error' | 'loading' | 'no-results';

interface EmptyStateConfig {
    icon: (props: IconProps) => React.ReactNode;
    title: string;
    description: string;
    action?: { label: string; onClick?: () => void; href?: string };
}

const variantConfig: Record<EmptyStateVariant, EmptyStateConfig> = {
    'no-data': {
        icon: ({ className }) => (
            <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
                <path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
            </svg>
        ),
        title: 'No data available',
        description: 'There are no items to display yet.',
    },
    'no-permission': {
        icon: ({ className }) => (
            <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0110 0v4" />
            </svg>
        ),
        title: 'Access restricted',
        description: 'You don\'t have permission to view this content.',
    },
    'error': {
        icon: ({ className }) => (
            <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
        ),
        title: 'Something went wrong',
        description: 'An error occurred while loading this content.',
        action: { label: 'Try again', href: '' },
    },
    'loading': {
        icon: ({ className }) => (
            <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
                <path d="M21 12a9 9 0 11-6.219-8.56" />
            </svg>
        ),
        title: 'Loading...',
        description: 'Please wait while we fetch the data.',
    },
    'no-results': {
        icon: ({ className }) => (
            <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5}>
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
        ),
        title: 'No results found',
        description: 'Try adjusting your search or filter criteria.',
    },
};

interface EmptyStateProps {
    variant: EmptyStateVariant;
    title?: string;
    description?: string;
    action?: { label: string; onClick?: () => void; href?: string };
    className?: string;
    'aria-live'?: 'polite' | 'assertive' | 'off';
}

export function EmptyState({
    variant,
    title,
    description,
    action,
    className,
    'aria-live': ariaLive = 'polite',
}: EmptyStateProps) {
    const config = variantConfig[variant];
    const Icon = config.icon;

    return (
        <div
            role={variant === 'loading' ? 'status' : 'region'}
            aria-live={ariaLive}
            aria-atomic="true"
            className={cn(
                'pixel-panel flex flex-col items-center justify-center gap-4 p-8 md:p-12 text-center border-dashed',
                variant === 'error' && 'border-destructive/50 bg-destructive/5',
                variant === 'loading' && 'border-primary/50 bg-primary/5',
                className,
            )}
        >
            <Icon
                aria-hidden="true"
                className={cn(
                    'size-10 text-muted-foreground/60',
                    variant === 'loading' && 'animate-spin text-primary',
                    variant === 'error' && 'text-destructive',
                )}
            />
            <div className="space-y-1 max-w-sm">
                <h3 className="text-lg font-semibold text-foreground">
                    {title ?? config.title}
                </h3>
                <p className="text-sm text-muted-foreground">
                    {description ?? config.description}
                </p>
            </div>
            {(action ?? config.action) && (
                <a
                    href={(action ?? config.action)?.href ?? '#'}
                    onClick={(e) => {
                        if ((action ?? config.action)?.onClick) {
                            e.preventDefault();
                            (action ?? config.action)!.onClick!();
                        }
                    }}
                    className="inline-flex items-center gap-2 rounded-sm border border-primary bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                    {(action ?? config.action)!.label}
                </a>
            )}
        </div>
    );
}
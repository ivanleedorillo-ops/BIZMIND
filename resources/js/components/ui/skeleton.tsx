import { cn } from '@/lib/utils';

interface SkeletonProps {
    className?: string;
    variant?: 'text' | 'circular' | 'rectangular' | 'card';
    width?: string | number;
    height?: string | number;
    count?: number;
    animation?: 'pulse' | 'wave' | 'none';
}

export function Skeleton({
    className,
    variant = 'text',
    width,
    height,
    count = 1,
    animation = 'pulse',
    style,
}: SkeletonProps & { style?: React.CSSProperties }) {
    const baseStyles = 'bg-muted animate-pixel-pulse';
    const animationStyles = animation === 'none' ? 'animate-none' : '';

    const variants = {
        text: 'h-4 w-full rounded-sm',
        circular: 'rounded-full',
        rectangular: 'rounded-md',
        card: 'rounded-lg border border-border',
    };

    const items = Array.from({ length: count }, (_, i) => (
        <div
            key={i}
            data-testid={count === 1 ? 'skeleton' : `skeleton-${variant}-${i}`}
            className={cn(
                baseStyles,
                variants[variant],
                animationStyles,
                className,
                variant === 'circular' && `size-${width ?? 10}`,
                variant === 'rectangular' && `w-${width ?? 'full'} h-${height ?? 12}`,
                variant === 'card' && `w-${width ?? 'full'} h-${height ?? 48}`,
                variant === 'text' && width && `w-[${width}]`,
            )}
            style={variant === 'text' && width ? { width } : undefined}
        />
    ));

    return count === 1 ? items[0] : <div className={cn('space-y-3', className)}>{items}</div>;
}

interface SkeletonGroupProps {
    className?: string;
    children: React.ReactNode;
}

export function SkeletonGroup({ className, children }: SkeletonGroupProps) {
    return <div className={cn('space-y-4', className)}>{children}</div>;
}

export function PageSkeleton({ sections = 3 }: { sections?: number }) {
    return (
        <div className="space-y-6 p-4 md:p-6" role="status" aria-label="Loading page content">
            <div className="flex items-center justify-between gap-4 border-b pb-4">
                <div className="space-y-2">
                    <Skeleton variant="text" width="40%" data-testid="skeleton-header" />
                    <Skeleton variant="text" width="60%" data-testid="skeleton-subheader" />
                </div>
                <Skeleton variant="rectangular" width="28" height="9" data-testid="skeleton-action" />
            </div>
            <SkeletonGroup>
                {Array.from({ length: sections }, (_, i) => (
                    <Skeleton key={i} variant="card" data-testid={`skeleton-card-${i}`} />
                ))}
            </SkeletonGroup>
        </div>
    );
}

export function TableSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
    return (
        <div className="space-y-3" role="status" aria-label="Loading table data">
            <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
                {Array.from({ length: columns }, (_, i) => (
                    <Skeleton key={i} variant="text" width="60%" data-testid={`skeleton-header-${i}`} />
                ))}
            </div>
            <div className="space-y-2 border-t pt-3">
                {Array.from({ length: rows }, (_, i) => (
                    <div key={i} className="grid gap-4" style={{ gridTemplateColumns: `repeat(${columns}, 1fr)` }}>
                        {Array.from({ length: columns }, (_, j) => (
                            <Skeleton key={j} variant="text" width="80%" data-testid={`skeleton-row-${i}-col-${j}`} />
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}

export function CardSkeleton({ count = 3 }: { count?: number }) {
    return (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading cards">
            {Array.from({ length: count }, (_, i) => (
                <Skeleton key={i} variant="card" height={56} data-testid={`skeleton-card-${i}`} />
            ))}
        </div>
    );
}

export function ListSkeleton({ count = 5 }: { count?: number }) {
    return (
        <div className="space-y-3" role="status" aria-label="Loading list items">
            {Array.from({ length: count }, (_, i) => (
                <div key={i} className="flex items-center gap-4" data-testid={`skeleton-list-item-${i}`}>
                    <Skeleton variant="circular" width={10} height={10} />
                    <div className="flex-1 space-y-2">
                        <Skeleton variant="text" width="40%" />
                        <Skeleton variant="text" width="60%" />
                    </div>
                </div>
            ))}
        </div>
    );
}

export function ChartSkeleton({ height = 64 }: { height?: number }) {
    return (
        <div className="pixel-skeleton" style={{ height: `${height}px` }} role="img" aria-label="Loading chart" data-testid="skeleton-chart" />
    );
}
import { Suspense, lazy, ComponentType, useState, useCallback } from 'react';
import {
    PageSkeleton,
    ChartSkeleton,
    TableSkeleton,
    CardSkeleton,
    ListSkeleton,
} from '@/components/ui/skeleton';

interface LazyPageOptions {
    fallback?: React.ReactNode;
    preload?: boolean;
}

export function lazyPage<T extends ComponentType<any>>(
    importFn: () => Promise<{ default: T }>,
    options: LazyPageOptions = {},
) {
    const Component = lazy(importFn);

    const { fallback = 'page', preload = false } = options;

    if (preload) {
        void importFn();
    }

    const getFallback = () => {
        if (typeof fallback === 'string') {
            switch (fallback) {
                case 'page':
                    return <PageSkeleton sections={4} />;
                case 'chart':
                    return <ChartSkeleton height={64} />;
                case 'table':
                    return <TableSkeleton rows={5} columns={4} />;
                case 'card':
                    return <CardSkeleton count={3} />;
                case 'list':
                    return <ListSkeleton count={5} />;
                default:
                    return <PageSkeleton sections={4} />;
            }
        }
        return fallback;
    };

    return function LazyPageWrapper(props: React.ComponentProps<T>) {
        return (
            <Suspense fallback={getFallback()}>
                <Component {...props} />
            </Suspense>
        );
    };
}

export function LazyPageWithError<T extends ComponentType<any>>(
    importFn: () => Promise<{ default: T }>,
    options: LazyPageOptions & { errorFallback?: React.ReactNode } = {},
) {
    const Component = lazy(importFn);

    const {
        fallback = 'page',
        preload = false,
        errorFallback: _errorFallback,
    } = options;

    if (preload) {
        void importFn();
    }

    const getFallback = () => {
        if (typeof fallback === 'string') {
            switch (fallback) {
                case 'page':
                    return <PageSkeleton sections={4} />;
                case 'chart':
                    return <ChartSkeleton height={64} />;
                case 'table':
                    return <TableSkeleton rows={5} columns={4} />;
                case 'card':
                    return <CardSkeleton count={3} />;
                case 'list':
                    return <ListSkeleton count={5} />;
                default:
                    return <PageSkeleton sections={4} />;
            }
        }
        return fallback;
    };

    return function LazyPageWrapper(props: React.ComponentProps<T>) {
        return (
            <Suspense fallback={getFallback()}>
                <Component {...props} />
            </Suspense>
        );
    };
}

export function preloadRoute(importFn: () => Promise<any>) {
    return importFn();
}

interface RouteTransitionProps {
    children: React.ReactNode;
    className?: string;
}

export function RouteTransition({ children, className }: RouteTransitionProps) {
    return <div className={className}>{children}</div>;
}

export function useRouteTransition() {
    const [isTransitioning, setIsTransitioning] = useState(false);

    const navigateWithTransition = useCallback((navigate: () => void) => {
        setIsTransitioning(true);
        navigate();
        setTimeout(() => setIsTransitioning(false), 300);
    }, []);

    return { isTransitioning, navigateWithTransition };
}

import { useCallback, useRef, useEffect } from 'react';
import { router } from '@inertiajs/react';

interface PrefetchOptions {
    priority?: 'high' | 'low' | 'auto';
    delay?: number;
}

const prefetchedUrls = new Set<string>();
const prefetchTimers = new Map<string, NodeJS.Timeout>();

export function usePrefetch() {
    const prefetch = useCallback(
        (url: string, options: PrefetchOptions = {}) => {
            const { priority = 'auto', delay = 50 } = options;

            if (prefetchedUrls.has(url)) return;

            const executePrefetch = () => {
                if (prefetchedUrls.has(url)) return;
                prefetchedUrls.add(url);

                if ('requestIdleCallback' in window && priority !== 'high') {
                    (window as any).requestIdleCallback(() => {
                        router.prefetch(url);
                    });
                } else {
                    router.prefetch(url);
                }
            };

            if (delay > 0) {
                const timer = setTimeout(executePrefetch, delay);
                prefetchTimers.set(url, timer);
            } else {
                executePrefetch();
            }
        },
        [],
    );

    const cancelPrefetch = useCallback((url: string) => {
        const timer = prefetchTimers.get(url);
        if (timer) {
            clearTimeout(timer);
            prefetchTimers.delete(url);
        }
    }, []);

    const prefetchOnHover = useCallback(
        (url: string, options?: PrefetchOptions) => {
            return {
                onMouseEnter: () =>
                    prefetch(url, { ...options, priority: 'high' }),
                onMouseLeave: () => cancelPrefetch(url),
            };
        },
        [prefetch, cancelPrefetch],
    );

    return { prefetch, cancelPrefetch, prefetchOnHover };
}

export function useIntersectionObserver(
    callback: (entries: IntersectionObserverEntry[]) => void,
    options?: IntersectionObserverInit,
) {
    const observerRef = useRef<IntersectionObserver | null>(null);

    useEffect(() => {
        observerRef.current = new IntersectionObserver(callback, {
            rootMargin: '100px',
            threshold: 0.1,
            ...options,
        });

        return () => observerRef.current?.disconnect();
    }, [callback, options]);

    const observe = useCallback((element: Element | null) => {
        if (element && observerRef.current) {
            observerRef.current.observe(element);
        }
    }, []);

    const unobserve = useCallback((element: Element | null) => {
        if (element && observerRef.current) {
            observerRef.current.unobserve(element);
        }
    }, []);

    return { observe, unobserve };
}

export function PrefetchLink({
    href,
    children,
    ...props
}: {
    href: string;
    children: React.ReactNode;
} & React.ComponentPropsWithoutRef<'a'>) {
    const { prefetchOnHover } = usePrefetch();

    return (
        <a href={href} {...prefetchOnHover(href)} {...props}>
            {children}
        </a>
    );
}

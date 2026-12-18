import { useCallback, useEffect, useState } from 'react';

export type Appearance = 'light' | 'dark';

const listeners = new Set<() => void>();

function readAppearance(): Appearance {
    if (typeof window === 'undefined') {
        return 'light';
    }
    try {
        const stored = window.localStorage.getItem('appearance');
        if (stored === 'dark' || stored === 'light') {
            return stored;
        }
    } catch {
        // Ignore storage errors in restricted contexts
    }
    return document.documentElement.classList.contains('dark')
        ? 'dark'
        : 'light';
}

function applyAppearance(appearance: Appearance): void {
    if (typeof document === 'undefined') {
        return;
    }
    const isDark = appearance === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
}

export function useAppearance() {
    const [appearance, setAppearance] = useState<Appearance>(() =>
        readAppearance(),
    );

    useEffect(() => {
        applyAppearance(appearance);
        const onNotify = () => setAppearance(readAppearance());
        listeners.add(onNotify);
        const onStorage = (event: StorageEvent) => {
            if (event.key === 'appearance') {
                onNotify();
            }
        };
        window.addEventListener('storage', onStorage);
        return () => {
            listeners.delete(onNotify);
            window.removeEventListener('storage', onStorage);
        };
    }, [appearance]);

    const updateAppearance = useCallback((next: Appearance) => {
        try {
            window.localStorage.setItem('appearance', next);
        } catch {
            // Ignore storage errors
        }
        applyAppearance(next);
        setAppearance(next);
        listeners.forEach((listener) => listener());
    }, []);

    return {
        appearance,
        resolvedAppearance: appearance,
        updateAppearance,
    };
}

export function useReducedMotion(): boolean {
    const [reduced, setReduced] = useState(() =>
        typeof window !== 'undefined' && typeof window.matchMedia === 'function'
            ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
            : false,
    );

    useEffect(() => {
        if (
            typeof window === 'undefined' ||
            typeof window.matchMedia !== 'function'
        ) {
            return;
        }
        const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
        const onChange = () => setReduced(mq.matches);
        mq.addEventListener('change', onChange);
        return () => mq.removeEventListener('change', onChange);
    }, []);

    return reduced;
}

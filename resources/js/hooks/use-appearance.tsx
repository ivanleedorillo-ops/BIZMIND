import { useSyncExternalStore } from 'react';

export type ResolvedAppearance = 'light' | 'dark';
export type Appearance = ResolvedAppearance;

export type UseAppearanceReturn = {
    readonly appearance: Appearance;
    readonly resolvedAppearance: ResolvedAppearance;
    readonly updateAppearance: (mode: Appearance) => void;
};

const listeners = new Set<() => void>();
let currentAppearance: Appearance = 'light';

const normalizeAppearance = (value: string | null | undefined): Appearance =>
    value === 'dark' ? 'dark' : 'light';

const setCookie = (name: string, value: string, days = 365): void => {
    if (typeof document === 'undefined') {
        return;
    }

    const maxAge = days * 24 * 60 * 60;
    document.cookie = `${name}=${value};path=/;max-age=${maxAge};SameSite=Lax`;
};

const readCookie = (name: string): string | null => {
    if (typeof document === 'undefined') {
        return null;
    }
    const match = document.cookie
        .split('; ')
        .find((entry) => entry.startsWith(`${name}=`));
    return match ? match.slice(name.length + 1) : null;
};

const applyTheme = (appearance: Appearance): void => {
    if (typeof document === 'undefined') {
        return;
    }

    const isDark = appearance === 'dark';

    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
};

const subscribe = (callback: () => void) => {
    listeners.add(callback);

    return () => listeners.delete(callback);
};

const notify = (): void => listeners.forEach((listener) => listener());

export function initializeTheme(): void {
    if (typeof window === 'undefined') {
        return;
    }

    const raw = localStorage.getItem('appearance') ?? readCookie('appearance');
    const resolved = normalizeAppearance(raw);

    // Migrate legacy "system" or empty preferences safely to explicit "light"
    if (raw !== resolved) {
        localStorage.setItem('appearance', resolved);
        setCookie('appearance', resolved);
    }

    currentAppearance = resolved;
    applyTheme(currentAppearance);
}

export function useAppearance(): UseAppearanceReturn {
    const appearance: Appearance = useSyncExternalStore(
        subscribe,
        () => currentAppearance,
        () => 'light',
    );

    const resolvedAppearance: ResolvedAppearance = appearance;

    const updateAppearance = (mode: Appearance): void => {
        const next = normalizeAppearance(mode);
        currentAppearance = next;

        // Store in localStorage for client-side persistence...
        localStorage.setItem('appearance', next);

        // Store in cookie for SSR...
        setCookie('appearance', next);

        applyTheme(next);
        notify();
    };

    return { appearance, resolvedAppearance, updateAppearance } as const;
}

import { createInertiaApp, router } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import AppLayout from '@/layouts/app-layout';
import HQAppLayout from '@/layouts/app/app-hq-layout';
import AuthLayout from '@/layouts/auth-layout';
import SettingsLayout from '@/layouts/settings/layout';

const appName = import.meta.env.VITE_APP_NAME || 'Laravel';

function AppWithRecovery({ children }: { children: ReactNode }) {
    const [navigationKey, setNavigationKey] = useState(0);

    useEffect(
        () =>
            router.on('navigate', () =>
                setNavigationKey((current) => current + 1),
            ),
        [],
    );

    return (
        <ErrorBoundary
            resetKey={navigationKey}
            title="BIZMIND could not display this page"
            description="Your saved data is unchanged. Try again, or reload the page to return to the application."
            className="mx-auto my-8 max-w-2xl"
        >
            {children}
        </ErrorBoundary>
    );
}

void createInertiaApp({
    title: (title) => (title ? `${title} - ${appName}` : appName),
    layout: (name) => {
        switch (true) {
            case name === 'landing':
                return null;
            case name.startsWith('auth/'):
                return AuthLayout;
            case name.startsWith('settings/'):
                return [AppLayout, SettingsLayout];
            case name === 'businesses/workflows/headquarters':
                return HQAppLayout;
            default:
                return AppLayout;
        }
    },
    strictMode: true,
    withApp(app) {
        return (
            <TooltipProvider delayDuration={0}>
                <AppWithRecovery>{app}</AppWithRecovery>
                <Toaster />
            </TooltipProvider>
        );
    },
    progress: {
        color: '#458e73',
    },
});

// This will set light / dark mode on load...
initializeTheme();

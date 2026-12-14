import { AppTopNav } from '@/components/app-top-nav';
import type { AppLayoutProps } from '@/types';

export default function AppLayout({
    breadcrumbs = [],
    children,
}: AppLayoutProps) {
    return (
        <div className="flex min-h-dvh w-full flex-col bg-background text-foreground">
            <a
                href="#main-content"
                className="sr-only z-50 rounded bg-card text-foreground focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:px-4 focus:py-2"
            >
                Skip to main content
            </a>
            <AppTopNav breadcrumbs={breadcrumbs} />
            <main
                id="main-content"
                tabIndex={-1}
                className="min-w-0 flex-1 overflow-x-clip"
            >
                {children}
            </main>
        </div>
    );
}

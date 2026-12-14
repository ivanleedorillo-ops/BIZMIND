import { AppTopNav } from '@/components/app-top-nav';
import type { AppLayoutProps } from '@/types';

export default function HQAppLayout({
    breadcrumbs = [],
    children,
}: AppLayoutProps) {
    return (
        <div
            data-slot="hq-shell"
            className="flex min-h-dvh w-full flex-col bg-background text-foreground lg:h-dvh lg:overflow-hidden"
        >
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
                className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip lg:overflow-hidden"
            >
                {children}
            </main>
        </div>
    );
}

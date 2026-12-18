import { ExternalLink, Menu, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { BrandLogo } from '@/components/BrandMark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { REPO_URL } from '@/lib/assets';

const NAV_LINKS = [
    { href: '#overview', label: 'Overview' },
    { href: '#features', label: 'Features' },
    { href: '#roadmap', label: 'Roadmap' },
    { href: '#architecture', label: 'Architecture' },
    { href: '#workforce', label: 'AI Workforce' },
    { href: '#gallery', label: 'Gallery' },
    { href: '#contributing', label: 'Contributing' },
] as const;

export function SiteHeader() {
    const [mobileOpen, setMobileOpen] = useState(false);

    useEffect(() => {
        if (!mobileOpen) {
            return;
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setMobileOpen(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [mobileOpen]);

    return (
        <>
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
            >
                Skip to main content
            </a>
            <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur-xs">
                <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 md:px-10">
                    <a
                        href="#overview"
                        className="inline-flex min-w-0 shrink-0 items-center gap-2 transition-opacity hover:opacity-90"
                        aria-label="BIZMIND overview"
                    >
                        <BrandLogo size="md" />
                    </a>

                    <nav
                        aria-label="Primary navigation"
                        className="hidden items-center gap-1 lg:flex"
                    >
                        {NAV_LINKS.map((item) => (
                            <a
                                key={item.href}
                                href={item.href}
                                className="rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                            >
                                {item.label}
                            </a>
                        ))}
                    </nav>

                    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                        <ThemeToggle />
                        <a
                            href={REPO_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="pixel-btn-primary h-9 px-2.5 text-xs sm:h-8 sm:px-3"
                        >
                            <span>GitHub</span>
                            <ExternalLink
                                aria-hidden="true"
                                className="size-3.5"
                            />
                        </a>
                        <button
                            type="button"
                            onClick={() => setMobileOpen((open) => !open)}
                            aria-expanded={mobileOpen}
                            aria-controls="mobile-nav-drawer"
                            aria-label={
                                mobileOpen
                                    ? 'Close navigation menu'
                                    : 'Open navigation menu'
                            }
                            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-md border bg-card text-foreground transition-colors hover:bg-secondary lg:hidden"
                        >
                            {mobileOpen ? (
                                <X aria-hidden="true" className="size-4" />
                            ) : (
                                <Menu aria-hidden="true" className="size-4" />
                            )}
                        </button>
                    </div>
                </div>

                {mobileOpen && (
                    <nav
                        id="mobile-nav-drawer"
                        aria-label="Mobile navigation"
                        className="border-t bg-card px-4 py-3 shadow-sm sm:px-6 lg:hidden"
                    >
                        <ul className="grid grid-cols-2 gap-1.5">
                            {NAV_LINKS.map((item) => (
                                <li key={item.href} className="min-w-0">
                                    <a
                                        href={item.href}
                                        onClick={() => setMobileOpen(false)}
                                        className="flex min-h-10 items-center rounded-md border border-transparent px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-border hover:bg-secondary"
                                    >
                                        {item.label}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </nav>
                )}
            </header>
        </>
    );
}

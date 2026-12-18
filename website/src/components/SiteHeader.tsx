import { ExternalLink, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { BrandLogo } from '@/components/BrandMark';
import { ThemeToggle } from '@/components/ThemeToggle';
import { REPO_URL } from '@/lib/assets';

const NAV_LINKS = [
    { href: '#overview', label: 'Overview' },
    { href: '#features', label: 'Features' },
    { href: '#roadmap', label: 'Roadmap' },
    { href: '#architecture', label: 'Architecture' },
    { href: '#workforce', label: 'AI Workforce' },
    { href: '#gallery', label: 'Screenshots' },
    { href: '#contributing', label: 'Contributing' },
] as const;

export function SiteHeader() {
    const [mobileOpen, setMobileOpen] = useState(false);

    return (
        <>
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
            >
                Skip to main content
            </a>
            <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur-xs">
                <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-5 md:px-10">
                    <a
                        href="#overview"
                        className="inline-flex items-center gap-2.5 transition-opacity hover:opacity-90"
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

                    <div className="flex items-center gap-2">
                        <ThemeToggle />
                        <a
                            href={REPO_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="pixel-btn-primary h-8 px-3 text-xs"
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
                            className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md border bg-card text-foreground transition-colors hover:bg-secondary lg:hidden"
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
                        className="border-t bg-card px-5 py-3 lg:hidden"
                    >
                        <ul className="grid gap-1 sm:grid-cols-2">
                            {NAV_LINKS.map((item) => (
                                <li key={item.href}>
                                    <a
                                        href={item.href}
                                        onClick={() => setMobileOpen(false)}
                                        className="block rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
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

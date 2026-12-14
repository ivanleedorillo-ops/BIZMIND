import { Link } from '@inertiajs/react';
import AppLogo from '@/components/app-logo';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    return (
        <main className="pixel-grid grid min-h-svh items-stretch lg:grid-cols-[1fr_0.9fr]">
            <div className="flex min-w-0 flex-col px-5 py-5 sm:px-8 lg:px-10">
                <Link
                    href={home()}
                    aria-label="BIZMIND home"
                    className="inline-flex w-fit items-center gap-2.5"
                >
                    <AppLogo />
                </Link>
                <div className="flex flex-1 items-center justify-center py-8 md:py-12">
                    <section
                        className="pixel-panel w-full max-w-md space-y-6 p-5 sm:p-8"
                        aria-labelledby="auth-title"
                    >
                        <header className="space-y-2 border-b pb-5">
                            <h1 id="auth-title" className="pixel-heading">
                                {title}
                            </h1>
                            {description && (
                                <p className="text-sm leading-relaxed text-muted-foreground">
                                    {description}
                                </p>
                            )}
                        </header>
                        {children}
                    </section>
                </div>
            </div>
            <aside className="hidden items-center border-l border-[#29493f] bg-[var(--office-frame)] px-6 py-12 text-[var(--office-ink)] lg:flex xl:px-12">
                <figure className="mx-auto w-full max-w-2xl">
                    <div className="overflow-hidden rounded-md border border-white/15 bg-[#132924] shadow-lg">
                        <img
                            src="/images/bizmind-workforce-portrait.webp"
                            alt="BIZMIND AI workforce team: Mira, Jon, Dev, Lina, and Amara"
                            width={1344}
                            height={756}
                            className="block w-full object-cover"
                        />
                    </div>
                    <figcaption className="mt-5 flex items-center justify-center gap-2 font-mono text-xs tracking-wide text-[var(--office-mint)]">
                        <span
                            aria-hidden="true"
                            className="size-2 rounded-xs bg-current"
                        />
                        BIZMIND AI Workforce · Five Specialized Agents
                    </figcaption>
                </figure>
            </aside>
        </main>
    );
}

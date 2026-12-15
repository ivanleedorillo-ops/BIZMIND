import { Link } from '@inertiajs/react';
import AppLogo from '@/components/app-logo';
import { PixelWorkforceGroup } from '@/components/pixel-workforce';
import { ThemeToggle } from '@/components/theme-toggle';
import { home } from '@/routes';
import type { AuthLayoutProps } from '@/types';

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    return (
        <main className="grid min-h-svh items-stretch bg-background text-foreground lg:grid-cols-[1fr_0.96fr]">
            <div className="flex min-w-0 flex-col px-5 py-5 sm:px-8 lg:px-10">
                <div className="flex items-center justify-between gap-3">
                    <Link
                        href={home()}
                        aria-label="BIZMIND home"
                        className="inline-flex w-fit items-center gap-2.5 transition-opacity hover:opacity-90"
                    >
                        <AppLogo />
                    </Link>
                    <ThemeToggle />
                </div>
                <div className="flex flex-1 items-center justify-center py-8 md:py-12">
                    <section
                        className="pixel-panel w-full max-w-md space-y-6 p-6 sm:p-8"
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

            {/* Warm Office-Inspired Showcase Featuring Actual Pixel-Art Workforce */}
            <aside className="hidden items-center border-l bg-secondary/60 px-8 py-12 lg:flex xl:px-14 dark:bg-card/55">
                <div className="mx-auto w-full max-w-2xl space-y-5">
                    <div className="space-y-1.5">
                        <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                            BIZMIND Headquarters
                        </p>
                        <h2 className="text-xl font-semibold tracking-tight text-foreground">
                            Your five AI specialists are ready at the office
                        </h2>
                        <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                            Sign in or create an account to upload sales data,
                            review verified forecasts, and watch Mira, Jon,
                            Lina, Amara, and Dev build your strategic plan
                            together.
                        </p>
                    </div>
                    <figure className="space-y-2.5">
                        <PixelWorkforceGroup
                            animated={false}
                            showNameplates
                            className="shadow-sm"
                        />
                        <figcaption className="text-center text-xs text-muted-foreground">
                            Mira · Jon · Dev · Lina · Amara — BIZMIND AI
                            Workforce
                        </figcaption>
                    </figure>
                </div>
            </aside>
        </main>
    );
}

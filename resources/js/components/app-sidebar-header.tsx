import { Link, usePage } from '@inertiajs/react';
import { Building2, ChevronRight, Settings2 } from 'lucide-react';
import { Breadcrumbs } from '@/components/breadcrumbs';
import { ThemeToggle } from '@/components/theme-toggle';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import type { BreadcrumbItem as BreadcrumbItemType } from '@/types';

export function AppSidebarHeader({
    breadcrumbs = [],
}: {
    breadcrumbs?: BreadcrumbItemType[];
}) {
    const { currentUrl } = useCurrentUrl();
    const { business } = usePage<{
        business?: { name?: string | null; url?: string | null } | null;
    }>().props;
    const businessId = currentUrl.match(/^\/businesses\/(\d+)(?:\/|$)/)?.[1];
    const businesses =
        currentUrl === '/businesses' || currentUrl.startsWith('/businesses/');
    const section = currentUrl.startsWith('/admin/')
        ? 'AI configuration'
        : currentUrl.startsWith('/settings/')
          ? 'Account settings'
          : 'Overview';

    return (
        <header className="flex min-h-14 shrink-0 items-center gap-3 border-b bg-card px-4 md:px-6">
            <SidebarTrigger aria-label="Toggle navigation" />
            <span className="h-5 w-px bg-border" aria-hidden="true" />
            {breadcrumbs.length > 0 ? (
                <Breadcrumbs breadcrumbs={breadcrumbs} />
            ) : businesses ? (
                <nav
                    aria-label="Workspace path"
                    className="flex min-w-0 items-center gap-2 text-sm"
                >
                    <Link
                        href="/businesses"
                        className="flex shrink-0 items-center gap-2 font-medium text-muted-foreground transition-colors hover:text-foreground"
                    >
                        <Building2 aria-hidden="true" className="size-4" />
                        Businesses
                    </Link>
                    {business?.name && (
                        <>
                            <ChevronRight
                                aria-hidden="true"
                                className="size-3.5 shrink-0 text-muted-foreground"
                            />
                            {businessId &&
                            currentUrl !== `/businesses/${businessId}` ? (
                                <Link
                                    href={
                                        business.url ??
                                        `/businesses/${businessId}`
                                    }
                                    className="truncate font-semibold transition-colors hover:text-primary"
                                    title={business.name}
                                >
                                    {business.name}
                                </Link>
                            ) : (
                                <span
                                    className="truncate font-semibold"
                                    title={business.name}
                                >
                                    {business.name}
                                </span>
                            )}
                        </>
                    )}
                </nav>
            ) : (
                <span className="flex items-center gap-2 text-sm font-semibold">
                    <Settings2
                        aria-hidden="true"
                        className="size-4 text-muted-foreground"
                    />
                    {section}
                </span>
            )}
            <div className="ml-auto flex items-center gap-2">
                <ThemeToggle />
            </div>
        </header>
    );
}

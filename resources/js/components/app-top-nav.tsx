import { Link, router, usePage } from '@inertiajs/react';
import {
    Boxes,
    Building2,
    ChartNoAxesCombined,
    Check,
    ChevronDown,
    ClipboardList,
    FileSpreadsheet,
    LayoutGrid,
    ListChecks,
    Menu,
    Monitor,
    Moon,
    Plus,
    ReceiptText,
    Search,
    Settings2,
    Sun,
    TrendingUp,
    Workflow,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import AppLogo from '@/components/app-logo';
import {
    CommandPalette,
    useCommandPalette,
} from '@/components/command-palette';
import type { CommandItem } from '@/components/command-palette';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from '@/components/ui/sheet';
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { UserMenuContent } from '@/components/user-menu-content';
import { useAppearance } from '@/hooks/use-appearance';
import type { Appearance } from '@/hooks/use-appearance';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { useInitials } from '@/hooks/use-initials';
import { cn, toUrl } from '@/lib/utils';
import { dashboard } from '@/routes';
import { edit as editProfile } from '@/routes/profile';
import type { BreadcrumbItem } from '@/types';
import type { NavBusiness } from '@/types/global';

const appearanceOrder: Appearance[] = ['light', 'dark', 'system'];
const appearanceMeta: Record<Appearance, { label: string; Icon: typeof Sun }> =
    {
        light: { label: 'Light theme', Icon: Sun },
        dark: { label: 'Dark theme', Icon: Moon },
        system: { label: 'System theme', Icon: Monitor },
    };

export function AppTopNav({
    breadcrumbs = [],
}: {
    breadcrumbs?: BreadcrumbItem[];
}) {
    const page = usePage<{
        business?: { name?: string | null; url?: string | null } | null;
    }>();
    const {
        auth,
        headquartersEnabled,
        navBusinesses = [],
        activeBusinessId,
        business,
    } = page.props;
    const { currentUrl, isCurrentUrl } = useCurrentUrl();
    const { appearance, updateAppearance } = useAppearance();
    const getInitials = useInitials();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const { isOpen: paletteOpen, setIsOpen: setPaletteOpen } =
        useCommandPalette();

    const businessIdMatch = currentUrl.match(/^\/businesses\/(\d+)(?:\/|$)/);
    const businessId = businessIdMatch ? Number(businessIdMatch[1]) : null;
    const effectiveBusinessId = businessId ?? activeBusinessId ?? null;

    const currentBusiness: NavBusiness | undefined = useMemo(
        () => navBusinesses.find((item) => item.id === effectiveBusinessId),
        [effectiveBusinessId, navBusinesses],
    );
    const currentBusinessName =
        business?.name ?? currentBusiness?.name ?? 'Businesses';

    const officeUrl =
        headquartersEnabled && effectiveBusinessId
            ? `/businesses/${effectiveBusinessId}/headquarters`
            : null;
    const isHqActive =
        officeUrl !== null &&
        (currentUrl === officeUrl || currentUrl.endsWith('/hq'));
    const isOverviewActive =
        effectiveBusinessId !== null &&
        currentUrl === `/businesses/${effectiveBusinessId}`;
    const isDataActive =
        effectiveBusinessId !== null &&
        ['/imports', '/analytics', '/forecasts', '/sales', '/catalog'].some(
            (segment) =>
                currentUrl.startsWith(
                    `/businesses/${effectiveBusinessId}${segment}`,
                ),
        );
    const isStrategyActive =
        effectiveBusinessId !== null &&
        ((currentUrl.startsWith(
            `/businesses/${effectiveBusinessId}/workflows`,
        ) &&
            !currentUrl.endsWith('/hq')) ||
            currentUrl.startsWith(
                `/businesses/${effectiveBusinessId}/reports`,
            ));

    const nextAppearance =
        appearanceOrder[
            (appearanceOrder.indexOf(appearance) + 1) % appearanceOrder.length
        ];
    const { label: themeLabel, Icon: ThemeIcon } = appearanceMeta[appearance];

    const dataItems = useMemo(() => {
        if (!effectiveBusinessId) return [];
        const base = `/businesses/${effectiveBusinessId}`;
        return [
            {
                title: 'CSV imports',
                href: `${base}/imports`,
                icon: FileSpreadsheet,
            },
            {
                title: 'Sales analytics',
                href: `${base}/analytics`,
                icon: ChartNoAxesCombined,
            },
            {
                title: 'Revenue forecast',
                href: `${base}/forecasts`,
                icon: TrendingUp,
            },
            {
                title: 'Sales records',
                href: `${base}/sales`,
                icon: ReceiptText,
            },
            {
                title: 'Product catalog',
                href: `${base}/catalog`,
                icon: Boxes,
            },
        ];
    }, [effectiveBusinessId]);

    const strategyItems = useMemo(() => {
        if (!effectiveBusinessId) return [];
        const base = `/businesses/${effectiveBusinessId}`;
        return [
            {
                title: 'Analysis workflows',
                href: `${base}/workflows`,
                icon: Workflow,
            },
            {
                title: 'Strategic reports',
                href: `${base}/reports`,
                icon: ClipboardList,
            },
        ];
    }, [effectiveBusinessId]);

    const commandItems = useMemo<CommandItem[]>(() => {
        const items: CommandItem[] = [
            {
                id: 'businesses',
                label: 'All businesses',
                description: 'Switch or create a business workspace',
                section: 'Navigation',
                icon: <Building2 className="size-4" />,
                action: () => router.visit('/businesses'),
            },
        ];
        if (officeUrl) {
            items.push({
                id: 'hq',
                label: 'AI Headquarters',
                description: 'Open the live interactive pixel office',
                section: 'Workspace',
                icon: <Monitor className="size-4" />,
                action: () => router.visit(officeUrl),
            });
        }
        if (effectiveBusinessId) {
            items.push({
                id: 'overview',
                label: 'Business overview',
                description: currentBusinessName,
                section: 'Workspace',
                icon: <LayoutGrid className="size-4" />,
                action: () =>
                    router.visit(`/businesses/${effectiveBusinessId}`),
            });
            for (const item of [...dataItems, ...strategyItems]) {
                const Icon = item.icon;
                items.push({
                    id: item.href,
                    label: item.title,
                    section: 'Workspace',
                    icon: <Icon className="size-4" />,
                    action: () => router.visit(item.href),
                });
            }
        }
        if (auth.canManageAiProviders) {
            items.push({
                id: 'admin-ai',
                label: 'AI configuration',
                description: 'Manage provider settings and limits',
                section: 'Administration',
                icon: <Settings2 className="size-4" />,
                action: () => router.visit('/admin/ai/providers'),
            });
        }
        items.push({
            id: 'settings',
            label: 'Account settings',
            description: 'Profile, security and appearance',
            section: 'Account',
            icon: <Settings2 className="size-4" />,
            action: () => router.visit(toUrl(editProfile())),
        });
        return items;
    }, [
        auth.canManageAiProviders,
        currentBusinessName,
        dataItems,
        effectiveBusinessId,
        officeUrl,
        strategyItems,
    ]);

    function switchBusiness(item: NavBusiness) {
        const destination =
            isHqActive && item.office_url ? item.office_url : item.select_url;
        router.post(destination);
    }

    const navLinkClass = (active: boolean) =>
        cn(
            'relative inline-flex h-8 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors',
            active
                ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_0_-2px_0_var(--office-mint)]'
                : 'text-sidebar-foreground/85 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground',
        );

    return (
        <>
            <header
                data-slot="app-top-nav"
                className="sticky top-0 z-40 shrink-0 border-b border-sidebar-border bg-sidebar text-sidebar-foreground print:hidden"
            >
                <div className="flex h-12 w-full items-center gap-2 px-3 md:px-4">
                    {/* Mobile navigation trigger */}
                    <div className="lg:hidden">
                        <Sheet
                            open={mobileMenuOpen}
                            onOpenChange={setMobileMenuOpen}
                        >
                            <SheetTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    data-sidebar="trigger"
                                    aria-label="Toggle navigation"
                                    className="size-8 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                >
                                    <Menu className="size-4" />
                                </Button>
                            </SheetTrigger>
                            <SheetContent
                                side="left"
                                data-mobile="true"
                                className="flex h-full w-72 flex-col bg-sidebar p-0 text-sidebar-foreground"
                            >
                                <SheetHeader className="border-b border-sidebar-border px-4 py-3 text-left">
                                    <SheetTitle className="flex items-center gap-2 text-sidebar-foreground">
                                        <AppLogo />
                                    </SheetTitle>
                                </SheetHeader>
                                <nav
                                    aria-label="Mobile navigation"
                                    className="flex-1 space-y-4 overflow-y-auto p-3 text-sm"
                                >
                                    <div className="space-y-1">
                                        <p className="px-2 font-mono text-[11px] tracking-wider text-sidebar-foreground/65 uppercase">
                                            Navigation
                                        </p>
                                        <Link
                                            href="/businesses"
                                            onClick={() =>
                                                setMobileMenuOpen(false)
                                            }
                                            className={cn(
                                                'flex items-center gap-2.5 rounded-sm px-2.5 py-2',
                                                currentUrl === '/businesses'
                                                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                                                    : 'hover:bg-sidebar-accent/70',
                                            )}
                                        >
                                            <Building2 className="size-4" />
                                            <span>Businesses</span>
                                        </Link>
                                        {officeUrl && (
                                            <Link
                                                href={officeUrl}
                                                aria-current={
                                                    isHqActive
                                                        ? 'page'
                                                        : undefined
                                                }
                                                onClick={() =>
                                                    setMobileMenuOpen(false)
                                                }
                                                className={cn(
                                                    'flex items-center gap-2.5 rounded-sm px-2.5 py-2',
                                                    isHqActive
                                                        ? 'bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--office-mint)]'
                                                        : 'hover:bg-sidebar-accent/70',
                                                )}
                                            >
                                                <Monitor className="size-4" />
                                                <span>AI Headquarters</span>
                                            </Link>
                                        )}
                                    </div>
                                    {effectiveBusinessId && (
                                        <div className="space-y-1 border-t border-sidebar-border pt-3">
                                            <p className="truncate px-2 font-mono text-[11px] tracking-wider text-sidebar-foreground/65 uppercase">
                                                {currentBusinessName}
                                            </p>
                                            <Link
                                                href={`/businesses/${effectiveBusinessId}`}
                                                onClick={() =>
                                                    setMobileMenuOpen(false)
                                                }
                                                className={cn(
                                                    'flex items-center gap-2.5 rounded-sm px-2.5 py-2',
                                                    isOverviewActive
                                                        ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                                                        : 'hover:bg-sidebar-accent/70',
                                                )}
                                            >
                                                <LayoutGrid className="size-4" />
                                                <span>Business overview</span>
                                            </Link>
                                            {[
                                                ...dataItems,
                                                ...strategyItems,
                                            ].map((item) => {
                                                const Icon = item.icon;
                                                return (
                                                    <Link
                                                        key={item.href}
                                                        href={item.href}
                                                        onClick={() =>
                                                            setMobileMenuOpen(
                                                                false,
                                                            )
                                                        }
                                                        className={cn(
                                                            'flex items-center gap-2.5 rounded-sm px-2.5 py-2',
                                                            isCurrentUrl(
                                                                item.href,
                                                            )
                                                                ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                                                                : 'hover:bg-sidebar-accent/70',
                                                        )}
                                                    >
                                                        <Icon className="size-4" />
                                                        <span>
                                                            {item.title}
                                                        </span>
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    )}
                                    {auth.canManageAiProviders && (
                                        <div className="space-y-1 border-t border-sidebar-border pt-3">
                                            <Link
                                                href="/admin/ai/providers"
                                                onClick={() =>
                                                    setMobileMenuOpen(false)
                                                }
                                                className={cn(
                                                    'flex items-center gap-2.5 rounded-sm px-2.5 py-2',
                                                    currentUrl.startsWith(
                                                        '/admin/',
                                                    )
                                                        ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                                                        : 'hover:bg-sidebar-accent/70',
                                                )}
                                            >
                                                <Settings2 className="size-4" />
                                                <span>AI configuration</span>
                                            </Link>
                                        </div>
                                    )}
                                </nav>
                            </SheetContent>
                        </Sheet>
                    </div>

                    {/* Brand */}
                    <Link
                        href={dashboard()}
                        prefetch
                        aria-label="BIZMIND overview"
                        className="inline-flex shrink-0 items-center gap-2 [&_.pixel-mark]:size-7"
                    >
                        <AppLogo />
                    </Link>

                    <span
                        aria-hidden="true"
                        className="hidden h-5 w-px bg-sidebar-border sm:block"
                    />

                    {/* Business selector */}
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button
                                type="button"
                                aria-label="Switch business"
                                className="inline-flex h-8 max-w-[11rem] items-center gap-1.5 rounded-sm border border-sidebar-border bg-sidebar-accent/45 px-2.5 text-xs font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent sm:max-w-[14rem]"
                            >
                                <Building2
                                    aria-hidden="true"
                                    className="size-3.5 shrink-0 text-[var(--office-mint)]"
                                />
                                <span className="truncate">
                                    {currentBusinessName}
                                </span>
                                <ChevronDown
                                    aria-hidden="true"
                                    className="ml-auto size-3.5 shrink-0 opacity-70"
                                />
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent
                            align="start"
                            className="w-64"
                            aria-label="Business workspaces"
                        >
                            <DropdownMenuLabel className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">
                                Business workspaces
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {navBusinesses.length > 0 ? (
                                navBusinesses.map((item) => {
                                    const selected =
                                        item.id === effectiveBusinessId;
                                    return (
                                        <DropdownMenuItem
                                            key={item.id}
                                            onSelect={() =>
                                                switchBusiness(item)
                                            }
                                            className="flex cursor-pointer items-center justify-between gap-2"
                                        >
                                            <span className="min-w-0 truncate font-medium">
                                                {item.name}
                                            </span>
                                            <span className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-muted-foreground">
                                                {item.currency_code}
                                                {selected && (
                                                    <Check
                                                        aria-hidden="true"
                                                        className="size-3.5 text-primary"
                                                    />
                                                )}
                                            </span>
                                        </DropdownMenuItem>
                                    );
                                })
                            ) : (
                                <div className="px-2 py-2 text-xs text-muted-foreground">
                                    No active businesses yet.
                                </div>
                            )}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem asChild>
                                <Link
                                    href="/businesses"
                                    className="flex w-full cursor-pointer items-center gap-2"
                                >
                                    <Building2 className="size-4" />
                                    All businesses
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem asChild>
                                <Link
                                    href="/businesses/create"
                                    className="flex w-full cursor-pointer items-center gap-2"
                                >
                                    <Plus className="size-4" />
                                    New business
                                </Link>
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>

                    {/* Desktop horizontal navigation */}
                    <nav
                        aria-label="Primary navigation"
                        className="hidden items-center gap-1 lg:flex"
                    >
                        {officeUrl && (
                            <Link
                                href={officeUrl}
                                prefetch
                                aria-current={isHqActive ? 'page' : undefined}
                                className={navLinkClass(isHqActive)}
                            >
                                <Monitor
                                    aria-hidden="true"
                                    className="size-3.5"
                                />
                                <span>AI Headquarters</span>
                            </Link>
                        )}
                        {effectiveBusinessId ? (
                            <>
                                <Link
                                    href={`/businesses/${effectiveBusinessId}`}
                                    prefetch
                                    aria-current={
                                        isOverviewActive ? 'page' : undefined
                                    }
                                    className={navLinkClass(isOverviewActive)}
                                >
                                    <LayoutGrid
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                    <span>Overview</span>
                                </Link>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button
                                            type="button"
                                            className={navLinkClass(
                                                isDataActive,
                                            )}
                                        >
                                            <ChartNoAxesCombined
                                                aria-hidden="true"
                                                className="size-3.5"
                                            />
                                            <span>Data & Analytics</span>
                                            <ChevronDown
                                                aria-hidden="true"
                                                className="size-3 opacity-70"
                                            />
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent
                                        align="start"
                                        className="w-52"
                                    >
                                        {dataItems.map((item) => {
                                            const Icon = item.icon;
                                            return (
                                                <DropdownMenuItem
                                                    key={item.href}
                                                    asChild
                                                >
                                                    <Link
                                                        href={item.href}
                                                        className="flex w-full cursor-pointer items-center gap-2"
                                                    >
                                                        <Icon className="size-4 text-muted-foreground" />
                                                        <span>
                                                            {item.title}
                                                        </span>
                                                    </Link>
                                                </DropdownMenuItem>
                                            );
                                        })}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                                <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                        <button
                                            type="button"
                                            className={navLinkClass(
                                                isStrategyActive,
                                            )}
                                        >
                                            <ListChecks
                                                aria-hidden="true"
                                                className="size-3.5"
                                            />
                                            <span>Strategy</span>
                                            <ChevronDown
                                                aria-hidden="true"
                                                className="size-3 opacity-70"
                                            />
                                        </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent
                                        align="start"
                                        className="w-52"
                                    >
                                        {strategyItems.map((item) => {
                                            const Icon = item.icon;
                                            return (
                                                <DropdownMenuItem
                                                    key={item.href}
                                                    asChild
                                                >
                                                    <Link
                                                        href={item.href}
                                                        className="flex w-full cursor-pointer items-center gap-2"
                                                    >
                                                        <Icon className="size-4 text-muted-foreground" />
                                                        <span>
                                                            {item.title}
                                                        </span>
                                                    </Link>
                                                </DropdownMenuItem>
                                            );
                                        })}
                                    </DropdownMenuContent>
                                </DropdownMenu>
                            </>
                        ) : (
                            <Link
                                href="/businesses"
                                prefetch
                                aria-current={
                                    currentUrl === '/businesses'
                                        ? 'page'
                                        : undefined
                                }
                                className={navLinkClass(
                                    currentUrl === '/businesses',
                                )}
                            >
                                <Building2
                                    aria-hidden="true"
                                    className="size-3.5"
                                />
                                <span>Businesses</span>
                            </Link>
                        )}
                        {auth.canManageAiProviders && (
                            <Link
                                href="/admin/ai/providers"
                                prefetch
                                aria-current={
                                    currentUrl.startsWith('/admin/')
                                        ? 'page'
                                        : undefined
                                }
                                className={navLinkClass(
                                    currentUrl.startsWith('/admin/'),
                                )}
                            >
                                <Settings2
                                    aria-hidden="true"
                                    className="size-3.5"
                                />
                                <span>AI configuration</span>
                            </Link>
                        )}
                    </nav>

                    {/* Right actions */}
                    <div className="ml-auto flex items-center gap-1">
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setPaletteOpen(true)}
                                    aria-label="Open quick navigation (Ctrl+K)"
                                    className="hidden h-8 gap-1.5 px-2 text-xs text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground sm:inline-flex"
                                >
                                    <Search
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                    <kbd className="rounded-xs border border-sidebar-border bg-sidebar-accent/50 px-1 py-0.5 font-mono text-[10px]">
                                        Ctrl K
                                    </kbd>
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>Quick jump (Ctrl+K)</p>
                            </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                            <TooltipTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() =>
                                        updateAppearance(nextAppearance)
                                    }
                                    aria-label={`${themeLabel}. Switch to ${appearanceMeta[nextAppearance].label.toLowerCase()}`}
                                    className="size-8 text-sidebar-foreground/85 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                >
                                    <ThemeIcon
                                        aria-hidden="true"
                                        className="size-4"
                                    />
                                </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                                <p>
                                    {themeLabel} · Switch to{' '}
                                    {appearanceMeta[
                                        nextAppearance
                                    ].label.toLowerCase()}
                                </p>
                            </TooltipContent>
                        </Tooltip>

                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    aria-label="Account menu"
                                    className="h-8 gap-2 rounded-sm px-1.5 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                                >
                                    <Avatar className="size-6 rounded-sm">
                                        <AvatarImage
                                            src={auth.user?.avatar}
                                            alt={auth.user?.name}
                                        />
                                        <AvatarFallback className="rounded-sm bg-sidebar-primary text-[11px] font-semibold text-sidebar-primary-foreground">
                                            {getInitials(auth.user?.name ?? '')}
                                        </AvatarFallback>
                                    </Avatar>
                                    <span className="hidden max-w-28 truncate text-xs font-medium xl:inline">
                                        {auth.user?.name}
                                    </span>
                                    <ChevronDown
                                        aria-hidden="true"
                                        className="hidden size-3 opacity-70 xl:inline"
                                    />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                {auth.user && (
                                    <UserMenuContent user={auth.user} />
                                )}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </div>

                {breadcrumbs.length > 1 && (
                    <div className="border-t border-sidebar-border/80 bg-card px-4 py-1.5 text-foreground">
                        <nav
                            aria-label="Breadcrumb"
                            className="flex flex-wrap items-center gap-1.5 text-xs"
                        >
                            {breadcrumbs.map((crumb, index) => (
                                <span
                                    key={crumb.title + index}
                                    className="flex items-center gap-1.5"
                                >
                                    {index > 0 && (
                                        <span
                                            className="text-muted-foreground"
                                            aria-hidden="true"
                                        >
                                            /
                                        </span>
                                    )}
                                    {index === breadcrumbs.length - 1 ? (
                                        <span
                                            className="font-medium text-foreground"
                                            aria-current="page"
                                        >
                                            {crumb.title}
                                        </span>
                                    ) : (
                                        <Link
                                            href={crumb.href}
                                            className="text-muted-foreground transition-colors hover:text-foreground"
                                        >
                                            {crumb.title}
                                        </Link>
                                    )}
                                </span>
                            ))}
                        </nav>
                    </div>
                )}
            </header>
            <CommandPalette
                isOpen={paletteOpen}
                onClose={() => setPaletteOpen(false)}
                items={commandItems}
            />
        </>
    );
}

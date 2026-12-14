import { Link, usePage } from '@inertiajs/react';
import {
    Boxes,
    Building2,
    ChartNoAxesCombined,
    ClipboardList,
    FileSpreadsheet,
    LayoutGrid,
    ListChecks,
    Monitor,
    ReceiptText,
    Settings2,
    TrendingUp,
} from 'lucide-react';
import { useCurrentUrl } from '@/hooks/use-current-url';
import AppLogo from '@/components/app-logo';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { dashboard } from '@/routes';
import type { NavItem } from '@/types';
import { useState } from 'react';

const mainNavItems: NavItem[] = [
    {
        title: 'Overview',
        href: dashboard(),
        icon: LayoutGrid,
    },
    {
        title: 'Businesses',
        href: '/businesses',
        icon: Building2,
    },
];

type WorkspaceSection = {
    label: string;
    items: NavItem[];
    defaultOpen?: boolean;
};

function getWorkspaceSections(
    businessId: string,
    currentUrl: string,
): WorkspaceSection[] {
    const isActive = (href: string) =>
        currentUrl === href || currentUrl.startsWith(href + '/');

    return [
        {
            label: 'Data',
            defaultOpen: true,
            items: [
                {
                    title: 'Business overview',
                    href: `/businesses/${businessId}`,
                    icon: Building2,
                    isActive: currentUrl === `/businesses/${businessId}`,
                },
                {
                    title: 'CSV imports',
                    href: `/businesses/${businessId}/imports`,
                    icon: FileSpreadsheet,
                    isActive: isActive(`/businesses/${businessId}/imports`),
                },
                {
                    title: 'Sales records',
                    href: `/businesses/${businessId}/sales`,
                    icon: ReceiptText,
                    isActive: isActive(`/businesses/${businessId}/sales`),
                },
                {
                    title: 'Product catalog',
                    href: `/businesses/${businessId}/catalog`,
                    icon: Boxes,
                    isActive: isActive(`/businesses/${businessId}/catalog`),
                },
            ],
        },
        {
            label: 'Intelligence',
            defaultOpen: true,
            items: [
                {
                    title: 'Sales analytics',
                    href: `/businesses/${businessId}/analytics`,
                    icon: ChartNoAxesCombined,
                    isActive: isActive(`/businesses/${businessId}/analytics`),
                },
                {
                    title: 'Revenue forecast',
                    href: `/businesses/${businessId}/forecasts`,
                    icon: TrendingUp,
                    isActive: isActive(`/businesses/${businessId}/forecasts`),
                },
                {
                    title: 'Analysis runs',
                    href: `/businesses/${businessId}/workflows`,
                    icon: ListChecks,
                    isActive:
                        isActive(`/businesses/${businessId}/workflows`) &&
                        !currentUrl.endsWith('/hq'),
                },
                {
                    title: 'Strategic reports',
                    href: `/businesses/${businessId}/reports`,
                    icon: ClipboardList,
                    isActive: isActive(`/businesses/${businessId}/reports`),
                },
            ],
        },
    ];
}

export function AppSidebar() {
    const { auth, headquartersEnabled } = usePage().props;
    const { currentUrl } = useCurrentUrl();
    const businessId = currentUrl.match(/^\/businesses\/(\d+)(?:\/|$)/)?.[1];
    const officeUrl =
        headquartersEnabled && businessId
            ? '/businesses/' + businessId + '/headquarters'
            : null;
    const officeActive =
        officeUrl === currentUrl ||
        (officeUrl !== null && currentUrl.endsWith('/hq'));

    const items = mainNavItems.map((item) =>
        item.title === 'Businesses'
            ? {
                  ...item,
                  isActive:
                      !officeActive &&
                      (currentUrl === '/businesses' ||
                          currentUrl.startsWith('/businesses/')),
              }
            : item,
    );
    if (officeUrl)
        items.push({
            title: 'AI Headquarters',
            href: officeUrl,
            icon: Monitor,
            isActive: officeActive,
        });
    if (auth.canManageAiProviders)
        items.push({
            title: 'AI configuration',
            href: '/admin/ai/providers',
            icon: Settings2,
        });

    const [openSections, setOpenSections] = useState<Record<string, boolean>>(
        {},
    );

    return (
        <Sidebar collapsible="icon" variant="sidebar">
            <SidebarHeader className="mb-2 border-b border-sidebar-border px-3 py-3 group-data-[collapsible=icon]:px-2">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            size="lg"
                            asChild
                            className="gap-2.5 px-0 group-data-[collapsible=icon]:p-0! group-data-[collapsible=icon]:[&_.pixel-mark]:size-8"
                        >
                            <Link
                                href={dashboard()}
                                prefetch
                                aria-label="BIZMIND overview"
                            >
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                <NavMain items={items} />

                {businessId && (
                    <>
                        {getWorkspaceSections(businessId, currentUrl).map(
                            (section) => (
                                <CollapsibleSection
                                    key={section.label}
                                    label={section.label}
                                    items={section.items}
                                    defaultOpen={section.defaultOpen}
                                    openSections={openSections}
                                    setOpenSections={setOpenSections}
                                />
                            ),
                        )}
                    </>
                )}
            </SidebarContent>

            <SidebarFooter className="border-t border-sidebar-border">
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}

function CollapsibleSection({
    label,
    items,
    defaultOpen = true,
    openSections,
    setOpenSections,
}: {
    label: string;
    items: NavItem[];
    defaultOpen?: boolean;
    openSections: Record<string, boolean>;
    setOpenSections: React.Dispatch<
        React.SetStateAction<Record<string, boolean>>
    >;
}) {
    const isOpen = openSections[label] ?? defaultOpen;

    return (
        <SidebarGroup className="px-2.5 py-1 group-data-[collapsible=icon]:px-2">
            <SidebarGroupLabel
                className="flex cursor-pointer items-center justify-between font-mono text-[11px] tracking-wider text-sidebar-foreground/75 uppercase select-none"
                onClick={() =>
                    setOpenSections((prev) => ({ ...prev, [label]: !isOpen }))
                }
            >
                <span>{label}</span>
                <svg
                    className={`size-3.5 text-sidebar-foreground/70 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    aria-hidden="true"
                >
                    <path d="M6 9l6 6 6-6" />
                </svg>
            </SidebarGroupLabel>
            {isOpen && (
                <SidebarMenu>
                    {items.map((item) => (
                        <SidebarMenuItem key={item.title}>
                            <SidebarMenuButton
                                asChild
                                isActive={item.isActive}
                                className="min-h-9 gap-3 rounded-sm px-3"
                                tooltip={{ children: item.title }}
                            >
                                <Link
                                    href={item.href}
                                    prefetch
                                    aria-current={
                                        item.isActive ? 'page' : undefined
                                    }
                                >
                                    {item.icon && <item.icon />}
                                    <span>{item.title}</span>
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    ))}
                </SidebarMenu>
            )}
        </SidebarGroup>
    );
}

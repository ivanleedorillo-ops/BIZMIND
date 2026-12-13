import { Link, usePage } from '@inertiajs/react';
import { Building2, LayoutGrid, Monitor, Settings2 } from 'lucide-react';
import { useCurrentUrl } from '@/hooks/use-current-url';
import AppLogo from '@/components/app-logo';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { dashboard } from '@/routes';
import type { NavItem } from '@/types';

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
            </SidebarContent>

            <SidebarFooter className="border-t border-sidebar-border">
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}

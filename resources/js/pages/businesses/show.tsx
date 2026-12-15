import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowUpRight,
    Building2,
    ChartNoAxesCombined,
    ClipboardList,
    Clock,
    Coins,
    FileSpreadsheet,
    Monitor,
    Package,
    Pencil,
    ReceiptText,
    Tag,
    TrendingUp,
    UsersRound,
    Workflow,
} from 'lucide-react';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';

type Props = {
    business: {
        name: string;
        type: string;
        currency_code: string;
        timezone: string;
        role: string;
    };
    editUrl: string | null;
    membersUrl: string | null;
    headquartersUrl: string | null;
    dataLinks: {
        analytics: string;
        forecasts: string;
        workflows: string;
        reports: string;
        catalog: string;
        sales: string;
        imports: string;
    };
};

const roleHints: Record<string, string> = {
    owner: 'Full workspace control & analysis',
    staff: 'Import sales & manage catalog',
    viewer: 'Read-only analytics & plans',
};

export default function BusinessOverview({
    business,
    editUrl,
    membersUrl,
    headquartersUrl,
    dataLinks,
}: Props) {
    const dataRecords = [
        {
            label: 'CSV imports',
            detail: 'Upload sales or revisit a committed import.',
            href: dataLinks.imports,
            Icon: FileSpreadsheet,
        },
        {
            label: 'Sales records',
            detail: 'Inspect transactions and source rows.',
            href: dataLinks.sales,
            Icon: ReceiptText,
        },
        {
            label: 'Product catalog',
            detail: 'Browse products, SKUs, and categories.',
            href: dataLinks.catalog,
            Icon: Package,
        },
    ];

    const intelligence = [
        {
            label: 'Sales analytics',
            detail: 'Explore revenue, trends, and top products.',
            href: dataLinks.analytics,
            Icon: ChartNoAxesCombined,
        },
        {
            label: 'Revenue forecast',
            detail: 'See projections and chronological accuracy.',
            href: dataLinks.forecasts,
            Icon: TrendingUp,
        },
        {
            label: 'Analysis workflows',
            detail: 'Start live AI analysis or review run history.',
            href: dataLinks.workflows,
            Icon: Workflow,
        },
        {
            label: 'Strategic reports',
            detail: 'Read and print published executive plans.',
            href: dataLinks.reports,
            Icon: ClipboardList,
        },
    ];

    return (
        <div className="mx-auto flex w-full max-w-[1520px] flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
            <Head title={business.name} />
            <Link
                href="/businesses"
                className="flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
                <ArrowLeft aria-hidden="true" className="size-4" />
                All businesses
            </Link>

            <section
                aria-labelledby="business-name"
                className="pixel-panel overflow-hidden"
            >
                {/* Business Profile Header */}
                <div className="flex flex-col gap-4 border-b bg-secondary/45 p-5 sm:flex-row sm:items-center sm:justify-between md:px-7 md:py-6">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5 sm:gap-4">
                        <span className="pixel-icon-tile shrink-0">
                            <Building2 aria-hidden="true" className="size-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <h1
                                    id="business-name"
                                    className="pixel-heading break-words"
                                >
                                    {business.name}
                                </h1>
                                <StatusBadge
                                    label={business.role}
                                    status={business.role}
                                />
                            </div>
                            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                                <span className="inline-flex items-center gap-1.5 rounded-sm border bg-card/85 px-2 py-0.5 font-medium text-foreground">
                                    <Tag
                                        aria-hidden="true"
                                        className="size-3 text-primary"
                                    />
                                    {business.type}
                                </span>
                                <span
                                    className="inline-flex items-center gap-1.5 rounded-sm border bg-card/85 px-2 py-0.5 font-mono font-medium text-foreground"
                                    aria-label={
                                        'Base currency ' +
                                        business.currency_code
                                    }
                                >
                                    <Coins
                                        aria-hidden="true"
                                        className="size-3 text-primary"
                                    />
                                    {business.currency_code}
                                </span>
                                <span
                                    className="inline-flex items-center gap-1.5 rounded-sm border bg-card/85 px-2 py-0.5"
                                    aria-label={
                                        'Business timezone ' + business.timezone
                                    }
                                >
                                    <Clock
                                        aria-hidden="true"
                                        className="size-3 text-primary"
                                    />
                                    {business.timezone.replaceAll('_', ' ')}
                                </span>
                                {roleHints[business.role] && (
                                    <span className="px-1 text-xs text-muted-foreground">
                                        · {roleHints[business.role]}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {(editUrl || membersUrl) && (
                        <div className="flex flex-wrap gap-2">
                            {editUrl && (
                                <Button asChild variant="outline" size="sm">
                                    <Link href={editUrl}>
                                        <Pencil aria-hidden="true" /> Edit
                                        profile
                                    </Link>
                                </Button>
                            )}
                            {membersUrl && (
                                <Button asChild variant="outline" size="sm">
                                    <Link href={membersUrl}>
                                        <UsersRound aria-hidden="true" /> Manage
                                        members
                                    </Link>
                                </Button>
                            )}
                        </div>
                    )}
                </div>

                {/* AI Headquarters Hero + Actual Updated Office Preview */}
                {headquartersUrl && (
                    <div className="grid items-stretch bg-card lg:grid-cols-[minmax(280px,0.72fr)_1.28fr]">
                        <div className="flex flex-col justify-center gap-3.5 p-6 md:p-7">
                            <p className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold tracking-wider text-primary uppercase">
                                <Monitor
                                    aria-hidden="true"
                                    className="size-3.5"
                                />
                                Interactive Workspace
                            </p>
                            <h2 className="text-2xl font-semibold tracking-tight text-foreground">
                                AI Headquarters
                            </h2>
                            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
                                Import sales data, watch your five specialists
                                collaborate in real time, and open forecasts and
                                strategic plans without leaving the office.
                            </p>
                            <div className="pt-1">
                                <Button asChild className="w-fit">
                                    <Link href={headquartersUrl}>
                                        Open Headquarters
                                        <ArrowUpRight aria-hidden="true" />
                                    </Link>
                                </Button>
                            </div>
                        </div>

                        <figure className="relative flex flex-col overflow-hidden border-t bg-[var(--office-frame)] lg:border-t-0 lg:border-l">
                            <div className="relative flex-1 overflow-hidden">
                                <img
                                    src="/images/office-preview.webp"
                                    width={1336}
                                    height={740}
                                    alt="Preview of the actual BIZMIND AI Headquarters isometric office showing all five specialist offices, Conference Room, Kitchen, Employee Lounge, Recreation Room, and Garden"
                                    className="block h-full w-full object-cover object-center [image-rendering:pixelated]"
                                    fetchPriority="high"
                                />
                            </div>
                            <figcaption className="flex items-center justify-between gap-2 border-t border-white/10 bg-[var(--office-toolbar)] px-3.5 py-2 text-[11px] text-[var(--office-ink)]/85">
                                <span>
                                    Representative preview of AI Headquarters
                                </span>
                                <span className="hidden text-[var(--office-mint)] sm:inline">
                                    Open to view live office activity
                                </span>
                            </figcaption>
                        </figure>
                    </div>
                )}
            </section>

            {/* Business Data & Intelligence Navigation Cards */}
            <section aria-labelledby="business-data" className="space-y-6">
                <div className="flex items-baseline justify-between gap-2">
                    <h2
                        id="business-data"
                        className="text-lg font-semibold tracking-tight"
                    >
                        Business data & intelligence
                    </h2>
                    <span className="text-xs text-muted-foreground">
                        Scoped to {business.name}
                    </span>
                </div>

                <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                        1 · Sales data & catalog
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-3">
                        {dataRecords.map(({ label, detail, href, Icon }) => (
                            <OperationCard
                                key={href}
                                label={label}
                                detail={detail}
                                href={href}
                                Icon={Icon}
                            />
                        ))}
                    </div>
                </div>

                <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                        2 · Analytics, forecasting & strategy
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {intelligence.map(({ label, detail, href, Icon }) => (
                            <OperationCard
                                key={href}
                                label={label}
                                detail={detail}
                                href={href}
                                Icon={Icon}
                            />
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
}

function OperationCard({
    label,
    detail,
    href,
    Icon,
}: {
    label: string;
    detail: string;
    href: string;
    Icon: typeof FileSpreadsheet;
}) {
    return (
        <Link
            href={href}
            className="pixel-panel group flex items-start gap-3.5 p-4 transition-all hover:-translate-y-0.5 hover:border-primary/60 hover:bg-accent/35 focus-visible:outline-2 focus-visible:outline-ring"
        >
            <span className="pixel-icon-tile size-10 shrink-0">
                <Icon aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block font-medium text-foreground">
                    {label}
                </span>
                <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                    {detail}
                </span>
            </span>
            <ArrowUpRight
                aria-hidden="true"
                className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary"
            />
        </Link>
    );
}

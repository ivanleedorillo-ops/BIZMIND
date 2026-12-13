import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    Building2,
    ArrowUpRight,
    Monitor,
    ClipboardList,
    ChartNoAxesCombined,
    FileSpreadsheet,
    Package,
    Pencil,
    ReceiptText,
    TrendingUp,
    UsersRound,
    Workflow,
} from 'lucide-react';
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

export default function BusinessOverview({
    business,
    editUrl,
    membersUrl,
    headquartersUrl,
    dataLinks,
}: Props) {
    const operations = [
        {
            label: 'CSV imports',
            detail: 'Upload sales or revisit an import.',
            href: dataLinks.imports,
            Icon: FileSpreadsheet,
        },
        {
            label: 'Analysis workflows',
            detail: 'Start an analysis or watch a past run.',
            href: dataLinks.workflows,
            Icon: Workflow,
        },
        {
            label: 'Sales analytics',
            detail: 'Explore revenue, trends, and products.',
            href: dataLinks.analytics,
            Icon: ChartNoAxesCombined,
        },
        {
            label: 'Revenue forecast',
            detail: 'See projections and forecast accuracy.',
            href: dataLinks.forecasts,
            Icon: TrendingUp,
        },
        {
            label: 'Strategic reports',
            detail: 'Read and print published plans.',
            href: dataLinks.reports,
            Icon: ClipboardList,
        },
        {
            label: 'Sales records',
            detail: 'Inspect transactions and source rows.',
            href: dataLinks.sales,
            Icon: ReceiptText,
        },
        {
            label: 'Product catalog',
            detail: 'Browse products and categories.',
            href: dataLinks.catalog,
            Icon: Package,
        },
    ];

    return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-7 md:px-8 md:py-10">
            <Head title={business.name} />
            <Link
                href="/businesses"
                className="flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft aria-hidden="true" className="size-4" />
                All businesses
            </Link>
            <section aria-labelledby="business-name" className="pixel-panel">
                <div className="pixel-grid flex flex-wrap items-start gap-4 border-b p-5 md:p-6">
                    <span className="pixel-icon-tile">
                        <Building2 aria-hidden="true" className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1 basis-48">
                        <h1 id="business-name" className="pixel-heading">
                            {business.name}
                        </h1>
                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                            <span>{business.type}</span>
                            <span
                                aria-label={
                                    'Base currency ' + business.currency_code
                                }
                            >
                                {business.currency_code}
                            </span>
                            <span
                                aria-label={
                                    'Business timezone ' + business.timezone
                                }
                            >
                                {business.timezone}
                            </span>
                            <span className="capitalize">{business.role}</span>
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
                {headquartersUrl && (
                    <div className="grid overflow-hidden rounded-b-md bg-[var(--office-frame)] text-[var(--office-ink)] sm:grid-cols-[1fr_1fr]">
                        <div className="z-10 flex flex-col justify-center p-5 sm:p-7">
                            <span className="mb-3 grid size-9 place-items-center border border-white/20 bg-white/10 text-[var(--office-mint)]">
                                <Monitor
                                    aria-hidden="true"
                                    className="size-5"
                                />
                            </span>
                            <h2 className="text-2xl font-semibold tracking-tight">
                                AI Headquarters
                            </h2>
                            <p className="mt-2 max-w-sm text-sm leading-relaxed text-[#c6d9d2]">
                                Drop a sales file, watch your agents, and open
                                your results from the office.
                            </p>
                            <Button
                                asChild
                                className="mt-4 w-fit border-[var(--office-mint)] bg-[var(--office-mint)] text-[#16382a] shadow-none hover:bg-[#c9ead6]"
                            >
                                <Link href={headquartersUrl}>
                                    Open Headquarters{' '}
                                    <ArrowUpRight aria-hidden="true" />
                                </Link>
                            </Button>
                        </div>
                        <div className="pixel-grid grid min-w-0 place-items-center border-t border-white/10 px-5 py-5 [--surface-grid:#b4dfc61c] sm:border-t-0 sm:border-l sm:py-8">
                            <span className="pixel-wordmark text-[clamp(2rem,5vw,4.75rem)] leading-none tracking-[0.08em] text-[var(--office-mint)] [text-shadow:3px_3px_0_#10261e]">
                                BIZMIND
                            </span>
                        </div>
                    </div>
                )}
            </section>
            <section aria-labelledby="business-data" className="space-y-3">
                <h2 id="business-data" className="text-lg font-semibold">
                    Business data
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {operations.map(({ label, detail, href, Icon }) => (
                        <Link
                            key={href}
                            href={href}
                            className="pixel-panel flex min-w-0 items-start gap-3 p-4 hover:border-primary/60 hover:bg-accent"
                        >
                            <span className="pixel-icon-tile">
                                <Icon aria-hidden="true" className="size-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block font-semibold">
                                    {label}
                                </span>
                                <span className="mt-1 block text-sm leading-snug text-muted-foreground">
                                    {detail}
                                </span>
                            </span>
                            <ArrowUpRight
                                aria-hidden="true"
                                className="mt-1 size-3.5 shrink-0 text-muted-foreground"
                            />
                        </Link>
                    ))}
                </div>
            </section>
        </div>
    );
}

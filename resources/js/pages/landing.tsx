import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    ChartNoAxesCombined,
    CheckCircle2,
    FileUp,
    ShieldCheck,
    Workflow,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { ContextualHelp } from '@/components/tour';
import { dashboard, login, register } from '@/routes';

const features = [
    {
        icon: FileUp,
        step: '01',
        title: 'Bring your sales data',
        detail: 'Drop a CSV into the office, match your columns, and review the rows before saving.',
    },
    {
        icon: Workflow,
        step: '02',
        title: 'Follow the agents',
        detail: 'Watch tasks progress in the pixel-art office and replay completed analysis runs.',
    },
    {
        icon: ChartNoAxesCombined,
        step: '03',
        title: 'Review the results',
        detail: 'Explore sales, revenue forecasts and strategic plans in your business workspace.',
    },
];

const agents = [
    {
        name: 'Mira',
        role: 'Data Engineering',
        color: '#36856e',
        detail: 'Validates CSV imports, decimal ledgers, and coverage ranges.',
    },
    {
        name: 'Jon',
        role: 'Sales Analysis',
        color: '#597cdd',
        detail: 'Measures revenue trends, margins, and product rankings.',
    },
    {
        name: 'Lina',
        role: 'Marketing Strategy',
        color: '#b77426',
        detail: 'Identifies visibility experiments grounded in catalog evidence.',
    },
    {
        name: 'Amara',
        role: 'Quality Review',
        color: '#725696',
        detail: 'Audits findings in conference review and enforces evidence rules.',
    },
    {
        name: 'Dev',
        role: 'Strategic Planning',
        color: '#25745d',
        detail: 'Publishes prioritized actions with owners, metrics, and decision rules.',
    },
];

const guarantees = [
    'Exact decimal ledger arithmetic',
    'Chronological holdout forecasting',
    'Revision-pinned strategic plans',
];

export default function Landing() {
    const { auth } = usePage().props;

    return (
        <div className="flex min-h-svh flex-col">
            <Head title="Sales intelligence workspace" />
            <header className="border-b bg-card">
                <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-4 md:px-10">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2.5"
                        aria-label="BIZMIND home"
                    >
                        <AppLogo />
                    </Link>
                    <div className="flex items-center gap-2">
                        <ThemeToggle />
                        <Button asChild variant="outline">
                            <Link href={auth.user ? dashboard() : login()}>
                                {auth.user ? 'Open workspace' : 'Sign in'}
                            </Link>
                        </Button>
                    </div>
                </div>
            </header>
            <main className="flex-1">
                <div className="pixel-grid border-b">
                    <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-10 md:px-10 lg:grid-cols-[0.82fr_1.18fr] lg:gap-10 lg:py-16">
                        <section>
                            <p className="mb-4 inline-flex items-center gap-2 rounded-sm border bg-card px-2.5 py-1 font-mono text-xs text-muted-foreground">
                                <ShieldCheck
                                    aria-hidden="true"
                                    className="size-3.5 text-primary"
                                />
                                Deterministic analytics & five-agent office
                            </p>
                            <h1 className="max-w-[12ch] text-[clamp(2.75rem,5.5vw,5rem)] leading-[0.99] font-semibold tracking-[-0.065em]">
                                Turn sales data into a plan.
                            </h1>
                            <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground md:text-lg">
                                Import sales, follow your agents at work, and
                                review forecasts and strategic plans in AI
                                Headquarters.
                            </p>
                            <div className="mt-6 flex flex-wrap items-center gap-3">
                                <Button asChild size="lg">
                                    <Link
                                        href={
                                            auth.user ? dashboard() : register()
                                        }
                                    >
                                        {auth.user
                                            ? 'Go to your business'
                                            : 'Create an account'}
                                        <ArrowRight aria-hidden="true" />
                                    </Link>
                                </Button>
                                {!auth.user && (
                                    <Button asChild size="lg" variant="outline">
                                        <Link href={login()}>
                                            Sign in to workspace
                                        </Link>
                                    </Button>
                                )}
                            </div>
                            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
                                {guarantees.map((item) => (
                                    <li
                                        key={item}
                                        className="flex items-center gap-1.5"
                                    >
                                        <CheckCircle2
                                            aria-hidden="true"
                                            className="size-3.5 text-primary"
                                        />
                                        {item}
                                    </li>
                                ))}
                            </ul>
                        </section>
                        <figure className="overflow-hidden rounded-md border border-[#344956] bg-[var(--office-frame)] text-[var(--office-ink)] shadow-[5px_5px_0_var(--surface-edge)]">
                            <figcaption className="flex items-center justify-between gap-2 border-b border-white/15 px-4 py-3 font-mono text-xs tracking-wide">
                                <span className="flex items-center gap-2">
                                    <span
                                        aria-hidden="true"
                                        className="size-2 bg-[var(--office-mint)]"
                                    />
                                    AI Headquarters
                                </span>
                                <span className="text-[11px] text-[#9ec0b1]">
                                    11 rooms · 5 collaborative agents
                                </span>
                            </figcaption>
                            <img
                                src="/images/office-preview.webp"
                                width={1336}
                                height={740}
                                alt="Isometric Headquarters with five agents at their workstations"
                                className="block w-full [image-rendering:pixelated]"
                                fetchPriority="high"
                            />
                        </figure>
                    </div>
                </div>
                <section
                    aria-label="Workspace features"
                    className="mx-auto grid max-w-7xl gap-4 px-5 py-8 sm:grid-cols-3 md:px-10 md:py-10"
                >
                    {features.map(({ icon: Icon, step, title, detail }) => (
                        <article
                            key={title}
                            className="pixel-panel flex items-start gap-4 p-4 md:p-5"
                        >
                            <span className="pixel-icon-tile">
                                <Icon aria-hidden="true" className="size-5" />
                            </span>
                            <div>
                                <div className="flex items-center gap-2">
                                    <p className="font-mono text-[11px] text-muted-foreground">
                                        STEP {step}
                                    </p>
                                    <ContextualHelp
                                        title="How this works"
                                        content={
                                            step === '01'
                                                ? 'Upload a CSV file with your sales data. The system will guide you through column mapping and validation.'
                                                : step === '02'
                                                  ? 'Watch the AI agents process your data in the interactive office simulation.'
                                                  : 'Review the generated forecasts, analytics, and strategic plans.'
                                        }
                                        position="right"
                                    />
                                </div>
                                <h2 className="mt-0.5 font-semibold">
                                    {title}
                                </h2>
                                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                                    {detail}
                                </p>
                            </div>
                        </article>
                    ))}
                </section>
                <section
                    aria-labelledby="landing-team"
                    className="mx-auto max-w-7xl px-5 pb-12 md:px-10"
                >
                    <div className="pixel-panel space-y-4 p-5 md:p-6">
                        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-3">
                            <div>
                                <h2
                                    id="landing-team"
                                    className="text-lg font-semibold"
                                >
                                    Inside AI Headquarters
                                </h2>
                                <p className="text-sm text-muted-foreground">
                                    Every strategic plan is produced by five
                                    specialized roles working from your pinned
                                    sales evidence.
                                </p>
                            </div>
                        </div>
                        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                            {agents.map((agent) => (
                                <li
                                    key={agent.name}
                                    className="rounded-sm border bg-muted/35 p-3.5"
                                >
                                    <div className="flex items-center gap-2">
                                        <span
                                            aria-hidden="true"
                                            className="size-2.5 shrink-0"
                                            style={{
                                                backgroundColor: agent.color,
                                            }}
                                        />
                                        <span className="font-semibold">
                                            {agent.name}
                                        </span>
                                    </div>
                                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                                        {agent.role}
                                    </p>
                                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                                        {agent.detail}
                                    </p>
                                </li>
                            ))}
                        </ul>
                    </div>
                </section>
            </main>
            <footer className="border-t bg-card py-5 text-xs text-muted-foreground">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 md:px-10">
                    <span className="pixel-wordmark text-foreground">
                        BIZMIND
                    </span>
                    <span>
                        Tenant-isolated sales imports, deterministic forecasts,
                        and evidence-backed strategic planning.
                    </span>
                </div>
            </footer>
        </div>
    );
}

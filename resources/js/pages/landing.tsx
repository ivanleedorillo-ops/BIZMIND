import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    BarChart3,
    ChartNoAxesCombined,
    CheckCircle2,
    Compass,
    Database,
    FileUp,
    Megaphone,
    ShieldCheck,
    Sparkles,
    Users,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { ThemeToggle } from '@/components/theme-toggle';
import { ContextualHelp } from '@/components/tour';
import { Button } from '@/components/ui/button';
import { dashboard, login, register } from '@/routes';

const steps = [
    {
        icon: FileUp,
        step: '01',
        title: 'Bring your business data',
        detail: 'Upload or drop a sales CSV into Headquarters, map columns with validation previews, and commit verified records cleanly.',
        help: 'Upload any sales CSV, TSV, or delimited file. BIZMIND validates rows, prevents duplicates, and preserves dataset revisions before committing.',
    },
    {
        icon: Users,
        step: '02',
        title: 'Meet your AI workforce',
        detail: 'Watch Mira, Jon, Lina, Amara, and Dev collaborate live in the pixel-art office — from desk profiling to Conference Room reviews.',
        help: 'Run live Gemini, OpenAI, or deterministic mock workflows and watch each specialist execute their real stage in AI Headquarters.',
    },
    {
        icon: ChartNoAxesCombined,
        step: '03',
        title: 'Discover actionable insights',
        detail: 'Inspect exact sales analytics, chronological four-week revenue forecasts, and printable strategic plans pinned to your data.',
        help: 'Every metric, forecast range, and strategic action traces directly back to your committed dataset revision.',
    },
];

const workforce = [
    {
        name: 'Mira',
        role: 'Data Intelligence',
        department: 'Data Engineering',
        portrait: '/images/agents/mira.webp',
        color: '#2f4c73',
        accent: '#67b9f2',
        icon: Database,
        detail: 'Validates CSV imports, decimal ledgers, coverage ranges, and prepares grounded forecast baselines.',
    },
    {
        name: 'Jon',
        role: 'Sales Intelligence',
        department: 'Sales & Financial Analysis',
        portrait: '/images/agents/jon.webp',
        color: '#556252',
        accent: '#82d6a0',
        icon: BarChart3,
        detail: 'Analyzes revenue trends, product performance, margins, and recurring weekly sales patterns.',
    },
    {
        name: 'Lina',
        role: 'Marketing Intelligence',
        department: 'Marketing & Growth',
        portrait: '/images/agents/lina.webp',
        color: '#6e4d69',
        accent: '#c3a1ef',
        icon: Megaphone,
        detail: 'Identifies catalog-backed growth opportunities and flags unsupported marketing assumptions.',
    },
    {
        name: 'Amara',
        role: 'Strategic Intelligence',
        department: 'Quality Review',
        portrait: '/images/agents/amara.webp',
        color: '#745d4a',
        accent: '#f2a477',
        icon: ShieldCheck,
        detail: 'Chairs Conference Room reviews to reconcile findings, verify evidence, and request targeted revisions.',
    },
    {
        name: 'Dev',
        role: 'Executive Office',
        department: 'Strategic Planning',
        portrait: '/images/agents/dev.webp',
        color: '#2d3845',
        accent: '#f2cf79',
        icon: Compass,
        detail: 'Synthesizes approved analyses into prioritized strategic plans with owners, timelines, and decision rules.',
    },
];

const guarantees = [
    'Exact decimal ledger arithmetic',
    'Chronological holdout forecasting',
    'Revision-pinned strategic plans',
    'Tenant-isolated business workspaces',
];

export default function Landing() {
    const { auth } = usePage().props;

    return (
        <div className="flex min-h-svh flex-col bg-background text-foreground">
            <Head title="Intelligent Business Workforce & Sales Analytics" />

            {/* Compact Branded Public Navigation */}
            <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur-xs">
                <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-5 md:px-10">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2.5 transition-opacity hover:opacity-90"
                        aria-label="BIZMIND home"
                    >
                        <AppLogo size="md" />
                    </Link>
                    <nav
                        aria-label="Primary actions"
                        className="flex items-center gap-2"
                    >
                        <a
                            href="#workforce"
                            className="hidden rounded-sm px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline-block"
                        >
                            AI Workforce
                        </a>
                        <a
                            href="#how-it-works"
                            className="hidden rounded-sm px-2.5 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:inline-block"
                        >
                            How it works
                        </a>
                        <ThemeToggle />
                        <Button asChild variant="outline" size="sm">
                            <Link href={auth.user ? dashboard() : login()}>
                                {auth.user ? 'Open workspace' : 'Sign in'}
                            </Link>
                        </Button>
                        {!auth.user && (
                            <Button
                                asChild
                                size="sm"
                                className="hidden sm:inline-flex"
                            >
                                <Link href={register()}>Get started</Link>
                            </Button>
                        )}
                    </nav>
                </div>
            </header>

            <main className="flex-1">
                {/* Hero Section with Original 5-Agent Group Portrait */}
                <div className="pixel-grid border-b">
                    <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-10 md:px-10 lg:grid-cols-[0.88fr_1.12fr] lg:gap-12 lg:py-16">
                        <section className="space-y-5">
                            <p className="inline-flex items-center gap-2 rounded-sm border bg-card px-3 py-1 font-mono text-xs text-muted-foreground">
                                <Sparkles
                                    aria-hidden="true"
                                    className="size-3.5 text-primary"
                                />
                                Business intelligence & collaborative AI team
                            </p>
                            <h1 className="max-w-[14ch] text-[clamp(2.25rem,4.6vw,3.75rem)] leading-[1.04] font-semibold tracking-[-0.045em]">
                                Meet your intelligent business workforce.
                            </h1>
                            <p className="max-w-lg text-base leading-relaxed text-muted-foreground md:text-[1.0625rem]">
                                Five specialized AI agents working together to
                                transform your sales data into verified
                                analytics, revenue forecasts, and actionable
                                strategic plans inside a living pixel-art
                                headquarters.
                            </p>
                            <div className="flex flex-wrap items-center gap-3 pt-1">
                                <Button asChild size="lg">
                                    <Link
                                        href={
                                            auth.user ? dashboard() : register()
                                        }
                                    >
                                        {auth.user
                                            ? 'Go to your workspace'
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
                            <ul className="grid gap-x-5 gap-y-2 pt-2 text-xs text-muted-foreground sm:grid-cols-2">
                                {guarantees.map((item) => (
                                    <li
                                        key={item}
                                        className="flex items-center gap-1.5"
                                    >
                                        <CheckCircle2
                                            aria-hidden="true"
                                            className="size-3.5 shrink-0 text-primary"
                                        />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>

                        <figure className="overflow-hidden rounded-md border border-[#2a4a3f] bg-[#132924] text-[#e7f2ec] shadow-[5px_5px_0_var(--surface-edge)]">
                            <figcaption className="flex items-center justify-between gap-2 border-b border-white/12 px-4 py-2.5 font-mono text-xs tracking-wide">
                                <span className="flex items-center gap-2">
                                    <span
                                        aria-hidden="true"
                                        className="size-2 rounded-xs bg-[var(--office-mint)]"
                                    />
                                    BIZMIND AI Workforce
                                </span>
                                <span className="text-[11px] text-[#9ec0b1]">
                                    Mira · Jon · Dev · Lina · Amara
                                </span>
                            </figcaption>
                            <div className="aspect-[16/9] w-full overflow-hidden bg-[#153129]">
                                <img
                                    src="/images/bizmind-workforce-portrait.webp"
                                    width={1344}
                                    height={756}
                                    alt="Official BIZMIND AI workforce team portrait featuring Mira, Jon, Dev, Lina, and Amara in professional office attire"
                                    className="block h-full w-full object-cover object-top"
                                    fetchPriority="high"
                                />
                            </div>
                        </figure>
                    </div>
                </div>

                {/* How It Works — Three-Step Process */}
                <section
                    id="how-it-works"
                    aria-labelledby="how-it-works-heading"
                    className="mx-auto max-w-7xl px-5 py-10 md:px-10 md:py-12"
                >
                    <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
                        <div>
                            <p className="font-mono text-xs tracking-wider text-primary uppercase">
                                Workflow
                            </p>
                            <h2
                                id="how-it-works-heading"
                                className="mt-1 text-xl font-semibold tracking-tight md:text-2xl"
                            >
                                From sales CSV to strategic plan in three clear
                                steps
                            </h2>
                        </div>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-3">
                        {steps.map(
                            ({ icon: Icon, step, title, detail, help }) => (
                                <article
                                    key={title}
                                    className="pixel-panel flex flex-col gap-3 p-5 transition-colors hover:border-primary/45"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="pixel-icon-tile">
                                            <Icon
                                                aria-hidden="true"
                                                className="size-5"
                                            />
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <span className="rounded-sm bg-muted px-2 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground">
                                                STEP {step}
                                            </span>
                                            <ContextualHelp
                                                title={title}
                                                content={help}
                                                position="right"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <h3 className="text-base font-semibold">
                                            {title}
                                        </h3>
                                        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                                            {detail}
                                        </p>
                                    </div>
                                </article>
                            ),
                        )}
                    </div>
                </section>

                {/* Five-Agent Workforce Introduction */}
                <section
                    id="workforce"
                    aria-labelledby="landing-team"
                    className="mx-auto max-w-7xl px-5 pb-14 md:px-10"
                >
                    <div className="pixel-panel space-y-6 p-5 md:p-7">
                        <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
                            <div>
                                <p className="font-mono text-xs tracking-wider text-primary uppercase">
                                    Inside AI Headquarters
                                </p>
                                <h2
                                    id="landing-team"
                                    className="mt-1 text-xl font-semibold tracking-tight md:text-2xl"
                                >
                                    Five specialists grounded in your verified
                                    data
                                </h2>
                                <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                                    Each role has an assigned office, a clear
                                    analytical mandate, and structured handoffs
                                    reviewed before every strategic plan is
                                    published.
                                </p>
                            </div>
                            <Button asChild variant="outline" size="sm">
                                <Link
                                    href={auth.user ? dashboard() : register()}
                                >
                                    {auth.user
                                        ? 'Enter AI Headquarters'
                                        : 'Start with your team'}
                                    <ArrowRight aria-hidden="true" />
                                </Link>
                            </Button>
                        </div>

                        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                            {workforce.map((agent) => {
                                const RoleIcon = agent.icon;
                                return (
                                    <li
                                        key={agent.name}
                                        className="group flex flex-col overflow-hidden rounded-md border bg-card transition-colors hover:border-primary/50"
                                    >
                                        <div className="relative aspect-square w-full overflow-hidden border-b bg-[#18312b]">
                                            <img
                                                src={agent.portrait}
                                                width={256}
                                                height={256}
                                                alt={`${agent.name} — ${agent.role}`}
                                                loading="lazy"
                                                className="block h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                                            />
                                            <span
                                                aria-hidden="true"
                                                className="absolute bottom-2 left-2 inline-flex size-6 items-center justify-center rounded-sm border border-white/20 text-white shadow-xs"
                                                style={{
                                                    backgroundColor:
                                                        agent.color,
                                                }}
                                            >
                                                <RoleIcon className="size-3.5" />
                                            </span>
                                        </div>
                                        <div className="flex flex-1 flex-col p-3.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <h3 className="text-sm font-semibold">
                                                    {agent.name}
                                                </h3>
                                                <span
                                                    aria-hidden="true"
                                                    className="size-2 rounded-xs"
                                                    style={{
                                                        backgroundColor:
                                                            agent.accent,
                                                    }}
                                                />
                                            </div>
                                            <p className="mt-0.5 font-mono text-[11px] font-medium text-primary">
                                                {agent.role}
                                            </p>
                                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                                                {agent.detail}
                                            </p>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                </section>
            </main>

            <footer className="border-t bg-card py-6 text-xs text-muted-foreground">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 md:px-10">
                    <AppLogo size="sm" />
                    <span className="max-w-xl text-right">
                        Tenant-isolated sales imports, deterministic forecasts,
                        and evidence-backed strategic planning.
                    </span>
                </div>
            </footer>
        </div>
    );
}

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
    Users,
} from 'lucide-react';
import { useState } from 'react';
import AppLogo from '@/components/app-logo';
import {
    PixelAgentPortrait,
    PixelWorkforceGroup,
    WORKFORCE_AGENTS,
} from '@/components/pixel-workforce';
import { ShowcaseVideoPlayer } from '@/components/showcase-video-player';
import { ThemeToggle } from '@/components/theme-toggle';
import { ContextualHelp } from '@/components/tour';
import { Button } from '@/components/ui/button';
import type { RoleCode } from '@/features/headquarters/activity';
import { cn } from '@/lib/utils';
import { dashboard, login, register } from '@/routes';

const steps = [
    {
        icon: FileUp,
        step: 'Step 1',
        title: 'Bring your business data',
        detail: 'Upload or drop a sales CSV into Headquarters, map columns with validation previews, and commit verified records cleanly.',
        help: 'Upload any sales CSV, TSV, or delimited file. BIZMIND validates rows, prevents duplicates, and preserves dataset revisions before committing.',
    },
    {
        icon: Users,
        step: 'Step 2',
        title: 'Meet your AI workforce',
        detail: 'Watch Mira, Jon, Lina, Amara, and Dev collaborate live in the pixel-art office — from desk profiling to Conference Room reviews.',
        help: 'Run live Gemini, OpenAI, or deterministic mock workflows and watch each specialist execute their real stage in AI Headquarters.',
    },
    {
        icon: ChartNoAxesCombined,
        step: 'Step 3',
        title: 'Discover actionable insights',
        detail: 'Inspect exact sales analytics, chronological four-week revenue forecasts, and printable strategic plans pinned to your data.',
        help: 'Every metric, forecast range, and strategic action traces directly back to your committed dataset revision.',
    },
];

const roleIcons: Record<RoleCode, typeof Database> = {
    A01: Database,
    A02: BarChart3,
    A03: Megaphone,
    A04: ShieldCheck,
    A05: Compass,
};

const guarantees = [
    'Exact decimal ledger arithmetic',
    'Chronological holdout forecasting',
    'Revision-pinned strategic plans',
    'Tenant-isolated business workspaces',
];

export default function Landing() {
    const { auth } = usePage().props;
    const [selectedRole, setSelectedRole] = useState<RoleCode | null>(null);

    return (
        <div className="flex min-h-svh flex-col bg-background text-foreground">
            <Head title="Intelligent Business Workforce & Sales Analytics" />

            {/* Clean Branded Public Navigation */}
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
                            href="#showcase"
                            className="hidden rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:inline-block"
                        >
                            Preview
                        </a>
                        <a
                            href="#workforce"
                            className="hidden rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:inline-block"
                        >
                            AI Workforce
                        </a>
                        <a
                            href="#how-it-works"
                            className="hidden rounded-md px-2.5 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:inline-block"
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
                {/* Warm Office Hero with Authentic Code-Rendered 5-Agent Pixel Workforce */}
                <section className="border-b bg-card/55">
                    <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-10 md:px-10 lg:grid-cols-[0.86fr_1.14fr] lg:gap-12 lg:py-16">
                        <div className="space-y-5">
                            <p className="text-sm font-medium text-primary">
                                Business intelligence inside a living pixel-art
                                office
                            </p>
                            <h1 className="max-w-[14ch] text-[clamp(2.15rem,4.2vw,3.45rem)] leading-[1.06] font-semibold tracking-[-0.03em]">
                                Meet your intelligent business workforce.
                            </h1>
                            <p className="max-w-lg text-base leading-relaxed text-muted-foreground">
                                Five specialized AI employees working together
                                inside BIZMIND Headquarters to turn your sales
                                data into verified analytics, revenue forecasts,
                                and actionable strategic plans.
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
                                        className="flex items-center gap-2"
                                    >
                                        <CheckCircle2
                                            aria-hidden="true"
                                            className="size-3.5 shrink-0 text-primary"
                                        />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <figure className="space-y-2.5">
                            <PixelWorkforceGroup
                                animated
                                showNameplates
                                selectedRole={selectedRole}
                                onSelectRole={(role) =>
                                    setSelectedRole((prev) =>
                                        prev === role ? null : role,
                                    )
                                }
                                className="shadow-sm"
                            />
                            <figcaption className="flex items-center justify-between px-1 text-xs text-muted-foreground">
                                <span>
                                    Your five BIZMIND specialists in their
                                    modern headquarters
                                </span>
                                <span className="hidden sm:inline">
                                    Rendered directly from in-game character
                                    sprites
                                </span>
                            </figcaption>
                        </figure>
                    </div>
                </section>

                {/* Motion Graphics Showcase — Directly Below Hero, Above How It Works */}
                <section
                    id="showcase"
                    aria-labelledby="showcase-heading"
                    className="mx-auto max-w-7xl px-5 pt-10 md:px-10 md:pt-14"
                >
                    <div className="pixel-panel space-y-5 p-5 md:p-7">
                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <div className="max-w-2xl">
                                <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                                    Product Showcase
                                </p>
                                <h2
                                    id="showcase-heading"
                                    className="mt-1.5 text-2xl font-semibold tracking-tight md:text-3xl"
                                >
                                    Imagine. Plan. Build.
                                </h2>
                                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground md:text-base">
                                    Discover what we&apos;re building and the
                                    vision behind BIZMIND.
                                </p>
                            </div>
                            <span className="inline-flex items-center gap-2 rounded-full border bg-secondary/70 px-3 py-1 text-xs font-medium text-muted-foreground">
                                <span
                                    aria-hidden="true"
                                    className="size-1.5 rounded-full bg-primary"
                                />
                                Currently in development.
                            </span>
                        </div>

                        <ShowcaseVideoPlayer
                            mp4Src="/videos/bizmind-showcase-16x9-web.mp4"
                            webmSrc="/videos/bizmind-showcase-16x9-web.webm"
                            posterSrc="/images/bizmind-showcase-poster.webp"
                            posterAlt="BIZMIND — Imagine. Plan. Build. motion graphics showcase preview featuring the pixel-art AI Headquarters"
                            title="BIZMIND — Imagine. Plan. Build."
                            durationLabel="1:12"
                            hasAudio={false}
                        />
                    </div>
                </section>

                {/* How It Works — Three-Step Office Workflow */}
                <section
                    id="how-it-works"
                    aria-labelledby="how-it-works-heading"
                    className="mx-auto max-w-7xl px-5 py-10 md:px-10 md:py-14"
                >
                    <div className="mb-7 max-w-2xl">
                        <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                            How it works
                        </p>
                        <h2
                            id="how-it-works-heading"
                            className="mt-1.5 text-xl font-semibold tracking-tight md:text-2xl"
                        >
                            From sales CSV to strategic plan in three clear
                            steps
                        </h2>
                    </div>
                    <div className="grid gap-5 sm:grid-cols-3">
                        {steps.map(
                            ({ icon: Icon, step, title, detail, help }) => (
                                <article
                                    key={title}
                                    className="pixel-panel flex flex-col gap-3.5 p-5 transition-colors hover:border-primary/45"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="pixel-icon-tile">
                                            <Icon
                                                aria-hidden="true"
                                                className="size-5"
                                            />
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <span className="rounded-md bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground">
                                                {step}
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

                {/* Five-Agent Workforce Introduction — Authentic Code-Rendered Portraits */}
                <section
                    id="workforce"
                    aria-labelledby="landing-team"
                    className="mx-auto max-w-7xl px-5 pb-14 md:px-10"
                >
                    <div className="pixel-panel space-y-6 p-5 md:p-7">
                        <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-5">
                            <div>
                                <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                                    Inside AI Headquarters
                                </p>
                                <h2
                                    id="landing-team"
                                    className="mt-1.5 text-xl font-semibold tracking-tight md:text-2xl"
                                >
                                    Five specialists grounded in your verified
                                    data
                                </h2>
                                <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
                                    Every employee you meet here is the same
                                    pixel-art specialist working at their desk
                                    and collaborating in the Conference Room
                                    inside your headquarters.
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
                            {WORKFORCE_AGENTS.map((agent) => {
                                const RoleIcon = roleIcons[agent.role];
                                const isSelected = selectedRole === agent.role;
                                return (
                                    <li
                                        key={agent.role}
                                        onClick={() =>
                                            setSelectedRole((prev) =>
                                                prev === agent.role
                                                    ? null
                                                    : agent.role,
                                            )
                                        }
                                        className={cn(
                                            'group flex cursor-pointer flex-col overflow-hidden rounded-lg border bg-card transition-all hover:border-primary/50',
                                            isSelected &&
                                                'border-primary ring-2 ring-primary/25',
                                        )}
                                    >
                                        <div className="relative aspect-square w-full overflow-hidden border-b bg-secondary/70">
                                            <PixelAgentPortrait
                                                role={agent.role}
                                                variant="portrait"
                                                scale={6}
                                                animated
                                                alt={`${agent.name} — ${agent.department}`}
                                                className="h-full w-full"
                                            />
                                            <span
                                                aria-hidden="true"
                                                className="absolute bottom-2.5 left-2.5 inline-flex size-6 items-center justify-center rounded-md border border-white/25 text-white shadow-xs"
                                                style={{
                                                    backgroundColor:
                                                        agent.blazer,
                                                }}
                                            >
                                                <RoleIcon className="size-3.5" />
                                            </span>
                                        </div>
                                        <div className="flex flex-1 flex-col p-4">
                                            <div className="flex items-center justify-between gap-2">
                                                <h3 className="text-sm font-semibold">
                                                    {agent.name}
                                                </h3>
                                                <span
                                                    aria-hidden="true"
                                                    className="size-2 rounded-full"
                                                    style={{
                                                        backgroundColor:
                                                            agent.accent,
                                                    }}
                                                />
                                            </div>
                                            <p className="mt-0.5 text-xs font-medium text-primary">
                                                {agent.department}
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

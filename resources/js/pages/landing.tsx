import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    ChartNoAxesCombined,
    FileUp,
    Workflow,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { Button } from '@/components/ui/button';
import { dashboard, login, register } from '@/routes';

const features = [
    {
        icon: FileUp,
        title: 'Bring your sales data',
        detail: 'Drop a CSV into the office, match your columns, and review the rows before saving.',
    },
    {
        icon: Workflow,
        title: 'Follow the agents',
        detail: 'Watch tasks progress in the pixel-art office and replay completed analysis runs.',
    },
    {
        icon: ChartNoAxesCombined,
        title: 'Review the results',
        detail: 'Explore sales, revenue forecasts and strategic plans in your business workspace.',
    },
];

export default function Landing() {
    const { auth } = usePage().props;

    return (
        <div className="min-h-svh">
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
                    <Button asChild variant="outline">
                        <Link href={auth.user ? dashboard() : login()}>
                            {auth.user ? 'Open workspace' : 'Sign in'}
                        </Link>
                    </Button>
                </div>
            </header>
            <main>
                <div className="pixel-grid border-b">
                    <div className="mx-auto grid max-w-7xl items-center gap-8 px-5 py-10 md:px-10 lg:grid-cols-[0.82fr_1.18fr] lg:gap-10 lg:py-16">
                        <section>
                            <h1 className="max-w-[12ch] text-[clamp(2.75rem,5.5vw,5rem)] leading-[0.99] font-semibold tracking-[-0.065em]">
                                Turn sales data into a plan.
                            </h1>
                            <p className="mt-5 max-w-md text-base leading-relaxed text-muted-foreground md:text-lg">
                                Import sales, follow your agents at work, and
                                review forecasts and strategic plans in AI
                                Headquarters.
                            </p>
                            <Button asChild size="lg" className="mt-6">
                                <Link
                                    href={auth.user ? dashboard() : register()}
                                >
                                    {auth.user
                                        ? 'Go to your business'
                                        : 'Create an account'}
                                    <ArrowRight aria-hidden="true" />
                                </Link>
                            </Button>
                        </section>
                        <figure className="overflow-hidden rounded-md border border-[#344956] bg-[var(--office-frame)] text-[var(--office-ink)] shadow-[5px_5px_0_var(--surface-edge)]">
                            <figcaption className="flex items-center gap-2 border-b border-white/15 px-4 py-3 font-mono text-xs tracking-wide">
                                <span
                                    aria-hidden="true"
                                    className="size-2 bg-[var(--office-mint)]"
                                />
                                AI Headquarters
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
                    className="mx-auto grid max-w-7xl gap-4 px-5 py-7 sm:grid-cols-3 md:px-10 md:py-10"
                >
                    {features.map(({ icon: Icon, title, detail }) => (
                        <article
                            key={title}
                            className="pixel-panel flex items-start gap-4 p-4 md:p-5"
                        >
                            <span className="pixel-icon-tile">
                                <Icon aria-hidden="true" className="size-5" />
                            </span>
                            <div>
                                <h2 className="font-semibold">{title}</h2>
                                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                                    {detail}
                                </p>
                            </div>
                        </article>
                    ))}
                </section>
            </main>
        </div>
    );
}

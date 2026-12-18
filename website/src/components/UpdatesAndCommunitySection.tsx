import {
    BookOpen,
    Bug,
    ExternalLink,
    GitPullRequest,
    Scale,
    ShieldAlert,
    Tag,
    Terminal,
} from 'lucide-react';
import { DEVELOPMENT_UPDATES } from '@/data/updates';
import { REPO_URL, repoBlob } from '@/lib/assets';

const COMMUNITY_LINKS = [
    {
        icon: BookOpen,
        title: 'Contributing Guide',
        description:
            'Local setup, coding conventions, BigDecimal rules, and pull request checklist.',
        href: repoBlob('CONTRIBUTING.md'),
        label: 'CONTRIBUTING.md',
    },
    {
        icon: Bug,
        title: 'Report a Bug',
        description:
            'File reproducible bug reports using synthetic data only — never attach private CSVs or API keys.',
        href: `${REPO_URL}/issues`,
        label: 'GitHub Issues',
    },
    {
        icon: GitPullRequest,
        title: 'Pull Requests',
        description:
            'Submit focused improvements with automated tests using deterministic Mock mode.',
        href: `${REPO_URL}/pulls`,
        label: 'GitHub Pull Requests',
    },
    {
        icon: ShieldAlert,
        title: 'Security Policy',
        description:
            'Report security vulnerabilities privately through GitHub Private Vulnerability Reporting.',
        href: repoBlob('SECURITY.md'),
        label: 'SECURITY.md',
    },
    {
        icon: Scale,
        title: 'Code of Conduct',
        description:
            'Contributor Covenant v2.1 community standards for respectful open-source collaboration.',
        href: repoBlob('CODE_OF_CONDUCT.md'),
        label: 'CODE_OF_CONDUCT.md',
    },
    {
        icon: Tag,
        title: 'Releases & Changelog',
        description:
            'Follow verified milestones, release notes, and repository history on GitHub.',
        href: `${REPO_URL}/releases`,
        label: 'GitHub Releases',
    },
] as const;

export function UpdatesAndCommunitySection() {
    return (
        <>
            {/* Verified Development Updates */}
            <section
                id="updates"
                aria-labelledby="updates-heading"
                className="border-y bg-card/45"
            >
                <div className="mx-auto max-w-7xl px-5 py-12 md:px-10 md:py-16">
                    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                        <div className="max-w-2xl">
                            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                                Development Updates
                            </p>
                            <h2
                                id="updates-heading"
                                className="mt-1.5 text-2xl font-semibold tracking-tight md:text-3xl"
                            >
                                Verified version history from CHANGELOG.md
                            </h2>
                            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                                Documented milestones derived directly from
                                repository commits and release records.
                            </p>
                        </div>
                        <a
                            href={repoBlob('CHANGELOG.md')}
                            target="_blank"
                            rel="noreferrer"
                            className="pixel-btn-outline h-8 px-3 text-xs"
                        >
                            <span>View Full CHANGELOG.md</span>
                            <ExternalLink
                                aria-hidden="true"
                                className="size-3.5"
                            />
                        </a>
                    </div>

                    <ol className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {DEVELOPMENT_UPDATES.map((update) => (
                            <li key={update.version} className="h-full">
                                <article className="pixel-panel flex h-full flex-col gap-3 p-5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="rounded bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground tabular-nums">
                                            {update.version}
                                        </span>
                                        <span className="text-xs text-muted-foreground tabular-nums">
                                            {update.date}
                                        </span>
                                    </div>
                                    <h3 className="text-sm leading-snug font-semibold text-foreground">
                                        {update.title}
                                    </h3>
                                    <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                                        {update.highlights.map((line) => (
                                            <li
                                                key={line}
                                                className="flex items-start gap-2"
                                            >
                                                <span
                                                    aria-hidden="true"
                                                    className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/70"
                                                />
                                                <span>{line}</span>
                                            </li>
                                        ))}
                                    </ul>
                                    <div className="mt-auto border-t pt-3">
                                        <a
                                            href={repoBlob(update.docPath)}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                                        >
                                            <span>{update.docLabel}</span>
                                            <ExternalLink
                                                aria-hidden="true"
                                                className="size-3"
                                            />
                                        </a>
                                    </div>
                                </article>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>

            {/* Quick Start, Contributing & License Transparency */}
            <section
                id="contributing"
                aria-labelledby="contributing-heading"
                className="mx-auto max-w-7xl px-5 py-12 md:px-10 md:py-16"
            >
                <div className="mb-8 max-w-2xl">
                    <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                        Open-Source Collaboration
                    </p>
                    <h2
                        id="contributing-heading"
                        className="mt-1.5 text-2xl font-semibold tracking-tight md:text-3xl"
                    >
                        Run locally and contribute to BIZMIND
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        BIZMIND ships with Deterministic Mock Mode enabled by
                        default so developers and business reviewers can test
                        CSV imports, analytics, forecasting, and the five-agent
                        Headquarters workflow offline without an external AI API
                        key.
                    </p>
                </div>

                <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
                    {/* Local Quick Start Panel */}
                    <div className="pixel-panel flex flex-col justify-between gap-4 p-5 md:p-6">
                        <div className="space-y-3">
                            <div className="flex items-center gap-2.5">
                                <span className="pixel-icon-tile">
                                    <Terminal
                                        aria-hidden="true"
                                        className="size-4"
                                    />
                                </span>
                                <div>
                                    <h3 className="text-base font-semibold">
                                        Local Quick Start
                                    </h3>
                                    <p className="text-xs text-muted-foreground">
                                        PHP 8.3+ · Composer 2 · Node 24 ·
                                        MariaDB 10.11+
                                    </p>
                                </div>
                            </div>

                            <pre className="overflow-x-auto rounded-md border bg-[var(--office-frame)] p-4 text-xs leading-relaxed text-[var(--office-ink)]">
                                <code>{`git clone ${REPO_URL}.git
cd BIZMIND
composer install && npm ci
cp .env.example .env && php artisan key:generate
php artisan migrate --seed && npm run build

# Start web server & workflow worker (separate terminals)
php artisan serve --host=127.0.0.1 --port=8000
php artisan queue:work database --queue=workflows --sleep=1 --tries=1 --timeout=45`}</code>
                            </pre>

                            <p className="text-xs leading-relaxed text-muted-foreground">
                                Full Windows/XAMPP and Linux setup steps,
                                isolated MariaDB testing, and AI provider
                                settings are documented in{' '}
                                <a
                                    href={repoBlob('README.md')}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-medium text-primary underline underline-offset-4"
                                >
                                    README.md
                                </a>{' '}
                                and{' '}
                                <a
                                    href={repoBlob('docs/DEPLOYMENT.md')}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="font-medium text-primary underline underline-offset-4"
                                >
                                    docs/DEPLOYMENT.md
                                </a>
                                .
                            </p>
                        </div>

                        <div className="pixel-callout pixel-callout-info text-xs leading-relaxed text-muted-foreground">
                            <strong className="font-semibold text-foreground">
                                Contributions welcome:
                            </strong>{' '}
                            Bug reports, deterministic analytics tests, CSV
                            format edge cases, accessibility improvements, and
                            documentation updates are all appreciated. Please
                            keep automated tests deterministic using Mock mode
                            and synthetic fixtures.
                        </div>
                    </div>

                    {/* Community & Governance Links */}
                    <div className="grid gap-3.5 sm:grid-cols-2">
                        {COMMUNITY_LINKS.map((item) => {
                            const Icon = item.icon;
                            return (
                                <a
                                    key={item.title}
                                    href={item.href}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="pixel-panel group flex flex-col gap-2.5 p-4 transition-colors hover:border-primary/50"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="pixel-icon-tile">
                                            <Icon
                                                aria-hidden="true"
                                                className="size-4"
                                            />
                                        </span>
                                        <ExternalLink
                                            aria-hidden="true"
                                            className="size-3.5 text-muted-foreground transition-colors group-hover:text-primary"
                                        />
                                    </div>
                                    <h3 className="text-sm font-semibold text-foreground">
                                        {item.title}
                                    </h3>
                                    <p className="text-xs leading-relaxed text-muted-foreground">
                                        {item.description}
                                    </p>
                                    <span className="mt-auto pt-1 text-[11px] font-medium text-primary">
                                        {item.label}
                                    </span>
                                </a>
                            );
                        })}
                    </div>
                </div>

                {/* License & Transparency Box */}
                <div
                    id="license"
                    className="pixel-panel mt-8 space-y-4 p-5 md:p-6"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                        <div>
                            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                                License &amp; Transparency
                            </p>
                            <h3 className="mt-1 text-lg font-semibold">
                                Apache License 2.0 for BIZMIND&apos;s original
                                code &amp; assets
                            </h3>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs">
                            <a
                                href={repoBlob('LICENSE')}
                                target="_blank"
                                rel="noreferrer"
                                className="pixel-btn-outline h-8 px-3"
                            >
                                <span>LICENSE</span>
                                <ExternalLink
                                    aria-hidden="true"
                                    className="size-3"
                                />
                            </a>
                            <a
                                href={repoBlob('NOTICE')}
                                target="_blank"
                                rel="noreferrer"
                                className="pixel-btn-outline h-8 px-3"
                            >
                                <span>NOTICE</span>
                                <ExternalLink
                                    aria-hidden="true"
                                    className="size-3"
                                />
                            </a>
                            <a
                                href={repoBlob('THIRD_PARTY_LICENSES.md')}
                                target="_blank"
                                rel="noreferrer"
                                className="pixel-btn-outline h-8 px-3"
                            >
                                <span>THIRD_PARTY_LICENSES.md</span>
                                <ExternalLink
                                    aria-hidden="true"
                                    className="size-3"
                                />
                            </a>
                        </div>
                    </div>

                    <div className="grid gap-4 text-xs leading-relaxed text-muted-foreground md:grid-cols-2">
                        <p>
                            BIZMIND&apos;s original first-party source code,
                            documentation, brand marks, code-rendered pixel-art
                            workforce, and original synthesized audio are
                            licensed under the{' '}
                            <strong className="font-medium text-foreground">
                                Apache License, Version 2.0
                            </strong>
                            . Apache 2.0 applies solely to BIZMIND&apos;s
                            original code and assets and{' '}
                            <strong className="font-medium text-foreground">
                                does not override third-party licenses
                            </strong>
                            . Third-party PHP/JS dependencies, bundled SIL
                            OFL-1.1 fonts (Instrument Sans, JetBrains Mono), and
                            the optional Remotion-based showcase subproject (
                            <code className="rounded bg-secondary px-1 py-0.5 text-foreground">
                                media/bizmind-showcase/
                            </code>
                            , governed by the Remotion License) remain subject
                            to their respective license terms.
                        </p>
                        <p>
                            <strong className="font-medium text-foreground">
                                Decision-Support Disclaimer:
                            </strong>{' '}
                            BIZMIND provides deterministic sales calculations,
                            statistical forecasts, and AI-assisted strategic
                            recommendations strictly for decision-support
                            purposes. Forecasts, conditional operating
                            scenarios, and AI recommendations are not financial
                            advice, accounting audits, or guaranteed business
                            outcomes. Always verify underlying records,
                            operating expenses, and legal obligations before
                            making business commitments.
                        </p>
                    </div>
                </div>
            </section>
        </>
    );
}

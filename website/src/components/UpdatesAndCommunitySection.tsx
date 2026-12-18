import {
    BookOpen,
    Bug,
    Check,
    ChevronDown,
    ChevronUp,
    Copy,
    ExternalLink,
    GitPullRequest,
    Scale,
    ShieldAlert,
    Tag,
    Terminal,
} from 'lucide-react';
import { useState } from 'react';
import { DEVELOPMENT_UPDATES } from '@/data/updates';
import { REPO_URL, repoBlob } from '@/lib/assets';

const COMMUNITY_LINKS = [
    {
        icon: BookOpen,
        title: 'Contributing',
        description: 'Setup, coding rules & PR checklist.',
        href: repoBlob('CONTRIBUTING.md'),
        label: 'CONTRIBUTING.md',
    },
    {
        icon: Bug,
        title: 'Report a Bug',
        description: 'File reproducible issues with synthetic data.',
        href: `${REPO_URL}/issues`,
        label: 'GitHub Issues',
    },
    {
        icon: GitPullRequest,
        title: 'Pull Requests',
        description: 'Submit focused changes with Mock tests.',
        href: `${REPO_URL}/pulls`,
        label: 'GitHub PRs',
    },
    {
        icon: ShieldAlert,
        title: 'Security',
        description: 'Report vulnerabilities privately.',
        href: repoBlob('SECURITY.md'),
        label: 'SECURITY.md',
    },
    {
        icon: Scale,
        title: 'Code of Conduct',
        description: 'Contributor Covenant v2.1 standards.',
        href: repoBlob('CODE_OF_CONDUCT.md'),
        label: 'CODE_OF_CONDUCT.md',
    },
    {
        icon: Tag,
        title: 'Releases',
        description: 'Verified version history & notes.',
        href: `${REPO_URL}/releases`,
        label: 'GitHub Releases',
    },
] as const;

const QUICK_CLONE_COMMANDS = `git clone ${REPO_URL}.git
cd BIZMIND
composer install && npm ci`;

const FULL_SETUP_COMMANDS = `${QUICK_CLONE_COMMANDS}
cp .env.example .env && php artisan key:generate
php artisan migrate --seed && npm run build

# Run in separate terminals:
php artisan serve --host=127.0.0.1 --port=8000
php artisan queue:work database --queue=workflows --sleep=1 --tries=1 --timeout=45`;

export function UpdatesAndCommunitySection() {
    const [showAllUpdates, setShowAllUpdates] = useState(false);
    const [showFullSetup, setShowFullSetup] = useState(false);
    const [showLicenseDetails, setShowLicenseDetails] = useState(false);
    const [copied, setCopied] = useState(false);

    const visibleUpdates = showAllUpdates
        ? DEVELOPMENT_UPDATES
        : DEVELOPMENT_UPDATES.slice(0, 3);

    const activeCommands = showFullSetup
        ? FULL_SETUP_COMMANDS
        : QUICK_CLONE_COMMANDS;

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(activeCommands);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1800);
        } catch {
            // Clipboard unavailable in non-secure contexts
        }
    };

    return (
        <>
            {/* Verified Development Updates */}
            <section
                id="updates"
                aria-labelledby="updates-heading"
                className="border-y bg-card/45"
            >
                <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:px-10 md:py-14">
                    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                        <div className="max-w-2xl">
                            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                                Development Updates
                            </p>
                            <h2
                                id="updates-heading"
                                className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl md:text-3xl"
                            >
                                Recent releases from CHANGELOG.md
                            </h2>
                        </div>
                        <a
                            href={repoBlob('CHANGELOG.md')}
                            target="_blank"
                            rel="noreferrer"
                            className="pixel-btn-outline h-9 px-3 text-xs"
                        >
                            <span>Full Changelog</span>
                            <ExternalLink
                                aria-hidden="true"
                                className="size-3.5"
                            />
                        </a>
                    </div>

                    <ol className="grid gap-3.5 md:grid-cols-3">
                        {visibleUpdates.map((update) => (
                            <li key={update.version} className="min-w-0">
                                <article className="pixel-panel flex h-full flex-col gap-2.5 p-4">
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
                                    <p className="text-xs leading-relaxed text-muted-foreground">
                                        {update.highlights[0]}
                                    </p>
                                    <div className="mt-auto border-t pt-2.5">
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

                    {DEVELOPMENT_UPDATES.length > 3 && (
                        <div className="mt-4 flex justify-center">
                            <button
                                type="button"
                                aria-expanded={showAllUpdates}
                                onClick={() => setShowAllUpdates((v) => !v)}
                                className="pixel-btn-outline h-9 cursor-pointer px-4 text-xs"
                            >
                                <span>
                                    {showAllUpdates
                                        ? 'Show fewer updates'
                                        : `Show earlier releases (${DEVELOPMENT_UPDATES.length - 3} more)`}
                                </span>
                                {showAllUpdates ? (
                                    <ChevronUp
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                ) : (
                                    <ChevronDown
                                        aria-hidden="true"
                                        className="size-3.5"
                                    />
                                )}
                            </button>
                        </div>
                    )}
                </div>
            </section>

            {/* Quick Start, Contributing & License */}
            <section
                id="contributing"
                aria-labelledby="contributing-heading"
                className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:px-10 md:py-14"
            >
                <div className="mb-6 max-w-2xl">
                    <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                        Quick Start &amp; Community
                    </p>
                    <h2
                        id="contributing-heading"
                        className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl md:text-3xl"
                    >
                        Run locally and contribute
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                        Deterministic Mock Mode works offline out of the box —
                        no external AI API key required.
                    </p>
                </div>

                <div className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
                    {/* Safe min-w-0 Quick Start Card */}
                    <div className="pixel-panel flex min-w-0 flex-col justify-between gap-3.5 p-4 sm:p-5">
                        <div className="min-w-0 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2.5">
                                    <span className="pixel-icon-tile">
                                        <Terminal
                                            aria-hidden="true"
                                            className="size-4"
                                        />
                                    </span>
                                    <div className="min-w-0">
                                        <h3 className="text-sm font-semibold sm:text-base">
                                            Local Quick Start
                                        </h3>
                                        <p className="text-xs text-muted-foreground">
                                            PHP 8.3+ · Composer 2 · Node 24 ·
                                            MariaDB 10.11+
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleCopy}
                                    className="pixel-btn-outline h-8 shrink-0 cursor-pointer px-2.5 text-xs"
                                    aria-label="Copy Quick Start commands"
                                >
                                    {copied ? (
                                        <>
                                            <Check
                                                aria-hidden="true"
                                                className="size-3.5 text-primary"
                                            />
                                            <span>Copied</span>
                                        </>
                                    ) : (
                                        <>
                                            <Copy
                                                aria-hidden="true"
                                                className="size-3.5"
                                            />
                                            <span>Copy</span>
                                        </>
                                    )}
                                </button>
                            </div>

                            <div className="w-full max-w-full overflow-x-auto rounded-md border bg-[var(--office-frame)]">
                                <pre className="p-3.5 text-xs leading-relaxed break-all whitespace-pre-wrap text-[var(--office-ink)] sm:break-normal sm:whitespace-pre">
                                    <code>{activeCommands}</code>
                                </pre>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <button
                                    type="button"
                                    aria-expanded={showFullSetup}
                                    onClick={() => setShowFullSetup((v) => !v)}
                                    className="inline-flex cursor-pointer items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
                                >
                                    <span>
                                        {showFullSetup
                                            ? 'Hide full server & worker steps'
                                            : 'Show full setup & worker commands'}
                                    </span>
                                    {showFullSetup ? (
                                        <ChevronUp
                                            aria-hidden="true"
                                            className="size-3.5"
                                        />
                                    ) : (
                                        <ChevronDown
                                            aria-hidden="true"
                                            className="size-3.5"
                                        />
                                    )}
                                </button>
                                <a
                                    href={repoBlob('README.md')}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                                >
                                    <span>Full install guide</span>
                                    <ExternalLink
                                        aria-hidden="true"
                                        className="size-3"
                                    />
                                </a>
                            </div>
                        </div>

                        <p className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">
                            Use synthetic datasets and Mock Mode in pull
                            requests — never attach private CSVs or live keys.
                        </p>
                    </div>

                    {/* Compact Community Action Grid */}
                    <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-2">
                        {COMMUNITY_LINKS.map((item) => {
                            const Icon = item.icon;
                            return (
                                <a
                                    key={item.title}
                                    href={item.href}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="pixel-panel group flex min-w-0 flex-col gap-2 p-3.5 transition-colors hover:border-primary/50"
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
                                            className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                                        />
                                    </div>
                                    <h3 className="text-sm font-semibold text-foreground">
                                        {item.title}
                                    </h3>
                                    <p className="text-xs leading-relaxed text-muted-foreground">
                                        {item.description}
                                    </p>
                                </a>
                            );
                        })}
                    </div>
                </div>

                {/* Compact License & Transparency Box */}
                <div
                    id="license"
                    className="pixel-panel mt-6 space-y-3 p-4 sm:p-5"
                >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                            <p className="text-xs font-semibold tracking-wider text-primary uppercase">
                                License &amp; Transparency
                            </p>
                            <h3 className="mt-0.5 text-base font-semibold">
                                Apache License 2.0 for BIZMIND&apos;s original
                                code &amp; assets
                            </h3>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs">
                            <a
                                href={repoBlob('LICENSE')}
                                target="_blank"
                                rel="noreferrer"
                                className="pixel-btn-outline h-8 px-2.5"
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
                                className="pixel-btn-outline h-8 px-2.5"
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
                                className="pixel-btn-outline h-8 px-2.5"
                            >
                                <span>Third-Party Licenses</span>
                                <ExternalLink
                                    aria-hidden="true"
                                    className="size-3"
                                />
                            </a>
                        </div>
                    </div>

                    <p className="text-xs leading-relaxed text-muted-foreground">
                        Apache 2.0 covers BIZMIND&apos;s original code and
                        assets only and does not override third-party licenses.
                        BIZMIND provides analytical decision-support tools — not
                        financial, accounting, or legal advice.
                    </p>

                    <button
                        type="button"
                        aria-expanded={showLicenseDetails}
                        onClick={() => setShowLicenseDetails((v) => !v)}
                        className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-primary underline-offset-4 hover:underline"
                    >
                        <span>
                            {showLicenseDetails
                                ? 'Hide third-party & disclaimer details'
                                : 'View third-party & disclaimer details'}
                        </span>
                        {showLicenseDetails ? (
                            <ChevronUp
                                aria-hidden="true"
                                className="size-3.5"
                            />
                        ) : (
                            <ChevronDown
                                aria-hidden="true"
                                className="size-3.5"
                            />
                        )}
                    </button>

                    {showLicenseDetails && (
                        <div className="grid gap-3 border-t pt-3 text-xs leading-relaxed text-muted-foreground md:grid-cols-2">
                            <p>
                                Third-party PHP/JS dependencies, bundled SIL
                                OFL-1.1 fonts (Instrument Sans, JetBrains Mono),
                                and the optional Remotion-based showcase
                                subproject (
                                <code className="rounded bg-secondary px-1 py-0.5 text-foreground">
                                    media/bizmind-showcase/
                                </code>
                                , governed by the Remotion License) remain
                                subject to their respective licenses.
                            </p>
                            <p>
                                Forecasts, conditional operating scenarios, and
                                AI-assisted recommendations are not guaranteed
                                business outcomes. Always verify source records,
                                operating expenses, and obligations before
                                acting.
                            </p>
                        </div>
                    )}
                </div>
            </section>
        </>
    );
}

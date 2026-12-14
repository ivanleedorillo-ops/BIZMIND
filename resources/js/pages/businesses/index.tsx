import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowUpRight, Building2, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import BusinessPagination from '@/components/businesses/business-pagination';
import type { Paginated } from '@/components/businesses/business-pagination';
import InputError from '@/components/input-error';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type BusinessSummary = {
    id: number;
    name: string;
    type: string;
    currency_code: string;
    role: string;
    select_url: string | null;
    office_url: string | null;
    restore_url: string | null;
    deletion_url: string | null;
};

type Props = {
    businesses: Paginated<BusinessSummary>;
    activeBusinessId: number | null;
    createUrl: string;
    archived: boolean;
    archiveListUrl: string;
    activeListUrl: string;
};

export default function Businesses({
    businesses,
    activeBusinessId,
    createUrl,
    archived,
    archiveListUrl,
    activeListUrl,
}: Props) {
    const [query, setQuery] = useState('');
    const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase();
        if (!needle) return businesses.data;
        return businesses.data.filter(
            (business) =>
                business.name.toLowerCase().includes(needle) ||
                business.type.toLowerCase().includes(needle) ||
                business.currency_code.toLowerCase().includes(needle),
        );
    }, [businesses.data, query]);

    return (
        <div className="mx-auto flex w-full max-w-[1520px] flex-col gap-6 px-4 py-6 md:px-6 md:py-8">
            <Head title="Businesses" />
            <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
                <div>
                    <h1 className="pixel-heading">
                        {archived ? 'Archived businesses' : 'Your businesses'}
                    </h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        {archived
                            ? 'Restore an archived workspace or review it for permanent deletion.'
                            : 'Choose a business to open AI Headquarters or manage its records.'}
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    {!archived && (
                        <Button asChild>
                            <Link href={createUrl}>
                                <Plus aria-hidden="true" /> New business
                            </Link>
                        </Button>
                    )}
                </div>
            </header>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <nav
                    aria-label="Business views"
                    className="flex flex-wrap gap-2"
                >
                    <Button asChild variant="ghost">
                        <Link
                            className="pixel-tab"
                            href={activeListUrl}
                            aria-current={!archived ? 'page' : undefined}
                        >
                            Active businesses
                        </Link>
                    </Button>
                    <Button asChild variant="ghost">
                        <Link
                            className="pixel-tab"
                            href={archiveListUrl}
                            aria-current={archived ? 'page' : undefined}
                        >
                            Archived businesses
                        </Link>
                    </Button>
                </nav>
                {businesses.data.length > 3 && (
                    <div className="relative w-full sm:w-64">
                        <Search
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                        />
                        <Input
                            type="search"
                            aria-label="Filter businesses"
                            placeholder="Filter businesses..."
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            className="pl-8"
                        />
                    </div>
                )}
            </div>

            {businesses.data.length === 0 ? (
                <div className="pixel-panel border-dashed p-7 md:p-10">
                    <Building2
                        aria-hidden="true"
                        className="mb-4 size-7 text-muted-foreground"
                    />
                    <h2 className="text-lg font-medium">
                        {archived
                            ? 'No archived businesses'
                            : 'No active businesses'}
                    </h2>
                    {!archived && (
                        <>
                            <p className="mt-1 max-w-md text-sm text-muted-foreground">
                                Set your business type, currency and timezone to
                                open a workspace.
                            </p>
                            <Button asChild className="mt-5">
                                <Link href={createUrl}>
                                    <Plus aria-hidden="true" /> Create your
                                    first business
                                </Link>
                            </Button>
                        </>
                    )}
                </div>
            ) : filtered.length === 0 ? (
                <div className="pixel-panel border-dashed p-6 text-sm text-muted-foreground">
                    No businesses match “{query}”.
                </div>
            ) : (
                <ul className="grid gap-4 sm:grid-cols-2">
                    {filtered.map((business) => {
                        const isActive = activeBusinessId === business.id;
                        return (
                            <li
                                key={business.id}
                                className={cn(
                                    'pixel-panel flex flex-col gap-4 p-5 transition-colors',
                                    isActive &&
                                        'border-primary/60 ring-1 ring-primary/25',
                                )}
                            >
                                <div className="flex flex-wrap items-start gap-3">
                                    <span className="pixel-icon-tile">
                                        <Building2
                                            aria-hidden="true"
                                            className="size-5"
                                        />
                                    </span>
                                    <div className="min-w-0 flex-1 basis-32">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="text-lg font-medium break-words">
                                                {business.name}
                                            </h2>
                                            {isActive && (
                                                <StatusBadge
                                                    label="Active"
                                                    tone="success"
                                                    dot
                                                />
                                            )}
                                        </div>
                                        <p className="mt-1 text-sm text-muted-foreground">
                                            {business.type} ·{' '}
                                            <span className="font-mono text-xs">
                                                {business.currency_code}
                                            </span>
                                        </p>
                                    </div>
                                    <StatusBadge
                                        label={business.role}
                                        status={business.role}
                                    />
                                </div>
                                {business.restore_url &&
                                business.deletion_url ? (
                                    <ArchivedActions
                                        restoreUrl={business.restore_url}
                                        deletionUrl={business.deletion_url}
                                    />
                                ) : (
                                    business.select_url && (
                                        <div className="mt-auto flex flex-wrap items-center gap-2 border-t pt-4">
                                            {business.office_url && (
                                                <Button asChild size="sm">
                                                    <Link
                                                        href={
                                                            business.office_url
                                                        }
                                                        method="post"
                                                        as="button"
                                                        aria-label={
                                                            'Open Headquarters for ' +
                                                            business.name
                                                        }
                                                    >
                                                        AI Headquarters
                                                        <ArrowUpRight aria-hidden="true" />
                                                    </Link>
                                                </Button>
                                            )}
                                            <Button
                                                asChild
                                                variant="outline"
                                                size="sm"
                                                className="shrink-0"
                                            >
                                                <Link
                                                    href={business.select_url}
                                                    method="post"
                                                    as="button"
                                                    aria-label={`Open ${business.name}`}
                                                >
                                                    Business details
                                                </Link>
                                            </Button>
                                        </div>
                                    )
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            <BusinessPagination page={businesses} />
        </div>
    );
}

function ArchivedActions({
    restoreUrl,
    deletionUrl,
}: {
    restoreUrl: string;
    deletionUrl: string;
}) {
    const restore = useForm<Record<string, never>>({});

    return (
        <div className="mt-auto space-y-2 border-t pt-4">
            <div className="flex flex-wrap gap-2">
                <Button
                    variant="outline"
                    size="sm"
                    disabled={restore.processing}
                    onClick={() => restore.post(restoreUrl)}
                >
                    Restore business
                </Button>
                <Button asChild variant="destructive" size="sm">
                    <Link href={deletionUrl}>Delete permanently</Link>
                </Button>
            </div>
            <InputError message={restore.errors.business} />
        </div>
    );
}

import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowUpRight, Building2, Plus } from 'lucide-react';
import BusinessPagination from '@/components/businesses/business-pagination';
import type { Paginated } from '@/components/businesses/business-pagination';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';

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
    return (
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8 md:px-8 md:py-10">
            <Head title="Businesses" />
            <header className="flex flex-wrap items-end justify-between gap-4 border-b pb-5">
                <div>
                    <h1 className="pixel-heading">
                        {archived ? 'Archived businesses' : 'Your businesses'}
                    </h1>
                    <p className="mt-2 text-sm text-muted-foreground">
                        {archived
                            ? 'Restore an archived workspace or review it for permanent deletion.'
                            : 'Choose a business to open its workspace.'}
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
            <nav aria-label="Business views" className="flex flex-wrap gap-2">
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

            {businesses.data.length === 0 ? (
                <div className="pixel-panel border-dashed p-7 md:p-10">
                    <Building2
                        aria-hidden="true"
                        className="mb-5 size-7 text-muted-foreground"
                    />
                    <h2 className="text-lg font-medium">
                        {archived
                            ? 'No archived businesses'
                            : 'No active businesses'}
                    </h2>
                    {!archived && (
                        <p className="mt-1 max-w-md text-sm text-muted-foreground">
                            Set your business type, currency and timezone to
                            open a workspace.
                        </p>
                    )}
                </div>
            ) : (
                <ul className="grid gap-4 sm:grid-cols-2">
                    {businesses.data.map((business) => (
                        <li
                            key={business.id}
                            className="pixel-panel flex flex-col gap-4 p-5"
                        >
                            <div className="flex flex-wrap items-start gap-3">
                                <span className="pixel-icon-tile">
                                    <Building2
                                        aria-hidden="true"
                                        className="size-5"
                                    />
                                </span>
                                <div className="min-w-0 flex-1 basis-32">
                                    <h2 className="text-lg font-medium break-words">
                                        {business.name}
                                    </h2>
                                    <p className="mt-1 text-sm text-muted-foreground">
                                        {business.type} ·{' '}
                                        {business.currency_code}
                                    </p>
                                </div>
                                <span className="rounded-sm border bg-muted px-2 py-0.5 text-xs font-medium capitalize">
                                    {business.role}
                                </span>
                            </div>
                            {business.restore_url && business.deletion_url ? (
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
                                                    href={business.office_url}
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
                                        {activeBusinessId === business.id && (
                                            <span className="text-xs text-muted-foreground">
                                                Active workspace
                                            </span>
                                        )}
                                    </div>
                                )
                            )}
                        </li>
                    ))}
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
        <div className="space-y-2">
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

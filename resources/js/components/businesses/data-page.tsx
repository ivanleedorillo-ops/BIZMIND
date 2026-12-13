import { Head, Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';

export default function DataPage({
    title,
    description,
    back,
    actions,
    children,
    embedded = false,
}: {
    title: string;
    description?: string;
    back: { href: string; label: string };
    actions?: ReactNode;
    children: ReactNode;
    embedded?: boolean;
}) {
    const Heading = embedded ? 'h2' : 'h1';

    return (
        <div
            className={
                embedded
                    ? 'data-ledger flex min-w-0 flex-col gap-4'
                    : 'data-ledger mx-auto flex w-full max-w-6xl flex-col gap-6 px-5 py-8 md:px-8 md:py-12'
            }
        >
            {!embedded && <Head title={title} />}
            {(!embedded || back.href.includes('/headquarters?')) && (
                <Link
                    href={back.href}
                    className="flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
                >
                    <ArrowLeft aria-hidden="true" className="size-4" />{' '}
                    {back.label}
                </Link>
            )}
            <header className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
                <div className="min-w-0">
                    <Heading
                        className={
                            embedded
                                ? 'text-[1.5rem] font-semibold tracking-tight break-words'
                                : 'pixel-heading'
                        }
                    >
                        {title}
                    </Heading>
                    {description && (
                        <p className="mt-2 text-sm text-muted-foreground">
                            {description}
                        </p>
                    )}
                </div>
                {actions}
            </header>
            {children}
        </div>
    );
}

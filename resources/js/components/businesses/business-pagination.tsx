import { Link } from '@inertiajs/react';

export type Paginated<T> = {
    data: T[];
    current_page: number;
    last_page: number;
    prev_page_url: string | null;
    next_page_url: string | null;
};

export default function BusinessPagination<T>({
    page,
}: {
    page: Paginated<T>;
}) {
    if (page.last_page <= 1) {
        return null;
    }

    return (
        <nav
            aria-label="Pagination"
            className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground"
        >
            <span>
                Page {page.current_page} of {page.last_page}
            </span>
            <div className="flex gap-4">
                {page.prev_page_url && (
                    <Link href={page.prev_page_url} className="underline">
                        Previous
                    </Link>
                )}
                {page.next_page_url && (
                    <Link href={page.next_page_url} className="underline">
                        Next
                    </Link>
                )}
            </div>
        </nav>
    );
}

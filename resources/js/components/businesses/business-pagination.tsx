import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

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
            className="flex flex-wrap items-center justify-between gap-3 border-t pt-3 text-sm text-muted-foreground"
        >
            <span className="tabular-nums">
                Page{' '}
                <strong className="font-medium text-foreground">
                    {page.current_page}
                </strong>{' '}
                of {page.last_page}
            </span>
            <div className="flex items-center gap-2">
                {page.prev_page_url ? (
                    <Button asChild variant="outline" size="sm">
                        <Link href={page.prev_page_url}>
                            <ChevronLeft aria-hidden="true" /> Previous
                        </Link>
                    </Button>
                ) : (
                    <Button variant="outline" size="sm" disabled>
                        <ChevronLeft aria-hidden="true" /> Previous
                    </Button>
                )}
                {page.next_page_url ? (
                    <Button asChild variant="outline" size="sm">
                        <Link href={page.next_page_url}>
                            Next <ChevronRight aria-hidden="true" />
                        </Link>
                    </Button>
                ) : (
                    <Button variant="outline" size="sm" disabled>
                        Next <ChevronRight aria-hidden="true" />
                    </Button>
                )}
            </div>
        </nav>
    );
}

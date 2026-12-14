import { Head, Link } from '@inertiajs/react';
import { ArrowRight, Building2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { dashboard } from '@/routes';

export default function Dashboard() {
    return (
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-5 py-10 md:px-8">
            <Head title="Overview" />
            <section className="pixel-panel space-y-4 p-6 md:p-8">
                <div className="flex items-start gap-4">
                    <span className="pixel-icon-tile">
                        <Building2 aria-hidden="true" className="size-5" />
                    </span>
                    <div className="space-y-1.5">
                        <h1 className="pixel-heading">Welcome to BIZMIND</h1>
                        <p className="text-sm text-muted-foreground">
                            Select or create a business workspace to import
                            sales, follow your agents in AI Headquarters, and
                            review forecasts and strategic plans.
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap gap-3 pt-2">
                    <Button asChild>
                        <Link href="/businesses">
                            Open your businesses{' '}
                            <ArrowRight aria-hidden="true" />
                        </Link>
                    </Button>
                </div>
            </section>
        </div>
    );
}

Dashboard.layout = {
    breadcrumbs: [
        {
            title: 'Overview',
            href: dashboard(),
        },
    ],
};

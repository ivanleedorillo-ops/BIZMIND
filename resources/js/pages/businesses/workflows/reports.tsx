import { Link, useForm } from '@inertiajs/react';
import { FileText } from 'lucide-react';
import type { FormEvent } from 'react';
import BusinessPagination from '@/components/businesses/business-pagination';
import type { Paginated } from '@/components/businesses/business-pagination';
import DataPage from '@/components/businesses/data-page';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { workflowTime } from '@/lib/workflow-display';
import type { WorkflowBusiness } from '@/lib/workflow-display';

type Report = {
    id: number;
    published_at: string;
    revision: number;
    mode: 'mock' | 'openai';
    model: string;
    url: string;
    workflow_url: string;
};

export default function ReportHistory({
    business,
    reports,
    mode,
    reportsUrl,
}: {
    business: WorkflowBusiness;
    reports: Paginated<Report>;
    mode: 'mock' | 'openai' | null;
    reportsUrl: string;
}) {
    const filter = useForm({ mode: mode ?? '' });

    function apply(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        filter.get(reportsUrl);
    }

    return (
        <DataPage
            title="Strategic reports"
            back={{ href: business.url, label: business.name }}
            actions={
                <Button asChild variant="outline">
                    <Link href={business.workflowsUrl}>Analysis workflows</Link>
                </Button>
            }
        >
            <form onSubmit={apply} className="flex flex-wrap items-end gap-3">
                <div className="space-y-2">
                    <Label htmlFor="report-mode">Provider</Label>
                    <select
                        id="report-mode"
                        value={filter.data.mode}
                        onChange={(event) =>
                            filter.setData('mode', event.target.value)
                        }
                        className="h-9 min-w-36 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2"
                    >
                        <option value="">All providers</option>
                        <option value="mock">Mock</option>
                        <option value="openai">OpenAI</option>
                    </select>
                </div>
                <Button
                    type="submit"
                    variant="outline"
                    disabled={filter.processing}
                >
                    Apply filter
                </Button>
            </form>
            {reports.data.length ? (
                <section
                    aria-label="Published plans"
                    className="pixel-panel overflow-x-auto"
                >
                    <table className="w-full text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
                        <thead className="bg-muted/60">
                            <tr>
                                <th scope="col">Plan</th>
                                <th scope="col">Published</th>
                                <th scope="col">Dataset revision</th>
                                <th scope="col">Analysis activity</th>
                            </tr>
                        </thead>
                        <tbody>
                            {reports.data.map((report) => (
                                <tr key={report.id} className="border-t">
                                    <th scope="row">
                                        <Link
                                            className="inline-flex items-center gap-2 font-medium underline-offset-4 hover:underline"
                                            href={report.url}
                                        >
                                            <FileText
                                                className="size-4 shrink-0 text-muted-foreground"
                                                aria-hidden="true"
                                            />
                                            {report.mode === 'mock'
                                                ? 'Mock strategic plan'
                                                : 'Strategic plan'}{' '}
                                            #{report.id}
                                        </Link>
                                        <span className="mt-1 block text-xs font-normal text-muted-foreground">
                                            {report.model}
                                        </span>
                                    </th>
                                    <td>{workflowTime(report.published_at)}</td>
                                    <td>{report.revision}</td>
                                    <td>
                                        <Link
                                            href={report.workflow_url}
                                            className="underline-offset-4 hover:underline"
                                        >
                                            View workflow
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            ) : (
                <div className="pixel-panel p-5 text-sm text-muted-foreground">
                    {mode
                        ? 'No published plans match this provider.'
                        : 'Published plans will appear here after an analysis completes.'}
                </div>
            )}
            <BusinessPagination page={reports} />
        </DataPage>
    );
}

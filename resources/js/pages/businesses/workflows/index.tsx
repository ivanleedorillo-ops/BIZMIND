import { Link, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { workflowTime, workflowTitle } from '@/lib/workflow-display';
import type { WorkflowBusiness, WorkflowSummary } from '@/lib/workflow-display';

export default function WorkflowIndex({
    business,
    runs,
    startUrl,
    modes,
    embedded,
    selectedSource,
    sources = [],
    importUrl,
    currentRun,
}: {
    embedded?: boolean;
    selectedSource?: string | null;
    sources?: string[];
    importUrl?: string | null;
    currentRun?: WorkflowSummary | null;
    business: WorkflowBusiness;
    runs: {
        data: WorkflowSummary[];
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    startUrl: string | null;
    modes: { default: 'mock' | 'openai'; live: boolean };
}) {
    const start = useForm({
        mode: modes.default,
        source: selectedSource ?? '',
        workflow: '',
    });

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (startUrl) start.post(startUrl);
    }

    return (
        <DataPage
            embedded={embedded}
            title={embedded ? 'Run analysis' : 'Analysis workflows'}
            description={
                embedded
                    ? 'Choose a sales source, then watch the run on the office floor. Mock runs use your saved data and incur no provider charges.'
                    : 'Run analysis on saved sales evidence and open past strategic plans. Mock runs incur no provider charges.'
            }
            back={{ href: business.url, label: business.name }}
            actions={
                startUrl && (
                    <form
                        onSubmit={submit}
                        className="flex flex-wrap items-end gap-2"
                    >
                        {embedded && (
                            <div className="grid gap-1.5">
                                <Label htmlFor="analysis-source">
                                    Sales source
                                </Label>
                                <select
                                    id="analysis-source"
                                    value={start.data.source}
                                    onChange={(event) =>
                                        start.setData(
                                            'source',
                                            event.target.value,
                                        )
                                    }
                                    className="h-9 rounded-md border bg-background px-3 text-sm"
                                >
                                    <option value="">All sources</option>
                                    {sources.map((source) => (
                                        <option key={source} value={source}>
                                            {source}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                        {modes.live && (
                            <div className="mb-2 flex items-center gap-2">
                                <Label htmlFor="analysis-mode">Provider</Label>
                                <select
                                    id="analysis-mode"
                                    value={start.data.mode}
                                    onChange={(event) =>
                                        start.setData(
                                            'mode',
                                            event.target.value === 'openai'
                                                ? 'openai'
                                                : 'mock',
                                        )
                                    }
                                    className="rounded-md border bg-background p-2 text-sm"
                                >
                                    <option value="mock">Mock</option>
                                    <option value="openai">
                                        OpenAI · synthetic data
                                    </option>
                                </select>
                            </div>
                        )}
                        <Button
                            type="submit"
                            disabled={
                                start.processing ||
                                (embedded && currentRun?.active)
                            }
                        >
                            {start.processing
                                ? 'Starting analysis'
                                : embedded
                                  ? 'Start analysis'
                                  : start.data.mode === 'openai'
                                    ? 'Start OpenAI analysis'
                                    : 'Start mock analysis'}
                        </Button>
                        <InputError
                            className="w-full"
                            message={
                                start.errors.workflow ?? start.errors.source
                            }
                        />
                    </form>
                )
            }
        >
            {embedded && !sources.length && importUrl && (
                <p className="text-sm text-muted-foreground">
                    <Link href={importUrl} className="underline">
                        Commit a sales CSV
                    </Link>{' '}
                    to start analysis.
                </p>
            )}
            {embedded && currentRun?.active && (
                <p className="text-sm text-muted-foreground">
                    An analysis is in progress. Follow its latest status above.
                </p>
            )}
            {runs.data.length ? (
                <section
                    aria-label="Analysis history"
                    className="pixel-panel overflow-x-auto"
                >
                    <table className="w-full text-left text-sm [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3">
                        <thead className="bg-muted/60">
                            <tr>
                                <th scope="col">Run</th>
                                {embedded && <th scope="col">Sales source</th>}
                                <th scope="col">Started</th>
                                <th scope="col">Dataset revision</th>
                                <th scope="col">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {runs.data.map((run) => (
                                <tr key={run.id} className="border-t">
                                    <th scope="row">
                                        <Link
                                            className="font-medium underline-offset-4 hover:underline"
                                            href={run.url}
                                        >
                                            {workflowTitle(run)}
                                        </Link>
                                    </th>
                                    {embedded && (
                                        <td>{run.source ?? 'All sources'}</td>
                                    )}
                                    <td>{workflowTime(run.started_at)}</td>
                                    <td>{run.revision}</td>
                                    <td className="capitalize">
                                        {run.id === currentRun?.id
                                            ? currentRun.status
                                            : run.status}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </section>
            ) : (
                <p className="pixel-panel p-5 text-sm text-muted-foreground">
                    This business has no analysis runs yet.
                </p>
            )}
            {(runs.prev_page_url || runs.next_page_url) && (
                <nav aria-label="Analysis history pages" className="flex gap-2">
                    {runs.prev_page_url && (
                        <Button variant="outline" asChild>
                            <Link href={runs.prev_page_url}>Previous</Link>
                        </Button>
                    )}
                    {runs.next_page_url && (
                        <Button variant="outline" asChild>
                            <Link href={runs.next_page_url}>Next</Link>
                        </Button>
                    )}
                </nav>
            )}
        </DataPage>
    );
}

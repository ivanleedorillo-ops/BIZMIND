import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, TriangleAlert } from 'lucide-react';
import type { FormEvent } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Props = {
    businessName: string;
    deleteUrl: string;
    backUrl: string;
    workflowsUrl: string | null;
    hasActiveAnalysis: boolean;
};

export default function DeleteBusiness({
    businessName,
    deleteUrl,
    backUrl,
    workflowsUrl,
    hasActiveAnalysis,
}: Props) {
    const form = useForm<{ confirmation: string; analysis?: never }>({
        confirmation: '',
    });
    const confirmed = form.data.confirmation === businessName;

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (confirmed && !hasActiveAnalysis) form.delete(deleteUrl);
    }

    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-5 py-8 md:px-8 md:py-12">
            <Head title="Delete business" />
            <Link
                href={backUrl}
                className="flex w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
            >
                <ArrowLeft aria-hidden="true" className="size-4" /> Back
            </Link>
            <h1 className="pixel-heading">Permanently delete {businessName}</h1>
            <section
                aria-labelledby="deletion-warning"
                className="space-y-3 rounded-xl border border-destructive/40 bg-card p-5 md:p-7"
            >
                <h2
                    id="deletion-warning"
                    className="flex items-center gap-2 text-lg font-semibold text-destructive"
                >
                    <TriangleAlert
                        aria-hidden="true"
                        className="size-5 shrink-0"
                    />{' '}
                    Permanent deletion cannot be undone
                </h2>
                <ul className="list-disc space-y-1 pl-5 text-sm">
                    <li>
                        Sales records, product catalog, import history, and
                        private CSV uploads
                    </li>
                    <li>Sales analytics, forecasts, and findings</li>
                    <li>
                        AI workflow history, task results, usage details, and
                        strategic reports
                    </li>
                    <li>
                        Workspace memberships, invitations, and audit history
                    </li>
                </ul>
            </section>
            {hasActiveAnalysis && (
                <p role="alert" className="text-sm text-destructive">
                    Wait for the active analysis to finish, or cancel it and
                    wait for its running tasks to settle.
                </p>
            )}
            {workflowsUrl && (hasActiveAnalysis || form.errors.analysis) && (
                <Link href={workflowsUrl} className="w-fit text-sm underline">
                    Open Analysis workflows
                </Link>
            )}
            <form
                onSubmit={submit}
                className="pixel-panel space-y-4 p-5 md:p-7"
            >
                <div className="space-y-2">
                    <Label htmlFor="confirm-business-name">
                        Type the full business name to confirm
                    </Label>
                    <Input
                        id="confirm-business-name"
                        autoComplete="off"
                        required
                        maxLength={120}
                        disabled={hasActiveAnalysis || form.processing}
                        value={form.data.confirmation}
                        onChange={(event) =>
                            form.setData('confirmation', event.target.value)
                        }
                        aria-invalid={!!form.errors.confirmation}
                        aria-describedby="deletion-errors"
                    />
                </div>
                <div id="deletion-errors" aria-live="polite">
                    <InputError
                        message={
                            form.errors.confirmation ?? form.errors.analysis
                        }
                    />
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline">
                        <Link href={backUrl}>Cancel</Link>
                    </Button>
                    <Button
                        variant="destructive"
                        type="submit"
                        disabled={
                            !confirmed || hasActiveAnalysis || form.processing
                        }
                    >
                        Delete business permanently
                    </Button>
                </div>
            </form>
        </div>
    );
}

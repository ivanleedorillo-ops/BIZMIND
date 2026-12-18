import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type Profile = {
    name: string;
    business_type_id: number;
    currency_code: string;
    timezone: string;
    operating_model?: string | null;
};

type Props = {
    business: Profile | null;
    businessTypes: { id: number; name: string }[];
    currencies: string[];
    timezones: string[];
    operatingModels: Record<string, string>;
    submitUrl: string;
    backUrl: string;
    archiveUrl?: string;
    deletionUrl?: string;
};

const commonTimezones = [
    'UTC',
    'Asia/Singapore',
    'Asia/Manila',
    'America/New_York',
    'America/Los_Angeles',
    'Europe/London',
];

export default function BusinessProfile({
    business,
    businessTypes,
    currencies,
    timezones,
    operatingModels,
    submitUrl,
    backUrl,
    archiveUrl,
    deletionUrl,
}: Props) {
    const form = useForm({
        name: business?.name ?? '',
        business_type_id: business ? String(business.business_type_id) : '',
        currency_code: business?.currency_code ?? '',
        timezone: business?.timezone ?? '',
        operating_model: business?.operating_model ?? '',
    });
    const [tzFilter, setTzFilter] = useState('');
    const title = business ? 'Edit business profile' : 'Create a business';

    const visibleTimezones = useMemo(() => {
        const needle = tzFilter.trim().toLowerCase();
        if (!needle) return timezones;
        const matches = timezones.filter(
            (tz) =>
                tz.toLowerCase().includes(needle) ||
                tz.replaceAll('_', ' ').toLowerCase().includes(needle),
        );
        if (form.data.timezone && !matches.includes(form.data.timezone)) {
            return [form.data.timezone, ...matches];
        }
        return matches;
    }, [form.data.timezone, timezones, tzFilter]);

    const presets = useMemo(
        () => commonTimezones.filter((tz) => timezones.includes(tz)),
        [timezones],
    );

    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.submit(business ? 'patch' : 'post', submitUrl);
    }

    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-5 py-8 md:px-8 md:py-12">
            <Head title={title} />
            <Link
                href={backUrl}
                className="flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
            >
                <ArrowLeft aria-hidden="true" className="size-4" /> Back
            </Link>
            <h1 className="pixel-heading">{title}</h1>
            <form
                onSubmit={submit}
                className="pixel-panel grid gap-5 p-5 sm:grid-cols-2 md:p-7"
            >
                <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="business-name">Business name</Label>
                    <Input
                        id="business-name"
                        autoComplete="organization"
                        required
                        maxLength={120}
                        value={form.data.name}
                        aria-invalid={!!form.errors.name}
                        aria-describedby="business-name-error"
                        onChange={(event) =>
                            form.setData('name', event.target.value)
                        }
                    />
                    <div id="business-name-error">
                        <InputError message={form.errors.name} />
                    </div>
                </div>
                <div className="space-y-2 sm:col-span-2">
                    <Label htmlFor="operating-model">How you sell</Label>
                    <select
                        id="operating-model"
                        className="pixel-select"
                        value={form.data.operating_model}
                        onChange={(event) =>
                            form.setData('operating_model', event.target.value)
                        }
                    >
                        <option value="">Use channels in my sales data</option>
                        {Object.entries(operatingModels).map(([key, label]) => (
                            <option key={key} value={key}>
                                {label}
                            </option>
                        ))}
                    </select>
                    <InputError message={form.errors.operating_model} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="business-type">Business type</Label>
                    <select
                        id="business-type"
                        className="pixel-select"
                        required
                        value={form.data.business_type_id}
                        aria-invalid={!!form.errors.business_type_id}
                        aria-describedby="business-type-error"
                        onChange={(event) =>
                            form.setData('business_type_id', event.target.value)
                        }
                    >
                        <option value="">Choose a type</option>
                        {businessTypes.map((type) => (
                            <option key={type.id} value={type.id}>
                                {type.name}
                            </option>
                        ))}
                    </select>
                    <div id="business-type-error">
                        <InputError message={form.errors.business_type_id} />
                    </div>
                </div>
                <div className="space-y-2">
                    <Label htmlFor="currency">Base currency</Label>
                    <select
                        id="currency"
                        className="pixel-select"
                        required
                        value={form.data.currency_code}
                        aria-invalid={!!form.errors.currency_code}
                        aria-describedby="currency-error"
                        onChange={(event) =>
                            form.setData('currency_code', event.target.value)
                        }
                    >
                        <option value="">Choose a currency</option>
                        {currencies.map((currency) => (
                            <option key={currency} value={currency}>
                                {currency}
                            </option>
                        ))}
                    </select>
                    <p className="text-xs text-muted-foreground">
                        Locked after your first committed sales import.
                    </p>
                    <div id="currency-error">
                        <InputError message={form.errors.currency_code} />
                    </div>
                </div>
                <div className="space-y-2.5 sm:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <Label htmlFor="timezone">Timezone</Label>
                        {presets.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                                {presets.map((tz) => (
                                    <button
                                        key={tz}
                                        type="button"
                                        onClick={() =>
                                            form.setData('timezone', tz)
                                        }
                                        className={
                                            'rounded-sm border px-2 py-0.5 text-xs transition-colors ' +
                                            (form.data.timezone === tz
                                                ? 'border-primary bg-accent font-medium text-accent-foreground'
                                                : 'border-border bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground')
                                        }
                                    >
                                        {tz
                                            .split('/')
                                            .at(-1)
                                            ?.replaceAll('_', ' ')}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="relative">
                        <Search
                            aria-hidden="true"
                            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                        />
                        <Input
                            type="search"
                            aria-label="Filter timezone list"
                            placeholder="Filter timezones (e.g. Singapore, Manila, New York)..."
                            value={tzFilter}
                            onChange={(event) =>
                                setTzFilter(event.target.value)
                            }
                            className="pl-8"
                        />
                    </div>
                    <select
                        id="timezone"
                        className="pixel-select"
                        required
                        value={form.data.timezone}
                        aria-invalid={!!form.errors.timezone}
                        aria-describedby="timezone-error"
                        onChange={(event) =>
                            form.setData('timezone', event.target.value)
                        }
                    >
                        <option value="">Choose a timezone</option>
                        {visibleTimezones.map((timezone) => (
                            <option key={timezone} value={timezone}>
                                {timezone.replaceAll('_', ' ')}
                            </option>
                        ))}
                    </select>
                    <div id="timezone-error">
                        <InputError message={form.errors.timezone} />
                    </div>
                </div>
                <div className="flex flex-wrap gap-2 border-t pt-4 sm:col-span-2">
                    <Button disabled={form.processing} type="submit">
                        {business ? 'Save changes' : 'Create business'}
                    </Button>
                    <Button asChild variant="outline">
                        <Link href={backUrl}>Cancel</Link>
                    </Button>
                </div>
            </form>
            {business && archiveUrl && deletionUrl && (
                <LifecycleActions
                    name={business.name}
                    archiveUrl={archiveUrl}
                    deletionUrl={deletionUrl}
                />
            )}
        </div>
    );
}

function LifecycleActions({
    name,
    archiveUrl,
    deletionUrl,
}: {
    name: string;
    archiveUrl: string;
    deletionUrl: string;
}) {
    const archive = useForm<Record<string, never>>({});

    return (
        <section
            className="pixel-panel space-y-3 p-5 md:p-7"
            aria-labelledby="business-lifecycle"
        >
            <h2 id="business-lifecycle" className="text-lg font-semibold">
                Archive or delete
            </h2>
            <p className="text-sm text-muted-foreground">
                Archiving closes the workspace and keeps its data available for
                restoration.
            </p>
            <div className="flex flex-wrap gap-2">
                <Dialog
                    onOpenChange={(open) => {
                        if (open) archive.clearErrors();
                    }}
                >
                    <DialogTrigger asChild>
                        <Button variant="outline">Archive business</Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogTitle>Archive {name}?</DialogTitle>
                        <DialogDescription>
                            The workspace will be unavailable to members until
                            an owner restores it from Archived businesses.
                        </DialogDescription>
                        <InputError
                            message={
                                archive.errors.analysis ??
                                archive.errors.business
                            }
                        />
                        <DialogFooter>
                            <DialogClose asChild>
                                <Button
                                    variant="outline"
                                    disabled={archive.processing}
                                >
                                    Keep active
                                </Button>
                            </DialogClose>
                            <Button
                                onClick={() => archive.post(archiveUrl)}
                                disabled={archive.processing}
                            >
                                Archive business
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
                <Button asChild variant="destructive">
                    <Link href={deletionUrl}>Delete permanently</Link>
                </Button>
            </div>
        </section>
    );
}

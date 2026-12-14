import { Link, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';
import DataPage from '@/components/businesses/data-page';
import InputError from '@/components/input-error';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { workflowError, workflowTime } from '@/lib/workflow-display';

type Limit =
    | 'run'
    | 'business_day'
    | 'business_month'
    | 'platform_day'
    | 'platform_month';
type Settings = {
    enabled: boolean;
    mode_a_default: boolean;
    model: string;
    reasoning_effort: string | null;
    max_output_tokens: number | string;
    timeout_seconds: number | string;
    retry_limit: number | string;
    budget: Record<Limit, number | string>;
};
type Props = {
    settings: Settings;
    models: Record<string, { label: string; reasoning: string[] }>;
    limits: Record<Limit, number>;
    credential: { last_four: string; rotated_at: string } | null;
    canChangeCredential: boolean;
    liveAllowed: boolean;
    restrictedToSynthetic?: boolean;
    canDiagnose: boolean;
    usage: {
        attempts: number;
        estimated_microusd: number;
        reserved_or_unknown: number;
        errors: { error_code: string; attempts: number }[];
    };
    urls: {
        save: string;
        credential: string;
        diagnostic: string;
        security: string;
    };
};

const limitLabels: Record<Limit, string> = {
    run: 'Per run',
    business_day: 'Business daily',
    business_month: 'Business monthly',
    platform_day: 'Platform daily',
    platform_month: 'Platform monthly',
};
const panel = 'space-y-4 pixel-panel p-4 md:p-5';
const selectClass = 'pixel-select';
const usd = (micro: number) => `USD ${(micro / 1000000).toFixed(6)}`;

function NumberField({
    id,
    label,
    min,
    max,
    value,
    onChange,
    error,
    detail,
}: {
    id: string;
    label: string;
    min: number;
    max: number;
    value: number | string;
    onChange: (value: string) => void;
    error?: string;
    detail?: string;
}) {
    return (
        <div className="space-y-1.5">
            <Label htmlFor={id}>{label}</Label>
            <Input
                id={id}
                type="number"
                step={1}
                min={min}
                max={max}
                value={value}
                required
                onChange={(event) => onChange(event.target.value)}
            />
            {detail && (
                <p className="text-xs text-muted-foreground">{detail}</p>
            )}
            <InputError message={error} />
        </div>
    );
}

export default function AiProviders({
    settings,
    models,
    limits,
    credential,
    canChangeCredential,
    liveAllowed,
    restrictedToSynthetic = false,
    canDiagnose,
    usage,
    urls,
}: Props) {
    const form = useForm<Settings>(settings);
    const secret = useForm({ api_key: '' });
    const revoke = useForm({});
    const diagnostic = useForm({ workflow: '' });
    const reasoning = models[form.data.model]?.reasoning ?? [];

    function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.patch(urls.save, { preserveScroll: true });
    }

    function rotate(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        secret.put(urls.credential, {
            preserveScroll: true,
            onFinish: () => secret.reset('api_key'),
        });
    }

    return (
        <DataPage
            title="AI configuration"
            description={
                restrictedToSynthetic
                    ? 'Set the Mode A provider and model for future analyses. Live access is currently restricted to the configured synthetic business ID.'
                    : 'Set the Mode A provider and model for future analyses. When live requests are enabled, authorized businesses can run OpenAI analysis on committed CSV datasets.'
            }
            back={{ href: '/dashboard', label: 'Overview' }}
        >
            <dl className="grid gap-3 sm:grid-cols-4">
                <div className="pixel-panel space-y-1 p-3.5">
                    <dt className="text-xs text-muted-foreground">
                        Mode A default
                    </dt>
                    <dd className="font-semibold">
                        {settings.enabled && settings.mode_a_default
                            ? 'OpenAI'
                            : 'Mock provider'}
                    </dd>
                </div>
                <div className="pixel-panel space-y-1 p-3.5">
                    <dt className="text-xs text-muted-foreground">
                        Selected model
                    </dt>
                    <dd className="font-mono text-sm font-semibold">
                        {models[settings.model]?.label ?? settings.model}
                    </dd>
                </div>
                <div className="pixel-panel space-y-1 p-3.5">
                    <dt className="text-xs text-muted-foreground">
                        Stored key
                    </dt>
                    <dd className="font-mono text-sm font-semibold">
                        {credential
                            ? `•••• ${credential.last_four}`
                            : 'Not configured'}
                    </dd>
                </div>
                <div className="pixel-panel space-y-1 p-3.5">
                    <dt className="text-xs text-muted-foreground">
                        Live requests
                    </dt>
                    <dd className="font-semibold">
                        {liveAllowed ? 'Enabled' : 'Disabled'}
                    </dd>
                </div>
            </dl>
            <div className="grid items-start gap-4 lg:grid-cols-[1.3fr_1fr]">
                <form
                    aria-labelledby="openai-settings"
                    onSubmit={save}
                    className={panel}
                >
                    <h2 id="openai-settings" className="text-lg font-semibold">
                        OpenAI settings
                    </h2>
                    <div className="space-y-2 text-sm">
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={form.data.enabled}
                                onChange={(event) => {
                                    const enabled = event.target.checked;
                                    form.setData({
                                        ...form.data,
                                        enabled,
                                        mode_a_default:
                                            enabled && form.data.mode_a_default,
                                    });
                                }}
                                className="accent-primary"
                            />
                            Enable OpenAI
                        </label>
                        <label className="flex items-center gap-2">
                            <input
                                type="checkbox"
                                checked={form.data.mode_a_default}
                                disabled={!form.data.enabled}
                                onChange={(event) =>
                                    form.setData(
                                        'mode_a_default',
                                        event.target.checked,
                                    )
                                }
                                className="accent-primary"
                            />
                            Use OpenAI as Mode A default
                        </label>
                        <InputError
                            message={
                                form.errors.mode_a_default ??
                                form.errors.enabled
                            }
                        />
                    </div>
                    <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label htmlFor="provider-model">Model</Label>
                            <select
                                id="provider-model"
                                className={selectClass}
                                value={form.data.model}
                                onChange={(event) => {
                                    const model = event.target.value;
                                    form.setData({
                                        ...form.data,
                                        model,
                                        reasoning_effort:
                                            models[model].reasoning[0] ?? null,
                                    });
                                }}
                            >
                                {Object.entries(models).map(([id, model]) => (
                                    <option key={id} value={id}>
                                        {model.label}
                                    </option>
                                ))}
                            </select>
                            <InputError message={form.errors.model} />
                        </div>
                        {reasoning.length > 0 && (
                            <div className="space-y-1.5">
                                <Label htmlFor="provider-reasoning">
                                    Reasoning effort
                                </Label>
                                <select
                                    id="provider-reasoning"
                                    className={selectClass}
                                    value={
                                        form.data.reasoning_effort ??
                                        reasoning[0]
                                    }
                                    onChange={(event) =>
                                        form.setData(
                                            'reasoning_effort',
                                            event.target.value,
                                        )
                                    }
                                >
                                    {reasoning.map((effort) => (
                                        <option key={effort} value={effort}>
                                            {effort}
                                        </option>
                                    ))}
                                </select>
                                <InputError
                                    message={form.errors.reasoning_effort}
                                />
                            </div>
                        )}
                        <NumberField
                            id="provider-tokens"
                            label="Maximum output tokens"
                            min={128}
                            max={1000}
                            value={form.data.max_output_tokens}
                            onChange={(value) =>
                                form.setData('max_output_tokens', value)
                            }
                            error={form.errors.max_output_tokens}
                        />
                        <NumberField
                            id="provider-timeout"
                            label="Timeout per request (seconds)"
                            min={5}
                            max={18}
                            value={form.data.timeout_seconds}
                            onChange={(value) =>
                                form.setData('timeout_seconds', value)
                            }
                            error={form.errors.timeout_seconds}
                        />
                        <NumberField
                            id="provider-retries"
                            label="Retry limit"
                            min={0}
                            max={1}
                            value={form.data.retry_limit}
                            onChange={(value) =>
                                form.setData('retry_limit', value)
                            }
                            error={form.errors.retry_limit}
                        />
                    </div>
                    <fieldset className="grid gap-3 border-t pt-3 sm:grid-cols-2">
                        <legend className="pr-2 font-medium">
                            Spending limits in micro-USD
                        </legend>
                        {(Object.keys(limitLabels) as Limit[]).map((key) => (
                            <NumberField
                                key={key}
                                id={`budget-${key}`}
                                label={limitLabels[key]}
                                min={0}
                                max={1000000000}
                                value={form.data.budget[key]}
                                onChange={(value) =>
                                    form.setData('budget', {
                                        ...form.data.budget,
                                        [key]: value,
                                    })
                                }
                                error={form.errors[`budget.${key}`]}
                                detail={`Effective limit ${usd(limits[key])}`}
                            />
                        ))}
                        <InputError message={form.errors.budget} />
                    </fieldset>
                    <div className="flex items-center gap-3">
                        <Button type="submit" disabled={form.processing}>
                            Save settings
                        </Button>
                        {form.recentlySuccessful && (
                            <p
                                role="status"
                                className="text-sm text-muted-foreground"
                            >
                                Settings saved.
                            </p>
                        )}
                    </div>
                </form>
                <div className="space-y-4">
                    <section
                        aria-labelledby="openai-credential"
                        className={panel}
                    >
                        <h2
                            id="openai-credential"
                            className="text-lg font-semibold"
                        >
                            API credential
                        </h2>
                        {credential ? (
                            <p className="text-sm">
                                Key ending in{' '}
                                <span className="font-mono">
                                    {credential.last_four}
                                </span>{' '}
                                · {workflowTime(credential.rotated_at)}
                            </p>
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                No active key is stored.
                            </p>
                        )}
                        {canChangeCredential ? (
                            <>
                                <form onSubmit={rotate} className="space-y-2">
                                    <Label htmlFor="provider-api-key">
                                        New OpenAI API key
                                    </Label>
                                    <Input
                                        id="provider-api-key"
                                        type="password"
                                        autoComplete="new-password"
                                        spellCheck={false}
                                        required
                                        value={secret.data.api_key}
                                        onChange={(event) =>
                                            secret.setData(
                                                'api_key',
                                                event.target.value,
                                            )
                                        }
                                    />
                                    <InputError
                                        message={secret.errors.api_key}
                                    />
                                    <Button
                                        type="submit"
                                        variant="outline"
                                        disabled={secret.processing}
                                    >
                                        {credential
                                            ? 'Rotate key'
                                            : 'Store key'}
                                    </Button>
                                </form>
                                {credential && (
                                    <Button
                                        type="button"
                                        variant="destructive"
                                        disabled={revoke.processing}
                                        onClick={() => {
                                            if (
                                                window.confirm(
                                                    'Revoke the stored OpenAI credential? Queued tasks pinned to this key will stop.',
                                                )
                                            )
                                                revoke.delete(urls.credential, {
                                                    preserveScroll: true,
                                                });
                                        }}
                                    >
                                        Revoke key
                                    </Button>
                                )}
                            </>
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                Key changes require two-factor authentication
                                and a secure session.{' '}
                                <Link
                                    href={urls.security}
                                    className="underline underline-offset-4"
                                >
                                    Open security settings
                                </Link>
                            </p>
                        )}
                    </section>
                    <section
                        aria-labelledby="provider-diagnostic"
                        className={panel}
                    >
                        <h2
                            id="provider-diagnostic"
                            className="text-lg font-semibold"
                        >
                            Connection diagnostic
                        </h2>
                        {!liveAllowed ? (
                            <p className="text-sm text-muted-foreground">
                                Live requests are disabled for this
                                installation.
                            </p>
                        ) : (
                            <p className="text-sm text-muted-foreground">
                                The diagnostic sends a fixed synthetic request
                                and uses the approved budget.
                            </p>
                        )}
                        {canDiagnose && (
                            <Button
                                type="button"
                                variant="outline"
                                disabled={diagnostic.processing}
                                onClick={() => diagnostic.post(urls.diagnostic)}
                            >
                                Run connection diagnostic
                            </Button>
                        )}
                        <InputError message={diagnostic.errors.workflow} />
                    </section>
                    <section aria-labelledby="provider-usage" className={panel}>
                        <h2
                            id="provider-usage"
                            className="text-lg font-semibold"
                        >
                            OpenAI usage · last 30 days
                        </h2>
                        <dl className="grid gap-2 text-sm">
                            <div className="flex justify-between gap-3">
                                <dt>Attempts</dt>
                                <dd>{usage.attempts}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                                <dt>Estimated spend</dt>
                                <dd>{usd(usage.estimated_microusd)}</dd>
                            </div>
                            <div className="flex justify-between gap-3">
                                <dt>Reserved or unknown</dt>
                                <dd>{usd(usage.reserved_or_unknown)}</dd>
                            </div>
                        </dl>
                        {usage.errors.length > 0 && (
                            <ul
                                aria-label="Provider errors"
                                className="space-y-2 border-t pt-2 text-sm text-muted-foreground"
                            >
                                {usage.errors.map((error) => (
                                    <li key={error.error_code}>
                                        {workflowError(error.error_code)} (
                                        {error.attempts})
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            </div>
        </DataPage>
    );
}

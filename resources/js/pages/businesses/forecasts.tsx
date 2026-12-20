import { Link, useForm } from '@inertiajs/react';
import {
    Bookmark,
    CalendarRange,
    ChartNoAxesCombined,
    Gauge,
    TrendingUp,
} from 'lucide-react';
import { useMemo, useRef } from 'react';
import type { FormEvent } from 'react';
import type { ForecastFreshness } from '@/components/reports/report-types';
import DataPage from '@/components/businesses/data-page';
import ForecastChart from '@/components/businesses/forecast-chart';
import InputError from '@/components/input-error';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { EmptyState } from '@/components/ui/empty-state';
import { TableExport } from '@/components/table-export';
import { exactDecimal, money } from '@/lib/sales-display';

type Week = { from: string; to: string };
type ForecastBasis = 'auto' | 'confirmed' | 'recorded';

type Forecast = {
    basis: Exclude<ForecastBasis, 'auto'>;
    id: number;
    status: 'ready' | 'insufficient_history';
    revision: number;
    latest_revision: number;
    currency: string;
    timezone: string;
    cutoff: string;
    horizon: number;
    source: string | null;
    simulatedData?: boolean;
    review?: ForecastFreshness;
    data: {
        granularity?: 'week' | 'month' | 'undated';
        reason:
            | 'no_sources'
            | 'cutoff_unconfirmed'
            | 'short_history'
            | 'recorded_history_short'
            | 'monthly_history_short'
            | 'unsupported_forecast_grain'
            | 'undated_product_summary'
            | null;
        message?: string;
        eligible_weeks: number;
        required_weeks: number;
        training_weeks: number;
        model: string | null;
        model_label: string | null;
        range_blocks: number;
        evaluation?: {
            method: 'rolling_origin';
            origins: number;
            horizon: number;
        };
        history: (Week & {
            days?: number;
            confirmed_days: number;
            revenue: string | null;
        })[];
        projection: (Week & {
            value: string;
            lower: string | null;
            upper: string | null;
        })[];
        holdout: (Week & { actual: string; predicted: string })[];
        models: {
            model: string;
            label: string;
            mae: string;
            rmse: string;
            mape: string | null;
            wape?: string | null;
            bias_pct?: string | null;
        }[];
    };
};

type Props = {
    embedded?: boolean;
    suggestedCutoffs: Partial<Record<string, string>>;
    business: { name: string; url: string };
    forecast: Forecast;
    availableSources: string[];
    latestCutoff: string;
    forecastsUrl: string;
    savedForecastUrl: string;
    basis: ForecastBasis;
    recordedUrl: string | null;
    analyticsUrl: string;
    importsUrl: string;
    coverage: {
        firstSale: string | null;
        lastSale: string | null;
        confirmedThrough: string | null;
        suggestedSunday: string | null;
    } | null;
};

const panel = 'space-y-4 pixel-panel p-4 md:p-5';
const reasons = {
    no_sources:
        'Import sales with confirmed coverage to start building a forecast history.',
    cutoff_unconfirmed:
        'The week ending on the selected Sunday has unconfirmed coverage. Review the source coverage or choose an earlier Sunday.',
    recorded_history_short:
        'The source needs 16 consecutive complete calendar weeks with recorded sales for this estimate.',
    monthly_history_short:
        'Monthly summary datasets need at least 6 consecutive calendar months with recorded revenue for a monthly forecast.',
    unsupported_forecast_grain:
        'Select a consistent weekly or monthly sales source for a forecast.',
    undated_product_summary:
        'Revenue forecasting is unavailable because this report contains aggregated product sales without historical reporting dates.',
    short_history:
        'A gap or the start of your coverage limits the consecutive history available through this Sunday.',
};

function ForecastFilters({
    forecast,
    availableSources,
    latestCutoff,
    forecastsUrl,
    embedded,
    suggestedCutoffs,
    basis,
}: Pick<
    Props,
    | 'embedded'
    | 'basis'
    | 'suggestedCutoffs'
    | 'forecast'
    | 'availableSources'
    | 'latestCutoff'
    | 'forecastsUrl'
>) {
    const editedDate = useRef(false);
    const form = useForm({
        through: forecast.cutoff,
        source: forecast.source ?? '',
        basis,
    });
    const sources = Array.from(
        new Set([
            ...availableSources,
            ...(forecast.source ? [forecast.source] : []),
        ]),
    );

    function apply(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        form.transform(({ through, ...filters }) => ({
            ...filters,
            ...(editedDate.current || filters.basis === 'confirmed'
                ? { through }
                : {}),
            ...(embedded ? { panel: 'forecast' } : {}),
        }));
        form.get(forecastsUrl, {
            preserveState: 'errors',
            preserveScroll: embedded,
        });
    }

    return (
        <form
            aria-label="Forecast filters"
            onSubmit={apply}
            className="pixel-panel grid gap-4 p-4 md:grid-cols-[1fr_1fr_1fr_auto] md:p-5"
        >
            <div className="space-y-2">
                <Label htmlFor="forecast-through">Through Sunday</Label>
                <Input
                    id="forecast-through"
                    type="date"
                    min="1000-01-01"
                    max={latestCutoff}
                    required
                    value={form.data.through}
                    onChange={(event) => {
                        editedDate.current = true;
                        form.setData('through', event.target.value);
                    }}
                />
                <InputError message={form.errors.through} />
                <p className="text-xs text-muted-foreground">
                    Automatic finds the latest usable week. Change the date to
                    set an earlier limit.
                </p>
            </div>
            <div className="space-y-2">
                <Label htmlFor="forecast-source">Sales source</Label>
                <select
                    id="forecast-source"
                    value={form.data.source}
                    onChange={(event) => {
                        const source = event.target.value;
                        form.setData({
                            ...form.data,
                            source,
                            through: editedDate.current
                                ? form.data.through
                                : (suggestedCutoffs[source] ?? latestCutoff),
                        });
                    }}
                    className="pixel-select"
                >
                    <option value="">All sources</option>
                    {sources.map((source) => (
                        <option key={source} value={source}>
                            {source}
                        </option>
                    ))}
                </select>
                <InputError message={form.errors.source} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="forecast-basis">History to use</Label>
                <select
                    id="forecast-basis"
                    value={form.data.basis}
                    onChange={(event) =>
                        form.setData(
                            'basis',
                            event.target.value as ForecastBasis,
                        )
                    }
                    className="pixel-select"
                >
                    <option value="auto">Automatic</option>
                    <option value="confirmed">Confirmed coverage</option>
                    <option value="recorded">Recorded sales</option>
                </select>
                <InputError message={form.errors.basis} />
            </div>
            <Button
                type="submit"
                className="self-start md:mt-6"
                disabled={form.processing}
            >
                Run forecast
            </Button>
        </form>
    );
}

function Projection({ forecast }: { forecast: Forecast }) {
    const { data, currency } = forecast;
    const recorded = forecast.basis === 'recorded';
    const isMonthly = data.granularity === 'month';
    const unitPlural = isMonthly ? 'months' : 'weeks';
    const unitSingular = isMonthly ? 'Month' : 'Week';
    const hasRange = data.projection.some((week) => week.lower !== null);
    const reviews = new Map(
        (forecast.review?.periods ?? []).map((period) => [period.from, period]),
    );
    const projection = data.projection.map((period) => {
        const review = reviews.get(period.from);
        return {
            ...period,
            actual: review?.actual ?? null,
            periodStatus: review ? periodStatus[review.status] : 'Unavailable',
        };
    });
    const points = useMemo(
        () => [
            ...data.history.slice(-24).map((week) => ({
                week: week.to,
                actual: week.revenue,
                forecast: null,
                lower: null,
                upper: null,
            })),
            ...data.projection.map((week) => ({
                week: week.to,
                actual: null,
                forecast: week.value,
                lower: week.lower,
                upper: week.upper,
            })),
        ],
        [data.history, data.projection],
    );

    const projectedTotal = data.projection.reduce(
        (sum, week) => sum + Number(week.value),
        0,
    );
    const selectedModel = data.models.find(
        (model) => model.model === data.model,
    );
    const mapeValue =
        selectedModel?.mape !== null && selectedModel?.mape !== undefined
            ? Number(selectedModel.mape)
            : null;
    const highForecastUncertainty =
        mapeValue !== null && Number.isFinite(mapeValue) && mapeValue >= 25;

    return (
        <>
            <dl className="grid gap-3 sm:grid-cols-3">
                <div className="pixel-panel space-y-1 p-4">
                    <dt className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                        <span>
                            {isMonthly
                                ? `${data.projection.length}-month projected total`
                                : 'Four-week projected total'}
                        </span>
                        <TrendingUp aria-hidden="true" className="size-4" />
                    </dt>
                    <dd className="text-2xl font-semibold tabular-nums">
                        {money(projectedTotal.toFixed(2), currency)}
                    </dd>
                    <dd className="text-xs text-muted-foreground">
                        Sum of next {data.projection.length} projected{' '}
                        {unitPlural}
                    </dd>
                </div>
                <div className="pixel-panel space-y-1 p-4">
                    <dt className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                        <span>Selected model</span>
                        <Gauge aria-hidden="true" className="size-4" />
                    </dt>
                    <dd className="text-lg font-semibold">
                        {data.model_label ?? 'Unavailable'}
                    </dd>
                    <dd className="text-xs text-muted-foreground">
                        {selectedModel
                            ? `${data.evaluation ? 'Backtest' : 'Holdout'} MAE ${money(selectedModel.mae, currency)}${selectedModel.mape ? ` · MAPE ${selectedModel.mape}%` : ''}`
                            : 'Lowest holdout error'}
                    </dd>
                </div>
                <div className="pixel-panel space-y-1 p-4">
                    <dt className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                        <span>Usable history</span>
                        <CalendarRange aria-hidden="true" className="size-4" />
                    </dt>
                    <dd className="text-2xl font-semibold tabular-nums">
                        {data.eligible_weeks} {unitPlural}
                    </dd>
                    <dd className="text-xs text-muted-foreground">
                        {recorded
                            ? 'Recorded sales basis'
                            : 'Confirmed coverage'}
                    </dd>
                </div>
            </dl>
            {highForecastUncertainty && selectedModel && (
                <aside className="pixel-callout pixel-callout-warning space-y-1 text-xs">
                    <p className="font-semibold">
                        High forecast uncertainty (historical MAPE{' '}
                        {selectedModel.mape}%, MAE{' '}
                        {money(selectedModel.mae, currency)}) — directional
                        reference only
                    </p>
                    <p className="text-muted-foreground">
                        Historical sales totals in BIZMIND are reconciled
                        accounting figures, whereas forward projections are
                        statistical estimates — not commitments. High historical
                        error or structural shifts (such as major account or
                        channel changes) reduce point-forecast reliability; keep
                        operational buffers and compare actuals at each period
                        close.
                    </p>
                </aside>
            )}
            <section aria-labelledby="forecast-projection" className={panel}>
                <div>
                    <h2
                        id="forecast-projection"
                        className="text-lg font-semibold"
                    >
                        {isMonthly
                            ? `${data.projection.length}-month projection`
                            : 'Four-week projection'}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {data.model_label} · {data.eligible_weeks} consecutive{' '}
                        {recorded
                            ? `${unitPlural} with recorded sales`
                            : `confirmed ${unitPlural}`}
                    </p>
                </div>
                <ForecastChart
                    points={points}
                    currency={currency}
                    hasRange={hasRange}
                    recorded={recorded}
                />
                <div
                    aria-label="Chart legend"
                    className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground"
                >
                    <span className="flex items-center gap-1.5">
                        <span
                            aria-hidden="true"
                            className="w-4 border-t-2 border-[var(--chart-1)]"
                        />
                        {recorded ? 'Recorded revenue' : 'Actual revenue'}
                    </span>
                    <span className="flex items-center gap-1.5">
                        <span
                            aria-hidden="true"
                            className="w-4 border-t-2 border-dashed border-[var(--chart-2)]"
                        />
                        Forecast
                    </span>
                    {hasRange && (
                        <span className="flex items-center gap-1.5">
                            <span
                                aria-hidden="true"
                                className="h-2.5 w-4 rounded-sm bg-[#597cdd30]"
                            />
                            Historical error range
                        </span>
                    )}
                </div>
                <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5">
                        <caption className="sr-only">
                            Projected and confirmed net revenue by period
                        </caption>
                        <thead className="bg-muted/60">
                            <tr>
                                <th scope="col">{unitSingular}</th>
                                <th scope="col">Period status</th>
                                <th scope="col" className="text-right">
                                    Forecast
                                </th>
                                <th scope="col" className="text-right">
                                    Confirmed actual
                                </th>
                                {hasRange && (
                                    <th scope="col" className="text-right">
                                        Historical error range
                                    </th>
                                )}
                            </tr>
                        </thead>
                        <tbody>
                            {projection.map((week) => (
                                <tr key={week.from} className="border-t">
                                    <th scope="row" className="font-medium">
                                        {week.from} – {week.to}
                                    </th>
                                    <td>{week.periodStatus}</td>
                                    <td className="text-right whitespace-nowrap tabular-nums">
                                        {money(week.value, currency)}
                                    </td>
                                    <td className="text-right whitespace-nowrap tabular-nums">
                                        {money(week.actual, currency)}
                                    </td>
                                    {hasRange && (
                                        <td className="text-right whitespace-nowrap tabular-nums">
                                            {money(week.lower, currency)} –{' '}
                                            {money(week.upper, currency)}
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <TableExport
                        data={projection}
                        columns={[
                            { key: 'from', header: 'Period from' },
                            { key: 'to', header: 'Period to' },
                            { key: 'periodStatus', header: 'Period status' },
                            {
                                key: 'value',
                                header: 'Forecast',
                                render: (r) => money(r.value, currency),
                            },
                            {
                                key: 'actual',
                                header: 'Confirmed actual',
                                render: (r) =>
                                    r.actual === null
                                        ? ''
                                        : money(r.actual, currency),
                            },
                            {
                                key: 'lower',
                                header: 'Lower bound',
                                render: (r) => money(r.lower ?? '', currency),
                            },
                            {
                                key: 'upper',
                                header: 'Upper bound',
                                render: (r) => money(r.upper ?? '', currency),
                            },
                        ]}
                        filename={`forecast-projection-${forecast.cutoff}`}
                    />
                </div>
                <p className="text-xs text-muted-foreground">
                    {hasRange
                        ? `Ranges use observed errors from ${data.range_blocks} historical tests. Future revenue can fall outside these ranges.`
                        : 'Historical error ranges require at least eight usable historical tests.'}
                </p>
            </section>
        </>
    );
}

const periodStatus = {
    elapsed_actuals_available: 'Ended · actuals confirmed',
    elapsed_actuals_unavailable: 'Ended · actuals unavailable',
    ongoing: 'In progress',
    upcoming: 'Upcoming',
};

function ForecastDates({ review }: { review: ForecastFreshness }) {
    return (
        <section aria-label="Forecast dates" className={panel}>
            <p className="text-sm font-semibold">
                Overall freshness · {review.status}
            </p>
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                    <dt className="text-muted-foreground">
                        Latest confirmed date
                    </dt>
                    <dd className="font-medium">
                        {review.latest_confirmed_date ?? 'Unavailable'}
                    </dd>
                </div>
                <div>
                    <dt className="text-muted-foreground">Model cutoff</dt>
                    <dd className="font-medium">
                        {review.cutoff ?? 'Unavailable'}
                    </dd>
                </div>
                <div>
                    <dt className="text-muted-foreground">
                        Forecast generated
                    </dt>
                    <dd className="font-medium">
                        {review.generated_date ?? 'Unavailable'}
                    </dd>
                </div>
                <div>
                    <dt className="text-muted-foreground">
                        Latest recorded sales
                    </dt>
                    <dd className="font-medium">
                        {review.latest_sales_date ?? 'Unavailable'}
                        {review.dataset_age_days != null &&
                            ` · ${review.dataset_age_days} calendar days old`}
                    </dd>
                </div>
                <div>
                    <dt className="text-muted-foreground">
                        Cutoff relative to sales
                    </dt>
                    <dd className="font-medium capitalize">
                        {review.cutoff_status ?? 'Unavailable'}
                        {review.cutoff_lag_days != null &&
                            ` · ${review.cutoff_lag_days} days behind`}
                    </dd>
                </div>
            </dl>
        </section>
    );
}

function Accuracy({ forecast }: { forecast: Forecast }) {
    const { currency, data } = forecast;
    const isMonthly = data.granularity === 'month';
    const unitPlural = isMonthly ? 'months' : 'weeks';
    return (
        <section aria-labelledby="forecast-accuracy" className={panel}>
            <div>
                <h2 id="forecast-accuracy" className="text-lg font-semibold">
                    Forecast accuracy
                </h2>
                {forecast.review?.as_of && (
                    <div className="space-y-1 text-sm text-muted-foreground">
                        <p>
                            As of {forecast.review.as_of},{' '}
                            {forecast.review.elapsed_periods} periods have
                            ended, {forecast.review.ongoing_periods} are
                            ongoing, and {forecast.review.upcoming_periods} are
                            fully upcoming.
                        </p>
                        <p>
                            Projected revenue for fully upcoming periods:{' '}
                            {money(
                                forecast.review.upcoming_total,
                                forecast.currency,
                            )}
                            . Next review{' '}
                            {forecast.review.next_review_on ??
                                'when confirmed actuals are available'}
                            .
                        </p>
                    </div>
                )}
                {data.evaluation ? (
                    <p className="mt-1 text-sm text-muted-foreground">
                        Compared all candidates at {data.evaluation.origins}{' '}
                        historical cutoffs over the same{' '}
                        {data.evaluation.horizon}-{isMonthly ? 'month' : 'week'}{' '}
                        horizon. Each test trained on {unitPlural} before its
                        cutoff. The model with the lowest mean absolute error
                        was refit on all eligible
                        {unitPlural}.
                    </p>
                ) : (
                    <p className="mt-1 text-sm text-muted-foreground">
                        Each model was fit on {data.training_weeks} earlier{' '}
                        {unitPlural} and evaluated on the last{' '}
                        {data.holdout.length} {unitPlural} of{' '}
                        {forecast.basis === 'recorded'
                            ? 'recorded sales'
                            : 'confirmed sales'}{' '}
                        together. The model with the lowest mean absolute error
                        was then refit on all {data.eligible_weeks} {unitPlural}
                        .
                    </p>
                )}
            </div>
            <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5">
                    <caption className="sr-only">
                        {data.evaluation
                            ? 'Rolling-origin model comparison'
                            : 'Model comparison on the holdout'}
                    </caption>
                    <thead className="bg-muted/60">
                        <tr>
                            <th scope="col">Model</th>
                            <th scope="col" className="text-right">
                                <abbr title="Mean absolute error">MAE</abbr>
                            </th>
                            <th scope="col" className="text-right">
                                <abbr title="Root mean squared error">
                                    RMSE
                                </abbr>
                            </th>
                            <th scope="col" className="text-right">
                                <abbr title="Mean absolute percentage error">
                                    MAPE
                                </abbr>
                            </th>
                            {data.evaluation && (
                                <>
                                    <th scope="col" className="text-right">
                                        WAPE
                                    </th>
                                    <th scope="col" className="text-right">
                                        Bias
                                    </th>
                                </>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {data.models.map((model) => (
                            <tr key={model.model} className="border-t">
                                <th scope="row" className="font-medium">
                                    <span className="inline-flex flex-wrap items-center gap-2">
                                        {model.label}
                                        {model.model === data.model && (
                                            <StatusBadge
                                                label="Selected"
                                                tone="success"
                                            />
                                        )}
                                    </span>
                                </th>
                                <td className="text-right whitespace-nowrap tabular-nums">
                                    {money(model.mae, currency)}
                                </td>
                                <td className="text-right whitespace-nowrap tabular-nums">
                                    {money(model.rmse, currency)}
                                </td>
                                <td className="text-right tabular-nums">
                                    {model.mape === null
                                        ? 'Unavailable'
                                        : `${exactDecimal(model.mape)}%`}
                                </td>
                                {data.evaluation && (
                                    <>
                                        <td className="text-right tabular-nums">
                                            {model.wape == null
                                                ? 'Unavailable'
                                                : `${model.wape}%`}
                                        </td>
                                        <td className="text-right tabular-nums">
                                            {model.bias_pct == null
                                                ? 'Unavailable'
                                                : `${model.bias_pct}%`}
                                        </td>
                                    </>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <TableExport
                    data={data.models}
                    columns={[
                        { key: 'model', header: 'Model' },
                        { key: 'label', header: 'Label' },
                        {
                            key: 'mae',
                            header: 'MAE',
                            render: (r) => money(r.mae, currency),
                        },
                        {
                            key: 'rmse',
                            header: 'RMSE',
                            render: (r) => money(r.rmse, currency),
                        },
                        {
                            key: 'mape',
                            header: 'MAPE',
                            render: (r) =>
                                r.mape === null
                                    ? 'Unavailable'
                                    : `${exactDecimal(r.mape)}%`,
                        },
                    ]}
                    filename={`forecast-accuracy-${forecast.cutoff}`}
                />
            </div>
            {data.models.some((model) => model.mape === null) && (
                <p className="text-xs text-muted-foreground">
                    MAPE is unavailable when a test week has zero revenue.
                </p>
            )}
            <details className="rounded-md border p-3">
                <summary className="cursor-pointer text-sm font-medium">
                    Actual vs. predicted test weeks
                </summary>
                <div className="mt-2 overflow-x-auto">
                    <table className="w-full text-left text-sm [&_td]:p-2 [&_th]:p-2">
                        <caption className="sr-only">
                            Selected model holdout predictions
                        </caption>
                        <thead>
                            <tr>
                                <th scope="col">Week ending</th>
                                <th scope="col" className="text-right">
                                    Actual
                                </th>
                                <th scope="col" className="text-right">
                                    Predicted
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.holdout.map((week) => (
                                <tr key={week.to} className="border-t">
                                    <th scope="row" className="font-medium">
                                        {week.to}
                                    </th>
                                    <td className="text-right whitespace-nowrap tabular-nums">
                                        {money(week.actual, currency)}
                                    </td>
                                    <td className="text-right whitespace-nowrap tabular-nums">
                                        {money(week.predicted, currency)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </details>
        </section>
    );
}

export default function RevenueForecastPage(props: Props) {
    const { business, forecast, savedForecastUrl, analyticsUrl, importsUrl } =
        props;
    const { data } = forecast;
    const isUndated = data.reason === 'undated_product_summary';
    const recorded = forecast.basis === 'recorded';
    const isMonthly = data.granularity === 'month';
    const unitPlural = isMonthly ? 'months' : 'weeks';
    const progressPct =
        data.required_weeks > 0
            ? Math.min(
                  100,
                  Math.round((data.eligible_weeks / data.required_weeks) * 100),
              )
            : 0;

    return (
        <DataPage
            embedded={props.embedded}
            title="Revenue forecast"
            back={{ href: business.url, label: business.name }}
            actions={
                <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline">
                        <Link href={analyticsUrl}>
                            <ChartNoAxesCombined aria-hidden="true" /> Source
                            analytics
                        </Link>
                    </Button>
                    <Button asChild variant="outline">
                        <Link href={savedForecastUrl}>
                            <Bookmark aria-hidden="true" /> Saved forecast
                        </Link>
                    </Button>
                </div>
            }
        >
            <ForecastFilters key={forecast.id} {...props} />
            {forecast.simulatedData && (
                <p className="pixel-callout pixel-callout-warning text-sm">
                    This forecast uses simulated or sample sales data.
                </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                <p>
                    {forecast.source ?? 'All sources'} ·{' '}
                    {isUndated
                        ? 'Reporting dates not provided'
                        : `Forecast cutoff ${forecast.cutoff}`}{' '}
                    ({forecast.timezone}) · Dataset revision {forecast.revision}
                    {forecast.revision !== forecast.latest_revision &&
                        ` · Latest revision ${forecast.latest_revision}`}
                </p>
                <StatusBadge
                    label={
                        isUndated
                            ? 'Undated product summary'
                            : recorded
                              ? 'Recorded-sales estimate'
                              : 'Confirmed coverage'
                    }
                    tone={isUndated ? 'info' : recorded ? 'warning' : 'success'}
                    dot
                />
            </div>
            {recorded && (
                <aside
                    className="pixel-callout pixel-callout-warning text-sm"
                    aria-label="Forecast basis"
                >
                    <p className="font-semibold">Recorded-sales estimate</p>
                    <p className="mt-1 text-muted-foreground">
                        This estimate uses the transactions in this export.
                        Missing transactions can change the totals and
                        projections. Weeks without recorded sales are left
                        unavailable.
                    </p>
                </aside>
            )}
            {forecast.status === 'ready' ? (
                <>
                    {forecast.review && (
                        <ForecastDates review={forecast.review} />
                    )}
                    <Projection forecast={forecast} />
                    <Accuracy forecast={forecast} />
                </>
            ) : (
                <section
                    aria-labelledby="forecast-insufficient"
                    className={panel}
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2
                            id="forecast-insufficient"
                            className="text-lg font-semibold"
                        >
                            {data.reason === 'undated_product_summary'
                                ? 'Forecasting unavailable (undated product summary)'
                                : 'Insufficient history'}
                        </h2>
                        <StatusBadge
                            label={
                                data.reason === 'undated_product_summary'
                                    ? 'Reporting dates not provided'
                                    : `${data.eligible_weeks} / ${data.required_weeks} ${unitPlural}`
                            }
                            tone={
                                data.reason === 'undated_product_summary'
                                    ? 'info'
                                    : 'warning'
                            }
                        />
                    </div>
                    {isUndated ? (
                        <div className="space-y-1.5 text-sm text-muted-foreground">
                            <p>
                                {data.message ??
                                    'Revenue forecasting is unavailable because this report contains aggregated product sales without historical reporting dates.'}
                            </p>
                            <p>
                                Upload a dated daily, monthly, or
                                transaction-level CSV export to unlock
                                time-series forecasts. Product profitability
                                analytics and strategic business plans remain
                                available for this dataset.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-1.5">
                            <p className="text-sm">
                                {data.eligible_weeks} of {data.required_weeks}{' '}
                                required consecutive{' '}
                                {recorded
                                    ? `${unitPlural} with recorded sales.`
                                    : `confirmed ${unitPlural}.`}
                            </p>
                            <div className="h-2 w-full max-w-md overflow-hidden rounded-full bg-muted">
                                <div
                                    className="h-full bg-amber-500 transition-all"
                                    style={{ width: `${progressPct}%` }}
                                />
                            </div>
                        </div>
                    )}
                    {props.coverage?.lastSale && (
                        <dl className="grid gap-2 rounded-sm border bg-muted/35 p-3 text-sm sm:grid-cols-2">
                            <div>
                                <dt className="text-muted-foreground">
                                    Recorded sales dates
                                </dt>
                                <dd className="font-medium tabular-nums">
                                    {props.coverage.firstSale} to{' '}
                                    {props.coverage.lastSale}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-muted-foreground">
                                    Confirmed coverage through
                                </dt>
                                <dd className="font-medium tabular-nums">
                                    {props.coverage.confirmedThrough ??
                                        'No dates confirmed'}
                                </dd>
                            </div>
                        </dl>
                    )}
                    {!isUndated &&
                        (!recorded &&
                        props.coverage?.lastSale &&
                        !props.coverage.confirmedThrough ? (
                            <p className="text-sm text-muted-foreground">
                                For a confirmed forecast, verify the export's
                                complete date range. You can also estimate from
                                the sales already recorded for this source.
                            </p>
                        ) : (
                            data.reason && (
                                <p className="text-sm text-muted-foreground">
                                    {reasons[data.reason]}
                                    {props.coverage?.suggestedSunday &&
                                        props.coverage.suggestedSunday !==
                                            forecast.cutoff &&
                                        ' Try the suggested Sunday, ' +
                                            props.coverage.suggestedSunday +
                                            '.'}
                                </p>
                            )
                        ))}
                    <div className="flex flex-wrap gap-2">
                        {isUndated && (
                            <Button asChild size="sm">
                                <Link href={analyticsUrl}>
                                    View product analytics
                                </Link>
                            </Button>
                        )}
                        {!recorded &&
                            !isUndated &&
                            props.coverage?.lastSale &&
                            props.recordedUrl && (
                                <Button asChild size="sm">
                                    <Link href={props.recordedUrl}>
                                        Estimate from recorded sales
                                    </Link>
                                </Button>
                            )}
                        <Button asChild variant="outline" size="sm">
                            <Link href={importsUrl}>View CSV imports</Link>
                        </Button>
                    </div>
                </section>
            )}
            {data.reason && !isUndated && (
                <EmptyState
                    variant="no-data"
                    title="Insufficient history for forecast"
                    description={reasons[data.reason]}
                    action={{
                        label: 'View CSV imports',
                        href: importsUrl,
                    }}
                />
            )}
            {!isUndated && (
                <details className={panel}>
                    <summary className="cursor-pointer text-sm font-medium">
                        {recorded
                            ? 'Weekly recorded sales and coverage'
                            : 'Weekly coverage and actuals'}
                    </summary>
                    <div className="mt-3 max-h-96 overflow-auto rounded-md border">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <TableExport
                                data={data.history.toReversed()}
                                columns={[
                                    { key: 'to', header: 'Week ending' },
                                    {
                                        key: 'confirmed_days',
                                        header: 'Confirmed days',
                                        render: (r) =>
                                            `${r.confirmed_days} of 7`,
                                    },
                                    {
                                        key: 'revenue',
                                        header: 'Net revenue',
                                        render: (r) =>
                                            money(
                                                r.revenue ?? '',
                                                forecast.currency,
                                            ),
                                    },
                                ]}
                                filename={`forecast-history-${forecast.cutoff}`}
                            />
                        </div>
                        <table className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5">
                            <caption className="sr-only">
                                Revenue and confirmed coverage by week
                            </caption>
                            <thead className="sticky top-0 bg-muted">
                                <tr>
                                    <th scope="col">Week ending</th>
                                    <th scope="col" className="text-right">
                                        Confirmed days
                                    </th>
                                    <th scope="col" className="text-right">
                                        Net revenue
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.history.toReversed().map((week) => (
                                    <tr key={week.to} className="border-t">
                                        <th scope="row" className="font-medium">
                                            {week.to}
                                        </th>
                                        <td className="text-right tabular-nums">
                                            {week.confirmed_days} of{' '}
                                            {week.days ?? 7}
                                        </td>
                                        <td className="text-right whitespace-nowrap tabular-nums">
                                            {money(
                                                week.revenue,
                                                forecast.currency,
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </details>
            )}
        </DataPage>
    );
}

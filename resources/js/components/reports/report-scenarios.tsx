import { Calculator, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { money } from '@/lib/sales-display';
import { ScenarioComparisonChart } from './report-charts';
import type { ScenariosSection } from './report-types';

export function ReportScenarioPlanner({
    scenarios,
    currency,
}: {
    scenarios: ScenariosSection;
    currency: string;
}) {
    const [revDeltaPct, setRevDeltaPct] = useState(10);
    const [marginDeltaPp, setMarginDeltaPp] = useState(0);
    const [campaignSpend, setCampaignSpend] = useState('0');
    const [baselineChoice, setBaselineChoice] = useState('recommended');
    const [ownerRevenue, setOwnerRevenue] = useState(
        scenarios.baseline?.monthly_revenue ?? '',
    );
    const [ownerMargin, setOwnerMargin] = useState(
        scenarios.baseline?.gross_margin_pct ?? '',
    );

    const baseline =
        baselineChoice === 'owner'
            ? {
                  monthly_revenue: ownerRevenue,
                  gross_margin_pct: ownerMargin || null,
              }
            : baselineChoice === 'historical'
              ? scenarios.historical_baseline
              : scenarios.baseline;
    const baselineMonthly = Number(baseline?.monthly_revenue);
    const baselineMarginPct =
        baseline?.gross_margin_pct != null &&
        Number.isFinite(Number(baseline.gross_margin_pct))
            ? Number(baseline.gross_margin_pct)
            : null;
    const scale = scenarios.scale ?? 2;

    const simulation = useMemo(() => {
        if (
            !scenarios.supported ||
            !Number.isFinite(baselineMonthly) ||
            baselineMonthly <= 0
        ) {
            return null;
        }
        const projectedMonthlyRev = Math.max(
            0,
            baselineMonthly * (1 + revDeltaPct / 100),
        );
        const projectedQuarterlyRev = projectedMonthlyRev * 3;
        const deltaMonthlyRev = projectedMonthlyRev - baselineMonthly;

        const effectiveMarginPct =
            baselineMarginPct !== null
                ? baselineMarginPct + marginDeltaPp
                : null;
        const baselineProfit =
            baselineMarginPct !== null
                ? baselineMonthly * (baselineMarginPct / 100)
                : null;
        const projectedMonthlyProfit =
            effectiveMarginPct !== null
                ? projectedMonthlyRev * (effectiveMarginPct / 100)
                : null;
        const projectedQuarterlyProfit =
            projectedMonthlyProfit !== null ? projectedMonthlyProfit * 3 : null;

        const parsedSpend = Math.max(0, Number(campaignSpend) || 0);
        const breakEvenSales =
            parsedSpend > 0 &&
            effectiveMarginPct !== null &&
            effectiveMarginPct > 0
                ? parsedSpend / (effectiveMarginPct / 100)
                : null;
        const netAfterSpend =
            projectedMonthlyProfit !== null && baselineProfit !== null
                ? projectedMonthlyProfit - baselineProfit - parsedSpend
                : null;

        return {
            projectedMonthlyRev: projectedMonthlyRev.toFixed(scale),
            projectedQuarterlyRev: projectedQuarterlyRev.toFixed(scale),
            deltaMonthlyRev: deltaMonthlyRev.toFixed(scale),
            effectiveMarginPct:
                effectiveMarginPct !== null
                    ? effectiveMarginPct.toFixed(2)
                    : null,
            projectedMonthlyProfit:
                projectedMonthlyProfit !== null
                    ? projectedMonthlyProfit.toFixed(scale)
                    : null,
            projectedQuarterlyProfit:
                projectedQuarterlyProfit !== null
                    ? projectedQuarterlyProfit.toFixed(scale)
                    : null,
            parsedSpend: parsedSpend.toFixed(scale),
            breakEvenSales:
                breakEvenSales !== null ? breakEvenSales.toFixed(scale) : null,
            netAfterSpend:
                netAfterSpend !== null ? netAfterSpend.toFixed(scale) : null,
        };
    }, [
        scenarios.supported,
        baselineMonthly,
        baselineMarginPct,
        revDeltaPct,
        marginDeltaPp,
        campaignSpend,
        scale,
    ]);

    if (
        !scenarios.supported ||
        !scenarios.items ||
        scenarios.items.length === 0
    ) {
        return (
            <p className="text-sm text-muted-foreground">
                {scenarios.reason ??
                    'Scenario planning requires positive recorded sales revenue.'}
            </p>
        );
    }

    const isUndated = Boolean(scenarios.is_undated);
    const applyPreset = (rev: number, margin: number) => {
        setRevDeltaPct(rev);
        setMarginDeltaPp(margin);
    };

    return (
        <div className="space-y-4">
            {scenarios.disclaimer && (
                <p className="rounded-md border bg-muted/35 px-3 py-2 text-xs text-muted-foreground">
                    <strong className="font-semibold text-foreground">
                        Planning boundary:
                    </strong>{' '}
                    {scenarios.disclaimer}
                </p>
            )}

            {scenarios.baseline_period && (
                <p className="text-xs text-muted-foreground">
                    Saved baseline period ·{' '}
                    {scenarios.baseline_period.label ??
                        [
                            scenarios.baseline_period.from,
                            scenarios.baseline_period.to,
                        ]
                            .filter(Boolean)
                            .join(' to ')}
                </p>
            )}
            {scenarios.historical_baseline?.period && (
                <p className="text-xs text-muted-foreground">
                    Historical monthly average{' '}
                    {money(
                        scenarios.historical_baseline.monthly_revenue,
                        currency,
                    )}{' '}
                    across {scenarios.historical_baseline.period}.{' '}
                    {scenarios.historical_baseline.method}
                </p>
            )}
            {scenarios.method && (
                <p className="text-xs text-muted-foreground">
                    {scenarios.method} {scenarios.limitations}
                </p>
            )}

            <div className="grid gap-4 lg:grid-cols-5">
                <div
                    data-print-scroll
                    className="overflow-x-auto rounded-md border lg:col-span-3"
                >
                    <table className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5">
                        <thead className="bg-muted/60 text-xs">
                            <tr>
                                <th scope="col">Scenario</th>
                                <th scope="col" className="text-right">
                                    {isUndated
                                        ? 'Aggregate Rev.'
                                        : 'Monthly Rev.'}
                                </th>
                                {!isUndated && (
                                    <th scope="col" className="text-right">
                                        Quarterly Rev.
                                    </th>
                                )}
                                <th scope="col" className="text-right">
                                    Gross Margin
                                </th>
                                <th scope="col" className="text-right">
                                    {isUndated
                                        ? 'Aggregate Gross Profit'
                                        : 'Monthly Gross Profit'}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {scenarios.items.map((item) => (
                                <tr
                                    key={item.key}
                                    className="border-t align-top"
                                >
                                    <th scope="row" className="font-medium">
                                        <div>{item.label}</div>
                                        <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                                            {item.assumptions}
                                        </p>
                                    </th>
                                    <td className="text-right whitespace-nowrap tabular-nums">
                                        {money(item.monthly_revenue, currency)}
                                    </td>
                                    {!isUndated && (
                                        <td className="text-right whitespace-nowrap tabular-nums">
                                            {money(
                                                item.quarterly_revenue,
                                                currency,
                                            )}
                                        </td>
                                    )}
                                    <td className="text-right whitespace-nowrap tabular-nums">
                                        {item.gross_margin_pct !== null
                                            ? `${item.gross_margin_pct}%`
                                            : 'Unavailable'}
                                    </td>
                                    <td className="text-right whitespace-nowrap tabular-nums">
                                        {money(
                                            item.monthly_gross_profit,
                                            currency,
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="lg:col-span-2">
                    <ScenarioComparisonChart
                        items={scenarios.items}
                        currency={currency}
                    />
                </div>
            </div>

            {/* Interactive deterministic What-If & Break-Even Calculator (zero AI calls) */}
            {!isUndated && (
                <div
                    data-print-hidden
                    className="space-y-2 rounded-md border p-3"
                >
                    <Label htmlFor="planning-baseline">What-if baseline</Label>
                    <select
                        id="planning-baseline"
                        value={baselineChoice}
                        onChange={(event) =>
                            setBaselineChoice(event.target.value)
                        }
                        className="block w-full rounded border bg-background p-2 text-sm"
                    >
                        <option value="recommended">
                            {scenarios.basis_label ?? 'Saved report baseline'}
                        </option>
                        {scenarios.historical_baseline && (
                            <option value="historical">
                                Historical monthly average
                            </option>
                        )}
                        <option value="owner">
                            Owner-defined monthly baseline
                        </option>
                    </select>
                    {baselineChoice === 'owner' && (
                        <div className="grid grid-cols-2 gap-2">
                            <Label htmlFor="owner-base-revenue">
                                Monthly net revenue
                                <Input
                                    id="owner-base-revenue"
                                    type="number"
                                    min={0}
                                    step="any"
                                    value={ownerRevenue}
                                    onChange={(event) =>
                                        setOwnerRevenue(event.target.value)
                                    }
                                />
                            </Label>
                            <Label htmlFor="owner-base-margin">
                                Gross margin (%)
                                <Input
                                    id="owner-base-margin"
                                    type="number"
                                    step="any"
                                    value={ownerMargin}
                                    onChange={(event) =>
                                        setOwnerMargin(event.target.value)
                                    }
                                />
                            </Label>
                        </div>
                    )}
                </div>
            )}
            {simulation && (
                <div
                    data-print-hidden
                    data-scenario-calculator
                    className="space-y-4 rounded-md border bg-muted/20 p-4"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                        <div className="flex items-center gap-2">
                            <Calculator
                                aria-hidden="true"
                                className="size-4 text-primary"
                            />
                            <div>
                                <h3 className="text-sm font-semibold">
                                    Interactive What-If &amp; Promotional
                                    Break-Even Calculator
                                </h3>
                                <p className="text-xs text-muted-foreground">
                                    Deterministic math from your baseline (
                                    {money(
                                        baseline?.monthly_revenue ?? null,
                                        currency,
                                    )}
                                    {isUndated ? ' aggregate total' : '/mo'}) —
                                    runs locally with zero AI calls.
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => applyPreset(-10, -1)}
                            >
                                Conservative
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => applyPreset(0, 0)}
                            >
                                Baseline
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => applyPreset(10, 1)}
                            >
                                Growth +10%
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                    setRevDeltaPct(0);
                                    setMarginDeltaPp(0);
                                    setCampaignSpend('0');
                                }}
                                aria-label="Reset scenario inputs"
                            >
                                <RotateCcw className="size-3.5" />
                            </Button>
                        </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-3">
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                                <Label htmlFor="scenario-rev-slider">
                                    Monthly revenue change
                                </Label>
                                <span className="font-mono font-semibold tabular-nums">
                                    {revDeltaPct > 0 ? '+' : ''}
                                    {revDeltaPct}%
                                </span>
                            </div>
                            <input
                                id="scenario-rev-slider"
                                type="range"
                                min={-30}
                                max={40}
                                step={1}
                                value={revDeltaPct}
                                onChange={(e) =>
                                    setRevDeltaPct(Number(e.target.value))
                                }
                                className="w-full accent-primary"
                            />
                            <div className="flex justify-between font-mono text-[11px] text-muted-foreground">
                                <span>-30%</span>
                                <span>0%</span>
                                <span>+40%</span>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                                <Label htmlFor="scenario-margin-slider">
                                    Gross margin shift (pp)
                                </Label>
                                <span className="font-mono font-semibold tabular-nums">
                                    {baselineMarginPct === null
                                        ? 'No unit costs'
                                        : `${marginDeltaPp > 0 ? '+' : ''}${marginDeltaPp.toFixed(1)} pp`}
                                </span>
                            </div>
                            <input
                                id="scenario-margin-slider"
                                type="range"
                                min={-5}
                                max={5}
                                step={0.5}
                                disabled={baselineMarginPct === null}
                                value={marginDeltaPp}
                                onChange={(e) =>
                                    setMarginDeltaPp(Number(e.target.value))
                                }
                                className="w-full accent-primary disabled:opacity-50"
                            />
                            <div className="flex justify-between font-mono text-[11px] text-muted-foreground">
                                <span>-5pp</span>
                                <span>
                                    {simulation.effectiveMarginPct !== null
                                        ? `${simulation.effectiveMarginPct}%`
                                        : 'n/a'}
                                </span>
                                <span>+5pp</span>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <Label
                                htmlFor="scenario-promo-spend"
                                className="text-xs"
                            >
                                {isUndated
                                    ? `Planned promotional spend (${currency})`
                                    : `Monthly promotional spend (${currency})`}
                            </Label>
                            <Input
                                id="scenario-promo-spend"
                                type="number"
                                min={0}
                                step="100"
                                value={campaignSpend}
                                onChange={(e) =>
                                    setCampaignSpend(e.target.value)
                                }
                                placeholder="0"
                                className="h-9 font-mono text-sm"
                            />
                            <p className="text-[11px] text-muted-foreground">
                                Calculates incremental revenue needed to cover
                                campaign spend via gross margin.
                            </p>
                        </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-3 border-t pt-3 text-sm md:grid-cols-4">
                        <div className="rounded-md border bg-card p-3">
                            <dt className="text-xs text-muted-foreground">
                                {isUndated
                                    ? 'Simulated aggregate revenue'
                                    : 'Simulated monthly revenue'}
                            </dt>
                            <dd
                                data-scenario-monthly-rev
                                className="mt-1 font-mono text-sm font-semibold tabular-nums"
                            >
                                {money(
                                    simulation.projectedMonthlyRev,
                                    currency,
                                )}
                            </dd>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                                {isUndated
                                    ? 'Percentage shift on recorded total'
                                    : `Quarterly: ${money(simulation.projectedQuarterlyRev, currency)}`}
                            </p>
                        </div>

                        <div className="rounded-md border bg-card p-3">
                            <dt className="text-xs text-muted-foreground">
                                {isUndated
                                    ? 'Simulated aggregate gross profit'
                                    : 'Simulated gross profit / mo'}
                            </dt>
                            <dd
                                data-scenario-monthly-gp
                                className="mt-1 font-mono text-sm font-semibold tabular-nums"
                            >
                                {money(
                                    simulation.projectedMonthlyProfit,
                                    currency,
                                )}
                            </dd>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                                Before operating overhead
                            </p>
                        </div>

                        <div className="rounded-md border bg-card p-3">
                            <dt className="text-xs text-muted-foreground">
                                Break-even incremental sales
                            </dt>
                            <dd
                                data-scenario-breakeven
                                className="mt-1 font-mono text-sm font-semibold tabular-nums"
                            >
                                {simulation.breakEvenSales !== null
                                    ? money(simulation.breakEvenSales, currency)
                                    : Number(campaignSpend) > 0
                                      ? 'Requires gross margin'
                                      : money('0', currency)}
                            </dd>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                                Spend ÷ Gross margin %
                            </p>
                        </div>

                        <div className="rounded-md border bg-card p-3">
                            <dt className="text-xs text-muted-foreground">
                                Net incremental gross profit
                            </dt>
                            <dd
                                data-scenario-net-delta
                                className="mt-1 font-mono text-sm font-semibold tabular-nums"
                            >
                                {simulation.netAfterSpend !== null
                                    ? `${Number(simulation.netAfterSpend) > 0 ? '+' : ''}${money(simulation.netAfterSpend, currency)}`
                                    : 'Requires gross margin'}
                            </dd>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                                Delta gross profit minus spend
                            </p>
                        </div>
                    </dl>
                </div>
            )}
        </div>
    );
}

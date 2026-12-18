import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/components/error-boundary';
import { ReportScenarioPlanner } from '@/components/reports/report-scenarios';
import {
    Section05FinancialAnalysis,
    Section06SalesIntelligence,
    Section20Appendices,
} from '@/components/reports/report-sections';
import type {
    ConsultancyReport,
    Plan,
    ReportContext,
} from '@/components/reports/report-types';
import { evidenceDisplay, exactDecimal, money } from '@/lib/sales-display';
import type { WorkflowSummary } from '@/lib/workflow-display';

vi.mock('@/components/reports/report-charts', async (importOriginal) => ({
    ...(await importOriginal<
        typeof import('@/components/reports/report-charts')
    >()),
    ScenarioComparisonChart: () => null,
}));

describe('decimal and evidence display formatting', () => {
    const grouped = (value: number) => new Intl.NumberFormat().format(value);

    it('formats exact decimal strings without changing their precision', () => {
        expect(exactDecimal('1234.50')).toBe(`${grouped(1234)}.50`);
        expect(exactDecimal('-99.05')).toBe(`−${grouped(99)}.05`);
        expect(exactDecimal('0')).toBe('0');
    });

    it('returns textual values unchanged instead of throwing', () => {
        expect(() => exactDecimal('fresh')).not.toThrow();
        expect(exactDecimal('fresh')).toBe('fresh');
        expect(exactDecimal('')).toBe('');
    });

    it('formats evidence values and units without fabricating numbers', () => {
        expect(evidenceDisplay('fresh', 'status')).toBe('fresh status');
        expect(evidenceDisplay('1234.50', 'PHP')).toBe(
            `${grouped(1234)}.50 PHP`,
        );
        expect(evidenceDisplay(42, 'sales')).toBe(`${grouped(42)} sales`);
        expect(evidenceDisplay(null, '%')).toBe('Unavailable');
        expect(evidenceDisplay(undefined, '%')).toBe('Unavailable');
        expect(evidenceDisplay('', '%')).toBe('Unavailable');
        expect(evidenceDisplay(Number.NaN, '%')).toBe('Unavailable');
        expect(evidenceDisplay('fresh', null)).toBe('fresh');
        expect(evidenceDisplay('fresh', { code: 'status' })).toBe('fresh');
        expect(evidenceDisplay({ amount: 100 }, 'PHP')).toBe('Unavailable');
    });

    it('never presents non-numeric money as a fabricated amount', () => {
        expect(money(null, 'PHP')).toBe('Unavailable');
        expect(money(undefined, 'PHP')).toBe('Unavailable');
        expect(money([], 'PHP')).toBe('Unavailable');
        expect(money('fresh', 'PHP')).toBe('Unavailable');
        expect(money('10.00', 'PHP')).toBe(`PHP ${grouped(10)}.00`);
    });
});

describe('Section20Appendices evidence ledger', () => {
    it('renders a textual forecast freshness status without crashing', () => {
        const consultancy = {
            validation: null,
        } as unknown as ConsultancyReport;
        const plan = {
            evidence: {
                items: {
                    'sales.revenue': {
                        label: 'Recorded net revenue',
                        value: '1234.50',
                        unit: 'PHP',
                        period: '2026-01-01 to 2026-12-01',
                    },
                    'forecast.freshness': {
                        label: 'Forecast freshness status',
                        value: 'fresh',
                        unit: 'status',
                        period: '2026-11-29',
                    },
                    'sales.growth': {
                        label: 'Revenue growth vs prior period',
                        value: null,
                        unit: '%',
                        period: null,
                    },
                    'sales.absent': { label: 'Missing stored metric' },
                    'sales.malformed': null,
                },
            },
            review: { accepted: [], rejected: [] },
        } as unknown as Plan;
        const workflow = { review_round: 1 } as unknown as WorkflowSummary;
        const context = { sources: [] } as unknown as ReportContext;

        expect(() =>
            render(
                <Section20Appendices
                    consultancy={consultancy}
                    plan={plan}
                    workflow={workflow}
                    context={context}
                />,
            ),
        ).not.toThrow();

        expect(screen.getByText('fresh status')).toBeInTheDocument();
        expect(
            screen.getByText(`${exactDecimal('1234.50')} PHP`),
        ).toBeInTheDocument();
        expect(screen.getAllByText('Unavailable')).toHaveLength(3);
        expect(screen.getByText('sales.malformed')).toBeInTheDocument();
    });
});

describe('saved report diagnostics', () => {
    it('keeps the scenario baseline and its limitations visible in print', () => {
        render(
            <ReportScenarioPlanner
                currency="GBP"
                scenarios={{
                    supported: true,
                    baseline_period: { label: 'Calendar 2025' },
                    method: 'Latest confirmed year.',
                    limitations: 'Illustrative planning only.',
                    baseline: {
                        monthly_revenue: '28946.39',
                        gross_margin_pct: '40',
                        monthly_gross_profit: '11578.56',
                    },
                    historical_baseline: {
                        monthly_revenue: '32579.58',
                        gross_margin_pct: '40',
                        period: '2021–2025',
                    },
                    items: [
                        {
                            key: 'baseline',
                            label: 'Baseline',
                            rev_delta_pct: 0,
                            margin_delta_pp: 0,
                            monthly_revenue: '28946.39',
                            quarterly_revenue: null,
                            gross_margin_pct: '40',
                            monthly_gross_profit: '11578.56',
                            quarterly_gross_profit: null,
                            assumptions: 'No change',
                        },
                    ],
                }}
            />,
        );
        for (const label of [
            /Saved baseline period.*Calendar 2025/,
            /Historical monthly average GBP 32,579\.58/,
            /Latest confirmed year\. Illustrative planning only\./,
        ]) {
            expect(
                screen.getByText(label).closest('[data-print-hidden]'),
            ).toBeNull();
        }
    });

    it('renders a partial horizon without treating absent figures as zero', () => {
        const consultancy = {
            sales_intelligence: {
                horizons: {
                    items: [
                        null,
                        {
                            key: '90d',
                            label: '90-day diagnostic',
                            status: 'incomparable',
                            current_revenue: '0.00',
                            previous_revenue: { invalid: true },
                            coverage: { current_recorded_pct: 0 },
                        },
                    ],
                },
                weekday_analysis: { supported: false },
                weekly_series: [],
                monthly_series: [],
            },
        } as unknown as ConsultancyReport;

        render(
            <Section06SalesIntelligence
                consultancy={consultancy}
                currency="PHP"
            />,
        );

        expect(screen.getByText('90-day diagnostic')).toBeInTheDocument();
        expect(screen.getByText('PHP 0.00')).toBeInTheDocument();
        expect(screen.getByText('Unavailable')).toBeInTheDocument();
        expect(screen.getByText('Withheld')).toBeInTheDocument();
        expect(screen.getByText('Prior: n/a')).toBeInTheDocument();
    });

    it('renders V1.6.2 multi-year unit costs, trajectories, shipping hotspots, credit exposure, and structural-change notice', () => {
        const consultancy = {
            financial_analysis: {
                metrics: {
                    net_revenue: '347356.70',
                    gross_sales: '380000.00',
                    discounts: '32643.30',
                    discount_rate_pct: '8.59',
                    cogs: '200000.00',
                    gross_profit: '147356.70',
                    gross_margin_pct: '42.42',
                    transactions: 850,
                    synthetic_transactions: false,
                    line_count: 850,
                    costed_lines: 850,
                    cost_coverage_pct: 100,
                    average_transaction_value: '408.65',
                    average_line_value: '408.65',
                    weekly_avg_revenue: '6679.94',
                    monthly_avg_revenue: '28946.39',
                    peak_period: null,
                    lowest_period: null,
                    volatility_cv_pct: '25.00',
                    volatility_label: 'Moderate',
                    monthly_series: [],
                    weekly_series: [],
                    unavailable_fields: [],
                },
                interpretations: [],
                terminology_safeguards: [],
                trading: {
                    supported: true,
                    note: 'Observed trading records.',
                    historical_cost_scope: {
                        from: '2021-01-01',
                        to: '2025-12-31',
                    },
                    historical_cost_changes: [
                        {
                            sku: 'DEC-1KG',
                            name: 'Decaf House 1kg',
                            product_revenue: '12000.00',
                            earliest_unit_cost: '8.26',
                            latest_unit_cost: '11.04',
                            unit_cost_change_pct: '33.66',
                            weighted_unit_cost: '9.50',
                            higher_cost_at_observed_units: '528.20',
                            before: {
                                from: '2021-01-07',
                                to: '2021-09-20',
                                lines: 10,
                                units: '100',
                                net_revenue: '1700',
                                product_cost: '826',
                                discounts: '0',
                                gross_profit: '874',
                                gross_margin_pct: '52.38',
                                gross_profit_per_unit: '8.74',
                                list_price_weighted: '17.00',
                                realized_price_weighted: '17.00',
                            },
                            after: {
                                from: '2025-01-26',
                                to: '2025-12-25',
                                lines: 12,
                                units: '190',
                                net_revenue: '3350',
                                product_cost: '2097.60',
                                discounts: '0',
                                gross_profit: '1252.40',
                                gross_margin_pct: '37.36',
                                gross_profit_per_unit: '6.59',
                                list_price_weighted: '17.63',
                                realized_price_weighted: '17.63',
                            },
                        },
                    ],
                },
            },
            channel_category_trajectories: {
                from_year: 2024,
                to_year: 2025,
                channel: [
                    {
                        label: 'Hospitality & Hotels',
                        prior_revenue: '52800.00',
                        current_revenue: '71220.70',
                        change: '18420.70',
                        growth_pct: '34.89',
                        growth_status: 'comparable',
                        prior_share_pct: '11.44',
                        current_share_pct: '20.50',
                        share_shift_pp: '9.06',
                        prior_gross_margin: '42.00',
                        current_gross_margin: '43.10',
                        margin_change_pp: '1.10',
                        current_shipping: '3100.00',
                        current_after_shipping_margin: '38.75',
                    },
                ],
                category: [
                    {
                        label: 'New Line',
                        prior_revenue: '0.00',
                        current_revenue: '4500.00',
                        change: '4500.00',
                        growth_pct: null,
                        growth_status: 'newly_observed',
                        prior_share_pct: '0.00',
                        current_share_pct: '1.30',
                        share_shift_pp: '1.30',
                        prior_gross_margin: null,
                        current_gross_margin: '55.00',
                        margin_change_pp: null,
                        current_shipping: '200.00',
                        current_after_shipping_margin: '50.56',
                    },
                ],
            },
            shipping_risks: {
                supported: true,
                scope: { from: '2025-01-01', to: '2025-12-31' },
                by_region: [
                    {
                        label: 'London & South East',
                        dimension: 'region',
                        net_revenue: '118453.59',
                        revenue_share_pct: '34.10',
                        shipping: '11988.83',
                        shipping_rate_pct: '10.12',
                        after_shipping: '33540.00',
                        after_shipping_margin_pct: '28.32',
                        high_cost_flag: true,
                    },
                ],
                by_channel: [],
                hotspots: [],
                note: 'Carrier contracts are not included in sales exports.',
            },
            credit_intelligence: {
                supported: true,
                scope: { from: '2021-01-01', to: '2025-12-31' },
                totals: {
                    credit_notes: 46,
                    completed_purchases: 4478,
                    credit_doc_ratio_pct: '1.03',
                    signed_credit_net: '-25812.51',
                    abs_credit_net: '25812.51',
                    completed_sales_net: '1980587.28',
                    credit_value_ratio_pct: '1.30',
                    returned_units: '1200.000',
                    sold_units: '108818.000',
                    credit_unit_ratio_pct: '1.10',
                },
                denominators: {},
                by_category: [
                    {
                        label: 'Cold Brew & RTD',
                        credit_notes: 16,
                        completed_purchases: 339,
                        credit_doc_ratio_pct: '4.72',
                        abs_credit_net: '7500.00',
                        completed_sales_net: '100400.00',
                        credit_value_ratio_pct: '7.47',
                        peak_year: {
                            year: '2023',
                            credit_notes: 8,
                            completed_purchases: 85,
                            credit_doc_ratio_pct: '9.41',
                        },
                    },
                ],
                by_product: [],
                by_channel: [],
                by_region: [],
                by_year: [],
                top_exposure: null,
                note: 'Source records do not establish spoilage or damage without operational review.',
            },
        } as unknown as ConsultancyReport;

        render(
            <Section05FinancialAnalysis
                consultancy={consultancy}
                currency="GBP"
            />,
        );

        expect(
            screen.getByText('Multi-Year Observed Unit-Cost Changes'),
        ).toBeInTheDocument();
        expect(screen.getByText('Decaf House 1kg')).toBeInTheDocument();
        expect(
            screen.getByText('Channel & Category Annual Trajectories'),
        ).toBeInTheDocument();
        expect(screen.getByText('Newly observed')).toBeInTheDocument();
        expect(
            screen.getByText('Regional & Channel Fulfillment Risk Hotspots'),
        ).toBeInTheDocument();
        expect(screen.getByText('London & South East')).toBeInTheDocument();
        expect(
            screen.getByText('Credit-Note & Returns Exposure'),
        ).toBeInTheDocument();
        expect(screen.getByText('Cold Brew & RTD')).toBeInTheDocument();
        expect(screen.getByText('2023 (9.41%)')).toBeInTheDocument();
    });
});

describe('ErrorBoundary', () => {
    it('preserves mounted content when the navigation reset key changes', () => {
        function Office() {
            const [zoom, setZoom] = useState(1);
            return <button onClick={() => setZoom(2)}>Zoom {zoom}</button>;
        }

        const { rerender } = render(
            <ErrorBoundary resetKey={1}>
                <Office />
            </ErrorBoundary>,
        );
        fireEvent.click(screen.getByRole('button', { name: 'Zoom 1' }));
        rerender(
            <ErrorBoundary resetKey={2}>
                <Office />
            </ErrorBoundary>,
        );

        expect(
            screen.getByRole('button', { name: 'Zoom 2' }),
        ).toBeInTheDocument();
    });

    it('replaces a crashed view with a recovery state and can retry', () => {
        const consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {});
        let shouldThrow = true;

        function FragileView() {
            if (shouldThrow) {
                throw new Error('render failed');
            }

            return <p>Recovered report content</p>;
        }

        render(
            <ErrorBoundary
                title="Report unavailable"
                onReset={() => {
                    shouldThrow = false;
                }}
            >
                <FragileView />
            </ErrorBoundary>,
        );

        expect(screen.getByRole('alert')).toHaveTextContent(
            'Report unavailable',
        );
        expect(
            screen.getByRole('button', { name: 'Reload page' }),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

        expect(
            screen.getByText('Recovered report content'),
        ).toBeInTheDocument();
        consoleError.mockRestore();
    });
});

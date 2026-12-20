import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
    buildPeriodProfitabilityExport,
    CustomerIntelligence,
} from '@/components/customer-intelligence';
import { ErrorBoundary } from '@/components/error-boundary';
import { ReportScenarioPlanner } from '@/components/reports/report-scenarios';
import {
    Section05FinancialAnalysis,
    Section06SalesIntelligence,
    Section10ForecastOutlook,
    Section13Recommendations,
    Section15KpiFramework,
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

describe('V1.6.3 strategic report refinements', () => {
    it('renders populated GM % and After-ship % trajectory columns and standardized weighted unit-cost materiality', () => {
        const consultancy = {
            financial_analysis: {
                metrics: {
                    gross_sales: '360000.00',
                    discounts: '12643.30',
                    discount_rate_pct: '3.51',
                    net_revenue: '347356.70',
                    cogs: '206804.37',
                    gross_profit: '140552.33',
                    gross_margin_pct: '40.46',
                    transactions: 1139,
                    synthetic_transactions: false,
                    line_count: 1150,
                    costed_lines: 1150,
                    cost_coverage_pct: '100',
                    average_transaction_value: '304.97',
                    average_line_value: '302.05',
                    weekly_avg_revenue: '6679.94',
                    monthly_avg_revenue: '28946.39',
                    peak_period: null,
                    lowest_period: null,
                    volatility_cv_pct: '18.20',
                    volatility_label: 'Moderate',
                    monthly_series: [],
                    weekly_series: [],
                    unavailable_fields: [],
                },
                interpretations: [],
                terminology_safeguards: [],
                trading: {
                    supported: true,
                    note: 'Observed trading note.',
                    historical_cost_scope: {
                        from: '2021-01-01',
                        to: '2025-12-31',
                    },
                    historical_cost_method: 'weighted_annual_unit_cost',
                    historical_cost_method_label:
                        'Annual quantity-weighted unit cost (Total Eligible COGS ÷ Total Eligible Positive Quantity)',
                    historical_cost_pressure_by_category: [
                        {
                            category: 'House Blend Wholesale',
                            sku_count: 3,
                            skus: [],
                            estimated_cost_impact: '25426.93',
                            comparable_units: '10945.00',
                            product_revenue: '120000.00',
                            latest_year: '2025',
                            is_estimated_impact: true,
                        },
                    ],
                    historical_cost_changes: [
                        {
                            sku: 'DH-1KG',
                            name: 'Decaf House 1kg',
                            category: 'House Blend Wholesale',
                            method: 'weighted_annual_unit_cost',
                            comparable_period_before: '2021',
                            comparable_period_after: '2025',
                            comparable_units: '4235.00',
                            estimated_cost_impact: '10646.37',
                            higher_cost_at_observed_units: '10646.37',
                            product_revenue: '50000.00',
                            earliest_unit_cost: '8.4847',
                            latest_unit_cost: '10.9986',
                            unit_cost_change_pct: '29.63',
                            weighted_unit_cost: '9.5000',
                            before: {
                                from: '2021-01-05',
                                to: '2021-12-28',
                                lines: 20,
                                units: '4000.00',
                                net_revenue: '60000.00',
                                product_cost: '33938.80',
                                discounts: '0.00',
                                gross_profit: '26061.20',
                                gross_margin_pct: '43.44',
                                gross_profit_per_unit: '6.52',
                                list_price_weighted: '15.00',
                                realized_price_weighted: '15.00',
                            },
                            after: {
                                from: '2025-01-04',
                                to: '2025-12-30',
                                lines: 20,
                                units: '4235.00',
                                net_revenue: '63525.00',
                                product_cost: '46579.07',
                                discounts: '0.00',
                                gross_profit: '16945.93',
                                gross_margin_pct: '26.68',
                                gross_profit_per_unit: '4.00',
                                list_price_weighted: '15.00',
                                realized_price_weighted: '15.00',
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
                        prior_revenue: '90000.00',
                        current_revenue: '108420.70',
                        change: '18420.70',
                        growth_pct: '20.47',
                        growth_status: 'comparable',
                        prior_share_pct: '19.50',
                        current_share_pct: '31.21',
                        margin_change_pp: '-1.10',
                        current_gross_margin_pct: '42.15',
                        current_shipping: '6100.00',
                        current_after_shipping_margin_pct: '36.52',
                    },
                ],
                category: [
                    {
                        label: 'Uncosted Pilot',
                        prior_revenue: '1000.00',
                        current_revenue: '2000.00',
                        change: '1000.00',
                        growth_pct: '100.00',
                        growth_status: 'comparable',
                        prior_share_pct: '0.50',
                        current_share_pct: '1.00',
                        margin_change_pp: null,
                        current_gross_margin_pct: null,
                        gross_margin_unavailable_reason:
                            'Incomplete product unit costs',
                        current_shipping: null,
                        current_after_shipping_margin_pct: null,
                        after_shipping_margin_unavailable_reason:
                            'Incomplete mapped shipping records',
                    },
                ],
            },
        } as unknown as ConsultancyReport;

        render(
            <Section05FinancialAnalysis
                consultancy={consultancy}
                currency="GBP"
            />,
        );

        expect(screen.getByText('42.15%')).toBeInTheDocument();
        expect(screen.getByText('36.52%')).toBeInTheDocument();
        expect(
            screen.getAllByText('Unavailable').length,
        ).toBeGreaterThanOrEqual(2);
        expect(screen.getByText('GBP 10,646.37')).toBeInTheDocument();
        expect(screen.getByText('GBP 25,426.93')).toBeInTheDocument();
        expect(
            screen.getByText(/Annual quantity-weighted unit cost/i),
        ).toBeInTheDocument();
    });

    it('renders high forecast uncertainty disclosure, analytical boundaries, clean recommendation punctuation, company baseline KPI label, and collapsible short-window history', () => {
        const consultancy = {
            forecast_outlook: {
                ready: true,
                model: 'Twelve-week moving average',
                mae: '2393.41',
                mape: '45.75',
                reliability_label:
                    'High uncertainty — directional reference only',
                plain_english: 'Projected 4 weeks.',
                uncertainty_disclosure: {
                    elevated: true,
                    severity: 'high',
                    headline:
                        'High forecast uncertainty (historical MAPE 45.75%, MAE GBP 2,393.41) — directional reference only',
                    points: [
                        'Historical financial accuracy does not equal forecast accuracy.',
                    ],
                },
                analytical_boundaries: {
                    confirmed_actuals: 'Verified historical sales.',
                    statistical_point_forecast: 'Causal point forecast.',
                    historical_error_range: 'Empirical error band.',
                    conditional_operating_scenarios: 'What-if stress tests.',
                },
            },
            recommendations: [
                {
                    id: 'review_major_account',
                    title: 'Review the largest observed account decline',
                    category: 'Account management',
                    opportunity: 'Account declined.',
                    evidence_ids: [],
                    why_it_matters: 'Verify before acting.',
                    objective:
                        'Verify the account status and decide on a recovery plan by day 7.',
                    priority: 'High',
                    readiness: 'Ready for verification',
                    steps: ['Check invoices.'],
                    owner: 'Account lead',
                    duration: '7 days',
                    resources: 'Ledger',
                    budget: 'Zero',
                    measurable_objectives: ['Verify status by day 7.'],
                    potential_benefits: 'Clarity.',
                    risks: 'Incomplete data.',
                    risk_mitigation: 'Reconcile.',
                    dependencies: 'Ledger',
                    decision_rule: 'Review on day 7.',
                    review_schedule: 'Review at Day 7.',
                    data_limitations: 'Source-scoped.',
                },
            ],
            kpi_framework: [
                {
                    name: 'Monthly average net revenue',
                    definition: 'Total sales revenue.',
                    baseline: 'GBP 28,946.39',
                    baseline_period: '2025-01-01 to 2025-12-31',
                    proposed_target: 'Owner-defined',
                    formula: 'Sum(net_revenue) / 12',
                    unit: 'GBP / month',
                    frequency: 'Monthly',
                    owner: 'Owner',
                    review_date: 'Month-end close',
                    recommendation_id: 'company_baseline',
                    required_data: 'Dated CSV',
                    limitations: 'Excludes overhead',
                },
            ],
        } as unknown as ConsultancyReport;

        const context = {
            currency: 'GBP',
            forecast: {
                projection: [],
                history: [],
                mae: '2393.41',
                rmse: '3000.00',
            },
        } as unknown as ReportContext;

        render(
            <>
                <Section10ForecastOutlook
                    consultancy={consultancy}
                    context={context}
                />
                <Section13Recommendations
                    consultancy={consultancy}
                    items={{}}
                />
                <Section15KpiFramework consultancy={consultancy} />
                <CustomerIntelligence
                    currency="GBP"
                    historical
                    defaultCollapsed
                    data={{
                        availability: 'available',
                        identifier_sources: [],
                        observed_customers: 10,
                        repeat_customers: 5,
                        identified_documents: 100,
                        detailed_documents: 100,
                        concentration: { '1': '20', '5': '50', '10': '80' },
                        accounts: [],
                        years: [
                            {
                                period: '2025',
                                net_revenue: '100000.00',
                                gross_revenue: '105000.00',
                                discounts: '5000.00',
                                discount_rate: '4.76',
                                credit_net: '0.00',
                                cogs: '60000.00',
                                gross_profit: '40000.00',
                                gross_margin: '40.00',
                                shipping: '5000.00',
                                after_shipping: '35000.00',
                                after_shipping_margin: '35.00',
                                purchases: 100,
                            },
                        ],
                        quarters: [],
                        months: [],
                        dimensions: {},
                        scope: {
                            from: '2021-01-01',
                            to: '2025-12-31',
                            detailed_only: false,
                        },
                        comparison: null,
                    }}
                    scenarios={[
                        {
                            label: 'Recent operating regime holds',
                            assumption: 'Trailing 12 weeks x 52.',
                            baseline: '347356.70',
                            change: '50000.00',
                            measure: 'annualized net revenue vs 2025',
                            seasonal_warning:
                                'Seasonal annualization warning: Oct–Dec peak trading may overstate sustainable annual revenue.',
                        },
                    ]}
                />
            </>,
        );

        expect(
            screen.getByText(/High forecast uncertainty.*45\.75%/i),
        ).toBeInTheDocument();
        expect(screen.getByText('1. Confirmed actuals')).toBeInTheDocument();
        expect(
            screen.getByText('Company-wide financial baseline'),
        ).toBeInTheDocument();
        expect(document.body.textContent).not.toContain('.. ');
        const toggle = screen.getByRole('button', {
            name: /Expand full multi-year context/i,
        });
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(
            screen.getByText(/Seasonal annualization warning/i),
        ).toBeInTheDocument();
    });

    it('clearly distinguishes partial filtered windows from full calendar periods in profitability CSV exports', () => {
        const partialExport = buildPeriodProfitabilityExport(
            {
                availability: 'available',
                identifier_sources: [],
                observed_customers: 5,
                repeat_customers: 2,
                identified_documents: 20,
                detailed_documents: 20,
                concentration: { '1': '30', '5': '100', '10': '100' },
                accounts: [],
                years: [
                    {
                        period: '2025',
                        actual_start: '2025-12-02',
                        actual_end: '2025-12-31',
                        calendar_start: '2025-01-01',
                        calendar_end: '2025-12-31',
                        selected_days: 30,
                        calendar_days: 365,
                        aggregation_level: 'year',
                        period_completeness: 'partial_period',
                        coverage_status: 'provisional',
                        complete_span: false,
                        net_revenue: '25000.00',
                        gross_revenue: '26000.00',
                        discounts: '1000.00',
                        discount_rate: '3.85',
                        credit_net: '0.00',
                        cogs: '15000.00',
                        gross_profit: '10000.00',
                        gross_margin: '40.00',
                        shipping: '2000.00',
                        after_shipping: '8000.00',
                        after_shipping_margin: '32.00',
                        purchases: 20,
                    },
                ],
                quarters: [],
                months: [
                    {
                        period: '2025-12',
                        actual_start: '2025-12-02',
                        actual_end: '2025-12-31',
                        calendar_start: '2025-12-01',
                        calendar_end: '2025-12-31',
                        selected_days: 30,
                        calendar_days: 31,
                        aggregation_level: 'month',
                        period_completeness: 'partial_period',
                        coverage_status: 'provisional',
                        complete_span: false,
                        net_revenue: '25000.00',
                        gross_revenue: '26000.00',
                        discounts: '1000.00',
                        discount_rate: '3.85',
                        credit_net: '0.00',
                        cogs: '15000.00',
                        gross_profit: '10000.00',
                        gross_margin: '40.00',
                        shipping: '2000.00',
                        after_shipping: '8000.00',
                        after_shipping_margin: '32.00',
                        purchases: 20,
                    },
                ],
                dimensions: {},
                scope: {
                    from: '2025-12-02',
                    to: '2025-12-31',
                    detailed_only: false,
                },
                comparison: null,
            },
            'months',
            'GBP',
        );

        expect(partialExport.filename).toBe(
            'bizmind-period-profitability-months-2025-12-02-to-2025-12-31-partial.csv',
        );
        expect(partialExport.rows[1][1]).toBe(
            '2025-12 (Partial month: 2025-12-02 to 2025-12-31, 30 of 31 days)',
        );
        expect(partialExport.rows[1][2]).toBe('2025-12-02');
        expect(partialExport.rows[1][3]).toBe('2025-12-31');
        expect(partialExport.rows[1][8]).toBe(30);
        expect(partialExport.rows[1][9]).toBe(31);
        expect(partialExport.rows[1][11]).toBe('partial_period');

        const fullExport = buildPeriodProfitabilityExport(
            {
                availability: 'available',
                identifier_sources: [],
                observed_customers: 5,
                repeat_customers: 2,
                identified_documents: 200,
                detailed_documents: 200,
                concentration: { '1': '30', '5': '100', '10': '100' },
                accounts: [],
                years: [
                    {
                        period: '2025',
                        actual_start: '2025-01-01',
                        actual_end: '2025-12-31',
                        calendar_start: '2025-01-01',
                        calendar_end: '2025-12-31',
                        selected_days: 365,
                        calendar_days: 365,
                        aggregation_level: 'year',
                        period_completeness: 'full_period',
                        coverage_status: 'confirmed',
                        complete_span: true,
                        net_revenue: '347356.70',
                        gross_revenue: '377813.46',
                        discounts: '30456.76',
                        discount_rate: '8.06',
                        credit_net: '-5000.00',
                        cogs: '206804.37',
                        gross_profit: '140552.33',
                        gross_margin: '40.46',
                        shipping: '26689.48',
                        after_shipping: '113862.85',
                        after_shipping_margin: '32.78',
                        purchases: 1139,
                    },
                ],
                quarters: [],
                months: [],
                dimensions: {},
                scope: {
                    from: '2025-01-01',
                    to: '2025-12-31',
                    detailed_only: false,
                },
                comparison: null,
            },
            'years',
            'GBP',
        );

        expect(fullExport.filename).toBe(
            'bizmind-period-profitability-years-2025-01-01-to-2025-12-31.csv',
        );
        expect(fullExport.rows[1][1]).toBe('2025 (Full calendar year)');
        expect(fullExport.rows[1][11]).toBe('full_period');
    });
});

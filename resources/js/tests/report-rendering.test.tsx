import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/components/error-boundary';
import { ReportScenarioPlanner } from '@/components/reports/report-scenarios';
import {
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

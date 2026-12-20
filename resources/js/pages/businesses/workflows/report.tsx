import { Link } from '@inertiajs/react';
import {
    ArrowUp,
    BookOpen,
    CheckCircle2,
    Clock,
    Compass,
    FileText,
    ListChecks,
    Printer,
    ShieldCheck,
    UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import AppLogo from '@/components/app-logo';
import DataPage from '@/components/businesses/data-page';
import {
    Section01Cover,
    Section02ExecutiveSummary,
    Section03HealthAssessment,
    Section04DataQuality,
    Section05FinancialAnalysis,
    Section06SalesIntelligence,
    Section07ProductIntelligence,
    Section08MarketingStrategies,
    Section09Swot,
    Section10ForecastOutlook,
    Section11Scenarios,
    Section12RiskRegister,
    Section13Recommendations,
    Section14Roadmap,
    Section15KpiFramework,
    Section16BudgetPlanning,
    Section17DecisionFramework,
    Section18TeamSummary,
    Section19ExecutiveConclusion,
    Section20Appendices,
} from '@/components/reports/report-sections';
import type {
    ConsultancyReport,
    Plan,
    ReportContext,
    ReportViewMode,
} from '@/components/reports/report-types';
import { ErrorBoundary } from '@/components/error-boundary';
import { SummaryPerformance } from '@/components/summary-performance';
import { CustomerIntelligence } from '@/components/customer-intelligence';
import { DocumentPerformance } from '@/components/document-performance';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { evidenceDisplay, exactDecimal, money } from '@/lib/sales-display';
import { workflowTime } from '@/lib/workflow-display';
import type { WorkflowBusiness, WorkflowSummary } from '@/lib/workflow-display';
import './report-print.css';

type TocItem = { id: string; num: string; label: string };

const COMPREHENSIVE_TOC: readonly TocItem[] = [
    { id: 'sec-01-cover', num: '01', label: 'Report Cover' },
    { id: 'sec-02-executive', num: '02', label: 'Executive Summary' },
    { id: 'sec-03-health', num: '03', label: 'Business Health' },
    { id: 'sec-04-data-quality', num: '04', label: 'Data & Capabilities' },
    { id: 'sec-05-financial', num: '05', label: 'Financial Analysis' },
    { id: 'sec-06-sales', num: '06', label: 'Sales & Growth' },
    { id: 'sec-07-products', num: '07', label: 'Product Matrix' },
    { id: 'sec-08-marketing', num: '08', label: 'Marketing Playbooks' },
    { id: 'sec-09-swot', num: '09', label: 'SWOT Analysis' },
    { id: 'sec-10-forecast', num: '10', label: 'Forecast Outlook' },
    { id: 'sec-11-scenarios', num: '11', label: 'Scenarios & Break-Even' },
    { id: 'sec-12-risks', num: '12', label: 'Risk Register' },
    { id: 'sec-13-recommendations', num: '13', label: 'Recommendations' },
    { id: 'sec-14-roadmap', num: '14', label: '30-60-90 Roadmap' },
    { id: 'sec-15-kpis', num: '15', label: 'KPI Framework' },
    { id: 'sec-16-budget', num: '16', label: 'Budget & Resources' },
    { id: 'sec-17-decisions', num: '17', label: 'Decision Rules' },
    { id: 'sec-18-team', num: '18', label: 'AI Workforce Team' },
    { id: 'sec-19-conclusion', num: '19', label: 'Executive Conclusion' },
    { id: 'sec-20-appendices', num: '20', label: 'Evidence & Audit' },
];

const EXECUTIVE_TOC: readonly TocItem[] = [
    { id: 'sec-01-cover', num: '01', label: 'Report Cover' },
    { id: 'sec-02-executive', num: '02', label: 'Executive Summary' },
    { id: 'sec-03-health', num: '03', label: 'Business Health' },
    { id: 'sec-10-forecast', num: '10', label: 'Forecast Outlook' },
];

const ACTION_PLAN_TOC: readonly TocItem[] = [
    { id: 'sec-01-cover', num: '01', label: 'Report Cover' },
    { id: 'sec-13-recommendations', num: '13', label: 'Strategic Playbooks' },
    { id: 'sec-14-roadmap', num: '14', label: '30-60-90 Roadmap' },
    { id: 'sec-15-kpis', num: '15', label: 'KPI Monitoring' },
    { id: 'sec-16-budget', num: '16', label: 'Budget & Resources' },
    { id: 'sec-17-decisions', num: '17', label: 'Decision Rules' },
    { id: 'sec-12-risks', num: '12', label: 'Risk Register' },
];

function cleanFilenamePart(name: string): string {
    return name
        .replace(/[^A-Za-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 40);
}

export default function StrategicPlan({
    business,
    workflow,
    report,
    publishedAt,
    latestRevision,
    jsonExportUrl,
    accountResolutionUrl,
    historicalCalculation,
    correctedDataUrl,
    refreshUrl,
    reportsUrl,
    context,
    analyticsUrl,
    forecastUrl,
    embedded,
}: {
    embedded?: boolean;
    business: WorkflowBusiness;
    workflow: WorkflowSummary;
    report: Plan;
    publishedAt: string;
    latestRevision?: number;
    jsonExportUrl?: string;
    accountResolutionUrl?: string | null;
    historicalCalculation?: boolean;
    correctedDataUrl?: string | null;
    refreshUrl?: string | null;
    reportsUrl: string;
    context: ReportContext;
    analyticsUrl: string;
    forecastUrl: string;
}) {
    const [mode, setMode] = useState<ReportViewMode>('comprehensive');
    const [activeSection, setActiveSection] = useState<string>('sec-01-cover');
    const consultancy = report.consultancy;
    const evidenceItems = report.evidence?.items ?? {};
    const creditNotes = evidenceItems['sales.credit_notes']?.value;
    const signedCreditNet = evidenceItems['sales.signed_credit_net']?.value;

    const toc = useMemo(() => {
        if (mode === 'executive') return EXECUTIVE_TOC;
        if (mode === 'action_plan') return ACTION_PLAN_TOC;
        return COMPREHENSIVE_TOC;
    }, [mode]);

    useEffect(() => {
        if (!consultancy || typeof IntersectionObserver === 'undefined') return;
        const elements = toc
            .map((item) => document.getElementById(item.id))
            .filter((el): el is HTMLElement => el !== null);
        if (elements.length === 0) return;

        const observer = new IntersectionObserver(
            (entries) => {
                const visible = entries
                    .filter((entry) => entry.isIntersecting)
                    .sort(
                        (a, b) =>
                            a.boundingClientRect.top - b.boundingClientRect.top,
                    );
                if (visible[0]?.target?.id) {
                    setActiveSection(visible[0].target.id);
                }
            },
            { rootMargin: '-15% 0px -65% 0px', threshold: 0.05 },
        );

        elements.forEach((el) => observer.observe(el));
        return () => observer.disconnect();
    }, [consultancy, toc]);

    const handlePrint = () => {
        const previousTitle = document.title;
        const dateStamp = (publishedAt || new Date().toISOString()).slice(
            0,
            10,
        );
        const modeTag =
            mode === 'executive'
                ? 'Executive_Overview'
                : mode === 'action_plan'
                  ? 'Action_Plan'
                  : 'Strategic_Business_Report';
        document.title = `${cleanFilenamePart(business.name) || 'BIZMIND'}_${modeTag}_${dateStamp}`;

        const restore = () => {
            document.title = previousTitle;
            window.removeEventListener('afterprint', restore);
        };
        window.addEventListener('afterprint', restore);
        window.print();
        window.setTimeout(restore, 1500);
    };

    const scrollToTop = () => {
        const container = document
            .querySelector('[data-strategic-report]')
            ?.closest('[data-slot="hq-workspace-drawer"]');
        if (container) {
            container.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };

    const isOutdated =
        latestRevision !== undefined && latestRevision > workflow.revision;

    return (
        <div data-strategic-report data-report-mode={mode}>
            <DataPage
                embedded={embedded}
                title={
                    workflow.mode === 'mock'
                        ? 'Mock strategic business report'
                        : consultancy
                          ? 'Strategic business report'
                          : 'Strategic plan'
                }
                description={`${business.name} · Published ${workflowTime(publishedAt)} · Dataset revision ${workflow.revision}`}
                back={{
                    href: reportsUrl,
                    label: embedded ? 'Analysis runs' : 'Strategic reports',
                }}
                actions={
                    <div data-print-hidden className="flex flex-wrap gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <Link href={workflow.url}>Analysis activity</Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                            <Link href={analyticsUrl}>Source analytics</Link>
                        </Button>
                        <Button variant="outline" size="sm" asChild>
                            <Link href={forecastUrl}>Source forecast</Link>
                        </Button>
                        {jsonExportUrl && (
                            <Button variant="outline" size="sm" asChild>
                                <a href={jsonExportUrl}>Export JSON</a>
                            </Button>
                        )}
                        <Button
                            type="button"
                            size="sm"
                            onClick={handlePrint}
                            title="Opens browser print dialog where you can print to A4 or Save as PDF"
                        >
                            <Printer aria-hidden="true" className="size-4" />
                            Print / Save as PDF
                        </Button>
                    </div>
                }
            >
                {correctedDataUrl && (
                    <aside className="pixel-callout pixel-callout-warning flex flex-wrap items-center justify-between gap-3 text-sm">
                        <p>
                            This saved report predates a correction to its
                            source import. Its revenue and cost figures use the
                            original mapping.
                        </p>
                        <Button
                            asChild
                            variant="outline"
                            size="sm"
                            data-print-hidden
                        >
                            <Link href={correctedDataUrl}>
                                View corrected sales analytics
                            </Link>
                        </Button>
                    </aside>
                )}
                {historicalCalculation && (
                    <aside className="pixel-callout pixel-callout-warning flex flex-wrap items-center justify-between gap-3 text-sm">
                        <p>
                            Historical report. The saved evidence uses earlier
                            period and growth rules.
                        </p>
                        {refreshUrl && (
                            <Button
                                asChild
                                size="sm"
                                variant="outline"
                                data-print-hidden
                            >
                                <Link href={refreshUrl}>
                                    Open analysis setup for a corrected report
                                </Link>
                            </Button>
                        )}
                    </aside>
                )}

                {isOutdated && (
                    <aside
                        data-print-hidden
                        className="pixel-callout pixel-callout-warning flex flex-wrap items-center justify-between gap-3 text-sm"
                    >
                        <div>
                            <p className="font-semibold">
                                A newer dataset revision is available
                            </p>
                            <p className="text-muted-foreground">
                                This report uses revision {workflow.revision}.
                                Sales data or reporting coverage has updated to
                                revision {latestRevision}. Run a new analysis to
                                regenerate recommendations on confirmed metrics.
                            </p>
                        </div>
                        {refreshUrl && (
                            <Button asChild variant="outline" size="sm">
                                <Link href={refreshUrl}>
                                    Re-run analysis on latest data
                                </Link>
                            </Button>
                        )}
                    </aside>
                )}

                {consultancy ? (
                    <>
                        {/* View Mode Bar + Compact Section Jump (hidden in print) */}
                        <div
                            data-print-hidden
                            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3"
                        >
                            <div
                                role="tablist"
                                aria-label="Strategic report view mode"
                                className="flex flex-wrap gap-1.5"
                            >
                                {(
                                    [
                                        {
                                            key: 'executive',
                                            label: 'Executive Overview',
                                            icon: (
                                                <FileText className="size-3.5" />
                                            ),
                                        },
                                        {
                                            key: 'comprehensive',
                                            label: 'Comprehensive Report (20 Sections)',
                                            icon: (
                                                <BookOpen className="size-3.5" />
                                            ),
                                        },
                                        {
                                            key: 'action_plan',
                                            label: 'Action Plan & Roadmap',
                                            icon: (
                                                <ListChecks className="size-3.5" />
                                            ),
                                        },
                                    ] as const
                                ).map((tab) => (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        role="tab"
                                        data-report-mode-tab={tab.key}
                                        aria-selected={mode === tab.key}
                                        onClick={() => setMode(tab.key)}
                                        className={
                                            mode === tab.key
                                                ? 'inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs'
                                                : 'inline-flex items-center gap-1.5 rounded-md border bg-muted/30 px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:text-foreground'
                                        }
                                    >
                                        {tab.icon}
                                        {tab.label}
                                    </button>
                                ))}
                            </div>

                            <div className="flex items-center gap-2">
                                <label
                                    htmlFor="report-section-jump"
                                    className="sr-only"
                                >
                                    Jump to report section
                                </label>
                                <select
                                    id="report-section-jump"
                                    value={activeSection}
                                    onChange={(e) => {
                                        const target = document.getElementById(
                                            e.target.value,
                                        );
                                        target?.scrollIntoView({
                                            behavior: 'smooth',
                                            block: 'start',
                                        });
                                        setActiveSection(e.target.value);
                                    }}
                                    className="h-8 rounded-md border bg-background px-2.5 text-xs text-foreground xl:hidden"
                                >
                                    {toc.map((item) => (
                                        <option key={item.id} value={item.id}>
                                            {item.num}. {item.label}
                                        </option>
                                    ))}
                                </select>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={scrollToTop}
                                    className="h-8 px-2 text-xs"
                                    title="Return to top of report"
                                >
                                    <ArrowUp className="size-3.5" />
                                    <span className="hidden sm:inline">
                                        Top
                                    </span>
                                </Button>
                            </div>
                        </div>

                        <div
                            className={
                                embedded
                                    ? 'space-y-5'
                                    : 'grid items-start gap-6 xl:grid-cols-[230px_minmax(0,1fr)]'
                            }
                        >
                            {/* Sticky Desktop Table of Contents (non-embedded full report page) */}
                            {!embedded && (
                                <nav
                                    aria-label="Report table of contents"
                                    data-print-hidden
                                    className="sticky top-16 hidden max-h-[calc(100vh-5rem)] overflow-y-auto rounded-lg border bg-card p-3 xl:block"
                                >
                                    <p className="mb-2 border-b pb-2 font-mono text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                                        Table of Contents
                                    </p>
                                    <ol className="space-y-0.5 text-xs">
                                        {toc.map((item) => {
                                            const active =
                                                activeSection === item.id;
                                            return (
                                                <li key={item.id}>
                                                    <a
                                                        href={`#${item.id}`}
                                                        onClick={() =>
                                                            setActiveSection(
                                                                item.id,
                                                            )
                                                        }
                                                        className={
                                                            active
                                                                ? 'flex items-center gap-2 rounded bg-primary/10 px-2 py-1.5 font-semibold text-primary'
                                                                : 'flex items-center gap-2 rounded px-2 py-1.5 text-muted-foreground transition hover:bg-muted/50 hover:text-foreground'
                                                        }
                                                    >
                                                        <span className="font-mono text-[10px] opacity-75">
                                                            {item.num}
                                                        </span>
                                                        <span className="truncate">
                                                            {item.label}
                                                        </span>
                                                    </a>
                                                </li>
                                            );
                                        })}
                                    </ol>
                                </nav>
                            )}

                            {/* Main Report Body */}
                            <div className="min-w-0 space-y-5">
                                <ErrorBoundary
                                    key={mode}
                                    resetKey={workflow.id}
                                    title="This report view could not be displayed"
                                    description="The saved report and your data are unchanged. Try again, switch view mode, or reload the page."
                                >
                                    <Section01Cover
                                        consultancy={consultancy}
                                        workflow={workflow}
                                        publishedAt={publishedAt}
                                    />
                                    {report.evidence?.quality
                                        ?.simulated_data && (
                                        <p className="rounded-sm border p-3 text-sm">
                                            This report uses simulated or sample
                                            sales data.
                                        </p>
                                    )}
                                    <SummaryPerformance
                                        data={consultancy.summary_performance}
                                        currency={context.currency}
                                        compact={mode !== 'comprehensive'}
                                    />
                                    <DocumentPerformance
                                        dimensions={
                                            mode === 'comprehensive'
                                                ? consultancy.transaction_dimensions
                                                : undefined
                                        }
                                        currency={context.currency}
                                        creditNotes={
                                            typeof creditNotes === 'number'
                                                ? creditNotes
                                                : null
                                        }
                                        signedCreditNet={
                                            typeof signedCreditNet === 'string'
                                                ? signedCreditNet
                                                : null
                                        }
                                    />

                                    {(mode === 'comprehensive' ||
                                        mode === 'executive') && (
                                        <>
                                            <Section02ExecutiveSummary
                                                consultancy={consultancy}
                                                plan={report}
                                                items={evidenceItems}
                                                compact={mode === 'executive'}
                                            />
                                            {mode === 'executive' ? (
                                                <section
                                                    id="sec-03-health"
                                                    className="space-y-2 rounded-md border bg-card p-4"
                                                >
                                                    <h2 className="font-semibold">
                                                        Business health and what
                                                        to measure
                                                    </h2>
                                                    {consultancy.health_assessment
                                                        .slice(0, 3)
                                                        .map((item) => (
                                                            <p
                                                                key={
                                                                    item.category
                                                                }
                                                                className="text-sm"
                                                            >
                                                                <strong>
                                                                    {
                                                                        item.category
                                                                    }{' '}
                                                                    ·{' '}
                                                                    {
                                                                        item.status
                                                                    }
                                                                </strong>
                                                                .{' '}
                                                                {item.evidence}
                                                            </p>
                                                        ))}
                                                    {consultancy
                                                        .recommendations[0]
                                                        ?.measurable_objectives[0] && (
                                                        <p className="text-sm">
                                                            First checkpoint
                                                            metric:{' '}
                                                            {consultancy.recommendations[0].measurable_objectives[0].replace(
                                                                /\.+$/,
                                                                '',
                                                            )}
                                                            .
                                                        </p>
                                                    )}
                                                </section>
                                            ) : (
                                                <Section03HealthAssessment
                                                    consultancy={consultancy}
                                                    items={evidenceItems}
                                                />
                                            )}
                                        </>
                                    )}
                                    {mode === 'comprehensive' &&
                                        consultancy.comparison_scopes && (
                                            <section
                                                className="space-y-1 rounded-md border p-4 text-sm"
                                                aria-label="Analysis periods"
                                            >
                                                <h2 className="font-semibold">
                                                    Analysis periods
                                                </h2>
                                                {Object.entries({
                                                    primary:
                                                        'Primary reporting period',
                                                    previous:
                                                        'Previous comparison window',
                                                    history:
                                                        'Historical dataset context',
                                                    forecast_training:
                                                        'Forecast training history',
                                                    forecast_validation:
                                                        'Forecast validation window',
                                                    forecast_projection:
                                                        'Forecast projection horizon',
                                                    latest_actuals:
                                                        'Latest actuals available',
                                                }).map(([key, label]) => {
                                                    const scope =
                                                        consultancy
                                                            .comparison_scopes?.[
                                                            key
                                                        ];
                                                    if (
                                                        !scope &&
                                                        key !== 'primary' &&
                                                        key !== 'previous' &&
                                                        key !== 'history' &&
                                                        key !==
                                                            'forecast_training'
                                                    ) {
                                                        return null;
                                                    }
                                                    const span =
                                                        scope?.from && scope.to
                                                            ? `${scope.from} to ${scope.to}`
                                                            : scope?.date
                                                              ? `${scope.date}${scope.as_of ? ` (as of ${scope.as_of})` : ''}`
                                                              : 'Unavailable';
                                                    return (
                                                        <p key={key}>
                                                            {label} · {span}
                                                        </p>
                                                    );
                                                })}
                                            </section>
                                        )}
                                    {mode === 'comprehensive' &&
                                        consultancy.customer_capabilities && (
                                            <p className="text-sm text-muted-foreground">
                                                Source-scoped accounts and
                                                repeat purchases ·{' '}
                                                {
                                                    consultancy
                                                        .customer_capabilities
                                                        .pseudonymous_accounts
                                                }
                                                . Historical inactivity ·{' '}
                                                {
                                                    consultancy
                                                        .customer_capabilities
                                                        .historical_inactivity
                                                }
                                                . Demographics are unavailable.
                                                Reasons for inactivity and
                                                permanent churn remain
                                                unverified.
                                            </p>
                                        )}
                                    {(mode === 'comprehensive' ||
                                        (mode === 'executive' &&
                                            !consultancy.customer_capabilities)) && (
                                        <CustomerIntelligence
                                            data={
                                                consultancy.historical_context
                                                    ?.customers ??
                                                consultancy.customer_intelligence
                                            }
                                            historical={
                                                !!consultancy.historical_context
                                                    ?.customers
                                            }
                                            defaultCollapsed={
                                                !!consultancy.historical_context
                                                    ?.customers &&
                                                !consultancy.cover.is_undated &&
                                                consultancy.cover.period_days >
                                                    0 &&
                                                consultancy.cover.period_days <=
                                                    45
                                            }
                                            accountResolutionUrl={
                                                accountResolutionUrl
                                            }
                                            model={consultancy.operating_model}
                                            currency={context.currency}
                                            compact={mode === 'executive'}
                                            scenarios={
                                                consultancy.customer_scenarios
                                            }
                                        />
                                    )}

                                    {mode === 'comprehensive' && (
                                        <Section04DataQuality
                                            consultancy={consultancy}
                                        />
                                    )}

                                    {mode === 'comprehensive' && (
                                        <Section05FinancialAnalysis
                                            consultancy={consultancy}
                                            currency={context.currency}
                                        />
                                    )}

                                    {mode === 'comprehensive' && (
                                        <>
                                            <Section06SalesIntelligence
                                                consultancy={consultancy}
                                                currency={context.currency}
                                            />
                                            <Section07ProductIntelligence
                                                consultancy={consultancy}
                                                currency={context.currency}
                                            />
                                            <Section08MarketingStrategies
                                                consultancy={consultancy}
                                                items={evidenceItems}
                                            />
                                            <Section09Swot
                                                consultancy={consultancy}
                                                items={evidenceItems}
                                            />
                                        </>
                                    )}

                                    {(mode === 'comprehensive' ||
                                        mode === 'executive') && (
                                        <Section10ForecastOutlook
                                            consultancy={consultancy}
                                            context={context}
                                            compact={mode === 'executive'}
                                        />
                                    )}

                                    {mode === 'comprehensive' && (
                                        <Section11Scenarios
                                            consultancy={consultancy}
                                            currency={context.currency}
                                        />
                                    )}

                                    {(mode === 'comprehensive' ||
                                        mode === 'action_plan') && (
                                        <Section12RiskRegister
                                            consultancy={consultancy}
                                        />
                                    )}

                                    {mode !== 'executive' && (
                                        <Section13Recommendations
                                            consultancy={consultancy}
                                            items={evidenceItems}
                                            expandAllDefault={
                                                mode === 'action_plan'
                                            }
                                        />
                                    )}
                                    {mode === 'action_plan' && (
                                        <PrintedActions
                                            consultancy={consultancy}
                                        />
                                    )}

                                    {(mode === 'comprehensive' ||
                                        mode === 'action_plan') && (
                                        <>
                                            <Section14Roadmap
                                                consultancy={consultancy}
                                            />
                                            <Section15KpiFramework
                                                consultancy={consultancy}
                                            />
                                            <Section16BudgetPlanning
                                                consultancy={consultancy}
                                            />
                                            <Section17DecisionFramework
                                                consultancy={consultancy}
                                            />
                                        </>
                                    )}

                                    {mode === 'comprehensive' && (
                                        <Section18TeamSummary
                                            consultancy={consultancy}
                                        />
                                    )}

                                    {mode === 'comprehensive' && (
                                        <Section19ExecutiveConclusion
                                            consultancy={consultancy}
                                        />
                                    )}

                                    {mode === 'comprehensive' && (
                                        <ErrorBoundary
                                            compact
                                            resetKey={workflow.id}
                                            title="Evidence & audit appendix unavailable"
                                            description="The rest of the report is still available. Try again or reload the page."
                                        >
                                            <Section20Appendices
                                                consultancy={consultancy}
                                                plan={report}
                                                workflow={workflow}
                                                context={context}
                                            />
                                        </ErrorBoundary>
                                    )}
                                </ErrorBoundary>
                            </div>
                        </div>
                    </>
                ) : (
                    <LegacyReportView
                        business={business}
                        workflow={workflow}
                        report={report}
                        context={context}
                    />
                )}
            </DataPage>
        </div>
    );
}

function PrintedActions({ consultancy }: { consultancy: ConsultancyReport }) {
    const recommendations = new Map(
        consultancy.recommendations.map((item) => [item.id, item]),
    );
    return (
        <section data-action-plan-print className="hidden print:block">
            <h2 className="font-semibold">Management action plan</h2>
            {consultancy.roadmap_30_60_90.map((phase) => (
                <div key={phase.phase} className="mt-3">
                    <h3 data-print-keep-next className="font-semibold">
                        {phase.phase} — {phase.theme}
                    </h3>
                    {phase.actions.length === 0 ? (
                        <p className="text-xs text-muted-foreground">
                            {phase.phase_note ??
                                'No additional initiatives justified for this phase based on current dataset evidence.'}
                        </p>
                    ) : (
                        <table
                            data-print-action-table
                            className="w-full text-left [&_td]:p-2 [&_th]:p-2"
                        >
                            <thead>
                                <tr>
                                    <th>Action and steps</th>
                                    <th>Owner and timing</th>
                                    <th>Measure and decision</th>
                                </tr>
                            </thead>
                            <tbody>
                                {phase.actions.map((action) => {
                                    const recommendation = recommendations.get(
                                        action.recommendation_id,
                                    );
                                    return (
                                        <tr
                                            key={action.title}
                                            className="border-t align-top"
                                        >
                                            <td>
                                                <strong>{action.title}</strong>
                                                <ul className="list-disc pl-4">
                                                    {action.tasks.map(
                                                        (task) => (
                                                            <li key={task}>
                                                                {task}
                                                            </li>
                                                        ),
                                                    )}
                                                </ul>
                                            </td>
                                            <td>
                                                {action.owner}
                                                <br />
                                                {action.start} · {action.target}
                                                <br />
                                                {action.dependencies}
                                                <br />
                                                {recommendation?.budget}
                                            </td>
                                            <td>
                                                {action.kpi_ref}
                                                <br />
                                                {recommendation?.decision_rule ??
                                                    action.success_criteria}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            ))}
        </section>
    );
}

/* ============================================================================
 * BACKWARD-COMPATIBLE FALLBACK FOR HISTORICAL strategic-plan-v2 RECORDS
 * ========================================================================== */
const panel = 'space-y-4 pixel-panel p-4 md:p-5';
const decimal = (value: string | null, suffix = '') =>
    value === null ? 'Unavailable' : exactDecimal(value) + suffix;
const findings: Record<string, string> = {
    track_sales: 'Track the weekly revenue baseline',
    review_cost_coverage: 'Audit sales and cost coverage',
    track_forecast: 'Review actual revenue against the forecast',
    track_gross_profit: 'Review gross profit alongside revenue',
    test_product_visibility: 'Initial product visibility experiment',
    compare_product_visibility: 'Revised product visibility experiment',
    measure_order_baseline: 'Record a baseline before changing promotions',
};

function priorityTone(priority: string) {
    const p = priority.toLowerCase();
    if (p === 'high' || p === 'critical') return 'warning' as const;
    if (p === 'low') return 'neutral' as const;
    return 'info' as const;
}

function LegacyReportView({
    business,
    workflow,
    report,
    context,
}: {
    business: WorkflowBusiness;
    workflow: WorkflowSummary;
    report: Plan;
    context: ReportContext;
}) {
    const { items, quality } = report.evidence;
    const { sales, forecast, currency } = context;
    const hasRange = forecast.projection.some(
        (week) => week.lower !== null && week.upper !== null,
    );
    const growthDisplay =
        sales.growth !== null
            ? `${Number(sales.growth) > 0 ? '+' : ''}${exactDecimal(sales.growth)}%`
            : sales.provisionalGrowth !== undefined &&
                sales.provisionalGrowth !== null
              ? `${Number(sales.provisionalGrowth) > 0 ? '+' : ''}${exactDecimal(sales.provisionalGrowth)}% (Provisional)`
              : sales.growthStatus === 'new_revenue'
                ? 'New revenue'
                : sales.growthStatus === 'incomparable'
                  ? 'Withheld (unequal coverage)'
                  : sales.growthStatus === 'insufficient'
                    ? 'Withheld (incomplete coverage)'
                    : 'Unavailable';

    return (
        <>
            <div className="hidden items-center justify-between border-b pb-3 print:flex">
                <AppLogo variant="mono" size="sm" />
                <span className="font-mono text-xs text-muted-foreground">
                    {business.name} · Revision {workflow.revision}
                </span>
            </div>
            <section className={panel} aria-labelledby="executive-summary">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                    <h2
                        className="text-lg font-semibold"
                        id="executive-summary"
                    >
                        Executive summary
                    </h2>
                    <span className="font-mono text-xs text-muted-foreground">
                        Analysis #{workflow.id} · {workflow.model} ·{' '}
                        {workflow.period?.label
                            ? `${workflow.period.label} · `
                            : ''}
                        {context.from} to {context.to} ({context.timezone})
                    </span>
                </div>
                <p className="text-sm leading-relaxed">{report.summary}</p>
                {report.readiness && (
                    <div className="space-y-2.5 rounded-md border bg-muted/35 p-4 text-sm">
                        <h3 className="flex items-center gap-2 font-semibold">
                            <ShieldCheck
                                aria-hidden="true"
                                className="size-4 text-primary"
                            />
                            {report.readiness.title}
                        </h3>
                        {report.readiness.checks.length > 0 && (
                            <ul className="space-y-1.5 pl-1">
                                {report.readiness.checks.map((check) => (
                                    <li
                                        key={check}
                                        className="flex items-start gap-2"
                                    >
                                        <CheckCircle2
                                            aria-hidden="true"
                                            className="mt-0.5 size-4 shrink-0 text-primary"
                                        />
                                        <span>{check}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </section>

            <section className={panel} aria-labelledby="report-financials">
                <h2 id="report-financials" className="text-lg font-semibold">
                    Sales and financial performance
                </h2>
                <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-3">
                    {[
                        [
                            'Recorded net revenue',
                            money(sales.revenue, currency),
                        ],
                        [
                            'Sales transactions',
                            sales.transactions === null
                                ? 'Unavailable'
                                : new Intl.NumberFormat().format(
                                      sales.transactions,
                                  ),
                        ],
                        ['Average transaction', money(sales.average, currency)],
                        ['Revenue growth', growthDisplay],
                        ['Gross profit', money(sales.grossProfit, currency)],
                        ['Gross margin', decimal(sales.grossMargin, '%')],
                    ].map(([label, value]) => (
                        <div
                            key={label}
                            className="rounded-md border bg-muted/25 p-3"
                        >
                            <dt className="text-xs text-muted-foreground">
                                {label}
                            </dt>
                            <dd className="mt-1 text-base font-semibold tabular-nums">
                                {value}
                            </dd>
                        </div>
                    ))}
                </dl>
                {(sales.growthStatus === 'incomparable' ||
                    sales.growthStatus === 'insufficient' ||
                    sales.growthStatus === 'unavailable') &&
                    sales.growthDetail && (
                        <p className="pixel-callout pixel-callout-warning mt-3 text-sm">
                            {sales.growthDetail}
                        </p>
                    )}
            </section>

            <section className={panel} aria-labelledby="strategic-actions">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3">
                    <h2
                        id="strategic-actions"
                        className="text-lg font-semibold"
                    >
                        Prioritized actions
                    </h2>
                    <span className="font-mono text-xs text-muted-foreground">
                        {report.actions.length}{' '}
                        {report.actions.length === 1 ? 'action' : 'actions'}
                    </span>
                </div>
                {report.actions.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        No recommendations passed review.
                    </p>
                ) : (
                    <ol className="space-y-4">
                        {report.actions.map((action, index) => (
                            <li
                                key={action.id ?? action.action}
                                id={
                                    action.id
                                        ? 'action-' + action.id
                                        : undefined
                                }
                                data-print-action
                                className="space-y-3 rounded-md border bg-card p-4"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-3">
                                    <div className="flex items-start gap-2.5">
                                        <span className="grid size-6 shrink-0 place-items-center rounded-sm bg-primary font-mono text-xs font-semibold text-primary-foreground">
                                            {index + 1}
                                        </span>
                                        <div>
                                            <h3 className="text-base font-semibold">
                                                {action.action}
                                            </h3>
                                            <p className="mt-1 text-sm text-muted-foreground">
                                                {action.objective}.
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        <StatusBadge
                                            label={
                                                action.stage ??
                                                `${action.priority} priority`
                                            }
                                            tone={priorityTone(action.priority)}
                                        />
                                        <StatusBadge
                                            label={`${action.effort} effort`}
                                            tone="neutral"
                                        />
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-muted-foreground">
                                    {action.owner && (
                                        <span className="inline-flex items-center gap-1.5">
                                            <UserCheck className="size-3.5 text-primary" />
                                            <strong className="font-medium text-foreground">
                                                Suggested owner:
                                            </strong>{' '}
                                            {action.owner}
                                        </span>
                                    )}
                                    <span className="inline-flex items-center gap-1.5">
                                        <Clock className="size-3.5 text-primary" />
                                        {action.timeline}
                                    </span>
                                </div>
                                <ol className="list-decimal space-y-1.5 pl-5 text-sm">
                                    {action.steps.map((step) => (
                                        <li key={step}>{step}</li>
                                    ))}
                                </ol>
                                {action.decision && (
                                    <div className="pixel-callout pixel-callout-info text-sm">
                                        <p className="flex items-center gap-1.5 font-semibold">
                                            <Compass className="size-4 text-primary" />
                                            Decision rule
                                        </p>
                                        <p className="mt-1">
                                            {action.decision}
                                        </p>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ol>
                )}
            </section>

            {forecast.projection.length > 0 && (
                <section className={panel} aria-labelledby="report-forecast">
                    <h2 id="report-forecast" className="text-lg font-semibold">
                        Revenue forecast
                    </h2>
                    <div
                        data-print-scroll
                        className="overflow-x-auto rounded-md border"
                    >
                        <table className="w-full text-left text-sm [&_td]:p-2.5 [&_th]:p-2.5">
                            <thead className="bg-muted/60">
                                <tr>
                                    <th scope="col">Period</th>
                                    <th scope="col" className="text-right">
                                        Projected revenue
                                    </th>
                                    {hasRange && (
                                        <th scope="col" className="text-right">
                                            Historical error range
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody>
                                {forecast.projection.map((week) => (
                                    <tr key={week.from} className="border-t">
                                        <th scope="row" className="font-medium">
                                            {week.from} to {week.to}
                                        </th>
                                        <td className="text-right tabular-nums">
                                            {money(week.value, currency)}
                                        </td>
                                        {hasRange && (
                                            <td className="text-right tabular-nums">
                                                {money(week.lower, currency)} to{' '}
                                                {money(week.upper, currency)}
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            <section className={panel} aria-labelledby="strategic-evidence">
                <h2 id="strategic-evidence" className="text-lg font-semibold">
                    Source evidence and limitations
                </h2>
                <p className="text-sm">
                    Recorded sales cover{' '}
                    {quality.recorded_days ?? quality.confirmed_days} of{' '}
                    {quality.days} days; completeness is confirmed for{' '}
                    {quality.confirmed_days} of {quality.days} days.
                </p>
                <dl className="divide-y rounded-md border px-3">
                    {Object.entries(items).map(([id, item]) => (
                        <div
                            key={id}
                            id={`evidence-${id}`}
                            className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2 text-sm"
                        >
                            <dt className="font-medium">
                                {typeof item?.label === 'string'
                                    ? item.label
                                    : id}
                            </dt>
                            <dd className="font-mono text-xs tabular-nums">
                                {evidenceDisplay(item?.value, item?.unit)}
                            </dd>
                        </div>
                    ))}
                </dl>
            </section>

            <section className={panel} aria-labelledby="strategic-review">
                <h2 id="strategic-review" className="text-lg font-semibold">
                    Review outcome
                </h2>
                <p className="text-sm">
                    {report.review.accepted.length} findings accepted after{' '}
                    {workflow.review_round} revision rounds.
                </p>
                {report.review.rejected.length > 0 && (
                    <ul className="list-disc pl-5 text-sm">
                        {report.review.rejected.map((id) => (
                            <li key={id}>
                                {findings[id] ?? id} was excluded from the plan.
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </>
    );
}

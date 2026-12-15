import {
    BarController,
    BarElement,
    CategoryScale,
    Chart,
    Legend,
    LinearScale,
    Tooltip,
} from 'chart.js';
import { useEffect, useRef, useState } from 'react';
import { money } from '@/lib/sales-display';
import type {
    CategorySummaryItem,
    MonthlyPoint,
    ProductMatrixItem,
    ScenarioItem,
    WeekdayDay,
    WeeklyPoint,
} from './report-types';

Chart.register(
    BarController,
    BarElement,
    CategoryScale,
    LinearScale,
    Tooltip,
    Legend,
);

function useDarkMode(): boolean {
    const [dark, setDark] = useState(() =>
        typeof document !== 'undefined'
            ? document.documentElement.classList.contains('dark')
            : false,
    );

    useEffect(() => {
        if (typeof document === 'undefined') return;
        const root = document.documentElement;
        const observer = new MutationObserver(() => {
            setDark(root.classList.contains('dark'));
        });
        observer.observe(root, {
            attributes: true,
            attributeFilter: ['class'],
        });
        return () => observer.disconnect();
    }, []);

    return dark;
}

function getPalette(element: HTMLCanvasElement, dark: boolean) {
    const styles = getComputedStyle(element);
    return {
        text: styles.getPropertyValue('--muted-foreground').trim() || '#566059',
        grid: styles.getPropertyValue('--border').trim() || '#dbe2db',
        primary: styles.getPropertyValue('--chart-1').trim() || '#2f6f4e',
        secondary: styles.getPropertyValue('--chart-2').trim() || '#4f799c',
        accent: dark ? '#c9a476' : '#a88459',
        muted: dark ? '#636d66' : '#9aa69d',
        tooltipBg: dark ? '#242723' : '#262b26',
        tooltipBorder: dark ? '#444941' : '#4a5049',
    };
}

const compactFormat = new Intl.NumberFormat(undefined, { notation: 'compact' });

export function RevenueTrendChart({
    monthly,
    weekly,
    currency,
}: {
    monthly: MonthlyPoint[];
    weekly: WeeklyPoint[];
    currency: string;
}) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const dark = useDarkMode();
    const useMonthly = monthly.length >= 2;
    const hasProfit =
        useMonthly && monthly.some((point) => point.gross_profit !== null);

    useEffect(() => {
        const element = canvas.current;
        if (!element || (!useMonthly && weekly.length < 2)) return;

        const p = getPalette(element, dark);
        const labels = useMonthly
            ? monthly.map((m) => m.month)
            : weekly.map((w) => w.week_start);
        const revenues = useMonthly
            ? monthly.map((m) => Number(m.revenue))
            : weekly.map((w) => Number(w.revenue));

        const datasets = [
            {
                label: 'Net revenue',
                data: revenues,
                backgroundColor: p.primary,
                borderRadius: 3,
                maxBarThickness: 34,
            },
            ...(hasProfit
                ? [
                      {
                          label: 'Gross profit',
                          data: monthly.map((m) =>
                              m.gross_profit === null
                                  ? null
                                  : Number(m.gross_profit),
                          ),
                          backgroundColor: p.secondary,
                          borderRadius: 3,
                          maxBarThickness: 34,
                      },
                  ]
                : []),
        ];

        const chart = new Chart(element, {
            type: 'bar',
            data: { labels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                interaction: { intersect: false, mode: 'index' },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: {
                            color: p.text,
                            maxRotation: 0,
                            autoSkip: true,
                        },
                    },
                    y: {
                        beginAtZero: true,
                        grid: { color: p.grid },
                        ticks: {
                            color: p.text,
                            maxTicksLimit: 6,
                            callback: (val) =>
                                compactFormat.format(Number(val)),
                        },
                    },
                },
                plugins: {
                    legend: {
                        display: hasProfit,
                        position: 'top',
                        align: 'end',
                        labels: {
                            color: p.text,
                            boxWidth: 12,
                            font: { size: 11 },
                        },
                    },
                    tooltip: {
                        backgroundColor: p.tooltipBg,
                        borderColor: p.tooltipBorder,
                        borderWidth: 1,
                        padding: 10,
                        callbacks: {
                            label: (ctx) =>
                                `${ctx.dataset.label}: ${money(ctx.parsed.y === null ? null : String(ctx.parsed.y), currency)}`,
                        },
                    },
                },
            },
        });

        return () => chart.destroy();
    }, [monthly, weekly, useMonthly, hasProfit, currency, dark]);

    if (!useMonthly && weekly.length < 2) {
        return null;
    }

    return (
        <div
            className="rounded-md border bg-card p-3.5"
            data-print-avoid
            aria-label="Revenue trend chart"
        >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {useMonthly
                        ? 'Monthly Net Revenue & Gross Profit Trend'
                        : 'Weekly Net Revenue Trend'}
                </p>
                <span className="font-mono text-[11px] text-muted-foreground">
                    {useMonthly
                        ? `${monthly.length} months`
                        : `${weekly.length} weeks`}{' '}
                    ({currency})
                </span>
            </div>
            <div className="h-56 w-full">
                <canvas ref={canvas} />
            </div>
        </div>
    );
}

export function WeekdayDemandChart({
    days,
    strongest,
    weakest,
    currency,
}: {
    days: WeekdayDay[];
    strongest?: string | null;
    weakest?: string | null;
    currency: string;
}) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const dark = useDarkMode();

    useEffect(() => {
        const element = canvas.current;
        if (!element || days.length === 0) return;

        const p = getPalette(element, dark);
        const chart = new Chart(element, {
            type: 'bar',
            data: {
                labels: days.map((d) => d.weekday.slice(0, 3)),
                datasets: [
                    {
                        label: 'Average daily net revenue',
                        data: days.map((d) =>
                            d.average_revenue === null
                                ? null
                                : Number(d.average_revenue),
                        ),
                        backgroundColor: days.map((d) => {
                            if (d.weekday === strongest) return p.primary;
                            if (d.weekday === weakest) return p.accent;
                            return p.secondary;
                        }),
                        borderRadius: 3,
                        maxBarThickness: 36,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                scales: {
                    x: { grid: { display: false }, ticks: { color: p.text } },
                    y: {
                        beginAtZero: true,
                        grid: { color: p.grid },
                        ticks: {
                            color: p.text,
                            maxTicksLimit: 5,
                            callback: (v) => compactFormat.format(Number(v)),
                        },
                    },
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: p.tooltipBg,
                        borderColor: p.tooltipBorder,
                        borderWidth: 1,
                        callbacks: {
                            label: (ctx) => {
                                const day = days[ctx.dataIndex];
                                const val =
                                    day?.average_revenue === null
                                        ? 'Unavailable'
                                        : money(day.average_revenue, currency);
                                return `${day.weekday}: ${val} (${day.observations} days)`;
                            },
                        },
                    },
                },
            },
        });

        return () => chart.destroy();
    }, [days, strongest, weakest, currency, dark]);

    if (days.length === 0) return null;

    return (
        <div
            className="rounded-md border bg-card p-3.5"
            data-print-avoid
            aria-label="Weekday demand chart"
        >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Average Net Revenue by Day of Week
                </p>
                <span className="font-mono text-[11px] text-muted-foreground">
                    Strongest: {strongest ?? 'n/a'} · Slowest:{' '}
                    {weakest ?? 'n/a'}
                </span>
            </div>
            <div className="h-48 w-full">
                <canvas ref={canvas} />
            </div>
        </div>
    );
}

export function ProductPerformanceChart({
    products,
    currency,
}: {
    products: ProductMatrixItem[];
    currency: string;
}) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const dark = useDarkMode();
    const top = products.slice(0, 8);
    const hasProfit = top.some((item) => item.gross_profit !== null);

    useEffect(() => {
        const element = canvas.current;
        if (!element || top.length === 0) return;

        const p = getPalette(element, dark);
        const labels = top.map((item) =>
            item.name.length > 26 ? `${item.name.slice(0, 24)}…` : item.name,
        );
        const datasets = [
            {
                label: 'Net revenue',
                data: top.map((item) => Number(item.revenue)),
                backgroundColor: p.primary,
                borderRadius: 3,
                maxBarThickness: 18,
            },
            ...(hasProfit
                ? [
                      {
                          label: 'Gross profit',
                          data: top.map((item) =>
                              item.gross_profit === null
                                  ? null
                                  : Number(item.gross_profit),
                          ),
                          backgroundColor: p.secondary,
                          borderRadius: 3,
                          maxBarThickness: 18,
                      },
                  ]
                : []),
        ];

        const chart = new Chart(element, {
            type: 'bar',
            data: { labels, datasets },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                scales: {
                    x: {
                        beginAtZero: true,
                        grid: { color: p.grid },
                        ticks: {
                            color: p.text,
                            maxTicksLimit: 5,
                            callback: (v) => compactFormat.format(Number(v)),
                        },
                    },
                    y: {
                        grid: { display: false },
                        ticks: { color: p.text, font: { size: 11 } },
                    },
                },
                plugins: {
                    legend: {
                        display: hasProfit,
                        position: 'top',
                        align: 'end',
                        labels: {
                            color: p.text,
                            boxWidth: 12,
                            font: { size: 11 },
                        },
                    },
                    tooltip: {
                        backgroundColor: p.tooltipBg,
                        borderColor: p.tooltipBorder,
                        borderWidth: 1,
                        callbacks: {
                            label: (ctx) =>
                                `${ctx.dataset.label}: ${money(ctx.parsed.x === null ? null : String(ctx.parsed.x), currency)}`,
                        },
                    },
                },
            },
        });

        return () => chart.destroy();
    }, [top, hasProfit, currency, dark]);

    if (top.length === 0) return null;

    return (
        <div
            className="rounded-md border bg-card p-3.5"
            data-print-avoid
            aria-label="Top products revenue and gross profit chart"
        >
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Top Products: Net Revenue {hasProfit ? 'vs. Gross Profit' : ''}
            </p>
            <div
                style={{ height: Math.max(190, top.length * 32) }}
                className="w-full"
            >
                <canvas ref={canvas} />
            </div>
        </div>
    );
}

export function CategoryShareChart({
    categories,
    currency,
}: {
    categories: CategorySummaryItem[];
    currency: string;
}) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const dark = useDarkMode();
    const top = categories.slice(0, 7);

    useEffect(() => {
        const element = canvas.current;
        if (!element || top.length < 2) return;

        const p = getPalette(element, dark);
        const chart = new Chart(element, {
            type: 'bar',
            data: {
                labels: top.map((c) => c.name),
                datasets: [
                    {
                        label: 'Revenue share (%)',
                        data: top.map((c) => Number(c.revenue_share_pct ?? 0)),
                        backgroundColor: p.secondary,
                        borderRadius: 3,
                        maxBarThickness: 22,
                    },
                ],
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                scales: {
                    x: {
                        beginAtZero: true,
                        max: 100,
                        grid: { color: p.grid },
                        ticks: {
                            color: p.text,
                            callback: (v) => `${v}%`,
                        },
                    },
                    y: {
                        grid: { display: false },
                        ticks: { color: p.text, font: { size: 11 } },
                    },
                },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: p.tooltipBg,
                        borderColor: p.tooltipBorder,
                        borderWidth: 1,
                        callbacks: {
                            label: (ctx) => {
                                const c = top[ctx.dataIndex];
                                const margin = c.gross_margin_pct
                                    ? ` · ${c.gross_margin_pct}% gross margin`
                                    : '';
                                return `${c.revenue_share_pct}% share · ${money(c.revenue, currency)}${margin}`;
                            },
                        },
                    },
                },
            },
        });

        return () => chart.destroy();
    }, [top, currency, dark]);

    if (top.length < 2) return null;

    return (
        <div
            className="rounded-md border bg-card p-3.5"
            data-print-avoid
            aria-label="Category revenue share chart"
        >
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Category Revenue Share (%)
            </p>
            <div
                style={{ height: Math.max(170, top.length * 30) }}
                className="w-full"
            >
                <canvas ref={canvas} />
            </div>
        </div>
    );
}

export function ScenarioComparisonChart({
    items,
    currency,
}: {
    items: ScenarioItem[];
    currency: string;
}) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const dark = useDarkMode();
    const hasProfit = items.some((i) => i.monthly_gross_profit !== null);

    useEffect(() => {
        const element = canvas.current;
        if (!element || items.length === 0) return;

        const p = getPalette(element, dark);
        const labels = items.map((i) =>
            i.key === 'conservative'
                ? 'Conservative'
                : i.key === 'baseline'
                  ? 'Baseline'
                  : 'Growth',
        );

        const datasets = [
            {
                label: 'Monthly net revenue',
                data: items.map((i) => Number(i.monthly_revenue)),
                backgroundColor: p.primary,
                borderRadius: 3,
                maxBarThickness: 40,
            },
            ...(hasProfit
                ? [
                      {
                          label: 'Monthly gross profit',
                          data: items.map((i) =>
                              i.monthly_gross_profit === null
                                  ? null
                                  : Number(i.monthly_gross_profit),
                          ),
                          backgroundColor: p.secondary,
                          borderRadius: 3,
                          maxBarThickness: 40,
                      },
                  ]
                : []),
        ];

        const chart = new Chart(element, {
            type: 'bar',
            data: { labels, datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                scales: {
                    x: { grid: { display: false }, ticks: { color: p.text } },
                    y: {
                        beginAtZero: true,
                        grid: { color: p.grid },
                        ticks: {
                            color: p.text,
                            maxTicksLimit: 5,
                            callback: (v) => compactFormat.format(Number(v)),
                        },
                    },
                },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top',
                        align: 'end',
                        labels: {
                            color: p.text,
                            boxWidth: 12,
                            font: { size: 11 },
                        },
                    },
                    tooltip: {
                        backgroundColor: p.tooltipBg,
                        borderColor: p.tooltipBorder,
                        borderWidth: 1,
                        callbacks: {
                            label: (ctx) =>
                                `${ctx.dataset.label}: ${money(ctx.parsed.y === null ? null : String(ctx.parsed.y), currency)}`,
                        },
                    },
                },
            },
        });

        return () => chart.destroy();
    }, [items, hasProfit, currency, dark]);

    if (items.length === 0) return null;

    return (
        <div
            className="rounded-md border bg-card p-3.5"
            data-print-avoid
            aria-label="Scenario comparison chart"
        >
            <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Monthly Scenario Comparison (Hypothetical Planning)
            </p>
            <div className="h-48 w-full">
                <canvas ref={canvas} />
            </div>
        </div>
    );
}

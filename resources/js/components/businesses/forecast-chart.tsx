import {
    CategoryScale,
    Chart,
    Filler,
    LinearScale,
    LineController,
    LineElement,
    PointElement,
    Tooltip,
} from 'chart.js';
import { useEffect, useRef, useState } from 'react';
import { money } from '@/lib/sales-display';

Chart.register(
    CategoryScale,
    Filler,
    LinearScale,
    LineController,
    LineElement,
    PointElement,
    Tooltip,
);

export type ForecastPoint = {
    week: string;
    actual: string | null;
    forecast: string | null;
    lower: string | null;
    upper: string | null;
};

const dayFormat = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
});
const compact = new Intl.NumberFormat(undefined, { notation: 'compact' });

export default function ForecastChart({
    points,
    currency,
    hasRange,
    recorded = false,
}: {
    points: ForecastPoint[];
    currency: string;
    hasRange: boolean;
    recorded?: boolean;
}) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const [dark, setDark] = useState(() =>
        typeof document !== 'undefined'
            ? document.documentElement.classList.contains('dark')
            : false,
    );

    useEffect(() => {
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

    useEffect(() => {
        const element = canvas.current;
        if (!element) return;

        const styles = getComputedStyle(element);
        const textColor =
            styles.getPropertyValue('--muted-foreground').trim() || '#566059';
        const gridColor =
            styles.getPropertyValue('--border').trim() || '#dbe2db';
        const actualColor =
            styles.getPropertyValue('--chart-1').trim() || '#4b7359';
        const forecastColor =
            styles.getPropertyValue('--chart-2').trim() || '#5b799c';
        const rangeFill = dark ? '#8caad02e' : '#5b799c2c';
        const tooltipBg = dark ? '#2b2e29' : '#2c312c';
        const tooltipBorder = dark ? '#444941' : '#4a5049';

        const values = (field: keyof Omit<ForecastPoint, 'week'>) =>
            points.map((point) =>
                point[field] === null ? null : Number(point[field]),
            );
        const chart = new Chart<'line', (number | null)[], string>(element, {
            type: 'line',
            data: {
                labels: points.map(({ week }) =>
                    dayFormat.format(new Date(`${week}T00:00:00Z`)),
                ),
                datasets: [
                    {
                        label: recorded ? 'Recorded revenue' : 'Actual revenue',
                        data: values('actual'),
                        borderColor: actualColor,
                        backgroundColor: actualColor,
                        tension: 0.15,
                    },
                    {
                        label: 'Forecast',
                        data: values('forecast'),
                        borderColor: forecastColor,
                        backgroundColor: forecastColor,
                        borderDash: [6, 4],
                        tension: 0.15,
                    },
                    ...(hasRange
                        ? [
                              {
                                  label: 'Lower range',
                                  data: values('lower'),
                                  borderWidth: 0,
                                  pointRadius: 0,
                              },
                              {
                                  label: 'Upper range',
                                  data: values('upper'),
                                  borderWidth: 0,
                                  pointRadius: 0,
                                  fill: '-1',
                                  backgroundColor: rangeFill,
                              },
                          ]
                        : []),
                ],
            },
            options: {
                animation: false,
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: {
                            color: textColor,
                            maxRotation: 0,
                            maxTicksLimit: 8,
                        },
                    },
                    y: {
                        beginAtZero: true,
                        grid: { color: gridColor },
                        ticks: {
                            color: textColor,
                            maxTicksLimit: 6,
                            callback: (value) => compact.format(Number(value)),
                        },
                    },
                },
                plugins: {
                    tooltip: {
                        backgroundColor: tooltipBg,
                        borderColor: tooltipBorder,
                        borderWidth: 1,
                        padding: 10,
                        cornerRadius: 4,
                        filter: (item) => item.datasetIndex < 2,
                        callbacks: {
                            title: ([item]) =>
                                item ? points[item.dataIndex].week : '',
                            label: (item) => {
                                const point = points[item.dataIndex];
                                return `${item.dataset.label} · ${money(item.datasetIndex === 0 ? point.actual : point.forecast, currency)}`;
                            },
                            afterBody: ([item]) => {
                                const point = item && points[item.dataIndex];
                                return point &&
                                    point.lower !== null &&
                                    point.upper !== null
                                    ? `Historical error range · ${money(point.lower, currency)} to ${money(point.upper, currency)}`
                                    : '';
                            },
                        },
                    },
                },
            },
        });

        return () => chart.destroy();
    }, [currency, dark, hasRange, points, recorded]);

    return (
        <div className="relative h-56 w-full sm:h-72">
            <canvas
                ref={canvas}
                role="img"
                aria-label={
                    recorded
                        ? 'Weekly recorded sales and four-week estimate'
                        : 'Weekly net revenue actuals and four-week forecast'
                }
            >
                Exact values are available in the tables below.
            </canvas>
        </div>
    );
}

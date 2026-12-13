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
import { useEffect, useRef } from 'react';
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

    useEffect(() => {
        const element = canvas.current;
        if (!element) return;

        const styles = getComputedStyle(element);
        const textColor =
            styles.getPropertyValue('--muted-foreground').trim() || '#566059';
        const gridColor =
            styles.getPropertyValue('--border').trim() || '#dbe2db';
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
                        borderColor: '#39917a',
                        backgroundColor: '#39917a',
                    },
                    {
                        label: 'Forecast',
                        data: values('forecast'),
                        borderColor: '#597cdd',
                        backgroundColor: '#597cdd',
                        borderDash: [6, 4],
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
                                  backgroundColor: '#597cdd30',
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
    }, [currency, hasRange, points, recorded]);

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

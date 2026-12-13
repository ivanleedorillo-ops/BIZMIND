import {
    BarController,
    BarElement,
    CategoryScale,
    Chart,
    LinearScale,
    Tooltip,
} from 'chart.js';
import { useEffect, useRef } from 'react';

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip);

export type AnalyticsPoint = {
    label: string;
    value: number | null;
    tooltip: string;
    complete?: boolean;
};

export default function AnalyticsChart({
    title,
    points,
    horizontal = false,
}: {
    title: string;
    points: AnalyticsPoint[];
    horizontal?: boolean;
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
        const numberAxis = {
            beginAtZero: true,
            grid: { color: gridColor },
            ticks: {
                color: textColor,
                maxTicksLimit: 6,
                callback: (value: string | number) =>
                    new Intl.NumberFormat(undefined, {
                        notation: 'compact',
                    }).format(Number(value)),
            },
        };
        const categoryAxis = {
            grid: { display: false },
            ticks: {
                color: textColor,
                maxRotation: 0,
                maxTicksLimit: horizontal ? 10 : 8,
            },
        };
        const chart = new Chart<'bar', (number | null)[], string>(element, {
            type: 'bar',
            data: {
                labels: points.map((point) => point.label),
                datasets: [
                    {
                        label: title,
                        data: points.map((point) => point.value),
                        backgroundColor: points.map((point) =>
                            point.complete === false ? '#bd8153' : '#36856e',
                        ),
                        borderRadius: 1,
                        maxBarThickness: horizontal ? 24 : 32,
                    },
                ],
            },
            options: {
                indexAxis: horizontal ? 'y' : 'x',
                responsive: true,
                maintainAspectRatio: false,
                animation: false,
                interaction: {
                    intersect: false,
                    mode: 'nearest',
                    axis: horizontal ? 'y' : 'x',
                },
                scales: horizontal
                    ? { x: numberAxis, y: categoryAxis }
                    : { x: categoryAxis, y: numberAxis },
                plugins: {
                    tooltip: {
                        callbacks: {
                            label: (context) =>
                                points[context.dataIndex]?.tooltip ?? '',
                        },
                    },
                },
            },
        });

        return () => chart.destroy();
    }, [horizontal, points, title]);

    return (
        <div
            className={
                horizontal
                    ? 'relative h-52 w-full'
                    : 'relative h-56 w-full sm:h-64'
            }
        >
            <canvas ref={canvas} role="img" aria-label={title}>
                Exact values are available in the table below.
            </canvas>
        </div>
    );
}

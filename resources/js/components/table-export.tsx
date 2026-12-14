import { Button } from '@/components/ui/button';
import { Download, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState } from 'react';

type Column<T> = {
    key: string;
    header: string;
    render?: (row: T) => string | number;
};

export function useTableExport<T extends Record<string, unknown>>() {
    const exportToCSV = (data: T[], columns: Column<T>[], filename: string) => {
        const headers = columns.map((col) => col.header).join(',');
        const rows = data.map((row) =>
            columns
                .map((col) => {
                    const value = col.render ? col.render(row) : row[col.key];
                    const stringValue =
                        typeof value === 'string' ||
                        typeof value === 'number' ||
                        typeof value === 'boolean'
                            ? String(value)
                            : value === null || value === undefined
                              ? ''
                              : JSON.stringify(value);
                    return stringValue.includes(',') ||
                        stringValue.includes('"')
                        ? `"${stringValue.replace(/"/g, '""')}"`
                        : stringValue;
                })
                .join(','),
        );
        const csv = [headers, ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${filename}.csv`;
        link.click();
        URL.revokeObjectURL(link.href);
    };

    const exportToJSON = (data: T[], filename: string) => {
        const json = JSON.stringify(data, null, 2);
        const blob = new Blob([json], {
            type: 'application/json;charset=utf-8;',
        });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${filename}.json`;
        link.click();
        URL.revokeObjectURL(link.href);
    };

    return { exportToCSV, exportToJSON };
}

interface TableExportProps<T> {
    data: T[];
    columns: Column<T>[];
    filename?: string;
    className?: string;
    disabled?: boolean;
}

export function TableExport<T extends Record<string, unknown>>({
    data,
    columns,
    filename = 'export',
    className,
    disabled = false,
}: TableExportProps<T>) {
    const { exportToCSV, exportToJSON } = useTableExport<T>();

    return (
        <div className={cn('relative inline-flex', className)}>
            <Button
                variant="outline"
                size="sm"
                disabled={disabled || data.length === 0}
                className="gap-1"
            >
                <Download className="size-3.5" />
                Export
            </Button>
            {data.length > 0 && !disabled && (
                <div className="absolute top-full right-0 z-10 mt-1 w-40 rounded-md border bg-popover py-1 shadow-lg">
                    <button
                        type="button"
                        onClick={() => exportToCSV(data, columns, filename)}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-popover-foreground hover:bg-accent hover:text-accent-foreground"
                    >
                        <Download className="size-3.5" />
                        Download CSV
                    </button>
                    <button
                        type="button"
                        onClick={() => exportToJSON(data, filename)}
                        className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-popover-foreground hover:bg-accent hover:text-accent-foreground"
                    >
                        <Download className="size-3.5" />
                        Download JSON
                    </button>
                </div>
            )}
        </div>
    );
}

interface ColumnVisibilityProps<T> {
    columns: Column<T>[];
    visibleColumns: Set<string>;
    onToggle: (key: string) => void;
    className?: string;
}

export function ColumnVisibility<T extends Record<string, unknown>>({
    columns,
    visibleColumns,
    onToggle,
    className,
}: ColumnVisibilityProps<T>) {
    return (
        <div className={cn('relative inline-flex', className)}>
            <Button variant="outline" size="sm" className="gap-1">
                <ChevronDown className="size-3.5" />
                Columns
            </Button>
            <div className="absolute top-full right-0 z-10 mt-1 max-h-80 w-56 overflow-y-auto rounded-md border bg-popover p-2 shadow-lg">
                {columns.map((col) => (
                    <label
                        key={col.key}
                        className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm text-popover-foreground hover:bg-accent hover:text-accent-foreground"
                    >
                        <input
                            type="checkbox"
                            checked={visibleColumns.has(col.key)}
                            onChange={() => onToggle(col.key)}
                            className="size-4 accent-primary"
                        />
                        <span>{col.header}</span>
                    </label>
                ))}
            </div>
        </div>
    );
}

export function useColumnVisibility<T>(columns: Column<T>[]) {
    const [visibleColumns, setVisibleColumns] = useState<Set<string>>(
        new Set(columns.map((c) => c.key)),
    );

    const toggleColumn = (key: string) => {
        setVisibleColumns((prev) => {
            const next = new Set(prev);
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
            return next;
        });
    };

    const visibleColumnDefs = columns.filter((c) => visibleColumns.has(c.key));

    return { visibleColumns, toggleColumn, visibleColumnDefs };
}

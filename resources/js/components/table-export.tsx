import { ChevronDown, Download, FileJson, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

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
                        stringValue.includes('"') ||
                        stringValue.includes('\n')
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
    const [open, setOpen] = useState(false);
    const isDisabled = disabled || data.length === 0;

    return (
        <div className={cn('relative inline-flex', className)}>
            <DropdownMenu
                modal={false}
                open={!isDisabled && open}
                onOpenChange={(next) => {
                    if (!isDisabled) setOpen(next);
                }}
            >
                <DropdownMenuTrigger asChild>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isDisabled}
                        aria-haspopup="menu"
                        className="gap-1.5"
                    >
                        <Download aria-hidden="true" className="size-3.5" />
                        <span>Export</span>
                        <ChevronDown
                            aria-hidden="true"
                            className="size-3 opacity-70"
                        />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-44">
                    <DropdownMenuItem
                        onSelect={() => {
                            setOpen(false);
                            exportToCSV(data, columns, filename);
                        }}
                    >
                        <FileSpreadsheet
                            aria-hidden="true"
                            className="size-3.5"
                        />
                        Download CSV
                    </DropdownMenuItem>
                    <DropdownMenuItem
                        onSelect={() => {
                            setOpen(false);
                            exportToJSON(data, filename);
                        }}
                    >
                        <FileJson aria-hidden="true" className="size-3.5" />
                        Download JSON
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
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
            <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-1"
                    >
                        <ChevronDown aria-hidden="true" className="size-3.5" />
                        Columns
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    align="end"
                    className="max-h-80 w-56 overflow-y-auto"
                >
                    {columns.map((col) => (
                        <DropdownMenuCheckboxItem
                            key={col.key}
                            checked={visibleColumns.has(col.key)}
                            onCheckedChange={() => onToggle(col.key)}
                        >
                            {col.header}
                        </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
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

    const isVisible = (key: string) => visibleColumns.has(key);

    return { visibleColumns, toggleColumn, isVisible };
}

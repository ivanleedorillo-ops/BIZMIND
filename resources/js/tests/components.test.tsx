import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import AppearanceToggleTab from '@/components/appearance-tabs';
import {
    PixelAgentPortrait,
    PixelWorkforceGroup,
    WORKFORCE_AGENTS,
} from '@/components/pixel-workforce';
import { TableExport } from '@/components/table-export';
import { ThemeToggle } from '@/components/theme-toggle';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initializeTheme } from '@/hooks/use-appearance';
import { EmptyState } from '@/components/ui/empty-state';
import {
    Skeleton,
    PageSkeleton,
    TableSkeleton,
    CardSkeleton,
    ListSkeleton,
    ChartSkeleton,
} from '@/components/ui/skeleton';
import { StatusBadge, toneForStatus } from '@/components/status-badge';

describe('EmptyState', () => {
    it('renders no-data variant correctly', () => {
        render(<EmptyState variant="no-data" />);
        expect(screen.getByText('No data available')).toBeInTheDocument();
        expect(
            screen.getByText('There are no items to display yet.'),
        ).toBeInTheDocument();
    });

    it('renders no-permission variant correctly', () => {
        render(<EmptyState variant="no-permission" />);
        expect(screen.getByText('Access restricted')).toBeInTheDocument();
    });

    it('renders error variant correctly', () => {
        render(<EmptyState variant="error" />);
        expect(screen.getByText('Something went wrong')).toBeInTheDocument();
        expect(screen.getByText('Try again')).toBeInTheDocument();
    });

    it('renders loading variant with spinning icon', () => {
        render(<EmptyState variant="loading" />);
        expect(screen.getByText('Loading...')).toBeInTheDocument();
        expect(screen.getByRole('status')).toBeInTheDocument();
    });

    it('renders no-results variant correctly', () => {
        render(<EmptyState variant="no-results" />);
        expect(screen.getByText('No results found')).toBeInTheDocument();
    });

    it('overrides title and description when provided', () => {
        render(
            <EmptyState
                variant="no-data"
                title="Custom Title"
                description="Custom description"
            />,
        );
        expect(screen.getByText('Custom Title')).toBeInTheDocument();
        expect(screen.getByText('Custom description')).toBeInTheDocument();
    });

    it('renders custom action when provided', () => {
        const handleClick = vi.fn();
        render(
            <EmptyState
                variant="no-data"
                action={{ label: 'Custom Action', onClick: handleClick }}
            />,
        );
        const button = screen.getByRole('link', { name: 'Custom Action' });
        expect(button).toBeInTheDocument();
    });
});

describe('Skeleton', () => {
    it('renders single skeleton', () => {
        render(<Skeleton />);
        expect(screen.getByTestId('skeleton')).toBeInTheDocument();
    });

    it('renders multiple skeletons when count > 1', () => {
        render(<Skeleton count={3} />);
        // When count > 1, each skeleton gets a unique testid
        expect(screen.getByTestId('skeleton-text-0')).toBeInTheDocument();
        expect(screen.getByTestId('skeleton-text-1')).toBeInTheDocument();
        expect(screen.getByTestId('skeleton-text-2')).toBeInTheDocument();
    });

    it('renders circular variant', () => {
        render(<Skeleton variant="circular" />);
        expect(screen.getByTestId('skeleton')).toHaveClass('rounded-full');
    });

    it('renders rectangular variant', () => {
        render(<Skeleton variant="rectangular" />);
        expect(screen.getByTestId('skeleton')).toHaveClass('rounded-md');
    });

    it('renders card variant', () => {
        render(<Skeleton variant="card" />);
        expect(screen.getByTestId('skeleton')).toHaveClass('rounded-lg');
        expect(screen.getByTestId('skeleton')).toHaveClass('border');
    });

    it('applies custom width and height', () => {
        render(<Skeleton variant="rectangular" width="50" height="20" />);
        const skeleton = screen.getByTestId('skeleton');
        // Width/height are applied via className, not style
        expect(skeleton).toHaveClass('w-50');
        expect(skeleton).toHaveClass('h-20');
    });

    it('disables animation when animation="none"', () => {
        render(<Skeleton animation="none" />);
        expect(screen.getByTestId('skeleton')).toHaveClass('animate-none');
    });
});

describe('PageSkeleton', () => {
    it('renders page skeleton with default sections', () => {
        render(<PageSkeleton />);
        expect(screen.getByRole('status')).toBeInTheDocument();
    });

    it('renders custom number of sections', () => {
        render(<PageSkeleton sections={5} />);
        // Should render the header skeletons and 5 card skeletons
        expect(screen.getAllByTestId('skeleton').length).toBeGreaterThanOrEqual(
            5,
        );
    });
});

describe('TableSkeleton', () => {
    it('renders table skeleton with headers and rows', () => {
        render(<TableSkeleton rows={3} columns={4} />);
        expect(screen.getByRole('status')).toBeInTheDocument();
        // Should render header cells + row cells
        const skeletons = screen.getAllByTestId('skeleton');
        expect(skeletons.length).toBeGreaterThanOrEqual(4); // at least 4 header cells
    });
});

describe('CardSkeleton', () => {
    it('renders card skeleton grid', () => {
        render(<CardSkeleton count={3} />);
        const skeletons = screen.getAllByTestId('skeleton');
        expect(skeletons).toHaveLength(3);
    });
});

describe('ListSkeleton', () => {
    it('renders list skeleton items', () => {
        render(<ListSkeleton count={5} />);
        expect(screen.getByRole('status')).toBeInTheDocument();
        expect(screen.getAllByTestId('skeleton-list-item-0')).toHaveLength(1);
        expect(screen.getAllByTestId('skeleton-list-item-4')).toHaveLength(1);
    });
});

describe('ChartSkeleton', () => {
    it('renders chart skeleton', () => {
        render(<ChartSkeleton height={100} />);
        expect(screen.getByRole('img')).toBeInTheDocument();
        expect(screen.getByRole('img')).toHaveAttribute(
            'aria-label',
            'Loading chart',
        );
    });
});

describe('StatusBadge', () => {
    it('maps status to correct tone', () => {
        expect(toneForStatus('completed')).toBe('success');
        expect(toneForStatus('running')).toBe('info');
        expect(toneForStatus('queued')).toBe('warning');
        expect(toneForStatus('failed')).toBe('danger');
        expect(toneForStatus('unknown')).toBe('neutral');
    });

    it('renders badge with label', () => {
        render(<StatusBadge label="Active" status="completed" />);
        expect(screen.getByText('Active')).toBeInTheDocument();
    });

    it('renders dot when dot prop is true', () => {
        render(<StatusBadge label="Active" status="completed" dot />);
        // The dot is a span with aria-hidden, not an img
        const dot = screen
            .getByText('Active')
            .parentElement?.querySelector('[aria-hidden="true"]');
        expect(dot).toBeInTheDocument();
    });

    it('renders pulse animation when pulse prop is true', () => {
        render(<StatusBadge label="Active" status="completed" dot pulse />);
        const dot = screen
            .getByText('Active')
            .parentElement?.querySelector('[aria-hidden="true"]');
        expect(dot).toHaveClass('animate-pulse');
    });

    it('uses explicit tone over status mapping', () => {
        render(<StatusBadge label="Test" tone="success" status="failed" />);
        expect(screen.getByText('Test')).toHaveClass('bg-emerald-500/12');
    });
});

describe('toneForStatus', () => {
    it('returns neutral for null/undefined', () => {
        expect(toneForStatus(null)).toBe('neutral');
        expect(toneForStatus(undefined)).toBe('neutral');
    });

    it('is case insensitive', () => {
        expect(toneForStatus('COMPLETED')).toBe('success');
        expect(toneForStatus('Completed')).toBe('success');
        expect(toneForStatus('completed')).toBe('success');
    });
});

describe('TableExport dropdown', () => {
    it('stays closed by default and on hover until explicitly clicked', () => {
        render(
            <TableExport
                data={[{ sku: 'SKU001', revenue: 120 }]}
                columns={[
                    { key: 'sku', header: 'SKU' },
                    { key: 'revenue', header: 'Revenue' },
                ]}
                filename="sales"
            />,
        );
        const trigger = screen.getByRole('button', { name: /export/i });
        expect(trigger).toBeInTheDocument();
        expect(screen.queryByText('Download CSV')).not.toBeInTheDocument();
        expect(screen.queryByText('Download JSON')).not.toBeInTheDocument();

        // Hovering must not open the dropdown
        fireEvent.mouseEnter(trigger);
        fireEvent.pointerEnter(trigger);
        expect(screen.queryByText('Download CSV')).not.toBeInTheDocument();
        expect(screen.queryByText('Download JSON')).not.toBeInTheDocument();
    });
});

describe('Two-mode Light and Dark appearance', () => {
    beforeEach(() => {
        localStorage.clear();
        document.cookie = 'appearance=;path=/;max-age=0';
        document.documentElement.classList.remove('dark');
    });

    it('migrates legacy system preference to light and excludes System option', () => {
        localStorage.setItem('appearance', 'system');
        initializeTheme();
        expect(localStorage.getItem('appearance')).toBe('light');
        expect(document.documentElement.classList.contains('dark')).toBe(false);

        render(
            <TooltipProvider>
                <AppearanceToggleTab />
                <ThemeToggle />
            </TooltipProvider>,
        );
        expect(screen.queryByText(/system/i)).not.toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'Light' }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: 'Dark' }),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
        expect(localStorage.getItem('appearance')).toBe('dark');
        expect(document.documentElement.classList.contains('dark')).toBe(true);

        const toggle = screen.getByRole('button', { name: /Dark mode/i });
        fireEvent.click(toggle);
        expect(localStorage.getItem('appearance')).toBe('light');
        expect(document.documentElement.classList.contains('dark')).toBe(false);
    });
});

describe('Code-rendered pixel workforce components', () => {
    it('renders the five actual subagents via canvas without AI-generated images', () => {
        const { container } = render(
            <div>
                <PixelWorkforceGroup animated={false} showNameplates />
                {WORKFORCE_AGENTS.map((agent) => (
                    <PixelAgentPortrait
                        key={agent.role}
                        role={agent.role}
                        scale={4}
                    />
                ))}
            </div>,
        );

        expect(container.querySelectorAll('img')).toHaveLength(0);
        expect(container.querySelectorAll('canvas')).toHaveLength(6);
        for (const name of ['Mira', 'Jon', 'Dev', 'Lina', 'Amara']) {
            expect(screen.getByText(name)).toBeInTheDocument();
        }
    });
});

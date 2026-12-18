import { fireEvent, render, screen, within } from '@testing-library/react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { agentState } from '@/features/headquarters/activity';
import type { Snapshot } from '@/features/headquarters/activity';
import type { WorkflowSummary } from '@/lib/workflow-display';
import WorkflowIndex from '@/pages/businesses/workflows/index';
import WorkflowShow from '@/pages/businesses/workflows/show';

const routerMock = vi.hoisted(() => ({
    visit: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
    reload: vi.fn(),
}));

vi.mock('@inertiajs/react', () => ({
    Head: () => null,
    Link: ({
        preserveState: _ps,
        preserveScroll: _psc,
        ...props
    }: AnchorHTMLAttributes<HTMLAnchorElement> & {
        preserveState?: boolean;
        preserveScroll?: boolean;
    }) => <a {...props} />,
    router: routerMock,
    useForm: (data: Record<string, unknown>) => ({
        data,
        errors: {},
        processing: false,
        setData: vi.fn(),
        post: vi.fn(),
    }),
}));

vi.mock('@/layouts/app-layout', () => ({
    default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/businesses/data-page', () => ({
    default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

describe('analysis run history & redesigned management UI', () => {
    beforeEach(() => {
        routerMock.visit.mockReset();
        routerMock.post.mockReset();
        routerMock.delete.mockReset();
        routerMock.reload.mockReset();
    });

    it('opens the details route for every lifecycle state, including the currently selected cancelled run', () => {
        const statuses = [
            'queued',
            'running',
            'completed',
            'failed',
            'cancelled',
        ];
        const runs: WorkflowSummary[] = statuses.map((status, index) => ({
            id: index + 1,
            status,
            active: index < 2,
            revision: 2,
            review_round: 0,
            failure: null,
            purpose: 'analysis',
            mode: 'mock',
            model: 'mock',
            started_at: '2026-12-18T01:00:00Z',
            url: `/businesses/1/headquarters?panel=runs&run=${index + 1}`,
            details_url: `/businesses/1/workflows/${index + 1}`,
        }));
        render(
            <WorkflowIndex
                embedded
                business={{
                    name: 'QA',
                    url: '/businesses/1',
                    workflowsUrl: '/businesses/1/workflows',
                }}
                runs={{ data: runs, prev_page_url: null, next_page_url: null }}
                startUrl={null}
                modes={{ default: 'mock', live: false }}
                currentRun={runs[4]}
            />,
        );
        for (const run of runs) {
            expect(
                screen.getByRole('link', { name: `Mock analysis #${run.id}` }),
            ).toHaveAttribute('href', run.details_url);
            expect(
                screen.getByRole('link', {
                    name: `View ${run.status === 'failed' ? 'failure details' : 'details'} for Mock analysis #${run.id}`,
                }),
            ).toHaveAttribute('href', run.details_url);
        }
    });

    it('supports search, status filter, counts, and stops row click propagation on contextual actions', () => {
        const run: WorkflowSummary = {
            id: 42,
            status: 'cancelled',
            active: false,
            revision: 2,
            review_round: 0,
            failure: 'cancelled_by_owner',
            purpose: 'analysis',
            mode: 'gemini',
            model: 'gemini-2.5-flash',
            started_at: '2026-12-18T01:00:00Z',
            url: '/businesses/1/workflows/42',
            details_url: '/businesses/1/workflows/42',
            actions: {
                cancel_url: null,
                archive_url: '/businesses/1/workflows/42/archive',
                restore_url: null,
                delete_url: '/businesses/1/workflows/42',
                delete_reason: null,
                report_url: null,
            },
        };

        render(
            <WorkflowIndex
                business={{
                    name: 'DailyMart',
                    url: '/businesses/1',
                    workflowsUrl: '/businesses/1/workflows',
                }}
                counts={{ active: 3, archived: 1 }}
                filters={{ status: 'all', q: '' }}
                historyUrl="/businesses/1/workflows"
                archivedUrl="/businesses/1/workflows?archived=1"
                runs={{ data: [run], prev_page_url: null, next_page_url: null }}
                startUrl={null}
                modes={{ default: 'mock', live: false }}
            />,
        );

        expect(
            screen.getByLabelText('Search analysis runs'),
        ).toBeInTheDocument();
        expect(screen.getByLabelText('Filter by status')).toBeInTheDocument();

        // Clicking contextual menu button must not trigger row navigation
        const actionsBtn = screen.getByRole('button', {
            name: 'Actions for Gemini analysis #42',
        });
        fireEvent.click(actionsBtn);
        expect(routerMock.visit).not.toHaveBeenCalled();
    });

    it('renders compact analysis details with 5 authentic agents, collapsible technical details, and safe delete/restart dialogs', () => {
        render(
            <WorkflowShow
                business={{
                    name: 'DailyMart Retail',
                    url: '/businesses/1',
                    workflowsUrl: '/businesses/1/workflows',
                }}
                workflow={{
                    id: 9,
                    status: 'cancelled',
                    active: false,
                    revision: 2,
                    review_round: 0,
                    failure: 'cancelled_by_owner',
                    mode: 'gemini',
                    model: 'gemini-2.5-flash',
                    purpose: 'analysis',
                    started_at: '2026-12-18T08:00:00Z',
                    finished_at: '2026-12-18T08:00:18Z',
                    started_at_ms: 1797580800000,
                    finished_at_ms: 1797580818000,
                    url: '/businesses/1/workflows/9',
                    calculation_version: 4,
                    workflow_version: 'gemini-workflow-v1',
                    plan_version: 'v1.6',
                    execution_generation: 2,
                }}
                tasks={[
                    {
                        id: 101,
                        role: 'Data Engineer',
                        role_code: 'A01',
                        revision: 1,
                        status: 'completed',
                        attempts: 1,
                        code: null,
                        started_at_ms: 1797580800000,
                        completed_at_ms: 1797580804000,
                    },
                    {
                        id: 102,
                        role: 'Sales and Financial Analyst',
                        role_code: 'A02',
                        revision: 1,
                        status: 'cancelled',
                        attempts: 1,
                        code: 'cancelled_by_owner',
                    },
                ]}
                events={[
                    {
                        sequence: 1,
                        type: 'workflow_started',
                        status: 'queued',
                        description: 'Queued live Gemini analysis.',
                        role: null,
                        role_code: null,
                        code: null,
                        at: '2026-12-18T08:00:00Z',
                    },
                    {
                        sequence: 2,
                        type: 'workflow_cancelled',
                        status: 'cancelled',
                        description: 'Analysis cancelled by business owner.',
                        role: null,
                        role_code: null,
                        code: 'cancelled_by_owner',
                        at: '2026-12-18T08:00:18Z',
                    },
                ]}
                usage={{
                    attempts: 1,
                    simulated_microusd: 0,
                    estimated_microusd: 1200,
                    reserved_or_unknown: 0,
                    billed_microusd: null,
                    input_tokens: 1800,
                    output_tokens: 400,
                }}
                providerAttempts={[
                    {
                        ai_task_id: 102,
                        attempt_no: 1,
                        status: 'failed',
                        input_tokens: 1800,
                        output_tokens: 400,
                        error_code: 'cancelled_by_owner',
                        http_status: null,
                        finish_reason: null,
                        created_at: '2026-12-18T08:00:05Z',
                        settled_at: '2026-12-18T08:00:18Z',
                    },
                ]}
                failureDetails={null}
                recovery={{
                    can_resume: true,
                    resume_url: '/businesses/1/workflows/9/resume',
                    failed_stage: 'Sales and Financial Analyst',
                    reason: null,
                    reusable_stages: ['Data Engineer'],
                    mode: 'continue',
                    cancellation_reason: 'Owner requested cancellation',
                }}
                historyActions={{
                    archive_url: '/businesses/1/workflows/9/archive',
                    restore_url: null,
                    archive_reason: null,
                    can_delete: true,
                    delete_url: '/businesses/1/workflows/9',
                    delete_reason: null,
                    restart: {
                        reason: null,
                        configuration: {
                            revision: 2,
                            source: 'pos',
                            period: 'Last 90 days',
                            from: '2026-09-16',
                            to: '2026-12-14',
                            provider: 'gemini',
                            model: 'gemini-2.5-flash',
                            calculation_version: 4,
                            billing: 'Free tier',
                        },
                        changes: ['Dataset revision changed from 1 to 2.'],
                        confirmation: 'a'.repeat(64),
                        key: '11111111-1111-4111-8111-111111111111',
                        url: '/businesses/1/workflows/9/restart',
                    },
                }}
                cancelUrl={null}
                reportUrl={null}
                hqUrl="/businesses/1/workflows/9/hq"
            />,
        );

        // Shows all 5 agents, with unscheduled ones explicitly labeled "Not started"
        expect(screen.getByText('Mira')).toBeInTheDocument();
        expect(screen.getByText('Jon')).toBeInTheDocument();
        expect(screen.getByText('Lina')).toBeInTheDocument();
        expect(screen.getByText('Amara')).toBeInTheDocument();
        expect(screen.getByText('Dev')).toBeInTheDocument();
        expect(screen.getAllByText('Not started')).toHaveLength(3);

        // Advanced technical details collapsed by default, opens on click
        expect(
            screen.queryByText('Execution generation'),
        ).not.toBeInTheDocument();
        fireEvent.click(
            screen.getByRole('button', { name: /Advanced technical details/i }),
        );
        expect(screen.getByText('Execution generation')).toBeInTheDocument();
        expect(screen.getByText('Gen 2')).toBeInTheDocument();

        // Delete dialog opens cleanly without firing router.delete until confirmed
        fireEvent.click(
            screen.getByRole('button', { name: 'Delete analysis' }),
        );
        expect(routerMock.delete).not.toHaveBeenCalled();
        const deleteDialog = screen.getByRole('dialog');
        expect(
            within(deleteDialog).getByText('Delete analysis #9?'),
        ).toBeInTheDocument();
        expect(
            within(deleteDialog).getByText(/Your business data stays safe/i),
        ).toBeInTheDocument();
        routerMock.delete.mockImplementationOnce(
            (
                _url: string,
                opts?: { onSuccess?: () => void; onFinish?: () => void },
            ) => {
                opts?.onSuccess?.();
                opts?.onFinish?.();
            },
        );
        fireEvent.click(
            within(deleteDialog).getByRole('button', {
                name: 'Delete analysis',
            }),
        );
        expect(routerMock.delete).toHaveBeenCalledWith(
            '/businesses/1/workflows/9',
            expect.objectContaining({ data: { confirmed: true } }),
        );

        // Restart modal requires explicit checkbox confirmation before enabling submit
        fireEvent.click(
            screen.getByRole('button', { name: 'Restart analysis' }),
        );
        const restartDialog = screen.getByRole('dialog');
        const startFreshBtn = within(restartDialog).getByRole('button', {
            name: 'Start fresh analysis',
        });
        expect(startFreshBtn).toBeDisabled();
        fireEvent.click(within(restartDialog).getByRole('checkbox'));
        expect(startFreshBtn).not.toBeDisabled();
        fireEvent.click(startFreshBtn);
        expect(routerMock.post).toHaveBeenCalledWith(
            '/businesses/1/workflows/9/restart',
            expect.objectContaining({
                confirmed: true,
                confirmation: 'a'.repeat(64),
            }),
            expect.any(Object),
        );
    });

    it('hides delete action on completed runs and preserves strategic plan link', () => {
        render(
            <WorkflowShow
                business={{
                    name: 'DailyMart Retail',
                    url: '/businesses/1',
                    workflowsUrl: '/businesses/1/workflows',
                }}
                workflow={{
                    id: 1,
                    status: 'completed',
                    active: false,
                    revision: 2,
                    review_round: 1,
                    failure: null,
                    mode: 'mock',
                    model: 'mock-v1',
                    purpose: 'analysis',
                    started_at: '2026-12-18T08:00:00Z',
                    finished_at: '2026-12-18T08:00:12Z',
                    url: '/businesses/1/workflows/1',
                }}
                tasks={[]}
                events={[]}
                usage={{
                    attempts: 5,
                    simulated_microusd: 0,
                    estimated_microusd: 0,
                    reserved_or_unknown: 0,
                    billed_microusd: 0,
                }}
                providerAttempts={[]}
                failureDetails={null}
                recovery={null}
                historyActions={{
                    archive_url: null,
                    restore_url: null,
                    archive_reason: null,
                    can_delete: false,
                    delete_url: null,
                    delete_reason:
                        'Completed analyses with strategic plans cannot be deleted.',
                    restart: null,
                }}
                cancelUrl={null}
                reportUrl="/businesses/1/reports/1"
                hqUrl="/businesses/1/workflows/1/hq"
            />,
        );

        expect(
            screen.getByRole('link', { name: /Open strategic plan/i }),
        ).toHaveAttribute('href', '/businesses/1/reports/1');
        expect(
            screen.queryByRole('button', { name: 'Delete analysis' }),
        ).not.toBeInTheDocument();
    });

    it('preserves completed agents while cancelling, then resumes only unfinished agents', () => {
        const snapshot = {
            status: 'cancelling',
            tasks: [
                { role_code: 'A01', status: 'completed' },
                { role_code: 'A02', status: 'running' },
                { role_code: 'A03', status: 'cancelled' },
            ],
        } as Snapshot;
        expect(agentState('A01', snapshot)).toBe('complete');
        expect(agentState('A02', snapshot)).toBe('cancelled');
        expect(agentState('A03', snapshot)).toBe('cancelled');
        expect(agentState('A04', snapshot)).toBe('idle');
        expect(agentState('A02', { ...snapshot, status: 'cancelled' })).toBe(
            'cancelled',
        );
        const continued = {
            ...snapshot,
            status: 'running',
            tasks: snapshot.tasks.map((task) =>
                task.role_code === 'A03' ? { ...task, status: 'queued' } : task,
            ),
        };
        expect(agentState('A01', continued)).toBe('complete');
        expect(agentState('A02', continued)).toBe('working');
        expect(agentState('A03', continued)).toBe('queued');
    });
});

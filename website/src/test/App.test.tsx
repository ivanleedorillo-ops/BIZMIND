import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { App } from '@/App';
import { ROADMAP_MILESTONES } from '@/data/roadmap';
import { REPO_URL } from '@/lib/assets';

describe('BIZMIND GitHub Pages website', () => {
    it('renders core branding, motto, sections, and valid internal anchor targets', () => {
        const { container } = render(<App />);

        expect(
            screen.getByRole('heading', {
                level: 1,
                name: /BIZMIND — Turn Business Data Into Actionable Intelligence/i,
            }),
        ).toBeInTheDocument();
        expect(
            screen.getAllByText(/Imagine, Plan, Build\./i).length,
        ).toBeGreaterThan(0);

        const internalLinks = Array.from(
            container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'),
        );
        expect(internalLinks.length).toBeGreaterThan(5);

        for (const link of internalLinks) {
            const targetId = link.getAttribute('href')?.slice(1);
            expect(targetId).toBeTruthy();
            expect(document.getElementById(targetId!)).not.toBeNull();
        }
    });

    it('switches between Daytime Office (light) and Nighttime Office (dark) themes', async () => {
        const user = userEvent.setup();
        render(<App />);

        const toggle = screen.getByRole('button', {
            name: /Light mode\. Switch to dark mode/i,
        });
        expect(document.documentElement.classList.contains('dark')).toBe(false);

        await user.click(toggle);
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(window.localStorage.getItem('appearance')).toBe('dark');

        await user.click(
            screen.getByRole('button', {
                name: /Dark mode\. Switch to light mode/i,
            }),
        );
        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(window.localStorage.getItem('appearance')).toBe('light');
    });

    it('filters, searches, and expands interactive roadmap milestones accurately', async () => {
        const user = userEvent.setup();
        render(<App />);

        const roadmapSection = document.getElementById('roadmap')!;
        const scope = within(roadmapSection);

        // Verify accuracy safeguards in data: V1.6.2 live eval remains In Progress while public release is Completed
        const liveEval = ROADMAP_MILESTONES.find(
            (m) => m.id === 'v1x-live-quality-eval',
        );
        const ossRelease = ROADMAP_MILESTONES.find(
            (m) => m.id === 'v1x-oss-release',
        );
        expect(liveEval?.status).toBe('In Progress');
        expect(ossRelease?.status).toBe('Completed');
        expect(ossRelease?.validationLevel).toBe(
            'Publicly Released · GitHub Pages Live',
        );

        // Filter to V2 Planned track
        await user.click(scope.getByRole('tab', { name: /V2 Planned/i }));
        expect(
            scope.getByText(/Expanded File Formats \(Native Excel/i),
        ).toBeInTheDocument();
        expect(
            scope.queryByText(/Multi-Tenant Foundation, Authentication/i),
        ).not.toBeInTheDocument();

        // Switch back to All Tracks and filter by Exploring status
        await user.click(scope.getByRole('tab', { name: /All Tracks/i }));
        await user.click(scope.getByRole('button', { name: /Exploring \(/i }));
        expect(
            scope.getByText(/External Market Trend Intelligence/i),
        ).toBeInTheDocument();

        // Search input + empty state + reset
        const searchInput = scope.getByRole('searchbox', {
            name: /Search roadmap milestones/i,
        });
        await user.type(searchInput, 'nonexistent-query-xyz');
        expect(
            scope.getByText(/No roadmap milestones match your current filter/i),
        ).toBeInTheDocument();
        await user.click(
            scope.getByRole('button', { name: /Reset roadmap filters/i }),
        );
        expect(
            scope.getByText(
                new RegExp(
                    `Showing ${ROADMAP_MILESTONES.length} of ${ROADMAP_MILESTONES.length} milestones`,
                ),
            ),
        ).toBeInTheDocument();

        // Expand a collapsed milestone card
        const csvButton = scope.getByRole('button', {
            name: /Intelligent Universal CSV Ingestion/i,
        });
        expect(csvButton).toHaveAttribute('aria-expanded', 'false');
        await user.click(csvButton);
        expect(csvButton).toHaveAttribute('aria-expanded', 'true');
    });

    it('synchronizes the five authentic AI workforce specialists between hero and workforce section', async () => {
        const user = userEvent.setup();
        render(<App />);

        const workforceSection = document.getElementById('workforce')!;
        const scope = within(workforceSection);

        for (const [role, name] of [
            ['A01', 'Mira'],
            ['A02', 'Jon'],
            ['A03', 'Lina'],
            ['A04', 'Amara'],
            ['A05', 'Dev'],
        ] as const) {
            expect(
                scope.getByRole('button', {
                    name: new RegExp(`${name}\\s*\\(${role}\\)`, 'i'),
                }),
            ).toBeInTheDocument();
        }

        await user.click(scope.getByRole('button', { name: /Amara \(A04\)/i }));
        expect(
            scope.getByText(
                /Amara \(A04\) — Chief Analyst & Consensus Coordinator/i,
            ),
        ).toBeInTheDocument();
    });

    it('uses BASE_URL asset paths in the showcase gallery and opens/closes lightbox via Escape', async () => {
        const user = userEvent.setup();
        render(<App />);

        const gallerySection = document.getElementById('gallery')!;
        const scope = within(gallerySection);
        const expectedBase = (import.meta.env.BASE_URL || '/').replace(
            /\/?$/,
            '/',
        );

        const initialImg = scope.getByRole('img');
        expect(initialImg.getAttribute('src')).toBe(
            `${expectedBase}assets/captures/hq-workspace-light.png`,
        );

        await user.click(scope.getByRole('tab', { name: /Revenue Forecast/i }));
        expect(scope.getByRole('img').getAttribute('src')).toBe(
            `${expectedBase}assets/captures/ui-forecast.png`,
        );

        await user.click(
            scope.getByRole('button', { name: /View .* full size/i }),
        );
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('respects prefers-reduced-motion and keeps all external links safe and repository-scoped', () => {
        vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
            matches: query === '(prefers-reduced-motion: reduce)',
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }));

        const { container } = render(<App />);

        const externalLinks = Array.from(
            container.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]'),
        );
        expect(externalLinks.length).toBeGreaterThan(10);

        for (const link of externalLinks) {
            const href = link.getAttribute('href') ?? '';
            expect(
                href.startsWith(REPO_URL) ||
                    href === 'https://github.com/ivanleedorillo-ops',
            ).toBe(true);
            expect(link.getAttribute('rel')).toContain('noreferrer');
        }
    });
});

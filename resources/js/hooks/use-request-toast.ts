import { router } from '@inertiajs/react';
import { useEffect } from 'react';
import { toast } from 'sonner';

const toastId = 'inertia-request-failure';

const reload = {
    label: 'Reload page',
    onClick: () => window.location.reload(),
};

function feedback(status: number) {
    switch (status) {
        case 401:
            return {
                title: 'Sign in to continue',
                description: 'Your session may have ended.',
                action: {
                    label: 'Sign in',
                    onClick: () => window.location.assign('/login'),
                },
            };
        case 403:
            return {
                title: 'Access denied',
                description:
                    'Your account does not have permission for this request.',
            };
        case 404:
            return {
                title: 'Page unavailable',
                description: 'Return to your business and open the page again.',
                action: {
                    label: 'Businesses',
                    onClick: () => window.location.assign('/businesses'),
                },
            };
        case 413:
            return {
                title: 'Upload too large',
                description: 'Choose a smaller file and try again.',
            };
        case 419:
            return {
                title: 'This page has expired',
                description: 'Reload the page before trying again.',
                action: reload,
            };
        case 429:
            return {
                title: 'Too many requests',
                description: 'Wait a moment before trying again.',
            };
        default:
            return {
                title:
                    status >= 500
                        ? 'BIZMIND is temporarily unavailable'
                        : 'The request could not be completed',
                description:
                    'Try again. If the problem continues, reload the page.',
                action: reload,
            };
    }
}

export function useRequestToast(): void {
    useEffect(() => {
        const onHttpException = router.on('httpException', ({ detail }) => {
            const { status, headers } = detail.response;
            // Valid Inertia error pages and their visit callbacks can still render normally.
            if ('x-inertia' in headers) return;

            const { title, ...details } = feedback(status);
            toast.error(title, {
                ...details,
                id: toastId,
                duration: Infinity,
                closeButton: true,
            });
            return false;
        });
        const onNetworkError = router.on('networkError', () => {
            toast.error('BIZMIND could not be reached', {
                id: toastId,
                description:
                    'Check your connection and try again, or reload the page.',
                action: reload,
                duration: Infinity,
                closeButton: true,
            });
            return false;
        });
        const onNavigate = router.on('navigate', () => {
            toast.dismiss(toastId);
        });

        return () => {
            onHttpException();
            onNetworkError();
            onNavigate();
        };
    }, []);
}

import type { Auth } from '@/types/auth';

export type NavBusiness = {
    id: number;
    name: string;
    currency_code: string;
    select_url: string;
    office_url: string | null;
};

declare module 'react' {
    interface InputHTMLAttributes<T> {
        passwordrules?: string;
    }
}

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        sharedPageProps: {
            name: string;
            auth: Auth;
            headquartersEnabled: boolean;
            activeBusinessId?: number | null;
            navBusinesses?: NavBusiness[];
            sidebarOpen: boolean;
            [key: string]: unknown;
        };
    }
}

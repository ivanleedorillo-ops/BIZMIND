export const REPO_URL = 'https://github.com/ivanleedorillo-ops/BIZMIND';
export const SITE_URL = 'https://ivanleedorillo-ops.github.io/BIZMIND/';

export function repoBlob(path: string): string {
    return `${REPO_URL}/blob/main/${path.replace(/^\/+/, '')}`;
}

export function publicAsset(path: string): string {
    const base = import.meta.env.BASE_URL || '/BIZMIND/';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    return `${normalizedBase}${path.replace(/^\/+/, '')}`;
}

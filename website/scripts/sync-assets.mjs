/**
 * Copies only explicitly allowlisted public-safe BIZMIND brand marks and
 * synthetic demonstration captures into website/public/assets/ so the static
 * website reuses the single source of truth without duplicating binary files
 * in Git.
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const websiteRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(websiteRoot, '..');
const publicDir = join(websiteRoot, 'public');

const assetManifest = [
    // Official BIZMIND brand marks & icons
    ['public/favicon.svg', 'assets/brand/favicon.svg'],
    ['public/images/app-icon.png', 'assets/brand/app-icon.png'],
    ['public/images/brand/bizmind-mark.svg', 'assets/brand/bizmind-mark.svg'],
    [
        'public/images/brand/bizmind-mark-192.png',
        'assets/brand/bizmind-mark-192.png',
    ],
    [
        'public/images/brand/bizmind-mark-512.png',
        'assets/brand/bizmind-mark-512.png',
    ],
    [
        'public/images/brand/bizmind-logo-horizontal.svg',
        'assets/brand/bizmind-logo-horizontal.svg',
    ],
    [
        'public/images/brand/bizmind-logo-horizontal-dark.svg',
        'assets/brand/bizmind-logo-horizontal-dark.svg',
    ],
    // Authentic public-safe application & Pixel Office captures (synthetic HarvestMart Demo data)
    [
        'public/images/office-preview.webp',
        'assets/captures/office-preview.webp',
    ],
    [
        'media/bizmind-showcase/public/assets/captures/hq-workspace-light.png',
        'assets/captures/hq-workspace-light.png',
    ],
    [
        'media/bizmind-showcase/public/assets/captures/hq-workspace-dark.png',
        'assets/captures/hq-workspace-dark.png',
    ],
    [
        'media/bizmind-showcase/public/assets/captures/ui-analytics.png',
        'assets/captures/ui-analytics.png',
    ],
    [
        'media/bizmind-showcase/public/assets/captures/ui-forecast.png',
        'assets/captures/ui-forecast.png',
    ],
    [
        'media/bizmind-showcase/public/assets/captures/ui-import.png',
        'assets/captures/ui-import.png',
    ],
    [
        'media/bizmind-showcase/public/assets/captures/ui-report-cover.png',
        'assets/captures/ui-report-cover.png',
    ],
    [
        'media/bizmind-showcase/public/assets/captures/ui-report-matrix.png',
        'assets/captures/ui-report-matrix.png',
    ],
];

let copied = 0;

for (const [relativeSource, relativeDest] of assetManifest) {
    const src = join(repoRoot, relativeSource);
    const dest = join(publicDir, relativeDest);
    if (!existsSync(src)) {
        throw new Error(
            `Missing allowlisted BIZMIND public asset: ${relativeSource}`,
        );
    }
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(src, dest);
    copied += 1;
}

// Prevent GitHub Pages from running Jekyll over built static assets
writeFileSync(join(publicDir, '.nojekyll'), '');

console.log(`Synced ${copied} public-safe BIZMIND assets into website/public/`);

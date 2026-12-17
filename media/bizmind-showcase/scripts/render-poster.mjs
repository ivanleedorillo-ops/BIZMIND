import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const showcaseRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(showcaseRoot, '..', '..');
const imagesDir = join(repoRoot, 'public', 'images');
mkdirSync(imagesDir, { recursive: true });

const chrome = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].find((p) => existsSync(p));

const tmpPng = join(showcaseRoot, 'out', 'bizmind-showcase-poster-tmp.png');
const outWebp = join(imagesDir, 'bizmind-showcase-poster.webp');

const serveUrl = await bundle({
    entryPoint: join(showcaseRoot, 'src', 'index.ts'),
    publicDir: join(showcaseRoot, 'public'),
    webpackOverride: (cfg) => {
        const prevAlias =
            cfg.resolve?.alias && !Array.isArray(cfg.resolve.alias)
                ? cfg.resolve.alias
                : {};
        return {
            ...cfg,
            resolve: {
                ...cfg.resolve,
                alias: {
                    ...prevAlias,
                    '@bizmind': resolve(showcaseRoot, '../../resources/js'),
                },
            },
        };
    },
});

const composition = await selectComposition({
    serveUrl,
    id: 'BizmindShowcasePoster',
    browserExecutable: chrome,
});

await renderStill({
    composition,
    serveUrl,
    output: tmpPng,
    frame: 0,
    imageFormat: 'png',
    browserExecutable: chrome,
});

const conv = spawnSync(
    'ffmpeg',
    [
        '-y',
        '-v',
        'error',
        '-i',
        tmpPng,
        '-c:v',
        'libwebp',
        '-quality',
        '88',
        outWebp,
    ],
    { stdio: 'inherit' },
);
if (conv.status !== 0) {
    throw new Error('FFmpeg WebP conversion failed');
}
try {
    unlinkSync(tmpPng);
} catch {
    // ignore cleanup errors
}
console.log(`Rendered custom branded poster to ${outWebp}`);

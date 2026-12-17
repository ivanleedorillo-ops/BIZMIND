import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const showcaseRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(showcaseRoot, 'out');
mkdirSync(outDir, { recursive: true });

const chrome = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].find((p) => existsSync(p));

const mode = process.argv[2] ?? 'landscape';

const jobs = [];
if (mode === 'landscape' || mode === 'all') {
    jobs.push({
        label: '16:9 Landscape MP4 (1920x1080 @ 60fps)',
        compositionId: 'BizmindShowcaseLandscape',
        output: join(outDir, 'bizmind-showcase-16x9.mp4'),
        crf: 17,
    });
}
if (mode === 'vertical' || mode === 'all') {
    jobs.push({
        label: '9:16 Vertical Social MP4 (1080x1920 @ 60fps)',
        compositionId: 'BizmindShowcaseVertical',
        output: join(outDir, 'bizmind-showcase-9x16.mp4'),
        crf: 17,
    });
}
if (mode === 'master' || mode === 'all') {
    jobs.push({
        label: '16:9 High-Quality Editing Master MP4 (CRF 12 @ 60fps)',
        compositionId: 'BizmindShowcaseLandscape',
        output: join(outDir, 'bizmind-showcase-16x9-master.mp4'),
        crf: 12,
    });
}

if (jobs.length === 0) {
    console.error(
        'Usage: node scripts/render-video.mjs [landscape|vertical|master|all]',
    );
    process.exit(1);
}

console.log('Bundling BIZMIND Showcase...');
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

for (const job of jobs) {
    const startMs = Date.now();
    console.log(`\n=== Rendering ${job.label} ===`);
    const composition = await selectComposition({
        serveUrl,
        id: job.compositionId,
        browserExecutable: chrome,
    });

    let lastLogged = -10;
    await renderMedia({
        composition,
        serveUrl,
        codec: 'h264',
        audioCodec: 'aac',
        audioBitrate: '192k',
        pixelFormat: 'yuv420p',
        imageFormat: 'png',
        crf: job.crf,
        muted: false,
        overwrite: true,
        concurrency: '50%',
        outputLocation: job.output,
        browserExecutable: chrome,
        onProgress: ({ progress }) => {
            const pct = Math.floor(progress * 100);
            if (pct >= lastLogged + 10 || pct === 100) {
                lastLogged = pct;
                console.log(`  [${job.compositionId}] ${pct}%`);
            }
        },
    });

    const bytes = statSync(job.output).size;
    const elapsedSec = ((Date.now() - startMs) / 1000).toFixed(1);
    console.log(
        `  Completed ${job.output} (${(bytes / (1024 * 1024)).toFixed(2)} MB in ${elapsedSec}s)`,
    );
}

console.log('\nAll requested MP4 renders finished cleanly.');

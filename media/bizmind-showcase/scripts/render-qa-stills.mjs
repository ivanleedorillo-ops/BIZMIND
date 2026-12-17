import { bundle } from '@remotion/bundler';
import { renderStill, selectComposition } from '@remotion/renderer';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const showcaseRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const qaDir = join(showcaseRoot, 'out', 'qa-stills');
mkdirSync(qaDir, { recursive: true });

const chrome = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].find((p) => existsSync(p));

// Exact frames aligned to our 72.70s (4,362-frame) timeline across all 10 scenes
const samples = [
    { name: 's01-hook-title', frame: 52 },
    { name: 's01-hook-agents', frame: 138 },
    { name: 's02-imagine', frame: 410 },
    { name: 's03-plan', frame: 790 },
    { name: 's04-build', frame: 1120 },
    { name: 's05-meet-hq', frame: 1580 },
    { name: 's06-data-charts', frame: 1960 },
    { name: 's06-forecast-report', frame: 2170 },
    { name: 's07-workforce', frame: 2630 },
    { name: 's08-future-ch1', frame: 2940 },
    { name: 's08-future-ch3', frame: 3230 },
    { name: 's09-still-building', frame: 3780 },
    { name: 's10-ending-lockup', frame: 4280 },
];

console.log('Bundling Remotion showcase once...');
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

for (const [compId, prefix] of [
    ['BizmindShowcaseLandscape', 'h'],
    ['BizmindShowcaseVertical', 'v'],
]) {
    const composition = await selectComposition({
        serveUrl,
        id: compId,
        browserExecutable: chrome,
    });
    for (const s of samples) {
        const frame = Math.min(s.frame, composition.durationInFrames - 1);
        const output = join(qaDir, `${prefix}-${s.name}.png`);
        await renderStill({
            composition,
            serveUrl,
            output,
            frame,
            imageFormat: 'png',
            browserExecutable: chrome,
        });
        console.log(`  Rendered ${prefix}-${s.name}.png (frame ${frame})`);
    }
}

console.log(`Done! All ${samples.length * 2} QA stills saved to ${qaDir}`);

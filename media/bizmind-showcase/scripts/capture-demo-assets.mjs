/**
 * Captures authentic BIZMIND UI screenshots & high-res isometric Pixel Office scenes
 * from an isolated temporary SQLite database seeded with synthetic demonstration data.
 *
 * Zero modifications to bizmind_dev, zero live AI API calls, zero private business data.
 *
 * Usage: node media/bizmind-showcase/scripts/capture-demo-assets.mjs
 */
import { spawn, spawnSync } from 'node:child_process';
import {
    copyFileSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const showcaseRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(showcaseRoot, '..', '..');
const tools = join(repoRoot, '.tooling');
const php = existsSync(join(tools, 'php-8.3.37', 'php.exe'))
    ? join(tools, 'php-8.3.37', 'php.exe')
    : 'php';
const chrome =
    [
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    ].find((p) => existsSync(p)) ?? 'google-chrome';

const capturesDir = join(showcaseRoot, 'public', 'assets', 'captures');
const brandDir = join(showcaseRoot, 'public', 'assets', 'brand');
const dataDir = join(showcaseRoot, 'src', 'data');
mkdirSync(capturesDir, { recursive: true });
mkdirSync(brandDir, { recursive: true });
mkdirSync(dataDir, { recursive: true });

// Copy official BIZMIND brand SVG assets into media/bizmind-showcase/public/assets/brand/
for (const file of [
    'bizmind-mark.svg',
    'bizmind-mark-dark.svg',
    'bizmind-mark-light.svg',
    'bizmind-logo-horizontal.svg',
    'bizmind-logo-horizontal-dark.svg',
    'bizmind-mark-512.png',
]) {
    const src = join(repoRoot, 'public', 'images', 'brand', file);
    if (existsSync(src)) {
        copyFileSync(src, join(brandDir, file));
    }
}

const scratch = mkdtempSync(join(tools, 'showcase-capture-'));
const database = join(scratch, 'showcase.sqlite');
const storage = join(scratch, 'storage');
const origin = 'http://127.0.0.1:8037';

for (const dir of [
    'app',
    'app/private',
    'app/private/sales-imports',
    'framework/views',
    'framework/sessions',
    'framework/cache/data',
    'logs',
]) {
    mkdirSync(join(storage, dir), { recursive: true });
}
writeFileSync(database, '');

const env = {
    ...process.env,
    APP_ENV: 'testing',
    APP_URL: origin,
    DB_CONNECTION: 'sqlite',
    DB_DATABASE: database,
    DB_URL: '',
    QUEUE_CONNECTION: 'database',
    SESSION_DRIVER: 'file',
    CACHE_STORE: 'file',
    LARAVEL_STORAGE_PATH: storage,
    BIZMIND_HQ_ENABLED: 'true',
    BIZMIND_HQ_REALTIME: 'false',
    BIZMIND_OPENAI_LIVE_ENABLED: 'false',
    BIZMIND_GEMINI_LIVE_ENABLED: 'false',
};

function runPhp(args) {
    const res = spawnSync(php, args, {
        cwd: repoRoot,
        env,
        encoding: 'utf8',
        windowsHide: true,
    });
    if (res.status !== 0) {
        throw new Error('PHP failed: ' + (res.stderr || res.stdout).trim());
    }
    return res.stdout;
}

console.log('1/4 Seeding isolated SQLite demonstration database...');
runPhp(['artisan', 'migrate', '--seed', '--no-interaction']);
const seedOut = runPhp([
    join(showcaseRoot, 'scripts', 'capture-demo-seed.php'),
]);
let fixture;
try {
    fixture = JSON.parse(seedOut.trim());
} catch {
    throw new Error('Seed script returned non-JSON:\n' + seedOut);
}

// Save real deterministic demo metrics for Scene 06 animated charts
writeFileSync(
    join(dataDir, 'captured-metrics.json'),
    JSON.stringify(fixture.demoMetrics, null, 2) + '\n',
);
console.log(
    `   Seeded ${fixture.demoMetrics.businessName}: PHP ${fixture.demoMetrics.netRevenue} net revenue, ${fixture.demoMetrics.monthlySeries.length} months, ${fixture.demoMetrics.topProducts.length} top products.`,
);

console.log(
    '2/4 Launching isolated temporary HTTP server & Headless Chrome...',
);
const server = spawn(
    php,
    [
        '-S',
        '127.0.0.1:8037',
        '-t',
        join(repoRoot, 'public'),
        join(
            repoRoot,
            'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php',
        ),
    ],
    { cwd: join(repoRoot, 'public'), env, windowsHide: true, stdio: 'ignore' },
);
const browser = spawn(
    chrome,
    [
        '--headless=new',
        '--disable-gpu',
        '--disable-background-networking',
        '--no-first-run',
        `--user-data-dir=${join(scratch, 'profile')}`,
        '--remote-debugging-port=0',
        'about:blank',
    ],
    { windowsHide: true, stdio: 'ignore' },
);

async function until(label, check, timeout = 30000) {
    const end = Date.now() + timeout;
    do {
        try {
            const val = await check();
            if (val) return val;
        } catch {}
        await sleep(100);
    } while (Date.now() < end);
    throw new Error('Timed out waiting for ' + label);
}

let socket;
try {
    await until('HTTP server', async () => (await fetch(`${origin}/up`)).ok);
    const portFile = join(scratch, 'profile', 'DevToolsActivePort');
    const port = await until(
        'Chrome DevTools port',
        () =>
            existsSync(portFile) &&
            readFileSync(portFile, 'utf8').split('\n')[0],
    );
    const target = await until('Chrome page target', async () =>
        (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(
            ({ type }) => type === 'page',
        ),
    );

    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => {
        socket.addEventListener('open', res, { once: true });
        socket.addEventListener('error', rej, { once: true });
    });

    let idSeq = 0;
    const pending = new Map();
    socket.addEventListener('message', ({ data }) => {
        const msg = JSON.parse(data);
        const h = pending.get(msg.id);
        if (!h) return;
        pending.delete(msg.id);
        if (msg.error) h.reject(new Error(msg.error.message));
        else h.resolve(msg.result);
    });
    const send = (method, params = {}) =>
        new Promise((resolve, reject) => {
            const id = ++idSeq;
            pending.set(id, { resolve, reject });
            socket.send(JSON.stringify({ id, method, params }));
        });
    const evaluate = async (expression) => {
        const res = await send('Runtime.evaluate', {
            expression,
            returnByValue: true,
            awaitPromise: true,
        });
        if (res.exceptionDetails) {
            throw new Error(JSON.stringify(res.exceptionDetails));
        }
        return res.result.value;
    };
    const snap = async (filename, clip) => {
        const params = { format: 'png' };
        if (clip) params.clip = { ...clip, scale: 1 };
        const shot = await send('Page.captureScreenshot', params);
        writeFileSync(
            join(capturesDir, filename),
            Buffer.from(shot.data, 'base64'),
        );
        console.log(`   Captured ${filename}`);
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
        width: 1600,
        height: 960,
        deviceScaleFactor: 1,
        mobile: false,
    });

    // Sign in
    console.log('3/4 Signing in & capturing authentic BIZMIND screens...');
    await send('Page.navigate', { url: `${origin}/login` });
    await until('login input', () =>
        evaluate('Boolean(document.querySelector("input[name=email]"))'),
    );
    await evaluate('document.querySelector("input[name=email]").focus()');
    await send('Input.insertText', { text: fixture.email });
    await evaluate('document.querySelector("input[name=password]").focus()');
    await send('Input.insertText', { text: fixture.password });
    await evaluate('document.querySelector("button[type=submit]").click()');
    await until('logged in', () =>
        evaluate('!location.pathname.includes("/login")'),
    );

    // 1. AI Headquarters — full workspace (Light) + pure crisp isometric Phaser office canvas
    await send('Page.navigate', {
        url: `${origin}${fixture.urls.headquarters}`,
    });
    await until('Phaser canvas mounted', () =>
        evaluate(
            'Boolean(document.querySelector("canvas") && document.querySelector("canvas").width > 400)',
        ),
    );
    await sleep(1800);
    await snap('hq-workspace-light.png');

    // Capture pure pixel-office canvas with inspector collapsed at wide 1920x1080 for crisp camera pans!
    await send('Emulation.setDeviceMetricsOverride', {
        width: 1920,
        height: 1080,
        deviceScaleFactor: 1,
        mobile: false,
    });
    await evaluate(`(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Inspector');
        if (btn) btn.click();
    })()`);
    await sleep(800);
    await evaluate(`(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Fit');
        if (btn) btn.click();
    })()`);
    await sleep(1000);

    const canvasRect = await evaluate(`(() => {
        const c = document.querySelector('canvas');
        if (!c) return null;
        const r = c.getBoundingClientRect();
        return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
    })()`);
    if (canvasRect && canvasRect.width > 600) {
        await snap('hq-office-canvas.png', canvasRect);
    }

    // Also re-open inspector and toggle Dark (Nighttime Office) mode for dark HQ screenshot
    await send('Emulation.setDeviceMetricsOverride', {
        width: 1600,
        height: 960,
        deviceScaleFactor: 1,
        mobile: false,
    });
    await evaluate(`(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Inspector');
        if (btn) btn.click();
        document.documentElement.classList.add('dark');
        document.documentElement.style.colorScheme = 'dark';
    })()`);
    await sleep(800);
    await snap('hq-workspace-dark.png');
    await evaluate(`(() => {
        document.documentElement.classList.remove('dark');
        document.documentElement.style.colorScheme = 'light';
    })()`);

    // 2. Business Overview
    await send('Page.navigate', { url: `${origin}${fixture.urls.overview}` });
    await until('overview ready', () =>
        evaluate('document.body.innerText.includes("HarvestMart Demo")'),
    );
    await sleep(500);
    await snap('ui-overview.png');

    // 3. Mira CSV Import Intelligence
    await send('Page.navigate', { url: `${origin}${fixture.urls.import}` });
    await until('import page ready', () =>
        evaluate('document.body.innerText.includes("Mira")'),
    );
    await sleep(500);
    await snap('ui-import.png');

    // 4. Sales Analytics Overview (12 months)
    await send('Page.navigate', { url: `${origin}${fixture.urls.analytics}` });
    await until('analytics ready', () =>
        evaluate(
            'document.body.innerText.includes("713,601.55") || document.body.innerText.includes("Net revenue")',
        ),
    );
    await sleep(900);
    await snap('ui-analytics.png');

    // 5. Revenue Forecast
    await send('Page.navigate', { url: `${origin}${fixture.urls.forecasts}` });
    await until('forecast ready', () =>
        evaluate(
            'document.body.innerText.includes("Four-week projected total") || document.body.innerText.includes("Revenue forecast")',
        ),
    );
    await sleep(900);
    await snap('ui-forecast.png');

    // 6. 20-Section Strategic Consultancy Report (Cover + Exec Summary)
    await send('Page.navigate', { url: `${origin}${fixture.urls.report}` });
    await until('report ready', () =>
        evaluate('Boolean(document.getElementById("sec-01-cover"))'),
    );
    await sleep(900);
    await snap('ui-report-cover.png');

    // Scroll to Product Opportunity Matrix & Charts inside the report
    await evaluate(`(() => {
        const el = document.getElementById('sec-07-products') || document.getElementById('sec-05-financials');
        if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
    })()`);
    await sleep(700);
    await snap('ui-report-matrix.png');

    console.log(
        '4/4 Capture complete! All authentic demonstration assets saved.',
    );
} finally {
    try {
        socket?.close();
    } catch {}
    try {
        browser.kill();
    } catch {}
    try {
        server.kill();
    } catch {}
    await sleep(300);
    try {
        rmSync(scratch, { recursive: true, force: true });
    } catch {}
}

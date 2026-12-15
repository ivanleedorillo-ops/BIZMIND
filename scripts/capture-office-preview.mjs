/**
 * Reproducibly captures public/images/office-preview.webp directly from the actual
 * Phaser.js AI Headquarters scene using an isolated synthetic SQLite fixture
 * (zero confidential business data, zero AI-generated artwork).
 *
 * Usage: node scripts/capture-office-preview.mjs
 */
import { spawn, spawnSync } from 'node:child_process';
import {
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

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tools = join(root, '.tooling');
const php = existsSync(join(tools, 'php-8.3.37', 'php.exe'))
    ? join(tools, 'php-8.3.37', 'php.exe')
    : 'php';
const chrome =
    [
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    ].find((p) => existsSync(p)) ?? 'google-chrome';

const outWebp = join(root, 'public/images/office-preview.webp');
const scratch = mkdtempSync(join(tools, 'office-preview-'));
const database = join(scratch, 'preview.sqlite');
const storage = join(scratch, 'storage');
const origin = 'http://127.0.0.1:8023';

for (const dir of [
    'app',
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
    BIZMIND_BROWSER_DB: database,
    BIZMIND_HQ_ENABLED: 'true',
    BIZMIND_HQ_REALTIME: 'false',
    BIZMIND_OPENAI_LIVE_ENABLED: 'false',
    BIZMIND_GEMINI_LIVE_ENABLED: 'false',
};

function runPhp(args) {
    const res = spawnSync(php, args, {
        cwd: root,
        env,
        encoding: 'utf8',
        windowsHide: true,
    });
    if (res.status !== 0)
        throw new Error(
            'PHP setup failed: ' + (res.stderr || res.stdout).trim(),
        );
    return res.stdout;
}

runPhp(['artisan', 'migrate', '--seed', '--no-interaction']);
const fixture = JSON.parse(
    runPhp([join(tools, 'phase02-browser-fixture.php')]),
);

const server = spawn(
    php,
    [
        '-S',
        '127.0.0.1:8023',
        '-t',
        join(root, 'public'),
        join(
            root,
            'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php',
        ),
    ],
    { cwd: join(root, 'public'), env, windowsHide: true, stdio: 'ignore' },
);
const browser = spawn(
    chrome,
    [
        '--headless',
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
        await sleep(80);
    } while (Date.now() < end);
    throw new Error('Timed out waiting for ' + label);
}

let socket;
try {
    await until(
        'preview HTTP server',
        async () => (await fetch(`${origin}/up`)).ok,
    );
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
        if (res.exceptionDetails)
            throw new Error(JSON.stringify(res.exceptionDetails));
        return res.result.value;
    };

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', {
        width: 1600,
        height: 960,
        deviceScaleFactor: 1,
        mobile: false,
    });

    // Sign into synthetic preview business
    await send('Page.navigate', { url: `${origin}/login` });
    await until('login input', () =>
        evaluate('Boolean(document.querySelector("input[name=email]"))'),
    );
    await evaluate('document.querySelector("input[name=email]").focus()');
    await send('Input.insertText', { text: fixture.email });
    await evaluate('document.querySelector("input[name=password]").focus()');
    await send('Input.insertText', { text: fixture.password });
    await evaluate('document.querySelector("button[type=submit]").click()');
    await until('businesses loaded', () =>
        evaluate('document.body.innerText.includes("Your businesses")'),
    );

    // Open actual AI Headquarters
    await send('Page.navigate', {
        url: `${origin}/businesses/${fixture.business}/headquarters`,
    });
    await until('HQ canvas ready', () =>
        evaluate(
            'Boolean(document.querySelector("[data-office-scene=ready] canvas"))',
        ),
    );

    // Collapse the right inspector so the office canvas gets maximum width & crisp 1:1 framing
    await evaluate(
        `[...document.querySelectorAll('button')].find((b) => /inspector/i.test(b.textContent.trim()))?.click()`,
    );
    await sleep(300);

    // Hide dialogue bubbles for a clean representative architectural office preview
    await evaluate(
        `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Dialogue')?.click()`,
    );
    await sleep(180);
    await evaluate(`(() => {
        for (const label of document.querySelectorAll('label')) {
            if (/Show speech bubbles|Show thought bubbles/i.test(label.textContent || '')) {
                const cb = label.querySelector('input[type="checkbox"]');
                if (cb && cb.checked) cb.click();
            }
        }
    })()`);
    await evaluate(
        `[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Dialogue')?.click()`,
    );

    // Fit office cleanly after inspector collapsed and wait briefly for agents to look lively
    await sleep(200);
    await evaluate(
        `[...document.querySelectorAll('button')].find((b) => /fit/i.test(b.getAttribute('aria-label') || b.textContent.trim()))?.click()`,
    );
    await sleep(3500);

    // Pause office life right before capture so sprites settle cleanly
    await evaluate(
        `[...document.querySelectorAll('button')].find((b) => /Pause office life/i.test(b.textContent.trim()))?.click()`,
    );
    await sleep(250);

    const clip = await evaluate(`(() => {
        const el = document.querySelector('[data-office-scene="ready"] canvas');
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height), scale: 1 };
    })()`);

    const { data: webpB64 } = await send('Page.captureScreenshot', {
        format: 'webp',
        quality: 94,
        clip,
    });
    const buffer = Buffer.from(webpB64, 'base64');
    writeFileSync(outWebp, buffer);
    console.log(
        JSON.stringify({ saved: outWebp, bytes: buffer.length, clip }, null, 2),
    );
} finally {
    try {
        socket?.close();
    } catch {}
    for (const p of [browser, server]) {
        try {
            p.kill();
        } catch {}
    }
    await sleep(400);
    try {
        rmSync(scratch, { recursive: true, force: true });
    } catch {}
}

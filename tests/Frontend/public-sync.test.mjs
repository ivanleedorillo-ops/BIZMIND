import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runPublicSyncAudit } from '../../scripts/check-public-sync.mjs';

const REPO_ROOT = process.cwd();

/**
 * Copies only the files inspected by runPublicSyncAudit into an isolated
 * temporary directory so negative tests never modify real repository files.
 */
function createIsolatedSyncFixture() {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bizmind-sync-'));

    const filesToCopy = [
        'app/Services/Analytics/SalesAnalytics.php',
        'app/Services/Workflows/StrategicReportValidator.php',
        'CHANGELOG.md',
        'README.md',
        'TASKS.md',
        'LICENSE',
        'NOTICE',
        'THIRD_PARTY_LICENSES.md',
        'CONTRIBUTING.md',
        'CODE_OF_CONDUCT.md',
        'SECURITY.md',
        '.github/workflows/pages.yml',
        'website/package.json',
        'website/src/components/HeroSection.tsx',
        'website/src/components/FeaturesSection.tsx',
        'website/src/components/ArchitectureSection.tsx',
        'website/src/data/features.ts',
        'website/src/data/gallery.ts',
        'website/src/data/workforce.ts',
        'website/src/data/updates.ts',
        'website/src/data/roadmap.ts',
    ];

    for (const rel of filesToCopy) {
        const src = path.join(REPO_ROOT, rel);
        const dst = path.join(tmpDir, rel);
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.copyFileSync(src, dst);
    }

    // Mirror docs/ markdown files referenced by README.md and website/ data
    const docsSrc = path.join(REPO_ROOT, 'docs');
    const docsDst = path.join(tmpDir, 'docs');
    fs.cpSync(docsSrc, docsDst, { recursive: true });

    return tmpDir;
}

void test('real repository passes all public synchronization checks cleanly', () => {
    const result = runPublicSyncAudit(REPO_ROOT);

    assert.equal(
        result.ok,
        true,
        `Expected real repo to pass sync audit, got errors:\n${result.errors.join('\n')}`,
    );
    assert.equal(result.versionTag, 'V1.6.4');
    assert.equal(result.calcVersion, '11');
    assert.equal(result.baseCheckCount, 21);
    assert.ok(result.checks.length >= 25);
});

void test('detects outdated Development Status current version in README.md without touching repo files', () => {
    const tmpDir = createIsolatedSyncFixture();

    try {
        const readmePath = path.join(tmpDir, 'README.md');
        const original = fs.readFileSync(readmePath, 'utf8');
        const mutated = original.replace(
            /- \*\*Latest locally verified version:\*\* \*\*V\d+\.\d+\.\d+\*\*/,
            '- **Latest verified version:** **V1.6.2**',
        );
        assert.notEqual(mutated, original);
        fs.writeFileSync(readmePath, mutated, 'utf8');

        const result = runPublicSyncAudit(tmpDir);

        assert.equal(result.ok, false);
        assert.ok(
            result.errors.some(
                (err) =>
                    err.includes(
                        'README.md Development Status latest verified version',
                    ) &&
                    err.includes('V1.6.2') &&
                    err.includes('V1.6.4'),
            ),
            `Expected actionable Development Status mismatch error, got: ${result.errors.join('; ')}`,
        );
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

void test('detects mismatched README Implemented heading and stale website check counts', () => {
    const tmpDir = createIsolatedSyncFixture();

    try {
        const readmePath = path.join(tmpDir, 'README.md');
        fs.writeFileSync(
            readmePath,
            fs
                .readFileSync(readmePath, 'utf8')
                .replace(
                    '### Implemented (V1.6.4)',
                    '### Implemented (V1.6.2)',
                ),
            'utf8',
        );

        const archPath = path.join(
            tmpDir,
            'website/src/components/ArchitectureSection.tsx',
        );
        fs.writeFileSync(
            archPath,
            fs
                .readFileSync(archPath, 'utf8')
                .replace(
                    '21-check validated plans',
                    '17-check validated plans',
                ),
            'utf8',
        );

        const galleryPath = path.join(tmpDir, 'website/src/data/gallery.ts');
        fs.writeFileSync(
            galleryPath,
            fs
                .readFileSync(galleryPath, 'utf8')
                .replace('21-Check Validated', '17-Check Validated'),
            'utf8',
        );

        const result = runPublicSyncAudit(tmpDir);

        assert.equal(result.ok, false);
        assert.ok(
            result.errors.some((e) =>
                e.includes('README.md Implemented features heading version'),
            ),
        );
        assert.ok(
            result.errors.some((e) =>
                e.includes(
                    'Website ArchitectureSection validation check count',
                ),
            ),
        );
        assert.ok(
            result.errors.some((e) =>
                e.includes('Website gallery.ts validation check badge'),
            ),
        );
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

void test('allows historical version entries and earlier published-release references without false positives', () => {
    const tmpDir = createIsolatedSyncFixture();

    try {
        // Confirm historical V1.6.2 / V1.6.3 entries remain present in CHANGELOG and README published-release line
        const changelog = fs.readFileSync(
            path.join(tmpDir, 'CHANGELOG.md'),
            'utf8',
        );
        const readme = fs.readFileSync(path.join(tmpDir, 'README.md'), 'utf8');

        assert.ok(changelog.includes('V1.6.3'));
        assert.ok(changelog.includes('V1.6.2'));
        assert.ok(
            readme.includes('Latest published public release') &&
                readme.includes('**V1.6.2**'),
        );

        const result = runPublicSyncAudit(tmpDir);

        assert.equal(
            result.ok,
            true,
            `Expected historical/published references to pass without false positives, got:\n${result.errors.join('\n')}`,
        );
    } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    }
});

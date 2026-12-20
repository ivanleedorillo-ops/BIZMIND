#!/usr/bin/env node
/**
 * Deterministic BIZMIND Public Documentation & GitHub Pages Synchronization Auditor.
 *
 * Verifies that verified codebase facts (authoritative current version, analytics
 * calculation version, deterministic report validation check count, README current
 * status declarations, documentation links, motto, manual Pages deployment policy,
 * and public-asset safety) stay aligned across:
 *   - Laravel backend source of truth
 *   - CHANGELOG.md, README.md, & docs/PROJECT_STATE.md
 *   - website/ (official GitHub Pages site)
 *   - .github/workflows/pages.yml
 *
 * Distinguishes current-version declarations from historical version entries so
 * changelog records, past evaluations, and published-release references never
 * trigger false positives.
 *
 * Runs completely offline with zero external API calls or daemons.
 */
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

function extractSection(markdown, heading) {
    const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(
        `^##\\s+${escaped}\\s*$([\\s\\S]*?)(?=^##\\s+|^---\\s*$|\\Z)`,
        'm',
    );
    const match = markdown.match(regex);
    return match ? match[1] : '';
}

export function runPublicSyncAudit(rootDir = process.cwd()) {
    const errors = [];
    const checks = [];

    function read(relPath) {
        const abs = path.join(rootDir, relPath);
        if (!fs.existsSync(abs)) {
            errors.push(`Missing required file: ${relPath}`);
            return '';
        }
        return fs.readFileSync(abs, 'utf8');
    }

    function record(ok, label, detail) {
        checks.push({ ok, label, detail });
        if (!ok) {
            errors.push(`${label}: ${detail}`);
        }
    }

    // 1. Read authoritative backend, changelog, docs, and website files
    const salesAnalytics = read('app/Services/Analytics/SalesAnalytics.php');
    const validatorPhp = read(
        'app/Services/Workflows/StrategicReportValidator.php',
    );
    const changelog = read('CHANGELOG.md');
    const readme = read('README.md');
    const projectState = read('docs/PROJECT_STATE.md');
    const websitePkgRaw = read('website/package.json');
    const heroTsx = read('website/src/components/HeroSection.tsx');
    const featuresTsx = read('website/src/components/FeaturesSection.tsx');
    const architectureTsx = read(
        'website/src/components/ArchitectureSection.tsx',
    );
    const featuresData = read('website/src/data/features.ts');
    const galleryData = read('website/src/data/gallery.ts');
    const workforceData = read('website/src/data/workforce.ts');
    const updatesData = read('website/src/data/updates.ts');
    const roadmapData = read('website/src/data/roadmap.ts');
    const pagesYml = read('.github/workflows/pages.yml');

    const calcVersionMatch = salesAnalytics.match(
        /public const VERSION\s*=\s*(\d+)\s*;/,
    );
    const calcVersion = calcVersionMatch ? calcVersionMatch[1] : null;
    record(
        Boolean(calcVersion),
        'Backend SalesAnalytics::VERSION',
        calcVersion ? `v${calcVersion}` : 'Could not parse VERSION',
    );

    const checksArrayMatch = validatorPhp.match(
        /\$checks\s*=\s*\[([\s\S]*?)\];/,
    );
    const baseCheckCount = checksArrayMatch
        ? (checksArrayMatch[1].match(/'[a-z0-9_]+'/g) ?? []).length
        : 0;
    record(
        baseCheckCount >= 17,
        'StrategicReportValidator base checks',
        `${baseCheckCount} deterministic checks`,
    );

    // Authoritative current version: top `## ... V#.#.#` heading in CHANGELOG.md
    const changelogVersionMatch = changelog.match(
        /^##\s+.*?\bV(\d+\.\d+\.\d+)\b/m,
    );
    const latestVersion = changelogVersionMatch
        ? changelogVersionMatch[1]
        : null;
    const versionTag = latestVersion ? `V${latestVersion}` : null;
    record(
        Boolean(latestVersion),
        'CHANGELOG.md authoritative current version',
        versionTag ?? 'Could not parse latest V#.#.# header in CHANGELOG.md',
    );

    let websiteVersion = null;
    try {
        websiteVersion = JSON.parse(websitePkgRaw).version ?? null;
    } catch {
        websiteVersion = null;
    }
    record(
        Boolean(latestVersion && websiteVersion === latestVersion),
        'website/package.json version alignment',
        `website=${websiteVersion} vs CHANGELOG=${latestVersion}`,
    );

    // Top heading in docs/PROJECT_STATE.md must reflect current version (ignores lower historical entries)
    if (versionTag) {
        const stateTopMatch = projectState.match(
            /^##\s+.*?\b(V\d+\.\d+\.\d+)\b/m,
        );
        const stateTopVersion = stateTopMatch ? stateTopMatch[1] : null;
        record(
            stateTopVersion === versionTag,
            'docs/PROJECT_STATE.md latest heading version',
            stateTopVersion === versionTag
                ? `Aligned (${stateTopVersion})`
                : `Top heading is ${stateTopVersion ?? 'missing'}, expected ${versionTag}`,
        );
    }

    // 2. README.md current-version & metric declarations (targeted to avoid historical false positives)
    if (versionTag && calcVersion) {
        const maturityMatch = readme.match(
            /\*\*Current maturity:\*\*\s*[^\n]*?\b(V\d+\.\d+\.\d+)\b/,
        );
        const maturityVersion = maturityMatch ? maturityMatch[1] : null;
        record(
            maturityVersion === versionTag,
            'README.md Current maturity version',
            maturityVersion === versionTag
                ? `Aligned (${maturityVersion})`
                : `Found ${maturityVersion ?? 'missing'} in README.md Current maturity, expected ${versionTag}`,
        );

        const implementedHeadingMatch = readme.match(
            /^###\s+Implemented\s+\((V\d+\.\d+\.\d+)\)/m,
        );
        const implementedVersion = implementedHeadingMatch
            ? implementedHeadingMatch[1]
            : null;
        record(
            implementedVersion === versionTag,
            'README.md Implemented features heading version',
            implementedVersion === versionTag
                ? `Aligned (${implementedVersion})`
                : `Found ${implementedVersion ?? 'missing'} in README.md "### Implemented (...)", expected ${versionTag}`,
        );

        const devStatusSection = extractSection(readme, 'Development Status');
        const latestVerifiedLineMatch = devStatusSection.match(
            /^-\s+\*\*Latest(?:\s+locally)?\s+verified\s+version:\*\*[^\n]*?\b(V\d+\.\d+\.\d+)\b/im,
        );
        const latestVerifiedVersion = latestVerifiedLineMatch
            ? latestVerifiedLineMatch[1]
            : null;
        record(
            latestVerifiedVersion === versionTag,
            'README.md Development Status latest verified version',
            latestVerifiedVersion === versionTag
                ? `Aligned (${latestVerifiedVersion})`
                : `Found ${latestVerifiedVersion ?? 'missing'} in README.md Development Status ("Latest [locally] verified version"), expected ${versionTag}`,
        );

        record(
            readme.includes(`SalesAnalytics::VERSION = ${calcVersion}`),
            'README.md SalesAnalytics::VERSION',
            readme.includes(`SalesAnalytics::VERSION = ${calcVersion}`)
                ? `Aligned (VERSION = ${calcVersion})`
                : `Expected "SalesAnalytics::VERSION = ${calcVersion}" in README.md`,
        );

        const readmeCheckMentions = [
            ...readme.matchAll(
                /(\d+)\s+automated consistency checks|(\d+)-check validated strategic reports|Deterministic\s+(\d+)-Check Report Validation/gi,
            ),
        ].map((m) => Number(m[1] ?? m[2] ?? m[3]));
        const mismatchedReadmeChecks = readmeCheckMentions.filter(
            (n) => n !== baseCheckCount,
        );
        record(
            readmeCheckMentions.length >= 2 &&
                mismatchedReadmeChecks.length === 0,
            'README.md validator check counts',
            readmeCheckMentions.length >= 2 &&
                mismatchedReadmeChecks.length === 0
                ? `All ${readmeCheckMentions.length} README validator counts match ${baseCheckCount}`
                : `Expected all README validator check counts to equal ${baseCheckCount} (found: ${readmeCheckMentions.join(', ') || 'none'})`,
        );

        const docsSection = extractSection(readme, 'Documentation');
        record(
            docsSection.includes(versionTag),
            'README.md Documentation table current version link',
            docsSection.includes(versionTag)
                ? `References ${versionTag} documentation`
                : `Expected ${versionTag} documentation link in README.md "## Documentation" table`,
        );

        const readmeDocLinks = [
            ...readme.matchAll(
                /\]\(((?:docs\/|CHANGELOG\.md|LICENSE|NOTICE|THIRD_PARTY_LICENSES\.md|CONTRIBUTING\.md|CODE_OF_CONDUCT\.md|SECURITY\.md)[^)#\s]*)\)/g,
            ),
        ].map((m) => m[1]);
        const missingReadmeDocs = [...new Set(readmeDocLinks)].filter(
            (rel) => !fs.existsSync(path.join(rootDir, rel)),
        );
        record(
            missingReadmeDocs.length === 0,
            'README.md local documentation links',
            missingReadmeDocs.length === 0
                ? `All ${new Set(readmeDocLinks).size} local links exist`
                : `Missing files linked from README.md: ${missingReadmeDocs.join(', ')}`,
        );
    }

    // 3. GitHub Pages website synchronization
    if (versionTag) {
        record(
            heroTsx.includes(`${versionTag} · Apache-2.0`),
            'Website Hero version badge',
            heroTsx.includes(`${versionTag} · Apache-2.0`)
                ? `Aligned (${versionTag} · Apache-2.0)`
                : `Expected "${versionTag} · Apache-2.0" in website/src/components/HeroSection.tsx`,
        );
        record(
            heroTsx.includes('Imagine, Plan, Build.'),
            'Website Hero motto',
            heroTsx.includes('Imagine, Plan, Build.')
                ? 'Motto preserved'
                : 'Missing "Imagine, Plan, Build." in HeroSection.tsx',
        );
        record(
            heroTsx.includes(`${baseCheckCount}-check validated reports`),
            'Website Hero validation check count',
            heroTsx.includes(`${baseCheckCount}-check validated reports`)
                ? `Aligned (${baseCheckCount}-check validated reports)`
                : `Expected "${baseCheckCount}-check validated reports" in HeroSection.tsx`,
        );
        record(
            featuresTsx.includes(`Verified Capabilities · ${versionTag}`),
            'Website FeaturesSection version label',
            featuresTsx.includes(`Verified Capabilities · ${versionTag}`)
                ? `Aligned (${versionTag})`
                : `Expected "Verified Capabilities · ${versionTag}" in FeaturesSection.tsx`,
        );

        const featuresBodyVersions = [
            ...featuresTsx.matchAll(
                /(?:verified\s+in\s+the|not\s+yet\s+implemented\s+in)\s+(V\d+\.\d+\.\d+)/gi,
            ),
        ].map((m) => m[1]);
        const mismatchedFeatureBodyVersions = featuresBodyVersions.filter(
            (v) => v !== versionTag,
        );
        record(
            featuresBodyVersions.length >= 2 &&
                mismatchedFeatureBodyVersions.length === 0,
            'Website FeaturesSection body version references',
            featuresBodyVersions.length >= 2 &&
                mismatchedFeatureBodyVersions.length === 0
                ? `All ${featuresBodyVersions.length} current-version references aligned (${versionTag})`
                : `Found ${mismatchedFeatureBodyVersions.join(', ') || 'none'} in FeaturesSection.tsx, expected ${versionTag}`,
        );

        record(
            featuresData.includes(`${baseCheckCount} deterministic rules`),
            'Website features.ts validation check count',
            featuresData.includes(`${baseCheckCount} deterministic rules`)
                ? `Aligned (${baseCheckCount} deterministic rules)`
                : `Expected "${baseCheckCount} deterministic rules" in website/src/data/features.ts`,
        );

        record(
            architectureTsx.includes(`${baseCheckCount}-check validated plans`),
            'Website ArchitectureSection validation check count',
            architectureTsx.includes(`${baseCheckCount}-check validated plans`)
                ? `Aligned (${baseCheckCount}-check validated plans)`
                : `Expected "${baseCheckCount}-check validated plans" in website/src/components/ArchitectureSection.tsx`,
        );

        record(
            galleryData.includes(`${baseCheckCount}-Check Validated`),
            'Website gallery.ts validation check badge',
            galleryData.includes(`${baseCheckCount}-Check Validated`)
                ? `Aligned (${baseCheckCount}-Check Validated)`
                : `Expected "${baseCheckCount}-Check Validated" in website/src/data/gallery.ts`,
        );

        const workforceAligned =
            workforceData.includes(
                `${baseCheckCount} deterministic validation checks`,
            ) &&
            workforceData.includes(
                `${baseCheckCount}-Check Validated Publication`,
            );
        record(
            workforceAligned,
            'Website workforce.ts validation check counts',
            workforceAligned
                ? `Aligned (${baseCheckCount} checks)`
                : `Expected "${baseCheckCount} deterministic validation checks" and "${baseCheckCount}-Check Validated Publication" in website/src/data/workforce.ts`,
        );

        const firstUpdateMatch = updatesData.match(/version:\s*'([^']+)'/);
        const firstUpdateVersion = firstUpdateMatch
            ? firstUpdateMatch[1]
            : null;
        record(
            firstUpdateVersion === versionTag,
            'Website updates.ts latest entry',
            `Top update is ${firstUpdateVersion ?? 'none'} (expected ${versionTag})`,
        );

        record(
            roadmapData.includes(`versionTag: '${versionTag}'`),
            'Website roadmap.ts latest milestone',
            roadmapData.includes(`versionTag: '${versionTag}'`)
                ? `Contains ${versionTag} milestone`
                : `Expected milestone with versionTag: '${versionTag}' in website/src/data/roadmap.ts`,
        );

        const liveEvalBlockMatch = roadmapData.match(
            /id:\s*'v1x-live-quality-eval'[\s\S]*?versionTag:\s*'([^']+)'/,
        );
        const liveEvalVersion = liveEvalBlockMatch
            ? liveEvalBlockMatch[1]
            : null;
        const roadmapV2ScopeVersions = [
            ...roadmapData.matchAll(
                /not\s+yet\s+implemented\s+in\s+(V\d+\.\d+\.\d+)/gi,
            ),
        ].map((m) => m[1]);
        const mismatchedRoadmapScope = roadmapV2ScopeVersions.filter(
            (v) => v !== versionTag,
        );
        record(
            liveEvalVersion === versionTag &&
                roadmapV2ScopeVersions.length >= 1 &&
                mismatchedRoadmapScope.length === 0,
            'Website roadmap.ts current evaluation & V2 scope version',
            liveEvalVersion === versionTag &&
                mismatchedRoadmapScope.length === 0
                ? `Aligned (${versionTag})`
                : `Found live-eval=${liveEvalVersion ?? 'missing'}, v2-scope=${roadmapV2ScopeVersions.join(', ') || 'missing'} (expected ${versionTag})`,
        );

        record(
            roadmapData.includes('Publicly Released · GitHub Pages Live'),
            'Website roadmap.ts public release status',
            roadmapData.includes('Publicly Released · GitHub Pages Live')
                ? 'Preserved'
                : 'Missing "Publicly Released · GitHub Pages Live" status in roadmap.ts',
        );
    }

    // 4. Verify all repo docPath / evidenceLinks paths referenced by website data actually exist
    const docPathMatches = [
        ...featuresData.matchAll(/docPath:\s*'([^']+)'/g),
        ...updatesData.matchAll(/docPath:\s*'([^']+)'/g),
        ...roadmapData.matchAll(/path:\s*'([^']+)'/g),
    ].map((m) => m[1]);
    const missingDocs = [...new Set(docPathMatches)].filter(
        (rel) => !fs.existsSync(path.join(rootDir, rel)),
    );
    record(
        missingDocs.length === 0,
        'Website repository document links',
        missingDocs.length === 0
            ? `All ${new Set(docPathMatches).size} referenced repo files exist`
            : `Missing referenced files: ${missingDocs.join(', ')}`,
    );

    // 5. Verify manual-only GitHub Pages workflow policy
    const hasDispatch = /^\s*workflow_dispatch:\s*$/m.test(pagesYml);
    const hasAutoPush = /^\s*push:\s*$/m.test(pagesYml);
    record(
        hasDispatch && !hasAutoPush,
        'GitHub Pages manual-only deployment guard',
        hasDispatch && !hasAutoPush
            ? 'workflow_dispatch only (manual approval preserved)'
            : 'pages.yml must retain workflow_dispatch without automatic push trigger',
    );

    // 6. Verify no private/sensitive files exist inside website/public or website/src
    const forbiddenExt = /\.(env|sqlite|db|csv|key|pem)$/i;
    const leaked = [];
    function scanDir(relDir) {
        const absDir = path.join(rootDir, relDir);
        if (!fs.existsSync(absDir)) return;
        for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
            const nextRel = path.join(relDir, entry.name);
            if (entry.isDirectory()) {
                scanDir(nextRel);
            } else if (
                forbiddenExt.test(entry.name) ||
                entry.name.startsWith('.env')
            ) {
                leaked.push(nextRel);
            }
        }
    }
    scanDir('website/public');
    scanDir('website/src');
    record(
        leaked.length === 0,
        'Website public-asset privacy hygiene',
        leaked.length === 0
            ? 'Zero private/sensitive files in website/'
            : `Forbidden files found: ${leaked.join(', ')}`,
    );

    return {
        ok: errors.length === 0,
        checks,
        errors,
        versionTag,
        latestVersion,
        calcVersion,
        baseCheckCount,
    };
}

const isDirectExecution =
    process.argv[1] &&
    import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectExecution) {
    const result = runPublicSyncAudit(process.cwd());

    for (const c of result.checks) {
        const badge = c.ok ? '[PASS]' : '[FAIL]';
        console.log(`${badge} ${c.label} — ${c.detail}`);
    }

    if (!result.ok) {
        console.error(
            `\nPublic synchronization check failed with ${result.errors.length} issue(s).`,
        );
        process.exit(1);
    }

    console.log(
        `\nAll ${result.checks.length} public synchronization checks passed for ${result.versionTag}.`,
    );
}

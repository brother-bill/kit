/**
 * The packages that will be published import nothing private (epic 74:
 * pmd-online and the shared libraries it compiles in are prepared for a
 * public GPL-3.0 release; singularity, api-time and their API contract stay
 * private). Enforced by `ngx-ui/no-private-imports`
 * (rules/no-private-imports.mjs), which
 * the shared base (index.mjs) turns on for every package listed in
 * `PUBLISHABLE_PACKAGES`, so it cannot be dropped from one package's config.
 *
 * Refused: the private libraries (`PRIVATE_LIBRARIES`) and every app, by
 * package name or by a path into them. A package's own manifest must not
 * declare them either (publishable-boundary.test.mjs).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import plugin from '../plugin.mjs';

export const REPO_ROOT = fileURLToPath(new URL('../../../..', import.meta.url));

/** Workspace packages, relative to the repository root, that will be published. */
export const PUBLISHABLE_PACKAGES = Object.freeze(['libs/kit/ngx-ui', 'libs/kit/ngx-utils']);

/** Libraries that describe the private API; they will not be published. */
export const PRIVATE_LIBRARIES = Object.freeze({
    '@singularity/contracts': 'libs/contracts',
    '@singularity/http-contract': 'libs/kit/http-contract',
});

/**
 * Every app's package name: its manifest's `name`, and `@singularity/<dir>`
 * for a directory with none (an uninitialised submodule still names an app).
 */
export function appPackageNames(root = REPO_ROOT) {
    const apps = join(root, 'apps');
    if (!existsSync(apps)) return [];
    const names = new Set();
    for (const entry of readdirSync(apps, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        names.add(`@singularity/${entry.name}`);
        const manifest = join(apps, entry.name, 'package.json');
        if (existsSync(manifest)) {
            const { name } = JSON.parse(readFileSync(manifest, 'utf8'));
            if (typeof name === 'string') names.add(name);
        }
    }
    return [...names].sort();
}

/** Every package name a publishable package must not import or declare. */
export function forbiddenPackages(root = REPO_ROOT) {
    return [...Object.keys(PRIVATE_LIBRARIES), ...appPackageNames(root)];
}

/** The `ngx-ui/no-private-imports` options for this repository. */
export function noPrivateImportsOptions(root = REPO_ROOT) {
    return {
        packages: forbiddenPackages(root),
        directories: [join(root, 'apps'), ...Object.values(PRIVATE_LIBRARIES).map(dir => join(root, dir))],
    };
}

/** True when `tsconfigRootDir` is one of `PUBLISHABLE_PACKAGES`. */
export function isPublishable(tsconfigRootDir, root = REPO_ROOT) {
    return PUBLISHABLE_PACKAGES.includes(relative(root, tsconfigRootDir).split(sep).join('/'));
}

/** The flat-config blocks for a package: the rule when it is publishable, none otherwise. */
export function publishableBoundaryConfig(tsconfigRootDir) {
    if (!isPublishable(tsconfigRootDir)) return [];
    return [
        {
            files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
            plugins: { 'ngx-ui': plugin },
            rules: { 'ngx-ui/no-private-imports': ['error', noPrivateImportsOptions()] },
        },
    ];
}

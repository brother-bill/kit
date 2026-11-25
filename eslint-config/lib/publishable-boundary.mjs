/**
 * A package that will be published imports nothing that stays private.
 * Enforced by `ngx-ui/no-private-imports` (rules/no-private-imports.mjs),
 * which `createAngularConfig` (index.mjs) turns on for every package its
 * `publishableBoundary` option lists as publishable, so it cannot be dropped
 * from one package's config.
 *
 * What is private and what is published is the consuming repository's
 * knowledge, not the kit's: the repository passes it in, once, from its shared
 * ESLint base (singularity: scripts/eslint/publishable-boundary.mjs, through
 * its root eslint.angular-base.config.mjs).
 *
 * @typedef {object} PublishableBoundary
 * @property {string} root - absolute path of the repository root; the
 *   directories below are relative to it
 * @property {readonly string[]} publishablePackages - package directories,
 *   relative to `root` with `/` separators, that will be published
 * @property {readonly string[]} privatePackages - package names a publishable
 *   package must not import (the name and every subpath)
 * @property {readonly string[]} privateDirectories - directories, relative to
 *   `root`, that a publishable package must not reach into by path
 */
import { join, relative, sep } from 'node:path';
import plugin from '../plugin.mjs';

/** True when `tsconfigRootDir` is one of the boundary's publishable packages. */
export function isPublishable(tsconfigRootDir, { root, publishablePackages }) {
    return publishablePackages.includes(relative(root, tsconfigRootDir).split(sep).join('/'));
}

/** The `ngx-ui/no-private-imports` options for a boundary. */
export function noPrivateImportsOptions({ root, privatePackages, privateDirectories }) {
    return {
        packages: [...privatePackages],
        directories: privateDirectories.map(dir => join(root, dir)),
    };
}

/**
 * The flat-config blocks for a package: the rule when the boundary lists it as
 * publishable, none otherwise (or when there is no boundary at all).
 * @param {string} tsconfigRootDir - the package's root
 * @param {PublishableBoundary} [boundary]
 */
export function publishableBoundaryConfig(tsconfigRootDir, boundary) {
    if (!boundary || !isPublishable(tsconfigRootDir, boundary)) return [];
    return [
        {
            files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}'],
            plugins: { 'ngx-ui': plugin },
            rules: { 'ngx-ui/no-private-imports': ['error', noPrivateImportsOptions(boundary)] },
        },
    ];
}

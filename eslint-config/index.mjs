/**
 * Shared Angular ESLint Base Configuration (`@singularity/eslint-config`)
 *
 * This configuration provides strict TypeScript and Angular linting rules
 * with type-aware linting and WCAG AA accessibility compliance.
 *
 * Usage in a package that declares `@singularity/eslint-config`:
 * ```javascript
 * import { createAngularConfig } from '@singularity/eslint-config';
 * import a11yConfig from '@singularity/eslint-config/a11y';
 *
 * export default createAngularConfig({
 *     prefix: 'app', // or 'lib'
 *     tsconfigRootDir: import.meta.dirname,
 *     includeA11y: true, // optional, defaults to false
 *     a11yConfig, // optional, provide your custom a11y config
 * });
 * ```
 */

import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import angular from 'angular-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ngxUiPlugin from './plugin.mjs';
import { plainTextParser } from './lib/css.mjs';
import { publishableBoundaryConfig } from './lib/publishable-boundary.mjs';

export { ngxUiPlugin };

/** Where a package keeps its counted `ngx-ui/no-fixed-type` allowlist. */
export const FIXED_TYPE_ALLOWLIST = 'fixed-type-allowlist.json';

/**
 * `ngx-ui/no-fixed-type`: type in rem or a type token, never px
 * (guidelines/frontend/responsive.md). Existing violations are counted per
 * file in the package's `fixed-type-allowlist.json`, `{ "<path>": count }`,
 * which only shrinks (see the rule).
 *
 * It is an error everywhere, except in a package that is its own repository
 * (a submodule such as pmd-online, brobot-*, apexbio; a `.git` at its root)
 * and has no allowlist yet: that package lints against whatever commit of
 * this file the superproject has, so it cannot adopt the rule in the same
 * commit that adds it. There it warns until the package commits its
 * allowlist (`{}` when clean), which is the package's own change to make.
 */
export function fixedTypeConfig(tsconfigRootDir) {
    const allowlist = join(tsconfigRootDir, FIXED_TYPE_ALLOWLIST);
    const adopted = existsSync(allowlist);
    const ownRepository = existsSync(join(tsconfigRootDir, '.git'));
    const allow = adopted ? JSON.parse(readFileSync(allowlist, 'utf8')) : {};
    const rule = [adopted || !ownRepository ? 'error' : 'warn', { root: tsconfigRootDir, allow }];
    return [
        {
            files: ['**/*.scss', '**/*.css'],
            languageOptions: { parser: plainTextParser },
        },
        {
            files: ['**/*.ts', '**/*.scss', '**/*.css'],
            plugins: { 'ngx-ui': ngxUiPlugin },
            rules: { 'ngx-ui/no-fixed-type': rule },
        },
    ];
}

/**
 * `@angular-eslint/prefer-on-push-component-change-detection` on every
 * component outside a spec (audit CT-07).
 *
 * An error everywhere, except in a package that is its own repository (a
 * submodule such as pmd-online, brobot-*, apexbio; a `.git` at its root):
 * that package lints against whatever commit of this file the superproject
 * has, so it cannot fix its components in the same commit that adds the
 * rule. There it warns, and the package makes it an error in its own config
 * (`additionalRules`) once it is clean.
 */
export function onPushConfig(tsconfigRootDir) {
    const ownRepository = existsSync(join(tsconfigRootDir, '.git'));
    return [
        {
            files: ['**/*.ts'],
            ignores: ['**/*.spec.ts'],
            rules: {
                '@angular-eslint/prefer-on-push-component-change-detection': ownRepository ? 'warn' : 'error',
            },
        },
    ];
}

/**
 * Creates an Angular ESLint configuration with the specified prefix
 * @param {Object} options - Configuration options
 * @param {string} options.prefix - Component/directive prefix ('app' or 'lib')
 * @param {string} options.tsconfigRootDir - Root directory for tsconfig resolution
 * @param {boolean} [options.includeA11y=false] - Whether to include accessibility config
 * @param {Array} [options.a11yConfig] - Custom accessibility config to merge
 * @param {Array} [options.additionalRules] - Additional custom rules config
 * @param {import('./lib/publishable-boundary.mjs').PublishableBoundary} [options.publishableBoundary] -
 *   which packages will be published and what they must not import; the
 *   repository's shared base passes it for every package (lib/publishable-boundary.mjs)
 * @returns {Array} ESLint configuration array
 */
export function createAngularConfig({
    prefix,
    tsconfigRootDir,
    includeA11y = false,
    a11yConfig = [],
    additionalRules = [],
    publishableBoundary,
}) {
    const config = [
        {
            ignores: [
                'dist/**',
                '.angular/**',
                'node_modules/**',
                // Vitest / Angular coverage output. Angular's @angular/build:unit-test
                // emits HTML reports under `<pkg>/coverage/<pkg>/` that contain
                // unescaped braces in their templates and trip eslint's parser.
                // Coverage output is gitignored anyway; never lint it.
                'coverage/**',
                'coverage-integration/**',
            ],
        },

        // Base JavaScript rules (apply to all JS/TS files, not HTML)
        {
            files: ['**/*.{js,jsx,ts,tsx,mjs,cjs}'],
            ...eslint.configs.recommended,
        },

        // TypeScript rules (apply only to .ts files)
        ...tseslint.configs.recommended.map(c => ({ ...c, files: ['**/*.ts'] })),
        ...tseslint.configs.stylistic.map(c => ({ ...c, files: ['**/*.ts'] })),
        // Angular TypeScript rules (component/directive class rules; they
        // carry no processor, see the inline-template block below)
        ...angular.configs.tsRecommended,

        // TypeScript files with type-aware linting
        {
            files: ['**/*.ts'],
            languageOptions: {
                parserOptions: {
                    projectService: true,
                    tsconfigRootDir,
                },
            },
            rules: {
                // Angular selectors
                '@angular-eslint/directive-selector': [
                    'error',
                    {
                        type: 'attribute',
                        prefix,
                        style: 'camelCase',
                    },
                ],
                '@angular-eslint/component-selector': [
                    'error',
                    {
                        type: 'element',
                        prefix,
                        style: 'kebab-case',
                    },
                ],

                // Strict TypeScript rules
                '@typescript-eslint/no-explicit-any': 'error',
                '@typescript-eslint/no-unused-vars': [
                    'error',
                    {
                        argsIgnorePattern: '^_',
                        varsIgnorePattern: '^_',
                    },
                ],
                '@typescript-eslint/consistent-type-imports': [
                    'error',
                    {
                        prefer: 'type-imports',
                        disallowTypeAnnotations: true,
                        fixStyle: 'separate-type-imports',
                    },
                ],

                // Type-aware safety rules
                '@typescript-eslint/no-floating-promises': 'error',
                '@typescript-eslint/no-misused-promises': 'error',
                '@typescript-eslint/await-thenable': 'error',
                '@typescript-eslint/prefer-nullish-coalescing': 'error',
                '@typescript-eslint/no-unnecessary-condition': 'error',

                // Console restrictions
                'no-console': ['error', { allow: ['warn', 'error', 'info'] }],
            },
        },

        // Every component is OnPush (audit CT-07). The apps are zoneless and
        // signal-driven, and default change detection only hides a field
        // reset from an async callback until something else re-renders (the
        // TTB-03 failure mode). Specs' throwaway test hosts are not UI.
        ...onPushConfig(tsconfigRootDir),

        // Inline templates. The template, a11y and ngx-ui rules below are all
        // scoped to `**/*.html`; this processor hands each component's
        // inline `template:` to them as a virtual .html file
        // (`foo.component.ts/0_inline-template-….component.html`), so they
        // read every template, not just the external ones (audit LIB-40: in
        // most packages the inline ones are the majority). Specs are left
        // out: their templates are fixtures for a behaviour, not UI anyone
        // meets.
        {
            files: ['**/*.ts'],
            ignores: ['**/*.spec.ts'],
            processor: angular.processInlineTemplates,
        },

        // HTML templates (external files and processed inline templates)
        ...angular.configs.templateRecommended.map(c => ({
            ...c,
            files: ['**/*.html'],
        })),
        ...angular.configs.templateAccessibility.map(c => ({
            ...c,
            files: ['**/*.html'],
        })),

        // Stylesheets and inline component styles: no fixed type
        ...fixedTypeConfig(tsconfigRootDir),

        // A package the repository lists as publishable imports nothing it
        // lists as private (lib/publishable-boundary.mjs).
        ...publishableBoundaryConfig(tsconfigRootDir, publishableBoundary),

        // Custom a11y config if provided
        ...(includeA11y && a11yConfig.length > 0 ? a11yConfig : []),

        // Additional custom rules if provided. Singularity passes its
        // monorepo-only blocks here (the library boundary and the contracts
        // barrel, scripts/eslint/), through its root eslint.angular-base.config.mjs.
        ...additionalRules,

        // Prettier compatibility (must be last)
        eslintConfigPrettier,
    ];

    return config;
}

// Export for direct use if needed
export default createAngularConfig;

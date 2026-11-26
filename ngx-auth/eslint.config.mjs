import { createAngularConfig, restrictedTypeImports } from '../eslint.angular.config.mjs';

/**
 * An app loads ngx-auth at startup, so a value import of the contract or of
 * zod puts zod and every auth route and schema in its initial bundle (#1778
 * took client-time from 806 kB to 1.27 MB). Values come from ./auth-routes
 * instead; types stay allowed (erased at compile time), and specs, which are
 * not bundled, may import anything.
 */
const ZOD_FREE_MESSAGE =
    'ngx-auth loads at app startup: a value import puts zod and every auth route in the initial bundle. ' +
    'Use `import type`, and take run-time values from ./auth-routes (README, "api-time\'s routes").';

export default createAngularConfig({
    prefix: 'lib',
    tsconfigRootDir: import.meta.dirname,
    additionalRules: [
        // The typescript-eslint rule, built with restrictedTypeImports so the
        // shared contracts path (audit LIB-37) stays in it.
        {
            files: ['src/**/*.ts'],
            ignores: ['src/**/*.spec.ts', 'src/test-setup.ts'],
            rules: {
                '@typescript-eslint/no-restricted-imports': restrictedTypeImports([
                    { name: '@singularity/auth-contract', allowTypeImports: true, message: ZOD_FREE_MESSAGE },
                    { name: 'zod', allowTypeImports: true, message: ZOD_FREE_MESSAGE },
                ]),
            },
        },
    ],
});

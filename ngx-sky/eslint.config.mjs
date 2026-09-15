import { createAngularConfig } from '../../eslint.angular-base.config.mjs';

/**
 * `ngx` rather than the `lib` every other library here uses.
 *
 * The component is mounted by name in a consumer's app shell (`<ngx-sky>`),
 * and `lib-sky` reads as an internal part rather than the one thing this
 * package exports. The prefix is what the selector rule checks, so it has to
 * agree with the selector rather than with the neighbouring libraries.
 */
export default createAngularConfig({
    prefix: 'ngx',
    tsconfigRootDir: import.meta.dirname,
    additionalRules: [
        {
            /**
             * The data generators are Node scripts, not browser code, and the
             * shared Angular config has no Node environment in it — so without
             * this every `process`/`console`/`Buffer` in them is `no-undef`.
             *
             * Spelled out rather than pulled from the `globals` package, which
             * is not a direct dependency of anything here and does not resolve
             * from this package under pnpm's isolated linker.
             */
            files: ['scripts/**/*.mjs'],
            languageOptions: {
                ecmaVersion: 'latest',
                sourceType: 'module',
                globals: {
                    Buffer: 'readonly',
                    console: 'readonly',
                    fetch: 'readonly',
                    process: 'readonly',
                },
            },
        },
    ],
});

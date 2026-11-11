import { createAngularConfig } from '../../eslint.angular-base.config.mjs';

export default createAngularConfig({
    prefix: 'lib',
    tsconfigRootDir: import.meta.dirname,
    additionalRules: [
        // posthog-js reaches an app only through POSTHOG_SDK_LOADER's
        // `import()`, after the first render: a static import would put the
        // SDK in the initial bundle of every app using this library (audit
        // TTB-16). Type imports are erased and stay allowed; specs import the
        // test-setup mock. The typescript-eslint rule, so the shared
        // library-boundary `no-restricted-imports` options are untouched.
        {
            files: ['src/**/*.ts'],
            ignores: ['src/**/*.spec.ts', 'src/test-setup.ts', 'src/posthog-test-sdk.ts'],
            rules: {
                '@typescript-eslint/no-restricted-imports': [
                    'error',
                    {
                        paths: [
                            {
                                name: 'posthog-js',
                                allowTypeImports: true,
                                message:
                                    'Load the SDK through POSTHOG_SDK_LOADER (a lazy chunk), or read the loaded instance with loadedPosthog().',
                            },
                        ],
                    },
                ],
            },
        },
    ],
});

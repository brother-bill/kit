import { createAngularConfig } from '../../eslint.angular-base.config.mjs';
import a11yConfig from '../../eslint.angular-a11y.config.mjs';

const config = createAngularConfig({
    prefix: 'lib',
    tsconfigRootDir: import.meta.dirname,
    includeA11y: true,
    a11yConfig,
});

// Build output and Node tooling live outside the app tsconfig projects —
// the typed linter can't parse them and they aren't shipped code.
config.push({
    ignores: [
        'storybook-static/**',
        '.storybook/**',
        'scripts/**',
        'test-runner-jest.config.js',
    ],
});

export default config;

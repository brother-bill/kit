import type { StorybookConfig } from '@storybook/angular';

/**
 * Storybook config for the ngx-ui *library* project.
 *
 * Note: this is a `projectType: "library"` (built with ng-packagr, not a browser
 * app), so the `storybook` / `build-storybook` architect targets in angular.json
 * deliberately omit `browserTarget` and instead point at `.storybook/tsconfig.json`.
 * Docs pages come from `addon-docs` + per-story `tags: ['autodocs']`; we do NOT
 * use `.mdx` (it breaks under Angular 21 + Storybook 10).
 */
const config: StorybookConfig = {
    stories: ['../src/**/*.stories.@(ts)'],
    addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
    framework: {
        name: '@storybook/angular',
        options: {},
    },
};

export default config;

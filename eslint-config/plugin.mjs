/**
 * ESLint Plugin for ngx-ui
 * Custom rules for enforcing ngx-ui best practices and accessibility
 */

import iconButtonLabel from './rules/icon-button-label.mjs';
import noFixedType from './rules/no-fixed-type.mjs';
import noPrivateImports from './rules/no-private-imports.mjs';
import preferLibBtn from './rules/prefer-lib-btn.mjs';
import preferLibFormControl from './rules/prefer-lib-form-control.mjs';

const plugin = {
    meta: {
        name: 'eslint-plugin-ngx-ui',
        version: '2.0.0',
    },
    rules: {
        'icon-button-label': iconButtonLabel,
        'no-fixed-type': noFixedType,
        'no-private-imports': noPrivateImports,
        'prefer-lib-btn': preferLibBtn,
        'prefer-lib-form-control': preferLibFormControl,
    },
};

const templates = ['**/*.html'];
// The host page is not an Angular template: its boot screen renders before
// any directive exists, so a raw button is the only kind it can hold.
const hostPages = ['**/index.html'];

plugin.configs = {
    /** Every Angular app that depends on ngx-ui. */
    recommended: [
        {
            files: templates,
            ignores: hostPages,
            plugins: { 'ngx-ui': plugin },
            rules: {
                'ngx-ui/icon-button-label': 'error',
                'ngx-ui/prefer-lib-btn': 'error',
                'ngx-ui/prefer-lib-form-control': 'error',
            },
        },
    ],
    /**
     * The accessibility rule alone: for an app without ngx-ui, where a raw
     * button is all there is, and for ngx-ui itself, whose primitives are the
     * raw elements the other rules point at.
     */
    accessibility: [
        {
            files: templates,
            ignores: hostPages,
            plugins: { 'ngx-ui': plugin },
            rules: {
                'ngx-ui/icon-button-label': 'error',
            },
        },
    ],
};

export default plugin;

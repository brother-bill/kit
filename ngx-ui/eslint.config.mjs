import baseConfig from '../../eslint.base.config.mjs';
import a11yConfig from '../../eslint.angular-a11y.config.mjs';
import ngxUiPlugin from '../../eslint-plugin/index.mjs';
import nx from '@nx/eslint-plugin';

export default [
    ...baseConfig,
    ...nx.configs['flat/angular'],
    ...nx.configs['flat/angular-template'],
    ...a11yConfig, // Shared accessibility rules
    {
        files: ['**/*.ts'],
        rules: {
            '@angular-eslint/directive-selector': [
                'error',
                {
                    type: 'attribute',
                    prefix: 'lib',
                    style: 'camelCase',
                },
            ],
            '@angular-eslint/component-selector': [
                'error',
                {
                    type: ['element', 'attribute'],
                    prefix: 'lib',
                    style: 'kebab-case',
                },
            ],
        },
    },
    {
        files: ['**/*.html'],
        plugins: {
            'ngx-ui': ngxUiPlugin,
        },
        rules: {
            // ngx-ui custom accessibility rules
            'ngx-ui/button-accessibility': 'error',
            'ngx-ui/icon-button-label': 'error',
            'ngx-ui/prefer-lib-btn': 'error', // Enforce libBtn on all Material buttons
        },
    },
];

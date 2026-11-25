/**
 * Shared Angular Accessibility ESLint Configuration
 *
 * This configuration enforces WCAG AA minimum compliance across all Angular apps.
 * Import this in your app-specific eslint.config.mjs files.
 *
 * Usage:
 * ```javascript
 * import a11yConfig from '@singularity/eslint-config/a11y';
 * export default [...baseConfig, ...a11yConfig, ...yourRules];
 * ```
 */

export default [
    {
        files: ['**/*.html'],
        rules: {
            // ========================================
            // WCAG AA Compliance Rules - ERROR LEVEL
            // ========================================

            // Images and media must have alt text
            '@angular-eslint/template/alt-text': 'error',

            // Interactive elements must have content
            '@angular-eslint/template/elements-content': 'error',

            // Form controls must be labeled
            '@angular-eslint/template/label-has-associated-control': [
                'error',
                {
                    // Configure your custom label components here
                    labelComponents: [
                        // Example: { selector: 'lib-label', inputs: ['for'] }
                    ],
                    controlComponents: [
                        // Example: { selector: 'lib-input', inputs: ['id'] }
                    ],
                },
            ],

            // ARIA attributes must be valid
            '@angular-eslint/template/valid-aria': 'error',

            // Interactive elements must support focus
            '@angular-eslint/template/interactive-supports-focus': 'error',

            // ARIA roles must have required attributes
            '@angular-eslint/template/role-has-required-aria': 'error',

            // Click handlers need keyboard support
            '@angular-eslint/template/click-events-have-key-events': 'error',

            // Mouse events need keyboard equivalents
            '@angular-eslint/template/mouse-events-have-key-events': 'error',

            // Table headers need scope attribute
            '@angular-eslint/template/table-scope': 'error',

            // No distracting elements (blink, marquee)
            '@angular-eslint/template/no-distracting-elements': 'error',

            // Buttons must have explicit type
            '@angular-eslint/template/button-has-type': 'error',

            // ========================================
            // Best Practices - WARNING LEVEL
            // ========================================

            // Avoid autofocus (can disorient screen reader users)
            '@angular-eslint/template/no-autofocus': 'warn',

            // No positive tabindex (disrupts natural tab order)
            '@angular-eslint/template/no-positive-tabindex': 'error',

            // Avoid inline event handlers in templates
            '@angular-eslint/template/no-inline-styles': 'off', // Optional - can enable if desired
        },
    },
];

// rules/table.rule.ts
// Registered by tt-budget via `provideLibUi({ a11y: { customRules: [...tableRules] } })`.
import type { ValidationRule } from './lib-a11y-validator.service';

export const tableRules: ValidationRule[] = [
    {
        name: 'table-headers',
        selector: 'table',
        validate: (element: Element) => {
            const hasHeaders = element.querySelector('th');
            if (!hasHeaders) {
                return {
                    severity: 'error',
                    message: 'Table missing header cells (<th>)',
                    element,
                };
            }
            return null;
        },
    },
    {
        name: 'table-caption',
        selector: 'table:not([aria-label]):not([aria-labelledby])',
        validate: (element: Element) => {
            const hasCaption = element.querySelector('caption');
            if (!hasCaption) {
                return {
                    severity: 'warning',
                    message: 'Table should have caption or aria-label',
                    element,
                };
            }
            return null;
        },
    },
];

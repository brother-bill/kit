/**
 * ESLint Rule: prefer-lib-form-control
 *
 * Flags raw form controls that ngx-ui has a primitive for:
 *
 * - `<select>`: use `<lib-select>` with `<lib-option>`.
 * - a text-like `<input>` (no `type`, a bound `[type]`, or text, email,
 *   number, password, search, tel, url and the date/time types) or a
 *   `<textarea>` without `libInput` (or `libDatepicker` / `libAutocomplete`):
 *   add `libInput` and put it in a `<lib-form-field>`.
 * - `<input type="checkbox">`: use `<lib-checkbox>` or `<lib-slide-toggle>`.
 *
 * Inputs ngx-ui has no primitive for (radio, range, file, color, hidden, and
 * the button types) are left alone.
 *
 * @example
 * // Bad
 * <select [(ngModel)]="sort"><option value="date">Date</option></select>
 * <input type="email" formControlName="email" />
 *
 * // Good
 * <lib-select [(ngModel)]="sort"><lib-option value="date">Date</lib-option></lib-select>
 * <lib-form-field>
 *   <lib-label>Email</lib-label>
 *   <input libInput type="email" formControlName="email" />
 * </lib-form-field>
 */

import { hasAnyAttr, staticAttr } from './template-utils.mjs';

/** ngx-ui directives that own a text input or textarea. */
export const LIB_TEXT_CONTROL_DIRECTIVES = ['libInput', 'libDatepicker', 'libAutocomplete'];

const TEXT_INPUT_TYPES = new Set([
    'text',
    'email',
    'number',
    'password',
    'search',
    'tel',
    'url',
    'date',
    'time',
    'datetime-local',
    'month',
    'week',
]);

export default {
    meta: {
        type: 'suggestion',
        docs: {
            description:
                'Disallow raw <select>, text <input>, <textarea> and checkbox; use the ngx-ui control',
            category: 'Best Practices',
            recommended: true,
        },
        messages: {
            rawSelect: 'Raw <select>: use <lib-select> with <lib-option>.',
            rawTextControl:
                'Raw <{{ tag }}>: add libInput and wrap it in <lib-form-field> with a <lib-label>.',
            rawCheckbox:
                'Raw checkbox: use <lib-checkbox> (or <lib-slide-toggle> for an on/off setting).',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    // Extra attribute names that make a control not raw, for
                    // an app's own control directive.
                    allow: {
                        type: 'array',
                        items: { type: 'string' },
                        uniqueItems: true,
                    },
                },
                additionalProperties: false,
            },
        ],
    },

    create(context) {
        const allow = context.options[0]?.allow ?? [];
        const textDirectives = [...LIB_TEXT_CONTROL_DIRECTIVES, ...allow];

        return {
            'Element[name="select"]'(node) {
                if (hasAnyAttr(node, allow)) return;
                context.report({ node, messageId: 'rawSelect' });
            },
            'Element[name="textarea"]'(node) {
                if (hasAnyAttr(node, textDirectives)) return;
                context.report({ node, messageId: 'rawTextControl', data: { tag: 'textarea' } });
            },
            'Element[name="input"]'(node) {
                const type = staticAttr(node, 'type')?.trim().toLowerCase();
                if (type === 'checkbox') {
                    if (hasAnyAttr(node, allow)) return;
                    context.report({ node, messageId: 'rawCheckbox' });
                    return;
                }
                // No `type` is a text input. A bound [type] is checked as one
                // too: it almost always toggles between text-like types (a
                // password reveal, say).
                const textLike = type === undefined || type === '' || TEXT_INPUT_TYPES.has(type);
                if (!textLike) return;
                if (hasAnyAttr(node, textDirectives)) return;
                context.report({ node, messageId: 'rawTextControl', data: { tag: 'input' } });
            },
        };
    },
};

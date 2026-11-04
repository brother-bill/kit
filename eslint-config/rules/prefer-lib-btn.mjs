/**
 * ESLint Rule: prefer-lib-btn
 *
 * Flags any raw `<button>`: one that carries no ngx-ui button directive, so it
 * is styled (and made accessible) by hand. `libBtn` gives it the shared
 * variants, focus ring, loading state and the icon-button name check; the
 * other allowed directives are ngx-ui parts that own a button's look in their
 * own context (a pill-select trigger, an alert banner's action, a list row).
 *
 * No autofix: switching a hand-styled button to `libBtn` changes how it looks,
 * so someone has to pick its `appearance` and variant.
 *
 * @example
 * // Bad
 * <button type="button" class="my-btn" (click)="save()">Save</button>
 *
 * // Good
 * <button libBtn appearance="filled" type="button" (click)="save()">Save</button>
 */

import { hasAnyAttr } from './template-utils.mjs';

/**
 * ngx-ui directives that own a `<button>`'s styling. A behaviour-only
 * directive (`libTooltip`, `libDialogClose`, `libRovingToolbarItem`) does not
 * count: the button under it is still hand-styled.
 */
export const LIB_BUTTON_DIRECTIVES = [
    'libBtn',
    'libGameBtn',
    'libPillSelectTrigger',
    'libPillTreeTrigger',
    'libDateRangeSelectTrigger',
    'libAlertAction',
    'libInputClear',
    'libListItem',
    'libGameMenuItem',
];

export default {
    meta: {
        type: 'suggestion',
        docs: {
            description:
                'Disallow raw <button> elements; use libBtn or another ngx-ui button directive',
            category: 'Best Practices',
            recommended: true,
        },
        messages: {
            rawButton:
                'Raw <button>: add libBtn (with an appearance and variant), or the ngx-ui directive that owns this kind of button.',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    // Extra attribute names that make a button not raw, for an
                    // app's own button directive.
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
        const allowed = [...LIB_BUTTON_DIRECTIVES, ...(context.options[0]?.allow ?? [])];

        return {
            'Element[name="button"]'(node) {
                if (hasAnyAttr(node, allowed)) return;
                context.report({ node, messageId: 'rawButton' });
            },
        };
    },
};

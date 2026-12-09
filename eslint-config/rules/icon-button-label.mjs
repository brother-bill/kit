/**
 * ESLint Rule: icon-button-label
 *
 * An icon button needs an accessible name. `<lib-icon>` is aria-hidden unless
 * it is given an `ariaLabel`, so a button whose only content is icons
 * announces as just "button". Flags any `<button>` (and any `<a>` styled as
 * a button with `libBtn` or `appearance`) whose content carries no text and
 * which has no name from an attribute.
 *
 * A name comes from `aria-label`, `aria-labelledby` or `title` (static or
 * bound, `[attr.aria-label]` included), from text inside it (a visually
 * hidden `<span>` counts), or from `libTooltip` on a `libBtn appearance="icon"`
 * button, whose host `libIconBtn` turns the tooltip into the label. On any
 * other button `libTooltip` is only a description, not a name. A
 * `libGameDragHandle` button names itself ("Move panel" / "Resize panel",
 * translated through ngx-ui's `a11y.*` keys) unless given an `aria-label`.
 *
 * Content it cannot see into (`<ng-content>`, a component other than an icon,
 * `[innerHTML]`) is assumed to carry text. An element with no children at all
 * is left to `@angular-eslint/template/elements-content`.
 *
 * @example
 * // Bad
 * <button libBtn appearance="icon" type="button"><lib-icon name="close" /></button>
 *
 * // Good
 * <button libBtn appearance="icon" type="button" [attr.aria-label]="'common.close' | translate">
 *   <lib-icon name="close" />
 * </button>
 * <button libBtn appearance="icon" type="button" [libTooltip]="'common.close' | translate">
 *   <lib-icon name="close" />
 * </button>
 */

import { hasAnyAttr, hasAttr, staticAttr } from './template-utils.mjs';

const NAME_ATTRS = ['aria-label', 'aria-labelledby', 'title'];
const TEXT_INPUTS = ['innerHTML', 'innerText', 'textContent'];
const ICON_ELEMENTS = new Set(['lib-icon', 'mat-icon', 'svg']);

/** Whether this child list can put text (and so a name) inside the button. */
function hasText(nodes) {
    return (nodes ?? []).some(nodeHasText);
}

function nodeHasText(node) {
    switch (node.type) {
        case 'Text':
            return node.value.trim() !== '';
        case 'Comment':
        case 'LetDeclaration':
            return false;
        case 'BoundText':
        case 'Icu':
            return true;
        case 'Element':
            return elementHasText(node);
        // `<ng-template>`, `*ngIf` and `<ng-container>` wrappers.
        case 'Template':
            return hasText(node.children);
        // Control flow: text in any branch counts, so `@if` never flags.
        case 'IfBlock':
        case 'SwitchBlock':
            return (node.branches ?? node.cases ?? []).some(branch => hasText(branch.children));
        case 'ForLoopBlock':
            return hasText(node.children) || hasText(node.empty?.children);
        case 'DeferredBlock':
            return (
                hasText(node.children) ||
                hasText(node.placeholder?.children) ||
                hasText(node.loading?.children) ||
                hasText(node.error?.children)
            );
        default:
            // A node shape this rule does not know: assume it names the button.
            return true;
    }
}

function elementHasText(node) {
    if (hasAnyAttr(node, NAME_ATTRS) || hasAnyAttr(node, TEXT_INPUTS)) return true;
    if (staticAttr(node, 'aria-hidden') === 'true') return false;
    if (ICON_ELEMENTS.has(node.name)) {
        // `<lib-icon ariaLabel="…">` is exposed as a labelled image.
        return hasAttr(node, 'ariaLabel');
    }
    if (node.name === 'img') {
        const alt = staticAttr(node, 'alt');
        return alt === undefined ? hasAttr(node, 'alt') : alt.trim() !== '';
    }
    if (node.name === 'ng-content') return true;
    if (node.name === 'ng-container') return hasText(node.children);
    // Another component renders a template this rule cannot read.
    if (node.name.includes('-')) return true;
    return hasText(node.children);
}

function isButtonLike(node) {
    if (node.name === 'button') return true;
    return node.name === 'a' && hasAnyAttr(node, ['libBtn', 'appearance']);
}

export default {
    meta: {
        type: 'problem',
        docs: {
            description: 'Ensure icon buttons have an accessible name',
            category: 'Accessibility',
            recommended: true,
        },
        messages: {
            missingName:
                'Icon button has no accessible name. Add a translated aria-label (or [attr.aria-label]), aria-labelledby, or libTooltip on a libBtn appearance="icon" button.',
        },
        schema: [],
    },

    create(context) {
        return {
            Element(node) {
                if (!isButtonLike(node)) return;
                if (!node.children?.length) return;
                if (hasAnyAttr(node, NAME_ATTRS) || hasAnyAttr(node, TEXT_INPUTS)) return;
                const tooltipNames =
                    hasAttr(node, 'libTooltip') &&
                    hasAttr(node, 'libBtn') &&
                    staticAttr(node, 'appearance') === 'icon';
                if (tooltipNames) return;
                // ngx-ui's drag handle binds its own default aria-label.
                if (hasAttr(node, 'libGameDragHandle')) return;
                if (hasText(node.children)) return;
                context.report({ node, messageId: 'missingName' });
            },
        };
    },
};

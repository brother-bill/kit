/**
 * ESLint Rule: button-accessibility
 *
 * Ensures buttons have proper accessibility attributes.
 * Enforces best practices for button elements in Angular templates.
 *
 * @example
 * // Bad
 * <button mat-icon-button>
 *   <mat-icon>delete</mat-icon>
 * </button>
 *
 * // Good
 * <button mat-icon-button aria-label="Delete">
 *   <mat-icon>delete</mat-icon>
 * </button>
 *
 * // Good
 * <button mat-icon-button matTooltip="Delete">
 *   <mat-icon>delete</mat-icon>
 * </button>
 */

export default {
    meta: {
        type: 'problem',
        docs: {
            description: 'Ensure buttons have proper accessibility attributes',
            category: 'Accessibility',
            recommended: true,
        },
        messages: {
            missingLabel:
                'Icon button is missing an accessible label. Add aria-label, aria-labelledby, or matTooltip.',
            missingType: 'Button is missing type attribute. Add type="button", type="submit", or type="reset".',
        },
        schema: [],
    },

    create(context) {
        return {
            // For Angular templates
            'Element[name="button"]'(node) {
                const hasIconButton =
                    node.attributes?.some(
                        (attr) =>
                            attr.name === 'mat-icon-button' ||
                            attr.name === 'matIconButton'
                    ) ?? false;

                if (hasIconButton) {
                    const hasAriaLabel =
                        node.attributes?.some(
                            (attr) => attr.name === 'aria-label'
                        ) ?? false;
                    const hasAriaLabelledby =
                        node.attributes?.some(
                            (attr) => attr.name === 'aria-labelledby'
                        ) ?? false;
                    const hasTooltip =
                        node.attributes?.some(
                            (attr) => attr.name === 'matTooltip'
                        ) ?? false;

                    if (!hasAriaLabel && !hasAriaLabelledby && !hasTooltip) {
                        context.report({
                            node,
                            messageId: 'missingLabel',
                        });
                    }
                }

                // Check for type attribute on regular buttons
                const hasMatButton =
                    node.attributes?.some(
                        (attr) => attr.name === 'mat-button'
                    ) ?? false;
                const hasType =
                    node.attributes?.some((attr) => attr.name === 'type') ??
                    false;

                if (hasMatButton && !hasType) {
                    context.report({
                        node,
                        messageId: 'missingType',
                    });
                }
            },
        };
    },
};

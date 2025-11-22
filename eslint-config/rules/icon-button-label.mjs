/**
 * ESLint Rule: icon-button-label
 *
 * Ensures icon buttons using libIconBtn directive have proper labels.
 * This is a stricter version specific to ngx-ui components.
 *
 * @example
 * // Bad
 * <button mat-icon-button libIconBtn>
 *   <mat-icon>close</mat-icon>
 * </button>
 *
 * // Good
 * <button mat-icon-button libIconBtn matTooltip="Close dialog">
 *   <mat-icon>close</mat-icon>
 * </button>
 */

export default {
    meta: {
        type: 'error',
        docs: {
            description:
                'Ensure icon buttons with libIconBtn have accessible labels',
            category: 'Accessibility',
            recommended: true,
        },
        messages: {
            missingTooltip:
                'Icon button with libIconBtn should have matTooltip for best accessibility. Alternatively, use aria-label.',
            preferTooltip:
                'Consider using matTooltip instead of aria-label for better UX on icon buttons.',
        },
        schema: [
            {
                type: 'object',
                properties: {
                    enforceTooltip: {
                        type: 'boolean',
                        default: true,
                    },
                },
                additionalProperties: false,
            },
        ],
    },

    create(context) {
        const options = context.options[0] || {};
        const enforceTooltip = options.enforceTooltip !== false;

        return {
            'Element[name="button"]'(node) {
                const hasLibIconBtn =
                    node.attributes?.some(attr => attr.name === 'libIconBtn') ??
                    false;

                if (!hasLibIconBtn) return;

                const hasMatTooltip =
                    node.attributes?.some(attr => attr.name === 'matTooltip') ??
                    false;
                const hasAriaLabel =
                    node.attributes?.some(attr => attr.name === 'aria-label') ??
                    false;
                const hasAriaLabelledby =
                    node.attributes?.some(
                        attr => attr.name === 'aria-labelledby',
                    ) ?? false;

                if (!hasMatTooltip && !hasAriaLabel && !hasAriaLabelledby) {
                    context.report({
                        node,
                        messageId: 'missingTooltip',
                    });
                } else if (enforceTooltip && !hasMatTooltip && hasAriaLabel) {
                    context.report({
                        node,
                        messageId: 'preferTooltip',
                    });
                }
            },
        };
    },
};

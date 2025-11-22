/**
 * ESLint Rule: prefer-lib-btn
 *
 * Suggests using libBtn directive instead of plain Material buttons
 * for consistency across the application.
 *
 * @example
 * // Suggestion
 * <button mat-button>Click me</button>
 *
 * // Preferred
 * <button mat-button libBtn>Click me</button>
 */

export default {
    meta: {
        type: 'suggestion',
        docs: {
            description:
                'Prefer libBtn directive for consistent button styling',
            category: 'Best Practices',
            recommended: false, // Optional rule
        },
        messages: {
            preferLibBtn:
                'Consider adding libBtn directive for consistent styling across the application.',
        },
        schema: [],
        hasSuggestions: true,
    },

    create(context) {
        return {
            'Element[name="button"]'(node) {
                const hasMatButton =
                    node.attributes?.some(
                        (attr) =>
                            attr.name === 'mat-button' ||
                            attr.name === 'mat-icon-button'
                    ) ?? false;
                const hasLibBtn =
                    node.attributes?.some((attr) => attr.name === 'libBtn') ??
                    false;

                if (hasMatButton && !hasLibBtn) {
                    context.report({
                        node,
                        messageId: 'preferLibBtn',
                        suggest: [
                            {
                                desc: 'Add libBtn directive',
                                fix(fixer) {
                                    // This would need proper implementation based on AST
                                    // For now, just report
                                    return null;
                                },
                            },
                        ],
                    });
                }
            },
        };
    },
};

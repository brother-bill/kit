// rules/icon-button.rule.ts
import { ValidationRule } from './lib-a11y-validator.service';

export const iconButtonRule: ValidationRule = {
    name: 'icon-button-label',
    selector: `
        button[matIconButton],
        button[mat-icon-button],
        button[matMiniFab],
        button[matFab]:not([extended]),
        a[matIconButton]
    `,
    validate: (element: Element) => {
        const hasLabel =
            element.hasAttribute('aria-label') ||
            element.hasAttribute('aria-labelledby') ||
            element.hasAttribute('title');

        if (!hasLabel) {
            // Check if it only contains icons
            const hasOnlyIcons =
                element.querySelector('mat-icon') &&
                !Array.from(element.childNodes).some(
                    node =>
                        node.nodeType === Node.TEXT_NODE &&
                        node.textContent?.trim(),
                );

            if (hasOnlyIcons) {
                return {
                    severity: 'error',
                    message: 'Icon button missing accessible label',
                    element,
                    fix: () => {
                        // Auto-fix based on icon name
                        const icon = element.querySelector('mat-icon');
                        if (icon?.textContent) {
                            element.setAttribute(
                                'aria-label',
                                icon.textContent.replace(/_/g, ' '),
                            );
                        }
                    },
                };
            }
        }
        return null;
    },
};

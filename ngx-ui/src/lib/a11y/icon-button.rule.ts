// rules/icon-button.rule.ts
import type { ValidationRule } from './lib-a11y-validator.service';

export const iconButtonRule: ValidationRule = {
    name: 'icon-button-label',
    selector: `
        button[appearance="icon"],
        button[appearance="fab"],
        button[appearance="mini-fab"],
        a[appearance="icon"]
    `,
    validate: (element: Element) => {
        const hasLabel =
            element.hasAttribute('aria-label') ||
            element.hasAttribute('aria-labelledby') ||
            element.hasAttribute('title');

        if (!hasLabel) {
            // Check if it only contains icons
            const hasOnlyIcons =
                element.querySelector('mat-icon, lib-icon') &&
                !Array.from(element.childNodes).some(
                    node => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
                );

            if (hasOnlyIcons) {
                // No auto-fix: deriving an aria-label from the icon name would
                // silently ship an untranslated English label. Surfacing the
                // violation in dev is the fix.
                return {
                    severity: 'error',
                    message: 'Icon button missing accessible label',
                    element,
                };
            }
        }
        return null;
    },
};

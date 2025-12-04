import {
    Directive,
    ElementRef,
    inject,
    input,
} from '@angular/core';

/**
 * Directive that marks a button as the trigger for a pill tree dropdown.
 * Apply to a button element to give it proper ARIA attributes and styling.
 *
 * Usage:
 * ```html
 * <button libPillTreeTrigger [for]="pillTree">
 *   {{ pillTree.displayValue() }}
 * </button>
 * <lib-pill-tree #pillTree [options]="options" />
 * ```
 */
@Directive({
    selector: 'button[libPillTreeTrigger]',
    standalone: true,
    host: {
        'class': 'lib-pill-tree-trigger',
        '[attr.aria-haspopup]': '"tree"',
        '[attr.aria-expanded]': 'tree()?.isOpen() ?? false',
        '[attr.aria-controls]': 'tree()?.isOpen() ? tree()?.treeId : null',
        '[attr.aria-label]': 'ariaLabel()',
        '(click)': 'onClick($event)',
        '(keydown.arrowDown)': 'onArrowDown($event)',
        '(keydown.arrowUp)': 'onArrowUp($event)',
    },
})
export class LibPillTreeTriggerDirective {
    /** Reference to the pill tree component this trigger controls */
    tree = input.required<{
        isOpen: () => boolean;
        treeId: string;
        togglePopup: () => void;
        openPopup: () => void;
        label: () => string;
        displayValue: () => string;
    }>();

    /** Custom aria-label, defaults to combining label and display value */
    customAriaLabel = input<string>();

    /** Reference to the host element */
    elementRef = inject(ElementRef<HTMLButtonElement>);

    /** Computed aria-label */
    ariaLabel(): string | null {
        const customLabel = this.customAriaLabel();
        if (customLabel) {
            return customLabel;
        }
        // Guard against input not being set yet
        try {
            const t = this.tree();
            return `${t.label()} filter, ${t.displayValue()}`;
        } catch {
            return null;
        }
    }

    onClick(event: Event): void {
        event.preventDefault();
        // Guard against input not being set yet (can happen during initialization)
        try {
            this.tree().togglePopup();
        } catch {
            // Input not available yet - ignore click
        }
    }

    onArrowDown(event: Event): void {
        event.preventDefault();
        try {
            this.tree().openPopup();
        } catch {
            // Input not available yet - ignore
        }
    }

    onArrowUp(event: Event): void {
        event.preventDefault();
        try {
            this.tree().openPopup();
        } catch {
            // Input not available yet - ignore
        }
    }
}

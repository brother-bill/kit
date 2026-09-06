import { Directive, ElementRef, inject, input } from '@angular/core';

/**
 * Directive that marks a button as the trigger for a pill select dropdown.
 * Apply to a button element to give it proper ARIA attributes.
 *
 * Usage:
 * ```html
 * <button libPillSelectTrigger [panel]="selectPanel">
 *   {{ selectPanel.displayValue() }}
 * </button>
 * <lib-pill-select-panel #selectPanel [label]="'my.label.key' | translate" [options]="options" />
 * ```
 */
@Directive({
    selector: 'button[libPillSelectTrigger]',
    standalone: true,
    host: {
        class: 'lib-pill-select-trigger',
        '[attr.aria-haspopup]': '"listbox"',
        '[attr.aria-expanded]': 'panel()?.isOpen() ?? false',
        '(click)': 'onClick($event)',
        '(keydown.arrowDown)': 'onArrowDown($event)',
        '(keydown.arrowUp)': 'onArrowUp($event)',
    },
})
export class LibPillSelectTriggerDirective {
    /** Reference to the pill select panel this trigger controls */
    panel = input.required<{
        isOpen: () => boolean;
        toggle: () => void;
        open: () => void;
    }>();

    /** Reference to the host element */
    elementRef = inject(ElementRef<HTMLButtonElement>);

    onClick(event: Event): void {
        event.preventDefault();
        this.panel().toggle();
    }

    onArrowDown(event: Event): void {
        event.preventDefault();
        this.panel().open();
    }

    onArrowUp(event: Event): void {
        event.preventDefault();
        this.panel().open();
    }
}

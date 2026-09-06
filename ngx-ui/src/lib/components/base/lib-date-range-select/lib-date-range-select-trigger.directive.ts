import { Directive, ElementRef, inject, input } from '@angular/core';

/**
 * Directive that marks a button as the trigger for a date range select dropdown.
 * Apply to a button element to give it proper ARIA attributes.
 *
 * Usage:
 * ```html
 * <button libDateRangeSelectTrigger [panel]="datePanel">
 *   {{ datePanel.displayValue() }}
 * </button>
 * <lib-date-range-select-panel #datePanel [label]="'my.label.key' | translate" />
 * ```
 */
@Directive({
    selector: 'button[libDateRangeSelectTrigger]',
    standalone: true,
    host: {
        class: 'lib-date-range-select-trigger',
        '[attr.aria-haspopup]': '"dialog"',
        '[attr.aria-expanded]': 'panel()?.isOpen() ?? false',
        '(click)': 'onClick($event)',
        '(keydown.arrowDown)': 'onArrowDown($event)',
        '(keydown.arrowUp)': 'onArrowUp($event)',
    },
})
export class LibDateRangeSelectTriggerDirective {
    /** Reference to the date range select panel this trigger controls */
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

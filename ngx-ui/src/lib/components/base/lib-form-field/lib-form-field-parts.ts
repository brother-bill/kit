import { ChangeDetectionStrategy, Component, Directive, ViewEncapsulation, input } from '@angular/core';

let hintId = 0;
let errorId = 0;

/** Floating label for a {@link LibFormFieldComponent}. */
@Component({
    selector: 'lib-label',
    standalone: true,
    template: '<ng-content />',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-label' },
})
export class LibLabelComponent {}

/** Helper text shown beneath the control. */
@Component({
    selector: 'lib-hint',
    standalone: true,
    template: '<ng-content />',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'lib-hint',
        '[id]': 'id()',
        '[class.lib-hint--end]': "align() === 'end'",
    },
})
export class LibHintComponent {
    /** Stable id so the form-field can reference it from `aria-describedby`. */
    readonly id = input(`lib-hint-${hintId++}`);
    /** Position the hint at the start (default) or end of the subscript row. */
    readonly align = input<'start' | 'end'>('start');
}

/**
 * Validation error message. `role="status"` (an implicit polite live region):
 * the message is announced once the user pauses, without interrupting them
 * mid-keystroke as `role="alert"` would, and the control's
 * `aria-describedby` repeats it when focus returns.
 */
@Component({
    selector: 'lib-error',
    standalone: true,
    template: '<ng-content />',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'lib-error',
        role: 'status',
        '[id]': 'id()',
    },
})
export class LibErrorComponent {
    /** Stable id so the form-field can reference it from `aria-describedby`. */
    readonly id = input(`lib-error-${errorId++}`);
}

/** Content placed before the control inside the field box. */
@Directive({
    selector: '[libPrefix]',
    standalone: true,
    host: { class: 'lib-form-field__prefix' },
})
export class LibPrefixDirective {}

/** Content placed after the control inside the field box. */
@Directive({
    selector: '[libSuffix]',
    standalone: true,
    host: { class: 'lib-form-field__suffix' },
})
export class LibSuffixDirective {}

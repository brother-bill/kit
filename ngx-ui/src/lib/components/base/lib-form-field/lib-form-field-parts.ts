import { ChangeDetectionStrategy, Component, Directive, ViewEncapsulation, input } from '@angular/core';

let hintId = 0;
let errorId = 0;

/** Floating label for a {@link LibFormFieldComponent}. Replaces `mat-label`. */
@Component({
    selector: 'lib-label',
    standalone: true,
    template: '<ng-content />',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-label' },
})
export class LibLabelComponent {}

/** Helper text shown beneath the control. Replaces `mat-hint`. */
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

/** Validation error message. Replaces `mat-error`. Announced via `role="alert"`. */
@Component({
    selector: 'lib-error',
    standalone: true,
    template: '<ng-content />',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'lib-error',
        role: 'alert',
        'aria-live': 'polite',
        '[id]': 'id()',
    },
})
export class LibErrorComponent {
    /** Stable id so the form-field can reference it from `aria-describedby`. */
    readonly id = input(`lib-error-${errorId++}`);
}

/** Content placed before the control inside the field box. Replaces `matPrefix`. */
@Directive({
    selector: '[libPrefix]',
    standalone: true,
    host: { class: 'lib-form-field__prefix' },
})
export class LibPrefixDirective {}

/** Content placed after the control inside the field box. Replaces `matSuffix`. */
@Directive({
    selector: '[libSuffix]',
    standalone: true,
    host: { class: 'lib-form-field__suffix' },
})
export class LibSuffixDirective {}

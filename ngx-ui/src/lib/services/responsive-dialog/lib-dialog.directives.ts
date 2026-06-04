import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    ViewEncapsulation,
    inject,
    input,
} from '@angular/core';
import { LibDialogRef } from './lib-dialog-ref';

/** Dialog heading. Replaces `mat-dialog-title`. Applied to a heading element. */
@Directive({
    selector: '[libDialogTitle]',
    standalone: true,
    host: { class: 'lib-dialog__title' },
})
export class LibDialogTitleDirective {}

/** Scrollable dialog body. Replaces `<mat-dialog-content>`. */
@Component({
    selector: 'lib-dialog-content',
    standalone: true,
    template: '<ng-content />',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-dialog__content' },
})
export class LibDialogContentComponent {}

/** Dialog action bar. Replaces `<mat-dialog-actions>`. */
@Component({
    selector: 'lib-dialog-actions',
    standalone: true,
    template: '<ng-content />',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-dialog__actions' },
})
export class LibDialogActionsComponent {}

/**
 * Closes the enclosing dialog when activated. Replaces `mat-dialog-close`.
 * Optionally returns a result: `<button libDialogClose>` or
 * `<button [libDialogClose]="result">`.
 */
@Directive({
    selector: '[libDialogClose]',
    standalone: true,
    host: { '(click)': 'close()', type: 'button' },
})
export class LibDialogCloseDirective {
    private readonly dialogRef = inject(LibDialogRef, { optional: true });

    /** Optional result passed to `afterClosed()` (bare attribute → undefined). */
    readonly result = input<unknown>(undefined, { alias: 'libDialogClose' });

    protected close(): void {
        this.dialogRef?.close(this.result());
    }
}

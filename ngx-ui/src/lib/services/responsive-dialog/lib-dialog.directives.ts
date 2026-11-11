import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    type OnDestroy,
    type OnInit,
    ViewEncapsulation,
    inject,
    input,
} from '@angular/core';
import { _IdGenerator } from '@angular/cdk/a11y';
import { type CdkDialogContainer, DialogRef } from '@angular/cdk/dialog';
import { LibDialogRef } from './lib-dialog-ref';

/** The part of CDK's dialog container that keeps its `aria-labelledby`. */
type LabelledContainer = Pick<CdkDialogContainer, '_addAriaLabelledBy' | '_removeAriaLabelledBy'>;

function labelledContainer(ref: DialogRef | null): LabelledContainer | null {
    const container = ref?.containerInstance as Partial<LabelledContainer> | undefined;
    return typeof container?._addAriaLabelledBy === 'function' &&
        typeof container._removeAriaLabelledBy === 'function'
        ? (container as LabelledContainer)
        : null;
}

/**
 * Dialog heading, and the dialog's accessible name. Applied to a heading
 * element.
 *
 * Gives its host an id (a bound `[id]` wins) and registers it with the
 * enclosing CDK dialog container, which renders it as the container's
 * `aria-labelledby`: a screen reader announces "Delete payee, dialog" instead
 * of an unnamed "dialog" (WCAG 4.1.2). Works in any dialog opened on CDK
 * Dialog: `ResponsiveDialogService`, `LibBottomSheetService` or `Dialog`
 * itself. A dialog opened with `ariaLabel` keeps that name (CDK drops
 * `aria-labelledby` when `ariaLabel` is set); outside a dialog it only sets
 * the id.
 *
 * When a dialog holds more than one title, the first registered names it.
 */
@Directive({
    selector: '[libDialogTitle]',
    standalone: true,
    host: { class: 'lib-dialog__title', '[id]': 'id()' },
})
export class LibDialogTitleDirective implements OnInit, OnDestroy {
    private readonly container = labelledContainer(inject(DialogRef, { optional: true }));

    /** The heading's id, which the dialog's `aria-labelledby` points at. */
    readonly id = input<string>(inject(_IdGenerator).getId('lib-dialog-title-'));

    /** The id registered with the container, so destroy removes that one. */
    private registered: string | null = null;

    ngOnInit(): void {
        const container = this.container;
        if (!container) return;
        // Deferred a microtask, like Material's `MatDialogTitle`: the
        // container's host binding has already been checked in this pass, and
        // changing it mid-pass would fail the dev-mode no-changes check.
        // `_addAriaLabelledBy` marks the container for check.
        void Promise.resolve().then(() => {
            this.registered = this.id();
            container._addAriaLabelledBy(this.registered);
        });
    }

    ngOnDestroy(): void {
        const container = this.container;
        if (!container) return;
        void Promise.resolve().then(() => {
            if (this.registered) container._removeAriaLabelledBy(this.registered);
            this.registered = null;
        });
    }
}

/** Scrollable dialog body. */
@Component({
    selector: 'lib-dialog-content',
    standalone: true,
    template: '<ng-content />',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'lib-dialog__content' },
})
export class LibDialogContentComponent {}

/** Dialog action bar. */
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
 * Closes the enclosing dialog when activated. Optionally returns a result:
 * `<button libDialogClose>` or `<button [libDialogClose]="result">`.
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

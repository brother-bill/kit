import { InjectionToken } from '@angular/core';
import type { DialogRef } from '@angular/cdk/dialog';
import type { Observable } from 'rxjs';

/**
 * Material-shaped wrapper around CDK's {@link DialogRef} so consumers keep the
 * familiar `afterClosed()` / `close()` API and the `<Component, Result>` generic
 * order. No Angular Material dependency — CDK Dialog only.
 *
 * Provided into each opened dialog by {@link ResponsiveDialogService}.
 */
export class LibDialogRef<T = unknown, R = unknown> {
    constructor(private readonly cdkRef: DialogRef<R, T>) {}

    /** The opened component instance (null for template dialogs). */
    get componentInstance(): T | null {
        return this.cdkRef.componentInstance ?? null;
    }

    /** Close the dialog, optionally returning a result to `afterClosed()`. */
    close(result?: R): void {
        this.cdkRef.close(result);
    }

    /** Emits the result once when the dialog closes (mat-style alias for `closed`). */
    afterClosed(): Observable<R | undefined> {
        return this.cdkRef.closed;
    }

    /** Emits when the backdrop is clicked. */
    backdropClick(): Observable<MouseEvent> {
        return this.cdkRef.backdropClick;
    }

    /** Emits on keydown events inside the overlay. */
    get keydownEvents(): Observable<KeyboardEvent> {
        return this.cdkRef.keydownEvents;
    }
}

/** Injection token for the data passed to a dialog. Replaces `MAT_DIALOG_DATA`. */
export const LIB_DIALOG_DATA = new InjectionToken<unknown>('LIB_DIALOG_DATA');

/** Subset of dialog options consumers use; maps onto CDK's DialogConfig. */
export interface LibDialogConfig<D = unknown> {
    data?: D;
    width?: string;
    height?: string;
    minWidth?: string | number;
    maxWidth?: string | number;
    minHeight?: string | number;
    maxHeight?: string | number;
    panelClass?: string | string[];
    backdropClass?: string | string[];
    hasBackdrop?: boolean;
    disableClose?: boolean;
    autoFocus?: boolean | string;
    restoreFocus?: boolean;
    ariaLabel?: string;
    role?: 'dialog' | 'alertdialog';
}

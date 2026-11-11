import { InjectionToken } from '@angular/core';
import type { DialogRef } from '@angular/cdk/dialog';
import type { Observable } from 'rxjs';

/**
 * Wrapper around CDK's {@link DialogRef} exposing the familiar
 * `afterClosed()` / `close()` API with the `<Component, Result>` generic order.
 * CDK Dialog only.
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

    /** Emits the result once when the dialog closes (alias for CDK `closed`). */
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

/** Injection token for the data passed to a dialog. */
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
    /**
     * Accessible name, as text. Overrides `ariaLabelledBy` and the
     * `libDialogTitle` heading; prefer a visible title.
     */
    ariaLabel?: string;
    /**
     * Id of the element that names the dialog. Not needed when the dialog has
     * a `libDialogTitle` heading, which registers itself; use it for a
     * heading that is not one.
     */
    ariaLabelledBy?: string;
    role?: 'dialog' | 'alertdialog';
}

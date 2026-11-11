import { InjectionToken, Injectable, inject, type StaticProvider } from '@angular/core';
import type { DialogRef } from '@angular/cdk/dialog';
import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import type { ComponentType } from '@angular/cdk/portal';
import type { Observable } from 'rxjs';

/** Data token for a bottom sheet's content component. */
export const LIB_BOTTOM_SHEET_DATA = new InjectionToken<unknown>('LIB_BOTTOM_SHEET_DATA');

export interface LibBottomSheetConfig<D = unknown> {
    data?: D;
    panelClass?: string | string[];
    disableClose?: boolean;
    /**
     * Accessible name, as text. Overrides `ariaLabelledBy` and a
     * `libDialogTitle` heading; prefer a visible title.
     */
    ariaLabel?: string;
    /**
     * Id of the element that names the sheet. Not needed when the sheet has a
     * `libDialogTitle` heading, which registers itself; use it for a heading
     * that is not one.
     */
    ariaLabelledBy?: string;
}

/** Handle to an open bottom sheet. */
export class LibBottomSheetRef<T = unknown, R = unknown> {
    constructor(private readonly cdkRef: DialogRef<R, T>) {}

    dismiss(result?: R): void {
        this.cdkRef.close(result);
    }
    afterDismissed(): Observable<R | undefined> {
        return this.cdkRef.closed;
    }
    backdropClick(): Observable<MouseEvent> {
        return this.cdkRef.backdropClick;
    }
}

/**
 * Bottom sheet on CDK Dialog (bottom-anchored, full-width). Provides
 * {@link LibBottomSheetRef} + {@link LIB_BOTTOM_SHEET_DATA} into the opened
 * component.
 *
 * Name the sheet: put `libDialogTitle` on its heading (it becomes the sheet's
 * `aria-labelledby`), or pass `ariaLabelledBy` / `ariaLabel`. A sheet with
 * none is announced as an unnamed "dialog".
 */
@Injectable({ providedIn: 'root' })
export class LibBottomSheetService {
    private readonly dialog = inject(Dialog);
    private readonly overlay = inject(Overlay);

    open<T, D = unknown, R = unknown>(
        component: ComponentType<T>,
        config?: LibBottomSheetConfig<D>,
    ): LibBottomSheetRef<T, R> {
        const data = config?.data ?? null;
        let ref: LibBottomSheetRef<T, R> | undefined;

        const cdkRef = this.dialog.open<R, D, T>(component, {
            data: data as D,
            disableClose: config?.disableClose,
            ariaLabel: config?.ariaLabel,
            ariaLabelledBy: config?.ariaLabelledBy,
            // Anchor to the bottom, span the viewport width.
            positionStrategy: this.overlay.position().global().bottom('0').left('0').right('0'),
            width: '100vw',
            maxWidth: '100vw',
            panelClass: ['lib-bottom-sheet-panel', ...normalizeClass(config?.panelClass)],
            providers: (cdk: DialogRef<R, T>): StaticProvider[] => {
                ref = new LibBottomSheetRef<T, R>(cdk);
                return [
                    { provide: LibBottomSheetRef, useValue: ref },
                    { provide: LIB_BOTTOM_SHEET_DATA, useValue: data },
                ];
            },
        });

        return ref ?? new LibBottomSheetRef<T, R>(cdkRef);
    }
}

function normalizeClass(value: string | string[] | undefined): string[] {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
}

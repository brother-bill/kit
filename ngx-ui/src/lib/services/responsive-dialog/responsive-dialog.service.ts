import { inject, Injectable, type StaticProvider } from '@angular/core';
import { Dialog, DialogRef } from '@angular/cdk/dialog';
import type { ComponentType } from '@angular/cdk/portal';
import type { TemplateRef } from '@angular/core';
import { BreakpointService } from '../breakpoint/breakpoint.service';
import { LibDialogRef, LIB_DIALOG_DATA, type LibDialogConfig } from './lib-dialog-ref';

/**
 * Opens dialogs on **CDK Dialog** (`@angular/cdk/dialog`) with mobile-aware sizing
 * — no Angular Material. On phone breakpoints (< 600px) dialogs go full-screen
 * (`100dvh`); on tablet+ they get the caller's config plus a `95vw` cap.
 *
 * Returns a {@link LibDialogRef} (Material-shaped `afterClosed()`/`close()`), and
 * provides that ref + {@link LIB_DIALOG_DATA} into the opened component's injector.
 *
 * Driven by `BreakpointService.isPhone()`, re-evaluated at open time.
 */
@Injectable({ providedIn: 'root' })
export class ResponsiveDialogService {
    private readonly dialog = inject(Dialog);
    private readonly breakpoints = inject(BreakpointService);

    // `R = any` mirrors Material's `MatDialog.open` default so callers can read
    // `afterClosed()` results without re-stating the type at every call site.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    open<T, D = unknown, R = any>(
        component: ComponentType<T> | TemplateRef<T>,
        config?: LibDialogConfig<D>,
    ): LibDialogRef<T, R> {
        const isPhone = this.breakpoints.isPhone();
        const data = config?.data ?? null;

        const sizing: Partial<LibDialogConfig<D>> = isPhone
            ? {
                  width: '100vw',
                  maxWidth: '100vw',
                  height: '100dvh',
                  panelClass: [
                      'lib-dialog-panel',
                      'mobile-fullscreen-dialog',
                      ...normalizeClass(config?.panelClass),
                  ],
              }
            : {
                  maxWidth: config?.maxWidth ?? '95vw',
                  panelClass: ['lib-dialog-panel', ...normalizeClass(config?.panelClass)],
              };

        let libRef: LibDialogRef<T, R> | undefined;
        const cdkRef = this.dialog.open<R, D, T>(component, {
            ...config,
            ...sizing,
            data: data as D,
            // Provide the Material-shaped ref + data token into the dialog injector.
            providers: (ref: DialogRef<R, T>): StaticProvider[] => {
                libRef = new LibDialogRef<T, R>(ref);
                return [
                    { provide: LibDialogRef, useValue: libRef },
                    { provide: LIB_DIALOG_DATA, useValue: data },
                ];
            },
        });

        // The providers factory runs synchronously during open(), so libRef is set.
        return libRef ?? new LibDialogRef<T, R>(cdkRef);
    }
}

function normalizeClass(value: string | string[] | undefined): string[] {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
}

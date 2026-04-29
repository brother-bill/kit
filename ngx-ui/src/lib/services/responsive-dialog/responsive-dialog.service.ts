import { inject, Injectable } from '@angular/core';
import { MatDialog, type MatDialogConfig, type MatDialogRef } from '@angular/material/dialog';
import type { ComponentType } from '@angular/cdk/portal';
import type { TemplateRef } from '@angular/core';
import { BreakpointService } from '../breakpoint/breakpoint.service';

/**
 * Opens Material dialogs with mobile-aware sizing. On phone breakpoints (< 600px)
 * dialogs go full-screen with `100dvh` height; on tablet+ they get the caller's
 * config plus a `95vw` cap so they never overflow the viewport.
 *
 * Driven by `BreakpointService.isPhone()` — re-evaluated at open time, so an
 * already-open dialog keeps whatever size it was opened with even if the
 * viewport later crosses the band.
 */
@Injectable({ providedIn: 'root' })
export class ResponsiveDialogService {
    private readonly dialog = inject(MatDialog);
    private readonly breakpoints = inject(BreakpointService);

    // `R = any` mirrors `MatDialog.open`'s default, so callers can subscribe to
    // `afterClosed()` and type the result inline at the consumer's discretion.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    open<T, D = unknown, R = any>(
        component: ComponentType<T> | TemplateRef<T>,
        config?: MatDialogConfig<D>,
    ): MatDialogRef<T, R> {
        const isPhone = this.breakpoints.isPhone();
        const responsiveConfig: MatDialogConfig<D> = { ...config };

        if (isPhone) {
            responsiveConfig.width = '100vw';
            responsiveConfig.maxWidth = '100vw';
            responsiveConfig.height = '100dvh';
            const existing = config?.panelClass;
            responsiveConfig.panelClass = [
                'mobile-fullscreen-dialog',
                ...(Array.isArray(existing) ? existing : existing ? [existing] : []),
            ];
        } else {
            responsiveConfig.maxWidth = config?.maxWidth ?? '95vw';
        }

        return this.dialog.open(component, responsiveConfig);
    }
}

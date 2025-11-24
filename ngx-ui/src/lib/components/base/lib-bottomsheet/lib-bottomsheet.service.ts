import { Injectable, TemplateRef, inject } from '@angular/core';
import type { MatBottomSheetConfig, MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import type { ComponentType } from '@angular/cdk/portal';

export interface LibBottomSheetConfig<D = unknown> extends MatBottomSheetConfig<D> {
    // Additional custom configurations can be added here
    showCloseButton?: boolean;
    title?: string;
}

@Injectable({
    providedIn: 'root',
})
export class LibBottomSheetService {
    private bottomSheet = inject(MatBottomSheet);

    /**
     * Opens a bottom sheet with the given component or template
     */
    open<T, D = unknown, R = unknown>(
        componentOrTemplateRef: ComponentType<T> | TemplateRef<T>,
        config?: LibBottomSheetConfig<D>,
    ): MatBottomSheetRef<T, R> {
        const defaultConfig: LibBottomSheetConfig = {
            // hasBackdrop: true,
            // backdropClass: 'lib-bottomsheet-backdrop',
            // panelClass: 'lib-bottomsheet-panel',
            // autoFocus: true,
            // restoreFocus: true,
            // closeOnNavigation: true,
            // ariaLabel: config?.title || 'Bottom sheet',
            ...config,
        };

        if (componentOrTemplateRef instanceof TemplateRef) {
            return this.bottomSheet.open(componentOrTemplateRef, defaultConfig);
        } else {
            return this.bottomSheet.open(componentOrTemplateRef, defaultConfig);
        }
    }

    /**
     * Dismisses the currently open bottom sheet
     */
    dismiss<R = unknown>(result?: R): void {
        this.bottomSheet.dismiss(result);
    }
}

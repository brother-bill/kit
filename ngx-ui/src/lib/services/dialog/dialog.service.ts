import type { TemplateRef } from '@angular/core';
import { Injectable, inject } from '@angular/core';
import type { DialogRef, DialogConfig } from '@angular/cdk/dialog';
import { Dialog } from '@angular/cdk/dialog';
import type { ComponentType } from '@angular/cdk/overlay';

@Injectable({
    providedIn: 'root',
})
export class DialogService {
    private dialog = inject(Dialog);

    open<C, D, R>(
        component: ComponentType<C> | TemplateRef<C>,
        config?: DialogConfig<D, DialogRef<R, C>>,
    ) {
        return this.dialog.open(component, config);
    }
}

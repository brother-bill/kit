import { Injectable, TemplateRef, inject } from '@angular/core';
import { Dialog, DialogRef, DialogConfig } from '@angular/cdk/dialog';
import { ComponentType } from '@angular/cdk/overlay';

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

// Input Clear Directive
// Ported from Oblique Design System
//
// ⚠️ ACCESSIBILITY: The directive does NOT add an `aria-label` to the host
// button. The consumer MUST provide one — the inner `<lib-icon name="` is
// auto-`aria-hidden` by Material, so without a label the button has no
// accessible name. Pass a translated label:
//
// <lib-form-field>
//   <input libInput [formControl]="control" />
//   <button
//     type="button"
//     [libInputClear]="control"
//     [attr.aria-label]="'a11y.clear_input' | translate">
//     <lib-icon name="close" />
//   </button>
// </lib-form-field>
//
// Or use a visually-hidden text alternative:
//
//   <button type="button" [libInputClear]="control">
//     <lib-icon name="close" />
//     <span class="cdk-visually-hidden">{{ 'a11y.clear_input' | translate }}</span>
//   </button>

import type { OnInit } from '@angular/core';
import {
    DestroyRef,
    Directive,
    ElementRef,
    inject,
    input,
    output,
} from '@angular/core';
import { AbstractControl, NgModel } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { fromEvent, startWith } from 'rxjs';

@Directive({
    selector: '[libInputClear]',
    exportAs: 'libInputClear',
    host: {
        class: 'lib-input-clear lib-text-control-clear',
        '(click)': 'onClick($event)',
    },
})
export class LibInputClearDirective implements OnInit {
    readonly control = input.required<AbstractControl | HTMLInputElement | NgModel>({
        alias: 'libInputClear',
    });

    readonly focusOnClear = input(true);
    readonly cleared = output<MouseEvent>();

    private readonly element = inject(ElementRef);
    private readonly validControlTypes = [AbstractControl, HTMLInputElement, NgModel];
    private readonly destroyRef = inject(DestroyRef);

    constructor() {
        // Ensure matInput got resolved beforehand
        setTimeout(() => {
            this.addParentClass('lib-text-control');
        });
    }

    ngOnInit(): void {
        this.checkControlType();
        this.subscribeToInputValueChange();
    }

    onClick($event: MouseEvent): void {
        // Clearing the bound control (below) propagates to a `lib-datepicker`
        // input via its CVA `writeValue`, so no datepicker-specific reset is needed.
        this.clearInputField();
        this.setFocus();
        this.cleared.emit($event);
    }

    private checkControlType(): void {
        if (this.isInvalidControlType()) {
            const inputTypes = this.validControlTypes
                .map(validControlType => validControlType.name)
                .reduce((previous, current) => `${previous}, ${current}`);
            console.warn(
                `${LibInputClearDirective.name}: illegal value for libInputClear Input, please use one of the following: [${inputTypes}].`,
            );
        }
    }

    private subscribeToInputValueChange(): void {
        const control = this.control();
        if (control instanceof AbstractControl) {
            control.valueChanges
                .pipe(takeUntilDestroyed(this.destroyRef), startWith(control.value))
                .subscribe(value => {
                    this.handleParentClass(value);
                });
        }

        if (control instanceof NgModel) {
            control.control.valueChanges
                .pipe(takeUntilDestroyed(this.destroyRef), startWith(control.value))
                .subscribe(value => {
                    this.handleParentClass(value);
                });
        }

        if (control instanceof HTMLInputElement) {
            fromEvent(control, 'keyup')
                .pipe(takeUntilDestroyed(this.destroyRef), startWith(control.value))
                .subscribe(() => this.handleParentClass(control.value));
        }
    }

    private clearInputField(): void {
        this.clearReactiveForm();
        this.clearTemplateDrivenForm();
        this.clearHtmlInput();
    }

    private clearReactiveForm(): void {
        const control = this.control();
        if (control instanceof AbstractControl) {
            control.patchValue(null);
        }
    }

    private clearTemplateDrivenForm(): void {
        const control = this.control();
        if (control instanceof NgModel) {
            control.control.patchValue(null);
        }
    }

    private clearHtmlInput(): void {
        const control = this.control();
        if (control instanceof HTMLInputElement) {
            control.value = '';
        }
    }

    private isInvalidControlType(): boolean {
        const control = this.control();
        return this.validControlTypes
            .map(validControlType => !(control instanceof validControlType))
            .reduce((previous, current) => previous && current);
    }

    private setFocus(): void {
        const control = this.control();
        if (control instanceof HTMLInputElement && this.focusOnClear()) {
            control.focus();
        }
    }

    private addParentClass(cssClassName: string): void {
        const parent = this.element.nativeElement.parentElement;
        if (parent) {
            parent.classList.add(cssClassName);
        }
    }

    private removeParentClass(cssClassName: string): void {
        const parent = this.element.nativeElement.parentElement;
        if (parent) {
            parent.classList.remove(cssClassName);
        }
    }

    private handleParentClass(value: string): void {
        if (value) {
            this.addParentClass('lib-text-control-clear-has-value');
        } else {
            this.removeParentClass('lib-text-control-clear-has-value');
        }
    }
}

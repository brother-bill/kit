// Input Clear Directive
// Ported from Oblique Design System
//
// ⚠️ ACCESSIBILITY: The directive does NOT add an `aria-label` to the host
// button. The consumer MUST provide one — the inner `<mat-icon>` is
// auto-`aria-hidden` by Material, so without a label the button has no
// accessible name. Pass a translated label:
//
// <mat-form-field>
//   <input matInput [formControl]="control" />
//   <button
//     type="button"
//     [libInputClear]="control"
//     [attr.aria-label]="'a11y.clear_input' | translate">
//     <mat-icon>close</mat-icon>
//   </button>
// </mat-form-field>
//
// Or use a visually-hidden text alternative:
//
//   <button type="button" [libInputClear]="control">
//     <mat-icon>close</mat-icon>
//     <span class="cdk-visually-hidden">{{ 'a11y.clear_input' | translate }}</span>
//   </button>

import type { OnInit } from '@angular/core';
import {
    DestroyRef,
    Directive,
    ElementRef,
    EventEmitter,
    Input,
    Output,
    inject,
} from '@angular/core';
import type { MatDatepicker } from '@angular/material/datepicker';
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
    @Input({ alias: 'libInputClear', required: true })
    control!: AbstractControl | HTMLInputElement | NgModel;

    @Input() focusOnClear = true;
    @Input() datePickerRef?: MatDatepicker<unknown>;
    @Output() readonly cleared = new EventEmitter<MouseEvent>();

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
        this.clearDatePicker();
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

    private clearDatePicker(): void {
        if (this.datePickerRef) {
            this.datePickerRef.select(undefined);
        }
    }

    private subscribeToInputValueChange(): void {
        if (this.control instanceof AbstractControl) {
            this.control.valueChanges
                .pipe(takeUntilDestroyed(this.destroyRef), startWith(this.control.value))
                .subscribe(value => {
                    this.handleParentClass(value);
                });
        }

        if (this.control instanceof NgModel) {
            this.control.control.valueChanges
                .pipe(takeUntilDestroyed(this.destroyRef), startWith(this.control.value))
                .subscribe(value => {
                    this.handleParentClass(value);
                });
        }

        if (this.control instanceof HTMLInputElement) {
            fromEvent(this.control, 'keyup')
                .pipe(takeUntilDestroyed(this.destroyRef), startWith(this.control.value))
                .subscribe(() => this.handleParentClass(this.control.value));
        }
    }

    private clearInputField(): void {
        this.clearReactiveForm();
        this.clearTemplateDrivenForm();
        this.clearHtmlInput();
    }

    private clearReactiveForm(): void {
        if (this.control instanceof AbstractControl) {
            this.control.patchValue(null);
        }
    }

    private clearTemplateDrivenForm(): void {
        if (this.control instanceof NgModel) {
            this.control.control.patchValue(null);
        }
    }

    private clearHtmlInput(): void {
        if (this.control instanceof HTMLInputElement) {
            this.control.value = '';
        }
    }

    private isInvalidControlType(): boolean {
        return this.validControlTypes
            .map(validControlType => !(this.control instanceof validControlType))
            .reduce((previous, current) => previous && current);
    }

    private setFocus(): void {
        if (this.control instanceof HTMLInputElement && this.focusOnClear) {
            this.control.focus();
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

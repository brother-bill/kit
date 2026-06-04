// Number Format Directive
// Ported from Oblique Design System
//
// Usage:
// <input matInput libNumberFormat [decimals]="2" [persistent]="true" [formControl]="control" type="number" />
//
// - decimals: Number of decimal places (default: 2)
// - persistent: If true, updates the form control value. If false, only updates the display (default: true)

import type { OnInit } from '@angular/core';
import { DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgControl } from '@angular/forms';
import { distinctUntilChanged } from 'rxjs/operators';

@Directive({
    selector: '[libNumberFormat]',
    exportAs: 'libNumberFormat',
    host: {
        class: 'lib-number-format',
        '(blur)': 'onBlur()',
        '(focus)': 'onFocus()',
    },
})
export class LibNumberFormatDirective implements OnInit {
    readonly decimals = input(2);
    readonly persistent = input(true);

    private changed = false;
    private focused = false;
    private readonly ngControl = inject(NgControl);
    private readonly el = inject(ElementRef);
    private readonly destroyRef = inject(DestroyRef);

    onBlur(): void {
        this.focused = false;
        const value = LibNumberFormatDirective.toFixedNumber(this.ngControl.value, this.decimals());
        if (this.persistent()) {
            this.changed = true;
            this.ngControl.control?.setValue(value);
        } else {
            this.el.nativeElement.value = value;
        }
    }

    onFocus(): void {
        this.focused = true;
        if (!this.persistent()) {
            this.ngControl.reset(this.ngControl.value);
        }
    }

    ngOnInit(): void {
        this.ngControl.valueChanges
            ?.pipe(distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
            .subscribe((value: number): void => {
                if (this.changed || this.focused || isNaN(value)) {
                    this.changed = false;
                    return;
                }
                this.setValue(value);
            });
        this.setValue(this.ngControl.value); // for Reactive forms
    }

    private static toFixedNumber(number: number, decimals: number): number {
        if (!number) {
            return number; // undefined, null or 0 should not be converted
        }
        const pow = 10 ** decimals;
        return +(Math.round(number * pow) / pow);
    }

    private setValue(value: number): void {
        const fixedValue = LibNumberFormatDirective.toFixedNumber(value, this.decimals());
        if (this.persistent()) {
            this.changed = true;
            this.ngControl.reset(fixedValue);
        } else {
            this.el.nativeElement.value = fixedValue;
        }
    }
}

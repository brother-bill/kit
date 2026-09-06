// Required Visual Indicator Directive
//
// Automatically detects if a form control has Validators.required and adds the
// aria-required attribute. The visual asterisk is not this directive's job:
// <lib-form-field> renders it from its control's LibFormFieldControl.required
// signal (libInput / lib-select derive that from the same validator), so the
// marker and aria state agree by construction — no DOM-walking.
//
// Usage:
// <lib-form-field>
//   <lib-label>Email</lib-label>
//   <input libInput formControlName="email" libRequired />
// </lib-form-field>
//
// Note: The actual validation must be defined in the FormGroup:
// form = this.fb.group({
//   email: ['', [Validators.required, Validators.email]]
// });

import type { AfterViewInit } from '@angular/core';
import { DestroyRef, Directive, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgControl, Validators } from '@angular/forms';

@Directive({
    selector: '[formControlName][libRequired], [formControl][libRequired], [ngModel][libRequired]',
    exportAs: 'libRequired',
    host: {
        class: 'lib-required',
        '[attr.aria-required]': 'isRequired()',
    },
})
export class LibRequiredDirective implements AfterViewInit {
    /**
     * Whether the bound control currently has `Validators.required`. Exposed as a signal
     * so the host's `[attr.aria-required]` binding stays in sync without manual change
     * detection — driven reactively from `control.statusChanges` and the initial check.
     */
    readonly isRequired = signal(false);

    private readonly ngControl = inject(NgControl);
    private readonly destroyRef = inject(DestroyRef);

    ngAfterViewInit(): void {
        const control = this.ngControl.control;
        if (!control) {
            return;
        }

        this.isRequired.set(control.hasValidator(Validators.required));

        // Watch for validator changes (e.g., setValidators, clearValidators)
        control.statusChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
            this.isRequired.set(control.hasValidator(Validators.required));
        });
    }
}

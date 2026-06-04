// Required Visual Indicator Directive
//
// Automatically detects if a form control has Validators.required and:
// 1. Adds aria-required attribute
// 2. Adds required asterisk (*) to the mat-label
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
import { DestroyRef, Directive, ElementRef, Renderer2, inject, signal } from '@angular/core';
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

    private readonly host = inject(ElementRef);
    private readonly renderer = inject(Renderer2);
    private readonly ngControl = inject(NgControl);
    private readonly destroyRef = inject(DestroyRef);

    ngAfterViewInit(): void {
        this.checkRequired();
        this.watchValidatorChanges();
    }

    private checkRequired(): void {
        const control = this.ngControl.control;
        if (!control) {
            return;
        }

        // Check if control has required validator
        const required = control.hasValidator(Validators.required);
        this.isRequired.set(required);

        if (required) {
            this.addRequiredMarkerToLabel();
        }
    }

    private watchValidatorChanges(): void {
        // Watch for validator changes (e.g., setValidators, clearValidators)
        const control = this.ngControl.control;
        if (!control) {
            return;
        }

        control.statusChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
            const wasRequired = this.isRequired();
            const isNowRequired = control.hasValidator(Validators.required);
            this.isRequired.set(isNowRequired);

            // Update marker if required status changed
            if (wasRequired !== isNowRequired) {
                if (isNowRequired) {
                    this.addRequiredMarkerToLabel();
                } else {
                    this.removeRequiredMarkerFromLabel();
                }
            }
        });
    }

    // Mimics the behavior of Material for required fields
    private addRequiredMarkerToLabel(): void {
        const matFormField = this.host.nativeElement.closest('.mat-mdc-form-field');
        if (!matFormField) {
            return;
        }

        const label = matFormField.querySelector('label');
        if (!label) {
            return;
        }

        // Check if marker already exists
        if (label.querySelector('.mat-mdc-form-field-required-marker')) {
            return;
        }

        const span = this.renderer.createElement('span');
        span.setAttribute(
            'class',
            'mat-mdc-form-field-required-marker mdc-floating-label--required',
        );
        span.setAttribute('aria-hidden', 'true');
        this.renderer.appendChild(label, span);
    }

    private removeRequiredMarkerFromLabel(): void {
        const matFormField = this.host.nativeElement.closest('.mat-mdc-form-field');
        if (!matFormField) {
            return;
        }

        const label = matFormField.querySelector('label');
        if (!label) {
            return;
        }

        const marker = label.querySelector('.mat-mdc-form-field-required-marker');
        if (marker) {
            this.renderer.removeChild(label, marker);
        }
    }
}

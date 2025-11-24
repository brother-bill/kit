// Required Visual Indicator Directive
//
// Automatically detects if a form control has Validators.required and:
// 1. Adds aria-required attribute
// 2. Adds required asterisk (*) to the mat-label
//
// Usage:
// <mat-form-field>
//   <mat-label>Email</mat-label>
//   <input matInput formControlName="email" libRequired />
// </mat-form-field>
//
// Note: The actual validation must be defined in the FormGroup:
// form = this.fb.group({
//   email: ['', [Validators.required, Validators.email]]
// });

import type { AfterViewInit, OnDestroy } from '@angular/core';
import { Directive, ElementRef, Renderer2, inject } from '@angular/core';
import { NgControl, Validators } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';

@Directive({
    selector: '[formControlName][libRequired], [formControl][libRequired], [ngModel][libRequired]',
    exportAs: 'libRequired',
    host: {
        class: 'lib-required',
        '[attr.aria-required]': 'isRequired',
    },
})
export class LibRequiredDirective implements AfterViewInit, OnDestroy {
    isRequired = false;

    private readonly host = inject(ElementRef);
    private readonly renderer = inject(Renderer2);
    private readonly ngControl = inject(NgControl);
    private readonly destroy$ = new Subject<void>();

    ngAfterViewInit(): void {
        this.checkRequired();
        this.watchValidatorChanges();
    }

    ngOnDestroy(): void {
        this.destroy$.next();
        this.destroy$.complete();
    }

    private checkRequired(): void {
        const control = this.ngControl.control;
        if (!control) {
            return;
        }

        // Check if control has required validator
        this.isRequired = control.hasValidator(Validators.required);

        if (this.isRequired) {
            this.addRequiredMarkerToLabel();
        }
    }

    private watchValidatorChanges(): void {
        // Watch for validator changes (e.g., setValidators, clearValidators)
        const control = this.ngControl.control;
        if (!control) {
            return;
        }

        control.statusChanges.pipe(takeUntil(this.destroy$)).subscribe(() => {
            const wasRequired = this.isRequired;
            this.isRequired = control.hasValidator(Validators.required);

            // Update marker if required status changed
            if (wasRequired !== this.isRequired) {
                if (this.isRequired) {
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

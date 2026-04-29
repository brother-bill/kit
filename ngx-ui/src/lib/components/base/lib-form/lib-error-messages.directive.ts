// Error Messages Directive
// Ported from Oblique Design System (github.com/oblique-bit/oblique).
//
// Usage:
// <mat-form-field libErrorMessages>
//   <mat-label>Email</mat-label>
//   <input matInput [formControl]="emailControl" />
//   <mat-error libMatError />
// </mat-form-field>

import type { AfterViewInit } from '@angular/core';
import { DestroyRef, Directive, contentChild, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatInput } from '@angular/material/input';
import type { ValidationErrors } from '@angular/forms';
import { FormGroupDirective, NgForm } from '@angular/forms';
import { MatSelect } from '@angular/material/select';
import type { Observable } from 'rxjs';
import { BehaviorSubject, merge } from 'rxjs';

@Directive({
    selector: '[libErrorMessages]',
    standalone: true,
    exportAs: 'libErrorMessages',
})
export class LibErrorMessagesDirective implements AfterViewInit {
    private readonly matInput = contentChild(MatInput);
    private readonly matSelect = contentChild(MatSelect);

    /**
     * Custom translation-key prefix. When set, error keys missing the default
     * `i18n.validation.<name>` translation fall back to `<prefix><name>`.
     */
    readonly prefix = input<string | undefined>();

    readonly errors$: Observable<ValidationErrors | null>;
    private readonly errorsSubject = new BehaviorSubject<ValidationErrors | null>(null);
    private readonly form: NgForm | FormGroupDirective;
    private readonly destroyRef = inject(DestroyRef);

    constructor() {
        const ngForm = inject(NgForm, { optional: true });
        const formGroupDirective = inject(FormGroupDirective, { optional: true });
        const form = ngForm ?? formGroupDirective;
        if (!form) {
            throw new Error(
                '[libErrorMessages] must be used within an NgForm or FormGroupDirective parent.',
            );
        }
        this.form = form;
        this.errors$ = this.errorsSubject.asObservable();
    }

    ngAfterViewInit(): void {
        const ctrl = this.matInput()?.ngControl ?? this.matSelect()?.ngControl;
        if (!ctrl) return;

        this.errorsSubject.next(ctrl.errors ?? null);

        merge(this.form.ngSubmit, ctrl.statusChanges!)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => {
                this.errorsSubject.next(ctrl.errors ?? null);
            });
    }
}

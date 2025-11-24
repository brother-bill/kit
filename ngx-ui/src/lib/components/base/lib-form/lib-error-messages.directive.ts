// Error Messages Directive
// Ported from Oblique Design System
//
// Usage:
// <mat-form-field [libErrorMessages]>
//   <mat-label>Email</mat-label>
//   <input matInput [formControl]="emailControl" />
//   <mat-error />
// </mat-form-field>

import type { AfterViewInit, OnDestroy } from '@angular/core';
import { ContentChild, Directive, inject } from '@angular/core';
import { MatInput } from '@angular/material/input';
import type { ValidationErrors } from '@angular/forms';
import { FormGroupDirective, NgForm } from '@angular/forms';
import { MatSelect } from '@angular/material/select';
import type { Observable } from 'rxjs';
import { Subject, merge } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Directive({
    selector: '[libErrorMessages]',
    exportAs: 'libErrorMessages',
})
export class LibErrorMessagesDirective implements AfterViewInit, OnDestroy {
    @ContentChild(MatInput) matInput?: MatInput;
    @ContentChild(MatSelect) matSelect?: MatSelect;

    readonly errors$: Observable<ValidationErrors | null>;
    private readonly errorsSubject = new Subject<ValidationErrors | null>();
    private readonly form: NgForm | FormGroupDirective;
    private readonly unsubscribe = new Subject<void>();

    constructor() {
        const ngForm = inject(NgForm, { optional: true });
        const formGroupDirective = inject(FormGroupDirective, { optional: true });

        this.errors$ = this.errorsSubject.asObservable();
        this.form = (ngForm ?? formGroupDirective)!;
    }

    ngAfterViewInit(): void {
        const ctrl = this.matInput?.ngControl ?? this.matSelect?.ngControl;
        if (ctrl) {
            // Emit initial errors because 1st statusChange occurs before ngAfterViewInit
            this.errorsSubject.next(ctrl.errors);

            merge(this.form.ngSubmit, ctrl.statusChanges!)
                .pipe(takeUntil(this.unsubscribe))
                .subscribe(() => {
                    this.errorsSubject.next(ctrl.errors);
                });
        }
    }

    ngOnDestroy(): void {
        this.errorsSubject.complete();
        this.unsubscribe.next();
        this.unsubscribe.complete();
    }
}

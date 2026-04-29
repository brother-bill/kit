import { TestBed } from '@angular/core/testing';
import { Component, ViewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { describe, it, expect } from 'vitest';
import { firstValueFrom, skip } from 'rxjs';
import { LibErrorMessagesDirective } from './lib-error-messages.directive';

@Component({
    standalone: true,
    imports: [
        ReactiveFormsModule,
        MatFormFieldModule,
        MatInputModule,
        LibErrorMessagesDirective,
    ],
    template: `
        <form [formGroup]="form">
            <mat-form-field libErrorMessages>
                <input matInput formControlName="x" />
            </mat-form-field>
        </form>
    `,
})
class HostComponent {
    form = new FormGroup({
        x: new FormControl('', [Validators.required]),
    });

    @ViewChild(LibErrorMessagesDirective, { static: true })
    errorMessages!: LibErrorMessagesDirective;
}

describe('LibErrorMessagesDirective', () => {
    it('emits initial errors via errors$ on init', async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        await fixture.whenStable();

        const directive = fixture.componentInstance.errorMessages;
        const value = await firstValueFrom(directive.errors$);
        // The form starts invalid (required); initial emission may be null then errors,
        // but BehaviorSubject's last value should reflect ngAfterViewInit's emit.
        expect(value).toEqual({ required: true });
    });

    it('emits new errors when the control statusChanges fires', async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        await fixture.whenStable();

        const directive = fixture.componentInstance.errorMessages;
        const ctrl = fixture.componentInstance.form.controls.x;

        // Wait for the next emission after the initial one
        const next = firstValueFrom(directive.errors$.pipe(skip(1)));

        ctrl.setValue('not empty');
        ctrl.updateValueAndValidity();

        const value = await next;
        expect(value).toBeNull();
    });

    it('emits when ngSubmit fires', async () => {
        @Component({
            standalone: true,
            imports: [
                ReactiveFormsModule,
                MatFormFieldModule,
                MatInputModule,
                LibErrorMessagesDirective,
            ],
            template: `
                <form [formGroup]="form" (ngSubmit)="onSubmit()">
                    <mat-form-field libErrorMessages>
                        <input matInput formControlName="x" />
                    </mat-form-field>
                    <button type="submit" id="submit">Go</button>
                </form>
            `,
        })
        class SubmitHost {
            form = new FormGroup({
                x: new FormControl('', [Validators.required]),
            });
            onSubmit() {
                /* noop */
            }
            @ViewChild(LibErrorMessagesDirective, { static: true })
            errorMessages!: LibErrorMessagesDirective;
        }

        TestBed.configureTestingModule({ imports: [SubmitHost] });
        const fixture = TestBed.createComponent(SubmitHost);
        fixture.detectChanges();
        await fixture.whenStable();

        const directive = fixture.componentInstance.errorMessages;
        const collected: Array<unknown> = [];
        directive.errors$.subscribe(v => collected.push(v));

        const button = fixture.nativeElement.querySelector('#submit') as HTMLButtonElement;
        button.click();
        fixture.detectChanges();

        // After submit, last emission should still reflect required error.
        expect(collected[collected.length - 1]).toEqual({ required: true });
        expect(collected.length).toBeGreaterThanOrEqual(2);
    });
});

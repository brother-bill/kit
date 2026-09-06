import { TestBed } from '@angular/core/testing';
import { Component, ViewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { describe, it, expect } from 'vitest';
import { LibErrorMessagesDirective } from './lib-error-messages.directive';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import { LibInputDirective } from '../lib-form-field/lib-input.directive';

@Component({
    standalone: true,
    imports: [ReactiveFormsModule, LibFormFieldComponent, LibInputDirective, LibErrorMessagesDirective],
    template: `
        <form [formGroup]="form">
            <lib-form-field libErrorMessages>
                <input libInput formControlName="x" />
            </lib-form-field>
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
    it('exposes initial errors via the errors signal on init', async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        await fixture.whenStable();

        const directive = fixture.componentInstance.errorMessages;
        // The form starts invalid (required); ngAfterViewInit seeds the signal.
        expect(directive.errors()).toEqual({ required: true });
    });

    it('updates the errors signal when the control statusChanges fires', async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        await fixture.whenStable();

        const directive = fixture.componentInstance.errorMessages;
        const ctrl = fixture.componentInstance.form.controls.x;
        expect(directive.errors()).toEqual({ required: true });

        ctrl.setValue('not empty');
        ctrl.updateValueAndValidity();

        expect(directive.errors()).toBeNull();
    });

    it('refreshes the errors signal when ngSubmit fires', async () => {
        @Component({
            standalone: true,
            imports: [
                ReactiveFormsModule, LibFormFieldComponent, LibInputDirective, LibErrorMessagesDirective,
            ],
            template: `
                <form [formGroup]="form" (ngSubmit)="onSubmit()">
                    <lib-form-field libErrorMessages>
                        <input libInput formControlName="x" />
                    </lib-form-field>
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
        const ctrl = fixture.componentInstance.form.controls.x;

        // Change the errors without emitting statusChanges, so only the
        // ngSubmit path can refresh the signal.
        ctrl.setErrors({ custom: true }, { emitEvent: false });
        expect(directive.errors()).toEqual({ required: true });

        const button = fixture.nativeElement.querySelector('#submit') as HTMLButtonElement;
        button.click();
        fixture.detectChanges();

        expect(directive.errors()).toEqual({ custom: true });
    });
});

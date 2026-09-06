import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { describe, it, expect } from 'vitest';
import { LibRequiredDirective } from './lib-required.directive';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import { LibInputDirective } from '../lib-form-field/lib-input.directive';
import { LibLabelComponent } from '../lib-form-field/lib-form-field-parts';

@Component({
    standalone: true,
    imports: [LibRequiredDirective, ReactiveFormsModule],
    template: `
        <form [formGroup]="form">
            <input formControlName="email" libRequired />
        </form>
    `,
})
class HostComponent {
    form = new FormGroup({
        email: new FormControl('', [Validators.required]),
    });
}

describe('LibRequiredDirective', () => {
    it('sets aria-required="true" when control has Validators.required', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        expect(input.getAttribute('aria-required')).toBe('true');
    });

    it('sets aria-required="false" when control has no required validator', () => {
        @Component({
            standalone: true,
            imports: [LibRequiredDirective, ReactiveFormsModule],
            template: `<form [formGroup]="form"><input formControlName="x" libRequired /></form>`,
        })
        class OptionalHost {
            form = new FormGroup({ x: new FormControl('') });
        }
        TestBed.configureTestingModule({ imports: [OptionalHost] });
        const fixture = TestBed.createComponent(OptionalHost);
        fixture.detectChanges();

        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        expect(input.getAttribute('aria-required')).toBe('false');
    });

    it('reacts to validator changes via setValidators / clearValidators', () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        const ctrl = fixture.componentInstance.form.controls.email;
        ctrl.clearValidators();
        ctrl.updateValueAndValidity();
        fixture.detectChanges();

        expect(input.getAttribute('aria-required')).toBe('false');
    });

    it('the asterisk comes from lib-form-field via the control required signal, not DOM injection', () => {
        @Component({
            standalone: true,
            imports: [
                ReactiveFormsModule,
                LibRequiredDirective,
                LibFormFieldComponent,
                LibInputDirective,
                LibLabelComponent,
            ],
            template: `
                <lib-form-field>
                    <lib-label>Email</lib-label>
                    <input libInput [formControl]="email" libRequired />
                </lib-form-field>
            `,
        })
        class FieldHost {
            email = new FormControl('', [Validators.required]);
        }
        TestBed.configureTestingModule({ imports: [FieldHost] });
        const fixture = TestBed.createComponent(FieldHost);
        fixture.detectChanges();

        const host = fixture.nativeElement as HTMLElement;
        expect(host.querySelector('.lib-form-field__required')).not.toBeNull();
        // The legacy Material marker must no longer be injected anywhere.
        expect(host.querySelector('.mat-mdc-form-field-required-marker')).toBeNull();

        fixture.componentInstance.email.clearValidators();
        fixture.componentInstance.email.updateValueAndValidity();
        fixture.detectChanges();

        expect(host.querySelector('.lib-form-field__required')).toBeNull();
        // libInput (null) and libRequired ('false') both bind aria-required when
        // not required — either way it must no longer read as required.
        expect(host.querySelector('input')?.getAttribute('aria-required')).not.toBe('true');
    });
});

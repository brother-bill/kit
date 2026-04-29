import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { describe, it, expect } from 'vitest';
import { LibRequiredDirective } from './lib-required.directive';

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
});

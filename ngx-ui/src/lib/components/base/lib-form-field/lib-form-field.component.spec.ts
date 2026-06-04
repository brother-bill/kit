import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { describe, it, expect } from 'vitest';
import { LibFormFieldComponent } from './lib-form-field.component';
import { LibInputDirective } from './lib-input.directive';
import { LibLabelComponent, LibHintComponent, LibErrorComponent } from './lib-form-field-parts';

@Component({
    standalone: true,
    imports: [
        ReactiveFormsModule,
        LibFormFieldComponent,
        LibInputDirective,
        LibLabelComponent,
        LibHintComponent,
        LibErrorComponent,
    ],
    template: `
        <lib-form-field>
            <lib-label>Email</lib-label>
            <input libInput type="email" [formControl]="email" />
            <lib-hint>required</lib-hint>
            <lib-error>Invalid</lib-error>
        </lib-form-field>
    `,
})
class HostComponent {
    email = new FormControl('', { validators: [Validators.required], nonNullable: true });
}

describe('LibFormFieldComponent + LibInputDirective', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        return {
            fixture,
            field: () => fixture.nativeElement.querySelector('lib-form-field') as HTMLElement,
            input: () => fixture.nativeElement.querySelector('input') as HTMLInputElement,
        };
    };

    it('associates the label with the control id', () => {
        const { fixture, input } = setup();
        const label = fixture.nativeElement.querySelector('label') as HTMLLabelElement;
        expect(label.getAttribute('for')).toBe(input().id);
        expect(input().id).toMatch(/^lib-input-/);
    });

    it('floats the label on focus and when filled', () => {
        const { fixture, field, input } = setup();
        expect(field().classList.contains('lib-form-field--floating')).toBe(false);

        input().dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        expect(field().classList.contains('lib-form-field--floating')).toBe(true);

        input().dispatchEvent(new Event('blur'));
        fixture.componentInstance.email.setValue('a@b.com');
        fixture.detectChanges();
        expect(field().classList.contains('lib-form-field--floating')).toBe(true);
    });

    it('reflects required from the control validator', () => {
        const { fixture } = setup();
        const required = fixture.nativeElement.querySelector('.lib-form-field__required');
        expect(required).not.toBeNull();
    });

    it('enters the invalid state once the control is touched (blur)', () => {
        const { fixture, field, input } = setup();
        expect(field().classList.contains('lib-form-field--invalid')).toBe(false);
        // A real blur marks the reactive control touched (via the value accessor)
        // and triggers the directive's refresh.
        input().dispatchEvent(new Event('focus'));
        input().dispatchEvent(new Event('blur'));
        fixture.detectChanges();
        expect(field().classList.contains('lib-form-field--invalid')).toBe(true);
    });

    it('points aria-describedby at the hint, then at the error once errored', () => {
        const { fixture, input } = setup();
        const hint = fixture.nativeElement.querySelector('lib-hint') as HTMLElement;
        expect(input().getAttribute('aria-describedby') ?? '').toContain(hint.id);

        // Trigger the error state; the error replaces the hint and is now referenced.
        input().dispatchEvent(new Event('focus'));
        input().dispatchEvent(new Event('blur'));
        fixture.detectChanges();
        const error = fixture.nativeElement.querySelector('lib-error') as HTMLElement;
        expect(error).not.toBeNull();
        expect(input().getAttribute('aria-describedby') ?? '').toContain(error.id);
    });
});

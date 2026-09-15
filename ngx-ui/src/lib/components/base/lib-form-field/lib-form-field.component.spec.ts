import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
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

    /**
     * The gap under a populated subscript is a `:has(> :is(lib-hint,
     * lib-error))` rule, so it depends on the projected part landing as a
     * DIRECT child of the strip — which is a fact about how `@if` + `ng-content`
     * place an embedded view, not something the template states. jsdom can't
     * evaluate the rule, but it can hold the structure it selects on.
     */
    it('projects the hint as a direct child of the subscript strip', () => {
        const { fixture } = setup();
        const subscript = fixture.nativeElement.querySelector('.lib-form-field__subscript');
        expect(subscript.querySelector(':scope > lib-hint')).not.toBeNull();
    });

    it('does not mark a single-line field as multi-line', () => {
        const { field } = setup();
        expect(field().classList.contains('lib-form-field--textarea')).toBe(false);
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

/**
 * The multi-line geometry (top-aligned box, label floating out of the first
 * line rather than 24px up from the box's centre, room under the control for
 * the native resize grip) is all CSS keyed off one host class. jsdom paints
 * nothing, so what is worth asserting here is that the class is derived from
 * the control's type — including for a control that never registered through
 * the token — and that a consumer is never asked to add it by hand.
 */
describe('LibFormFieldComponent — textarea variant', () => {
    @Component({
        standalone: true,
        imports: [LibFormFieldComponent, LibInputDirective, LibLabelComponent, LibHintComponent],
        template: `
            <lib-form-field>
                <lib-label>Task</lib-label>
                <textarea libInput placeholder="Give the whole task up front"></textarea>
                <lib-hint>Handed to the agent verbatim.</lib-hint>
            </lib-form-field>
        `,
    })
    class TextareaHostComponent {}

    it('marks the field multi-line from the control type', () => {
        TestBed.configureTestingModule({ imports: [TextareaHostComponent] });
        const fixture = TestBed.createComponent(TextareaHostComponent);
        fixture.detectChanges();
        const field = fixture.nativeElement.querySelector('lib-form-field') as HTMLElement;
        expect(field.classList.contains('lib-form-field--textarea')).toBe(true);
    });

    @Component({
        standalone: true,
        imports: [LibFormFieldComponent, LibLabelComponent],
        template: `
            <lib-form-field>
                <lib-label>Task</lib-label>
                <textarea placeholder="Give the whole task up front"></textarea>
            </lib-form-field>
        `,
    })
    class AdoptedTextareaHostComponent {}

    it('marks an adopted bare textarea multi-line too', async () => {
        TestBed.configureTestingModule({ imports: [AdoptedTextareaHostComponent] });
        const fixture = TestBed.createComponent(AdoptedTextareaHostComponent);
        fixture.detectChanges();
        // Adoption runs in afterNextRender, so let the render hooks flush.
        await fixture.whenStable();
        fixture.detectChanges();
        const field = fixture.nativeElement.querySelector('lib-form-field') as HTMLElement;
        expect(field.classList.contains('lib-form-field--textarea')).toBe(true);
    });
});

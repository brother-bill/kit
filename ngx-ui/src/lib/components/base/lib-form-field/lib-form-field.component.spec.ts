import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { describe, it, expect, vi } from 'vitest';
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
        <form [formGroup]="form">
            <lib-form-field>
                <lib-label>Email</lib-label>
                <input libInput type="email" formControlName="email" />
                <lib-hint>required</lib-hint>
                <lib-error>Invalid</lib-error>
            </lib-form-field>
        </form>
    `,
})
class FormGroupHostComponent {
    form = new FormGroup({
        email: new FormControl('', { validators: [Validators.required], nonNullable: true }),
    });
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

    it('refreshes validation when a FormControl is marked touched directly', async () => {
        const { fixture, field, input } = setup();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(field().classList.contains('lib-form-field--invalid')).toBe(false);
        expect(input().getAttribute('aria-invalid')).toBeNull();

        fixture.componentInstance.email.markAsTouched();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(field().classList.contains('lib-form-field--invalid')).toBe(true);
        expect(input().getAttribute('aria-invalid')).toBe('true');
    });

    it('shows and clears errors for touched-only changes from a FormGroup', async () => {
        TestBed.configureTestingModule({ imports: [FormGroupHostComponent] });
        const fixture = TestBed.createComponent(FormGroupHostComponent);
        fixture.detectChanges();
        // Finish the initial afterNextRender refresh before changing touch state.
        await fixture.whenStable();
        fixture.detectChanges();
        const { form } = fixture.componentInstance;
        const control = form.controls.email;
        const field = fixture.nativeElement.querySelector('lib-form-field') as HTMLElement;
        const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
        const label = fixture.nativeElement.querySelector('label') as HTMLLabelElement;
        const subscript = field.querySelector('.lib-form-field__subscript') as HTMLElement;
        const valueChanged = vi.fn();
        const statusChanged = vi.fn();
        const valueSubscription = control.valueChanges.subscribe(valueChanged);
        const statusSubscription = control.statusChanges.subscribe(statusChanged);

        expect(control.value).toBe('');
        expect(control.status).toBe('INVALID');
        expect(control.pristine).toBe(true);
        expect(control.untouched).toBe(true);
        expect(field.classList.contains('lib-form-field--invalid')).toBe(false);
        expect(input.getAttribute('aria-invalid')).toBeNull();
        expect(label.getAttribute('for')).toBe(input.id);
        expect(subscript.querySelector('lib-hint')?.textContent).toBe('required');
        expect(subscript.querySelector('lib-error')).toBeNull();

        form.markAllAsTouched();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(control.touched).toBe(true);
        expect(control.pristine).toBe(true);
        expect(control.value).toBe('');
        expect(control.status).toBe('INVALID');
        expect(valueChanged).not.toHaveBeenCalled();
        expect(statusChanged).not.toHaveBeenCalled();
        expect(field.classList.contains('lib-form-field--invalid')).toBe(true);
        expect(input.getAttribute('aria-invalid')).toBe('true');
        const error = subscript.querySelector('lib-error') as HTMLElement;
        expect(error).not.toBeNull();
        expect(error.textContent).toBe('Invalid');
        // One polite live region (audit LIB-29): role="status", not the
        // contradictory role="alert" + aria-live="polite".
        expect(error.getAttribute('role')).toBe('status');
        expect(error.hasAttribute('aria-live')).toBe(false);
        expect(input.getAttribute('aria-describedby')?.split(' ')).toContain(error.id);
        expect(subscript.querySelector('lib-hint')).toBeNull();

        control.markAsUntouched();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(control.untouched).toBe(true);
        expect(control.pristine).toBe(true);
        expect(control.value).toBe('');
        expect(control.status).toBe('INVALID');
        expect(valueChanged).not.toHaveBeenCalled();
        expect(statusChanged).not.toHaveBeenCalled();
        expect(field.classList.contains('lib-form-field--invalid')).toBe(false);
        expect(input.getAttribute('aria-invalid')).toBeNull();
        expect(subscript.querySelector('lib-hint')?.textContent).toBe('required');
        expect(subscript.querySelector('lib-error')).toBeNull();
        expect(label.getAttribute('for')).toBe(input.id);
        valueSubscription.unsubscribe();
        statusSubscription.unsubscribe();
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
 * A control validated by the page, not by an Angular validator (checked on
 * save, or an error the server sent back): `[invalid]` drives the same error
 * state a touched invalid form control does.
 */
describe('LibFormFieldComponent + LibInputDirective — [invalid] without a form control', () => {
    @Component({
        standalone: true,
        imports: [LibFormFieldComponent, LibInputDirective, LibLabelComponent, LibHintComponent, LibErrorComponent],
        template: `
            <lib-form-field>
                <lib-label>Slug</lib-label>
                <input libInput id="slug" [invalid]="message() !== null" />
                <lib-hint id="slug-hint">Lowercase letters and hyphens.</lib-hint>
                @if (message(); as text) {
                    <lib-error id="slug-error">{{ text }}</lib-error>
                }
            </lib-form-field>
        `,
    })
    class PageValidatedHostComponent {
        readonly message = signal<string | null>(null);
    }

    function setup() {
        TestBed.configureTestingModule({ imports: [PageValidatedHostComponent] });
        const fixture = TestBed.createComponent(PageValidatedHostComponent);
        fixture.detectChanges();
        const input = (): HTMLInputElement => fixture.nativeElement.querySelector('input');
        const field = (): HTMLElement => fixture.nativeElement.querySelector('lib-form-field');
        return { fixture, input, field };
    }

    it('is valid, with the hint shown and referenced, until the page says otherwise', () => {
        const { fixture, input, field } = setup();
        expect(input().getAttribute('aria-invalid')).toBeNull();
        expect(field().classList.contains('lib-form-field--invalid')).toBe(false);
        expect(fixture.nativeElement.querySelector('#slug-hint')).not.toBeNull();
        expect(input().getAttribute('aria-describedby')).toBe('slug-hint');
    });

    it('shows the error in place of the hint, sets aria-invalid and references it', () => {
        const { fixture, input, field } = setup();
        fixture.componentInstance.message.set('Use lowercase letters.');
        fixture.detectChanges();
        expect(input().getAttribute('aria-invalid')).toBe('true');
        expect(field().classList.contains('lib-form-field--invalid')).toBe(true);
        expect(fixture.nativeElement.querySelector('#slug-error')?.textContent).toContain('Use lowercase letters.');
        expect(fixture.nativeElement.querySelector('#slug-hint')).toBeNull();
        expect(input().getAttribute('aria-describedby')).toContain('slug-error');

        fixture.componentInstance.message.set(null);
        fixture.detectChanges();
        expect(input().getAttribute('aria-invalid')).toBeNull();
        expect(fixture.nativeElement.querySelector('#slug-error')).toBeNull();
        expect(input().getAttribute('aria-describedby')).toBe('slug-hint');
    });

    it('keeps the id it is given, so the page can link to the field', () => {
        const { input } = setup();
        expect(input().id).toBe('slug');
    });
});

/**
 * The multi-line geometry (top-aligned box, label floating out of the first
 * line rather than 24px up from the box's center, room under the control for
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

/**
 * Date-like inputs are never visually empty: the browser draws `mm/dd/yyyy`
 * (or `--:-- --`, `-------- ----`) in the text box and ignores `placeholder`.
 * A resting label lands on that text, so these float from the start — through
 * libInput and for an adopted bare control alike — while every other type
 * keeps floating on focus/value only.
 */
describe('LibFormFieldComponent — date-like inputs', () => {
    @Component({
        standalone: true,
        imports: [ReactiveFormsModule, LibFormFieldComponent, LibInputDirective, LibLabelComponent],
        template: `
            <lib-form-field>
                <lib-label>Target date</lib-label>
                <input libInput [type]="type" [formControl]="value" />
            </lib-form-field>
        `,
    })
    class DateHostComponent {
        type = 'date';
        value = new FormControl('', { nonNullable: true });
    }

    const setup = async (type: string) => {
        TestBed.configureTestingModule({ imports: [DateHostComponent] });
        const fixture = TestBed.createComponent(DateHostComponent);
        fixture.componentInstance.type = type;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        return {
            field: fixture.nativeElement.querySelector('lib-form-field') as HTMLElement,
            input: fixture.nativeElement.querySelector('input') as HTMLInputElement,
        };
    };

    it.each(['date', 'datetime-local', 'month', 'time', 'week'])(
        'floats the label of an empty, unfocused %s input',
        async type => {
            const { field, input } = await setup(type);
            expect(input.value).toBe('');
            expect(document.activeElement).not.toBe(input);
            expect(field.classList.contains('lib-form-field--floating')).toBe(true);
        },
    );

    it('keeps the label as the date input’s accessible name', async () => {
        const { field, input } = await setup('date');
        const label = field.querySelector('label') as HTMLLabelElement;
        expect(label.getAttribute('for')).toBe(input.id);
        expect(label.textContent.trim()).toBe('Target date');
    });

    it.each(['text', 'email', 'number', 'search'])(
        'leaves an empty %s input resting',
        async type => {
            const { field } = await setup(type);
            expect(field.classList.contains('lib-form-field--floating')).toBe(false);
        },
    );

    @Component({
        standalone: true,
        imports: [LibFormFieldComponent, LibLabelComponent],
        template: `
            <lib-form-field>
                <lib-label>Target date</lib-label>
                <input type="date" />
            </lib-form-field>
        `,
    })
    class AdoptedDateHostComponent {}

    it('floats the label of an adopted bare date input', async () => {
        TestBed.configureTestingModule({ imports: [AdoptedDateHostComponent] });
        const fixture = TestBed.createComponent(AdoptedDateHostComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const field = fixture.nativeElement.querySelector('lib-form-field') as HTMLElement;
        expect(field.classList.contains('lib-form-field--floating')).toBe(true);
    });
});

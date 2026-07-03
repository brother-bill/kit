import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { describe, it, expect } from 'vitest';
import { Subject } from 'rxjs';
import { LibErrorMessagesDirective } from './lib-error-messages.directive';
import { LibValidationErrorDirective } from './lib-validation-error.directive';
import { LibFormFieldComponent } from '../lib-form-field/lib-form-field.component';
import { LibInputDirective } from '../lib-form-field/lib-input.directive';
import { LibErrorComponent } from '../lib-form-field/lib-form-field-parts';

interface FakeTranslateService {
    onLangChange: Subject<unknown>;
    onTranslationChange: Subject<unknown>;
    onDefaultLangChange: Subject<unknown>;
    instant: (key: string, params?: Record<string, unknown>) => string;
}

function fakeTranslate(translations: Record<string, string> = {}): FakeTranslateService {
    return {
        onLangChange: new Subject(),
        onTranslationChange: new Subject(),
        onDefaultLangChange: new Subject(),
        instant: (key: string) => translations[key] ?? key,
    };
}

@Component({
    standalone: true,
    imports: [
        ReactiveFormsModule,
        LibFormFieldComponent,
        LibInputDirective,
        LibErrorComponent,
        LibErrorMessagesDirective,
        LibValidationErrorDirective,
    ],
    template: `
        <form [formGroup]="form">
            <lib-form-field libErrorMessages>
                <input libInput formControlName="email" />
                <lib-error libValidationError></lib-error>
            </lib-form-field>
        </form>
    `,
})
class HostComponent {
    form = new FormGroup({
        email: new FormControl('', [Validators.required, Validators.email]),
    });
}

describe('LibValidationErrorDirective', () => {
    it('falls back to English default when translation key is missing', async () => {
        const fake = fakeTranslate();
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: TranslateService, useValue: fake }],
        });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const ctrl = fixture.componentInstance.form.controls.email;
        ctrl.markAsTouched();
        ctrl.updateValueAndValidity();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const errorEl = fixture.nativeElement.querySelector('lib-error') as HTMLElement;
        expect(errorEl.innerText).toContain('This field is required');
    });

    it('uses translated string when the i18n key resolves', async () => {
        const fake = fakeTranslate({
            'i18n.validation.required': 'Required (translated)',
        });
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: TranslateService, useValue: fake }],
        });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const ctrl = fixture.componentInstance.form.controls.email;
        ctrl.markAsTouched();
        ctrl.updateValueAndValidity();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const errorEl = fixture.nativeElement.querySelector('lib-error') as HTMLElement;
        expect(errorEl.innerText).toContain('Required (translated)');
    });

    it('clears the error text when the control becomes valid', async () => {
        const fake = fakeTranslate();
        TestBed.configureTestingModule({
            imports: [HostComponent],
            providers: [{ provide: TranslateService, useValue: fake }],
        });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const ctrl = fixture.componentInstance.form.controls.email;
        ctrl.markAsTouched();
        ctrl.updateValueAndValidity();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const errorElInitial = fixture.nativeElement.querySelector('lib-error') as HTMLElement;
        expect(errorElInitial.innerText).toContain('This field is required');

        // Now make it valid
        ctrl.setValue('hello@example.com');
        ctrl.updateValueAndValidity();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        // lib-error may be removed from DOM when there are no errors. If still present,
        // its text should be empty.
        const errorEl = fixture.nativeElement.querySelector('lib-error') as HTMLElement | null;
        if (errorEl) {
            expect(errorEl.innerText.trim()).toBe('');
        } else {
            expect(errorEl).toBeNull();
        }
    });
});

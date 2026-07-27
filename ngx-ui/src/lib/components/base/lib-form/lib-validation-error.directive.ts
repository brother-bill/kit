// Validation Error Directive
// Ported from Oblique Design System (github.com/oblique-bit/oblique).
//
// Automatically populates lib-error elements with translated validation
// messages. Translation lookup order:
//   1. `i18n.validation.<errorKey>`
//   2. `<prefix><errorKey>` where prefix is the parent `[libErrorMessages]`'s
//      `prefix` input, else the app-wide `LIB_VALIDATION_ERROR_PREFIX` token.
//   3. Built-in English default message.
//
// Parameters in translations (e.g. `{{requiredLength}}`) are substituted from
// the control's error params.
//
// Usage:
// <lib-form-field libErrorMessages>
//   <lib-label>Email</lib-label>
//   <input libInput [formControl]="emailControl" />
//   <lib-error libValidationError />
// </lib-form-field>

import type { OnInit } from '@angular/core';
import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { ValidationErrors } from '@angular/forms';
import { injectOptionalTranslate } from '../../../providers/optional-translate';
import { LIB_VALIDATION_ERROR_PREFIX } from './lib-error-messages.config';
import { LibErrorMessagesDirective } from './lib-error-messages.directive';

@Directive({
    selector: '[libValidationError]',
    standalone: true,
})
export class LibValidationErrorDirective implements OnInit {
    private readonly parent = inject(LibErrorMessagesDirective, { optional: true });
    private readonly el = inject(ElementRef<HTMLElement>);
    private readonly translate = injectOptionalTranslate();
    private readonly destroyRef = inject(DestroyRef);
    private readonly globalPrefix = inject(LIB_VALIDATION_ERROR_PREFIX, { optional: true });

    private lastErrors: ValidationErrors | null = null;

    constructor() {
        // Without ngx-translate there are no language changes to react to;
        // rendering falls back to the built-in English defaults below.
        this.translate?.onLangChange
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.render(this.lastErrors));
    }

    ngOnInit(): void {
        if (!this.parent) return;
        this.parent.errors$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(errors => {
            this.lastErrors = errors;
            this.render(errors);
        });
    }

    private render(errors: ValidationErrors | null): void {
        if (!errors || Object.keys(errors).length === 0) {
            this.el.nativeElement.innerText = '';
            return;
        }
        this.el.nativeElement.innerText = Object.keys(errors)
            .map(key => this.translateError(key, errors[key]))
            .join('\n');
    }

    private translateError(key: string, params: unknown): string {
        if (this.translate) {
            const interpolation = this.toInterpolationParams(params);
            const defaultKey = `i18n.validation.${key}`;
            const translation = this.translate.instant(defaultKey, interpolation);
            if (translation !== defaultKey) {
                return translation;
            }

            const prefix = this.parent?.prefix() ?? this.globalPrefix ?? null;
            if (prefix) {
                const prefixedKey = `${prefix}${key}`;
                const custom = this.translate.instant(prefixedKey, interpolation);
                if (custom !== prefixedKey) {
                    return custom;
                }
            }
        }

        return this.getDefaultErrorMessage(key, params);
    }

    private toInterpolationParams(params: unknown): Record<string, unknown> {
        return params && typeof params === 'object' ? (params as Record<string, unknown>) : {};
    }

    private getDefaultErrorMessage(key: string, params: unknown): string {
        const paramsObj =
            params && typeof params === 'object' ? (params as Record<string, unknown>) : {};
        const defaults: Record<string, string> = {
            required: 'This field is required',
            email: 'Please enter a valid email address',
            min: `Value must be at least ${paramsObj['min'] ?? ''}`,
            max: `Value must be at most ${paramsObj['max'] ?? ''}`,
            minlength: `Minimum length is ${paramsObj['requiredLength'] ?? ''} characters`,
            maxlength: `Maximum length is ${paramsObj['requiredLength'] ?? ''} characters`,
            pattern: 'Invalid format',
        };
        return defaults[key] ?? `Validation error: ${key}`;
    }
}

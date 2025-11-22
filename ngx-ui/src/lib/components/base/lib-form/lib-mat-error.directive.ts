// Mat Error Directive
// Ported from Oblique Design System
//
// Automatically populates mat-error elements with translated validation messages.
// Assumes translation keys follow the pattern: i18n.validation.{errorKey}
//
// Usage:
// <mat-form-field [libErrorMessages]>
//   <mat-label>Email</mat-label>
//   <input matInput [formControl]="emailControl" />
//   <mat-error />  <!-- Will auto-populate with translated error -->
// </mat-form-field>

import {
    Directive,
    ElementRef,
    OnDestroy,
    OnInit,
    inject,
} from '@angular/core';
import { ValidationErrors } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { filter, takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';
import { LibErrorMessagesDirective } from './lib-error-messages.directive';

@Directive({
    selector: 'mat-error',
})
export class LibMatErrorDirective implements OnInit, OnDestroy {
    private readonly control = inject(LibErrorMessagesDirective, {
        optional: true,
    });
    private readonly el = inject(ElementRef);
    private readonly translate = inject(TranslateService);
    private errors: ValidationErrors | null = {};
    private readonly unsubscribe = new Subject<void>();

    constructor() {
        if (this.control) {
            this.translate.onLangChange
                .pipe(takeUntil(this.unsubscribe))
                .subscribe(() => this.showErrors(this.errors || {}));
        }
    }

    ngOnInit(): void {
        if (this.control) {
            this.control.errors$
                .pipe(
                    filter(errors => !!errors),
                    takeUntil(this.unsubscribe),
                )
                .subscribe(errors => {
                    this.errors = errors;
                    this.showErrors(errors!);
                });
        }
    }

    ngOnDestroy(): void {
        this.unsubscribe.next();
        this.unsubscribe.complete();
    }

    private showErrors(errors: ValidationErrors): void {
        this.el.nativeElement.innerText = Object.keys(errors)
            .map(key => this.translateError(key, errors[key]))
            .join('\n');
    }

    private translateError(key: string, params: any): string {
        const translationKey = `i18n.validation.${key}`;

        // Get the translation
        const translation = this.translate.instant(translationKey);

        // If translation is missing, return a default message
        if (translation === translationKey) {
            return this.getDefaultErrorMessage(key, params);
        }

        // Replace parameters in the translation
        return this.replaceParams(translation, params);
    }

    private replaceParams(text: string, params: any): string {
        if (typeof params !== 'object' || params === null) {
            return text;
        }

        let result = text;
        Object.keys(params).forEach(key => {
            const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
            result = result.replace(regex, params[key]);
        });

        return result;
    }

    private getDefaultErrorMessage(key: string, params: any): string {
        // Default error messages for common validation errors
        const defaults: Record<string, string> = {
            required: 'This field is required',
            email: 'Please enter a valid email address',
            min: `Value must be at least ${params?.min ?? ''}`,
            max: `Value must be at most ${params?.max ?? ''}`,
            minlength: `Minimum length is ${
                params?.requiredLength ?? ''
            } characters`,
            maxlength: `Maximum length is ${
                params?.requiredLength ?? ''
            } characters`,
            pattern: 'Invalid format',
        };

        return defaults[key] || `Validation error: ${key}`;
    }
}

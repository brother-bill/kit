import { InjectionToken } from '@angular/core';

/**
 * App-wide default translation-key prefix used by `LibValidationErrorDirective`
 * when the built-in `i18n.validation.<key>` translation is missing.
 *
 * Example: set to `'my_app.errors.'` and errors not found under
 * `i18n.validation.required` will be looked up under `my_app.errors.required`.
 *
 * Provide once in your `ApplicationConfig`:
 * ```ts
 * { provide: LIB_VALIDATION_ERROR_PREFIX, useValue: 'my_app.errors.' }
 * ```
 */
export const LIB_VALIDATION_ERROR_PREFIX = new InjectionToken<string>('LIB_VALIDATION_ERROR_PREFIX');

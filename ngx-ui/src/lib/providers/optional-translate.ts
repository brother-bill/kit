import { inject } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';

/**
 * Safely inject `TranslateService` in a component that must also work in apps
 * that do not configure ngx-translate.
 *
 * `inject(TranslateService, { optional: true })` is NOT enough: the service is
 * `providedIn: 'root'`, so DI always finds the token and then throws NG0201
 * while constructing it, because its `TranslateStore` dependency is only
 * provided by `TranslateModule.forRoot()`. Optional injection guards a missing
 * token, not a failing construction — so the throw must be caught.
 *
 * Returns the service when the host app configured ngx-translate, or `null`
 * otherwise; callers fall back to their built-in English strings.
 */
export function injectOptionalTranslate(): TranslateService | null {
    try {
        return inject(TranslateService, { optional: true });
    } catch {
        return null;
    }
}

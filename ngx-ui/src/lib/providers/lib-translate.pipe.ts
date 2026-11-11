import { ChangeDetectorRef, DestroyRef, inject, Pipe, type PipeTransform } from '@angular/core';
import type { Subscription } from 'rxjs';
import { injectOptionalTranslate } from './optional-translate';
import { resolveLibText } from './lib-default-strings';

/**
 * Drop-in `translate` pipe for ngx-ui templates.
 *
 * ngx-translate's own `TranslatePipe` crashes at instantiation (NG0201) in
 * apps that never call `TranslateModule.forRoot()` — see
 * injectOptionalTranslate. Library components must not force every consumer
 * app to configure i18n, so their templates use this pipe instead:
 *
 * - With ngx-translate configured: resolves via `instant()` and re-renders
 *   when translations load or the (default) language changes, matching the
 *   real pipe's behavior.
 * - Without it: passes the key through unchanged, so consumer-provided plain
 *   labels render as-is.
 * - Either way, a lib-owned `a11y.*` key the app does not translate falls
 *   back to its English text in `LIB_DEFAULT_STRINGS`, never the raw key.
 */
@Pipe({ name: 'translate', pure: false, standalone: true })
export class LibTranslatePipe implements PipeTransform {
    private readonly translate = injectOptionalTranslate();
    private readonly cdr = inject(ChangeDetectorRef);

    constructor() {
        if (this.translate) {
            const subs: Subscription[] = [
                this.translate.onTranslationChange.subscribe(() => this.cdr.markForCheck()),
                this.translate.onLangChange.subscribe(() => this.cdr.markForCheck()),
                this.translate.onDefaultLangChange.subscribe(() => this.cdr.markForCheck()),
            ];
            inject(DestroyRef).onDestroy(() => subs.forEach(s => s.unsubscribe()));
        }
    }

    transform(key: string | undefined | null, params?: Record<string, unknown>): string {
        if (!key) return '';
        return resolveLibText(this.translate, key, params);
    }
}

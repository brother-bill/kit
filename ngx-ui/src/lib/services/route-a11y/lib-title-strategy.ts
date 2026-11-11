import type { EnvironmentProviders, Signal } from '@angular/core';
import {
    DestroyRef,
    Injectable,
    InjectionToken,
    inject,
    makeEnvironmentProviders,
    signal,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import type { RouterStateSnapshot } from '@angular/router';
import { TitleStrategy } from '@angular/router';
import type { Subscription } from 'rxjs';
import { injectOptionalTranslate } from '../../providers/optional-translate';

/** How {@link LibTitleStrategy} names a page. */
export interface LibRouteTitleOptions {
    /**
     * The app's name, a translation key (`'app.name'`) or a literal. Every
     * title ends with it, and a route without a `title` gets it alone.
     */
    appName?: string;
    /**
     * Joins the page and the app name into `document.title`. The default is
     * `Page — App`: the part that differs from page to page first, because a
     * tab strip and the history list cut from the right, and a screen reader
     * reads the title from the left.
     */
    format?: (page: string, appName: string) => string;
}

export const LIB_ROUTE_TITLE_OPTIONS = new InjectionToken<LibRouteTitleOptions>(
    'LIB_ROUTE_TITLE_OPTIONS',
    { providedIn: 'root', factory: () => ({}) },
);

/** `Transactions — TT Budget`; the app name alone when there is no page. */
export const defaultRouteTitleFormat = (page: string, appName: string): string =>
    page && appName ? `${page} — ${appName}` : page || appName;

/**
 * Names every page (WCAG 2.4.2) from the route table: each route's `title` is
 * a translation key (or a literal, in an app without ngx-translate), and the
 * deepest activated route's wins, as with Angular's default strategy.
 *
 * ```ts
 * { path: 'transactions', title: 'page_titles.transactions', loadComponent: … }
 * ```
 *
 * The title follows the language: it is re-set when the user switches it, and
 * waits for a translation file that is still loading rather than flashing the
 * key. {@link pageTitleKey} exposes the key itself, so a shell that shows the
 * page's name (a mobile toolbar) reads the same table instead of keeping a
 * second URL-to-name map. Install with {@link provideLibRouteTitles}.
 */
@Injectable({ providedIn: 'root' })
export class LibTitleStrategy extends TitleStrategy {
    private readonly document = inject(DOCUMENT);
    private readonly translate = injectOptionalTranslate();
    private readonly options = inject(LIB_ROUTE_TITLE_OPTIONS);
    private readonly key = signal<string | null>(null);
    private subscription: Subscription | null = null;

    /** The current page's `title` (a translation key), or null when the route has none. */
    readonly pageTitleKey: Signal<string | null> = this.key.asReadonly();

    constructor() {
        super();
        inject(DestroyRef).onDestroy(() => this.subscription?.unsubscribe());
    }

    override updateTitle(snapshot: RouterStateSnapshot): void {
        const page = this.buildTitle(snapshot) ?? null;
        this.key.set(page);
        this.subscription?.unsubscribe();
        this.subscription = null;

        const appName = this.options.appName ?? '';
        const format = this.options.format ?? defaultRouteTitleFormat;
        const keys = [page, appName].filter((key): key is string => !!key);
        if (!this.translate || keys.length === 0) {
            this.document.title = format(page ?? '', appName);
            return;
        }
        // A key with no translation comes back as itself, so a literal title
        // in a translated app still reads correctly.
        this.subscription = this.translate.stream(keys).subscribe((t: Record<string, string>) => {
            this.document.title = format(page ? t[page] : '', appName ? t[appName] : '');
        });
    }
}

/**
 * Installs {@link LibTitleStrategy} as the router's `TitleStrategy`. Add it
 * to the app's providers next to `provideRouter`.
 */
export function provideLibRouteTitles(options: LibRouteTitleOptions = {}): EnvironmentProviders {
    return makeEnvironmentProviders([
        { provide: LIB_ROUTE_TITLE_OPTIONS, useValue: options },
        { provide: TitleStrategy, useExisting: LibTitleStrategy },
    ]);
}

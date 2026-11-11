import type { EnvironmentProviders } from '@angular/core';
import {
    DestroyRef,
    EnvironmentInjector,
    Injectable,
    PLATFORM_ID,
    afterNextRender,
    inject,
    makeEnvironmentProviders,
    provideEnvironmentInitializer,
} from '@angular/core';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';

/** Where {@link LibFocusOnNavigateService} puts focus. */
export interface LibFocusOnNavigateOptions {
    /**
     * The page's content region, a selector. Focus goes to its first visible
     * `<h1>` (one the shell hides with `aria-hidden` does not count), else to
     * the region itself. Default `#main-content`, the skip link's target.
     */
    target?: string;
}

const DEFAULT_TARGET = '#main-content';

/** `/transactions?x=1#top` → `/transactions`. */
function urlPath(url: string): string {
    return url.split(/[?#]/, 1)[0];
}

/**
 * Says "the page changed" in a single-page app (WCAG 2.4.3, 4.1.3).
 *
 * A full page load starts a screen reader at the new document. A router
 * navigation does not: without this, focus stays on the nav link that was
 * pressed (or falls to `<body>` when the link was on the old page) and
 * nothing is announced. On each `NavigationEnd` that changes the PATH, after
 * the new page has rendered, focus moves to the page's `<h1>`, which a screen
 * reader reads out, or to the content region when the page has no heading.
 *
 * Left alone:
 * - the first navigation: the document just loaded, and the reader is at its
 *   start, where the skip link is;
 * - query- and fragment-only changes (a filter in the URL, an in-page anchor),
 *   which are the same page;
 * - focus that is already inside the content region, or in an open modal:
 *   the page (an autofocused search box) or a dialog put it there on purpose.
 *
 * Focus on the shell (the nav link, a toolbar button) is moved: the shell is
 * not the page that changed. A `tabindex="-1"` added to make the heading or
 * region focusable is removed again on blur, so a click inside it later does
 * not focus the whole region. Install with {@link provideFocusOnNavigate}.
 */
@Injectable({ providedIn: 'root' })
export class LibFocusOnNavigateService {
    private readonly router = inject(Router);
    private readonly document = inject(DOCUMENT);
    private readonly injector = inject(EnvironmentInjector);
    private readonly destroyRef = inject(DestroyRef);
    private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
    private started = false;
    private target = DEFAULT_TARGET;

    start(options: LibFocusOnNavigateOptions = {}): void {
        if (this.started || !this.browser) return;
        this.started = true;
        this.target = options.target ?? DEFAULT_TARGET;

        let lastPath: string | null = null;
        const subscription = this.router.events.subscribe(event => {
            if (!(event instanceof NavigationEnd)) return;
            const path = urlPath(event.urlAfterRedirects);
            const first = lastPath === null;
            const samePage = path === lastPath;
            lastPath = path;
            if (first || samePage) return;
            afterNextRender({ read: () => this.focusPage() }, { injector: this.injector });
        });
        this.destroyRef.onDestroy(() => subscription.unsubscribe());
    }

    private focusPage(): void {
        const region = this.document.querySelector<HTMLElement>(this.target);
        if (!region || this.focusIsDeliberate(region)) return;
        const heading = Array.from(
            region.querySelectorAll<HTMLElement>('h1:not([aria-hidden="true"])'),
        ).find(isRendered);
        focusElement(heading ?? region);
    }

    private focusIsDeliberate(region: HTMLElement): boolean {
        const active = this.document.activeElement;
        if (!active || active === this.document.body || !active.isConnected) return false;
        if (active !== region && region.contains(active)) return true;
        return active.closest('[aria-modal="true"], dialog[open]') !== null;
    }
}

function isRendered(element: Element): boolean {
    if (element.closest('[hidden]')) return false;
    return typeof element.checkVisibility === 'function' ? element.checkVisibility() : true;
}

/** Focus an element, making it programmatically focusable for as long as it holds focus. */
function focusElement(element: HTMLElement): void {
    if (!element.hasAttribute('tabindex') && element.tabIndex < 0) {
        element.setAttribute('tabindex', '-1');
        element.addEventListener('blur', () => element.removeAttribute('tabindex'), { once: true });
    }
    element.focus({ preventScroll: true });
}

/**
 * Starts {@link LibFocusOnNavigateService} with the app. Pair it with a
 * `<main id="main-content">` (or pass `target`) and per-route titles
 * ({@link provideLibRouteTitles}), so the tab and the heading agree.
 */
export function provideFocusOnNavigate(options: LibFocusOnNavigateOptions = {}): EnvironmentProviders {
    return makeEnvironmentProviders([
        provideEnvironmentInitializer(() => inject(LibFocusOnNavigateService).start(options)),
    ]);
}

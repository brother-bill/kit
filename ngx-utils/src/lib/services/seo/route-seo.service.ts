import type { EnvironmentProviders } from '@angular/core';
import { DestroyRef, Injectable, inject, makeEnvironmentProviders, provideAppInitializer, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { ActivatedRouteSnapshot } from '@angular/router';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, Router } from '@angular/router';
import { filter } from 'rxjs';
import type { RouteSeo } from './route-seo';
import { SeoService } from './seo.service';

/**
 * Router-driven head management, for a client-rendered site (client-time).
 *
 * On every `NavigationEnd` it resolves the activated chain's `data.seo`,
 * merging parent onto child (`resolveRouteSeo`), and hands it to
 * `SeoService.apply()`. Start it with `provideRouteSeo()`, never by hand: it
 * has to be subscribed before the FIRST `NavigationEnd`, or a cold load onto
 * a page other than the landing keeps `index.html`'s landing head.
 *
 * ## A head that only a response can supply
 *
 * A page whose title, description and canonical come from an API response
 * (client-time's wiki article) calls {@link resolvedFor} with the URL path the
 * request was made FOR, and the head is applied only while that path is the
 * current one: a response landing after the visitor moved on is dropped
 * rather than stamped onto the next page's head, and one landing mid-
 * navigation waits for the navigation to end and is checked again then. The
 * claim survives later navigations within the same path (a `#fragment` click
 * re-runs `NavigationEnd`) and is forgotten the moment the path changes, so
 * the route data takes over again on its own.
 */
@Injectable({ providedIn: 'root' })
export class RouteSeoService {
    private readonly head = inject(SeoService);
    private readonly router = inject(Router);
    private readonly destroyRef = inject(DestroyRef);

    /** A page's response-derived head, and the path it belongs to. */
    private resolved: { path: string; seo: RouteSeo } | null = null;
    private started = false;

    /** Subscribe to the router. Idempotent; `provideRouteSeo()` calls it. */
    start(): void {
        if (this.started) return;
        this.started = true;
        this.router.events
            .pipe(
                filter((event): event is NavigationEnd => event instanceof NavigationEnd),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => this.applyCurrent());
        // A navigation that never ended leaves the page where it was, so a
        // claim held back while it ran is checked against that page now.
        this.router.events
            .pipe(
                filter(
                    event =>
                        event instanceof NavigationCancel ||
                        event instanceof NavigationError ||
                        event instanceof NavigationSkipped,
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                const held = this.resolved;
                if (held && held.path === urlPath(this.router.url)) this.head.apply(held.seo);
            });
    }

    /**
     * Claim the head for `path` (a URL path, no query or fragment) with what a
     * response said about it. It REPLACES the route's own `data.seo` whole,
     * by the same rule: anything it does not declare is removed.
     *
     * Applied at once only when `path` is the current URL's and no navigation
     * is running; otherwise held, and applied at the next `NavigationEnd`
     * only if that lands on `path`. Calling it for a path the visitor has
     * already left does nothing at all.
     */
    resolvedFor(path: string, seo: RouteSeo): void {
        // A signal read inside whatever called this (an effect, a store) must
        // not become a dependency of it. Ignore unrelated responses BEFORE
        // replacing a valid claim, including while another navigation runs.
        const navigation = untracked(() => this.router.currentNavigation());
        const currentPath = urlPath(this.router.url);
        const targetPath = navigation ? urlPath((navigation.finalUrl ?? navigation.extractedUrl).toString()) : null;
        if (path !== currentPath && path !== targetPath) return;
        this.resolved = { path, seo };
        if (navigation) return;
        this.applyCurrent();
    }

    /** Drop the claim for `path`, if it is still the one held. */
    releaseResolved(path: string): void {
        if (this.resolved?.path === path) this.resolved = null;
    }

    private applyCurrent(): void {
        const held = this.resolved;
        if (held && held.path === urlPath(this.router.url)) {
            this.head.apply(held.seo);
            return;
        }
        this.resolved = null;
        this.head.apply(resolveRouteSeo(this.router.routerState.snapshot.root));
    }
}

/**
 * Drive the head from each route's `data.seo` (a `RouteSeo`). An app
 * initializer, so the first navigation is already covered.
 */
export function provideRouteSeo(): EnvironmentProviders {
    return makeEnvironmentProviders([provideAppInitializer(() => inject(RouteSeoService).start())]);
}

/** `/minecraft/wiki/a?x=1#h` → `/minecraft/wiki/a`. */
export function urlPath(url: string): string {
    return url.split(/[?#]/, 1)[0];
}

/**
 * Walk root → deepest activated route, merging each `data.seo` over the last.
 *
 * `routeConfig.data` rather than `snapshot.data` on purpose. Angular's default
 * `paramsInheritanceStrategy: 'emptyOnly'` only hands a parent's `data` to a
 * child whose path is empty, so a `noindex` set on `admin` would be dropped by
 * its `board` child, the one thing a head must never drop. Merging by hand
 * makes the inheritance explicit and independent of that setting.
 *
 * Seeded EMPTY, not with a default title: a merged result with no title is how
 * a route says "a component owns this one".
 */
export function resolveRouteSeo(root: ActivatedRouteSnapshot): RouteSeo {
    let seo: RouteSeo = {};
    for (let route: ActivatedRouteSnapshot | null = root; route; route = route.firstChild) {
        const own = route.routeConfig?.data?.['seo'] as RouteSeo | undefined;
        if (own) seo = { ...seo, ...own };
    }
    return seo;
}

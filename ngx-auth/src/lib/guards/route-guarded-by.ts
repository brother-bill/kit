import { inject } from '@angular/core';
import { Router } from '@angular/router';
import type { ActivatedRouteSnapshot, CanActivateFn } from '@angular/router';

/**
 * Whether the route `router` is showing sits behind `guard`, on its own
 * `canActivate` or on an ancestor's `canActivate`/`canActivateChild`.
 *
 * For an {@link AuthConfig.onSessionExpired} that should leave guarded pages
 * only: guards do not run again for the page already on screen. Most apps
 * want {@link leaveGuardedRoutesOnExpiry}, which is built on it.
 */
export function isRouteGuardedBy(router: Router, guard: CanActivateFn): boolean {
    let route: ActivatedRouteSnapshot | null = router.routerState.snapshot.root;
    for (; route; route = route.firstChild) {
        const canActivate: readonly unknown[] = route.routeConfig?.canActivate ?? [];
        const canActivateChild: readonly unknown[] = route.routeConfig?.canActivateChild ?? [];
        if (canActivate.includes(guard)) return true;
        if (route.firstChild && canActivateChild.includes(guard)) return true;
    }
    return false;
}

/** A guarded area and where a user whose session expired there goes. */
export interface GuardedRouteExit {
    guard: CanActivateFn;
    /** Where to navigate, typically where `guard` sends a signed-out user. */
    redirectTo: string;
}

/**
 * An {@link AuthConfig.onSessionExpired} that moves a user off a page that
 * just closed to them, and leaves everyone else where they are.
 *
 * Guards do not run again for the page on screen, and ngx-auth itself never
 * navigates on an auth failure, so without this a user whose session the API
 * refused to refresh sits on a page whose every request now fails. A bare
 * guard leaves for `/`; a {@link GuardedRouteExit} names its own destination.
 * The first exit whose guard covers the current route wins, so list the
 * stricter area first when a route carries two guards:
 *
 * ```ts
 * onSessionExpired: leaveGuardedRoutesOnExpiry(
 *     AdminGuard, // an admin page leaves for "/"
 *     { guard: supportGuard, redirectTo: '/report' },
 * ),
 * ```
 *
 * A public page (no listed guard) keeps the visitor.
 */
export function leaveGuardedRoutesOnExpiry(
    ...exits: readonly (CanActivateFn | GuardedRouteExit)[]
): () => void {
    const rules: readonly GuardedRouteExit[] = exits.map(exit =>
        typeof exit === 'function' ? { guard: exit, redirectTo: '/' } : exit,
    );
    return () => {
        const router = inject(Router);
        const exit = rules.find(rule => isRouteGuardedBy(router, rule.guard));
        if (exit) void router.navigateByUrl(exit.redirectTo);
    };
}

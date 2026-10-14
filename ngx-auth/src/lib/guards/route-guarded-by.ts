import type { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';

/**
 * Whether the route `router` is showing sits behind `guard`, on its own
 * `canActivate` or on an ancestor's `canActivate`/`canActivateChild`.
 *
 * For an {@link AuthConfig.onSessionExpired} that should leave guarded pages
 * only: guards do not run again for the page already on screen.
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

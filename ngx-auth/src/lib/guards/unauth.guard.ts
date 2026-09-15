import { inject } from '@angular/core';
import type { UrlTree } from '@angular/router';
import { Router } from '@angular/router';
import type { Observable } from 'rxjs';
import { map, take } from 'rxjs';
import { AuthService } from '../auth.service';
import { AUTH_CONFIG } from '../auth-config.token';

/**
 * Guard that only allows access to unauthenticated users.
 * Redirects authenticated users to the app's signed-in landing page
 * (`AuthConfig.signedInRedirectUrl`, `/transactions` when unset).
 *
 * Reads `authResolved$` for the same reason AuthGuard does — the seeded
 * "signed out" value would let an already-signed-in user straight onto a
 * sign-in page on a cold load.
 */
export const UnauthGuard = (): Observable<boolean | UrlTree> => {
    const authService = inject(AuthService);
    const router = inject(Router);
    const config = inject(AUTH_CONFIG, { optional: true });

    return authService.authResolved$.pipe(
        take(1),
        map(({ isSignedIn }) => {
            if (!isSignedIn) {
                return true;
            }
            return router.parseUrl(config?.signedInRedirectUrl ?? '/transactions');
        }),
    );
};

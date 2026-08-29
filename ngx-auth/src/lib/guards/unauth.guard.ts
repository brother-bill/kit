import { inject } from '@angular/core';
import type { UrlTree } from '@angular/router';
import { Router } from '@angular/router';
import type { Observable } from 'rxjs';
import { map, take } from 'rxjs';
import { AuthService } from '../auth.service';

/**
 * Guard that only allows access to unauthenticated users.
 * Redirects authenticated users to "/transactions".
 *
 * Reads `authResolved$` for the same reason AuthGuard does — the seeded
 * "signed out" value would let an already-signed-in user straight onto a
 * sign-in page on a cold load.
 */
export const UnauthGuard = (): Observable<boolean | UrlTree> => {
    const authService = inject(AuthService);
    const router = inject(Router);

    return authService.authResolved$.pipe(
        take(1),
        map(({ isSignedIn }) => {
            if (!isSignedIn) {
                return true;
            }
            return router.createUrlTree(['/transactions']);
        }),
    );
};

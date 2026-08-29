import { inject } from '@angular/core';
import type { UrlTree } from '@angular/router';
import { Router } from '@angular/router';
import type { Observable } from 'rxjs';
import { map, take } from 'rxjs';
import { AuthService } from '../auth.service';

/**
 * Guard that only allows access to authenticated users.
 * Redirects unauthenticated users to "/" (landing/login page).
 *
 * Reads `authResolved$`, so on a cold navigation (deep link, F5) it waits for
 * the session restore to finish and only then answers. Redirecting on the
 * pre-restore default would throw a signed-in user off the URL they reloaded.
 */
export const AuthGuard = (): Observable<boolean | UrlTree> => {
    const authService = inject(AuthService);
    const router = inject(Router);

    return authService.authResolved$.pipe(
        take(1),
        map(({ isSignedIn }) => {
            if (isSignedIn) {
                return true;
            }
            return router.createUrlTree(['/']);
        }),
    );
};

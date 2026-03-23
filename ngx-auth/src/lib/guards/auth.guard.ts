import { inject } from '@angular/core';
import { Router, UrlTree } from '@angular/router';
import { Observable, filter, map, switchMap, take } from 'rxjs';
import { AuthService } from '../auth.service';

/**
 * Guard that only allows access to authenticated users.
 * Redirects unauthenticated users to "/" (landing/login page).
 */
export const AuthGuard = (): Observable<boolean | UrlTree> => {
    const authService = inject(AuthService);
    const router = inject(Router);

    return authService.isInitialized$.pipe(
        filter(initialized => initialized),
        switchMap(() => authService.isSignedIn$),
        take(1),
        map(isSignedIn => {
            if (isSignedIn) {
                return true;
            }
            return router.createUrlTree(['/']);
        }),
    );
};

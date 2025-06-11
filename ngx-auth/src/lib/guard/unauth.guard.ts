import { inject } from '@angular/core';
import { Router, UrlTree } from '@angular/router';
import { Observable, map, switchMap, filter } from 'rxjs';
import { AuthService } from '../service/auth/auth.service';

export const UnauthGuard = (): Observable<boolean | UrlTree> => {
    const authService = inject(AuthService);
    const router = inject(Router);

    return authService.isInitialized$.pipe(
        filter(isInitialized => isInitialized),
        switchMap(() => authService.isSignedIn$),
        map(isSignedIn => {
            if (!isSignedIn) {
                return true;
            }
            // Redirect to home if already logged in
            return router.createUrlTree(['/budget']);
        }),
    );
};

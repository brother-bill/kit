// import { inject } from '@angular/core';
// import { Router, UrlTree } from '@angular/router';
// import { Observable, map, switchMap } from 'rxjs';
// import { AuthService } from '../service/auth/auth.service';
//
// export const AuthGuard = (): Observable<boolean | UrlTree> => {
//     const authService = inject(AuthService);
//     const router = inject(Router);
//
//     // Wait for auth to be initialized first
//     return authService.authReady$.pipe(
//         switchMap(() => authService.isSignedIn$),
//         map(isSignedIn => {
//             if (isSignedIn) {
//                 return true;
//             }
//
//             // Store current URL for redirect after login
//             const currentUrl =
//                 window.location.pathname + window.location.search;
//             return router.createUrlTree(['/'], {
//                 queryParams: { returnUrl: currentUrl },
//             });
//         }),
//     );
// };

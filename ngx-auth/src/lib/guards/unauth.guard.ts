// // apps/client-time/src/app/core/guards/unauth.guard.ts
// import { inject } from '@angular/core';
// import { Router, UrlTree } from '@angular/router';
// import { Observable, map, take, filter, switchMap } from 'rxjs';
// import { AuthService } from '../auth.service';
//
// /**
//  * Guard that only allows access to unauthenticated users
//  * Redirects authenticated users to the budget page
//  */
// export const UnauthGuard = (): Observable<boolean | UrlTree> => {
//     const authService = inject(AuthService);
//     const router = inject(Router);
//
//     return authService.isInitialized$.pipe(
//         filter(isInitialized => isInitialized),
//         switchMap(() => authService.isSignedIn$),
//         map(isSignedIn => {
//             if (!isSignedIn) {
//                 return true;
//             }
//             // Redirect to home if already logged in todo-bt link must be custom
//             // todo-bt wait what is this?
//             console.log('UNAUTH GUARD');
//             return router.createUrlTree(['/budget']);
//         }),
//     );
// };

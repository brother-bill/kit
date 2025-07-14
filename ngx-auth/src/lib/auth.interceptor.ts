// // libs/ngx-auth/src/lib/interceptors/auth.interceptor.ts
// import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
// import { inject } from '@angular/core';
// import { Router } from '@angular/router';
// import { AuthService } from './auth.service';
// import { catchError, switchMap, throwError } from 'rxjs';
//
// // todo-bt important
// export const authInterceptor: HttpInterceptorFn = (req, next) => {
//     const router = inject(Router);
//     const authService = inject(AuthService);
//
//     // Add credentials to all requests
//     const authReq = req.clone({
//         withCredentials: true,
//     });
//
//     return next(authReq).pipe(
//         catchError((error: HttpErrorResponse) => {
//             // If 401 and not a refresh request, try to refresh token
//             if (error.status === 401 && !req.url.includes('/auth/refresh')) {
//                 return authService.refreshToken().pipe(
//                     switchMap(() => {
//                         // Retry the original request
//                         return next(authReq);
//                     }),
//                     catchError(() => {
//                         // Refresh failed, redirect to login
//                         const currentUrl = router.url;
//                         router.navigate(['/'], {
//                             queryParams: { returnUrl: currentUrl },
//                         });
//                         return throwError(() => error);
//                     }),
//                 );
//             }
//             return throwError(() => error);
//         }),
//     );
// };

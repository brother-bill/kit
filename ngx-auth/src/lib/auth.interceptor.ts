// libs/ngx-auth/src/lib/interceptors/auth.interceptor.ts
import type { HttpInterceptorFn } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { AUTH_CONFIG } from './auth-config.token';
import { catchError, switchMap, throwError } from 'rxjs';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
    const router = inject(Router);
    const authService = inject(AuthService);
    const authConfig = inject(AUTH_CONFIG);

    let authReq = req.clone({ withCredentials: true });

    // In bearer mode, attach stored access token as Authorization header
    if (authConfig.tokenMode === 'bearer') {
        const token = localStorage.getItem('accessToken');
        if (token) {
            authReq = req.clone({
                setHeaders: { Authorization: `Bearer ${token}` },
            });
        }
    }

    return next(authReq).pipe(
        catchError((error: HttpErrorResponse) => {
            // If 401 and not a refresh request, try to refresh token
            if (
                error instanceof HttpErrorResponse &&
                error.status === 401 &&
                !req.url.includes('/auth/refresh')
            ) {
                return authService.refreshToken().pipe(
                    switchMap(() => {
                        // Retry the original request with new token
                        let retryReq = authReq;
                        if (authConfig.tokenMode === 'bearer') {
                            const newToken = localStorage.getItem('accessToken');
                            if (newToken) {
                                retryReq = req.clone({
                                    setHeaders: { Authorization: `Bearer ${newToken}` },
                                });
                            }
                        }
                        return next(retryReq);
                    }),
                    catchError((retryError: unknown) => {
                        if (retryError instanceof HttpErrorResponse && retryError.status === 401) {
                            void router.navigate(['/']);
                        }
                        return throwError(() => retryError);
                    }),
                );
            }
            return throwError(() => error);
        }),
    );
};

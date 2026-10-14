// libs/ngx-auth/src/lib/interceptors/auth.interceptor.ts
import type { HttpInterceptorFn } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from './auth.service';
import { AUTH_CONFIG } from './auth-config.token';
import { catchError, switchMap, throwError } from 'rxjs';

/**
 * Sends credentials, and answers a 401 by refreshing the session once and
 * retrying the request.
 *
 * It never navigates. When the refresh itself is refused, the session is
 * over: {@link AuthService.expireSession} clears it and the refusal goes
 * back to the caller. Routing stays with the route guards, so a visitor
 * reading a public page, whose session check is refused on every load, keeps
 * the page. An app that moves users off guarded pages when their session
 * expires says so through `AuthConfig.onSessionExpired`.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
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
                    catchError((refreshError: unknown) => {
                        if (
                            refreshError instanceof HttpErrorResponse &&
                            refreshError.status === 401
                        ) {
                            authService.expireSession();
                        }
                        return throwError(() => refreshError);
                    }),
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
                );
            }
            return throwError(() => error);
        }),
    );
};

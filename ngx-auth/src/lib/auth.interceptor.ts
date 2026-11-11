import type { HttpInterceptorFn } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { DOCUMENT, inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { isApiRequest } from './api-request';
import { SessionStore, SKIP_SESSION_REFRESH } from './session-store';
import { AUTH_CONFIG } from './auth-config.token';

/**
 * For requests to the API at `AuthConfig.apiBaseUrl`: sends credentials, and
 * answers a 401 by refreshing the session once and retrying the request.
 * Every other request (a third-party service, a CDN, a static asset on
 * another origin) passes through untouched: no credentials, no refresh.
 *
 * The refresh goes through {@link SessionStore.refresh}, so it uses the
 * app's {@link SESSION_ENDPOINTS}. A 401 from the refresh itself (its URL
 * contains `/auth/refresh`, or it carries {@link SKIP_SESSION_REFRESH}) is
 * passed back rather than answered with another refresh.
 *
 * It never navigates. When the refresh itself is refused, the session is
 * over: {@link SessionStore.expireSession} clears it and the refusal goes
 * back to the caller. Routing stays with the route guards, so a visitor
 * reading a public page, whose session check is refused on every load, keeps
 * the page. An app that moves users off guarded pages when their session
 * expires says so through `AuthConfig.onSessionExpired`.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
    const authConfig = inject(AUTH_CONFIG);
    const documentBase = inject(DOCUMENT, { optional: true })?.baseURI;
    if (!isApiRequest(req.url, authConfig.apiBaseUrl, documentBase)) return next(req);

    const session = inject(SessionStore);
    const authReq = req.clone({ withCredentials: true });

    return next(authReq).pipe(
        catchError((error: unknown) => {
            // A 401 outside the refresh endpoint: refresh once, then retry.
            if (
                error instanceof HttpErrorResponse &&
                error.status === 401 &&
                !req.url.includes('/auth/refresh') &&
                !req.context.get(SKIP_SESSION_REFRESH)
            ) {
                return session.refresh().pipe(
                    catchError((refreshError: unknown) => {
                        if (
                            refreshError instanceof HttpErrorResponse &&
                            refreshError.status === 401
                        ) {
                            session.expireSession();
                        }
                        return throwError(() => refreshError);
                    }),
                    switchMap(() => next(authReq)),
                );
            }
            return throwError(() => error);
        }),
    );
};

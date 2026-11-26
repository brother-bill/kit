import { HttpClient } from '@angular/common/http';
import type { HttpContext, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
    AuthProviderName,
    AuthProvidersResponse,
    GoogleIdTokenRequest,
    GoogleSignInResponse,
    PendingLink,
    TokenPair,
    UserPublic,
} from '@singularity/auth-contract';
import { callRoute } from '@singularity/ngx-utils';
import type { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { AUTH_CONFIG } from './auth-config.token';
import {
    authenticateWithGoogleIdToken,
    cancelPendingLink,
    getAuthProviders,
    getCurrentUser,
    getPendingLink,
    logout,
    refreshToken,
    unlinkIdentity,
} from './auth-routes';

/**
 * api-time's auth routes as ngx-auth calls them: the zod-free copies in
 * `./auth-routes` of `@singularity/auth-contract`'s definitions (only types
 * come from the contract, to keep zod out of the initial bundle), sent
 * through ngx-utils' `callRoute` to `AuthConfig.apiBaseUrl`, where
 * `authInterceptor` sends them credentials.
 * Each call is lazy (nothing is sent until subscribed) and answers the
 * response body; a refusal errors with the `HttpErrorResponse`, as the
 * generated client this replaces did. Bodies are not validated: the server's
 * serializer validates what it sends.
 *
 * Internal: {@link SessionStore}'s default endpoints and {@link AuthService}
 * are its callers, and specs replace it to answer for the server. An app
 * swaps the session endpoints with `provideSessionEndpoints` instead.
 */
@Injectable({ providedIn: 'root' })
export class AuthApi {
    private readonly http = inject(HttpClient);
    private readonly baseUrl = inject(AUTH_CONFIG).apiBaseUrl;

    /** `GET /auth/current-user`. */
    getCurrentUser(): Observable<UserPublic> {
        return body(callRoute(this.http, getCurrentUser, {}, { baseUrl: this.baseUrl }));
    }

    /**
     * `POST /auth/refresh`, with an empty body: the refresh token travels as
     * an httpOnly cookie. `context` marks it for the interceptor.
     */
    refreshToken(context?: HttpContext): Observable<TokenPair> {
        return body(callRoute(this.http, refreshToken, { body: {} }, { baseUrl: this.baseUrl, context }));
    }

    /** `POST /auth/logout`. */
    logout(): Observable<unknown> {
        return body(callRoute(this.http, logout, {}, { baseUrl: this.baseUrl }));
    }

    /** `POST /auth/google/id-token`: answers by setting the session cookies. */
    authenticateWithGoogleIdToken(request: GoogleIdTokenRequest): Observable<GoogleSignInResponse> {
        return body(callRoute(this.http, authenticateWithGoogleIdToken, { body: request }, { baseUrl: this.baseUrl }));
    }

    /** `DELETE /auth/identities/{provider}`: the current user without it. */
    unlinkIdentity(provider: AuthProviderName): Observable<UserPublic> {
        return body(callRoute(this.http, unlinkIdentity, { params: { provider } }, { baseUrl: this.baseUrl }));
    }

    /** `GET /auth/providers`. */
    getAuthProviders(): Observable<AuthProvidersResponse> {
        return body(callRoute(this.http, getAuthProviders, {}, { baseUrl: this.baseUrl }));
    }

    /** `GET /auth/link/pending`: a 404 when nothing is pending. */
    getPendingLink(): Observable<PendingLink> {
        return body(callRoute(this.http, getPendingLink, {}, { baseUrl: this.baseUrl }));
    }

    /** `DELETE /auth/link/pending`: a 404 when nothing is pending. */
    cancelPendingLink(): Observable<unknown> {
        return body(callRoute(this.http, cancelPendingLink, {}, { baseUrl: this.baseUrl }));
    }
}

/** The response's body, as `HttpClient` read it, typed as the route declares it. */
function body<T>(response: Observable<HttpResponse<unknown>>): Observable<T> {
    return response.pipe(map(answer => answer.body as T));
}

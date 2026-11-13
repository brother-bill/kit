import type { OnDestroy, Signal } from '@angular/core';
import { Injectable, inject, Injector } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import type { BehaviorSubject, Observable } from 'rxjs';
import { of, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { Router } from '@angular/router';
import type {
    AuthProviderName,
    AuthProvidersResponse,
    GoogleSignInResponse,
    PendingLink,
} from '@singularity/contracts';
import { AuthService as GeneratedAuthService } from '@singularity/contracts/angular';
import type { AuthProviderName as GeneratedAuthProviderName } from '@singularity/contracts/angular';
import { AUTH_BROWSER_REDIRECT } from './auth-redirect.token';
import { SessionStore } from './session-store';
import type { AuthSnapshot, CurrentUser, LogoutState, SessionStatus } from './session-store';

export type { AuthSnapshot, CurrentUser, LogoutState, SessionStatus } from './session-store';

/**
 * What a Google ID-token sign-in confirmed, when asked to (`includeAuthResult`).
 * It is all that sign-in's response body carries: the session itself is the
 * cookies the API set, and the body holds no access or refresh token.
 *
 * Called from pmd-online (a submodule, so a grep of this tree alone misses
 * it): `apps/pmd-online/src/app/core/services/auth/pmd-auth.service.ts`
 * imports this type and passes its Google Identity Services credential to
 * {@link AuthService.signInWithIdToken}. #1585 (audit CT-11) removed both as
 * "uncalled" and broke that build; search every submodule before removing
 * either again.
 */
export type GoogleSignInAuthResult = NonNullable<GoogleSignInResponse['authResult']>;

export interface SignInWithIdTokenOptions {
    /**
     * Ask the API to say whether the sign-in confirmed a pending link
     * (`linked`) or matched another account than the one pending
     * (`link_mismatch`). Off by default.
     */
    includeAuthResult?: boolean;
}

export function authProvider() {
    return () => {
        // trigger constructor init
        return inject(AuthService).initAuth();
    };
}

/**
 * api-time's sign-in flows and identities, over the cookie session
 * {@link SessionStore} keeps. Who is signed in, the restore and its
 * retries, refresh, expiry and logout are the store's; the members here that
 * read or change them delegate to it.
 */
@Injectable({ providedIn: 'root' })
export class AuthService implements OnDestroy {
    private readonly router = inject(Router);
    private readonly generatedAuthService = inject(GeneratedAuthService);
    private readonly injector = inject(Injector);
    private readonly store = inject<SessionStore<CurrentUser>>(SessionStore);

    /** True once the first session restore has settled; stays true. */
    readonly isInitialized$: BehaviorSubject<boolean> = this.store.isInitialized$;
    readonly currentUser$: Observable<CurrentUser | null> = this.store.currentUser$;
    readonly isSignedIn$: Observable<boolean> = this.store.isSignedIn$;
    /** See {@link SessionStatus}. */
    readonly status: Signal<SessionStatus> = this.store.status;
    /** See {@link LogoutState}: `failed` means the cookies survived a logout. */
    readonly logoutState: Signal<LogoutState> = this.store.logoutState;

    /** See {@link SessionStore.authResolved$}. */
    readonly authResolved$: Observable<AuthSnapshot> = this.store.authResolved$;

    async initAuth(): Promise<void> {
        this.store.init();
    }

    /**
     * Renews the session cookies. The refresh token travels as an httpOnly
     * cookie, so the request carries no body credential.
     */
    public refreshToken(): Observable<unknown> {
        return this.store.refresh();
    }

    /** See {@link SessionStore.expireSession}. */
    expireSession(): void {
        this.store.expireSession();
    }

    /**
     * Leaves for Google sign-in. The flow returns to `returnUrl` (a path and
     * query on this origin), or to the current route when none is given: a
     * guard starting it mid-navigation names the URL being navigated to,
     * which `router.url` is not yet.
     */
    signInWithGoogle(returnUrl?: string): void {
        this.startBrowserFlow('/api/auth/google', returnUrl);
    }

    signInWithTwitch(): void {
        this.startBrowserFlow('/api/auth/twitch');
    }

    /**
     * Links another sign-in provider to the signed-in user. The flow returns
     * to the current route with `?auth=` — read it with `readAuthFlowResult`.
     */
    linkProvider(provider: AuthProviderName): void {
        this.startBrowserFlow(`/api/auth/${encodeURIComponent(provider)}/link`);
    }

    /**
     * Removes one way of signing in and republishes the current user from the
     * response. Lazy: nothing is sent until subscribed. A refusal is a 409
     * whose body is an `UnlinkIdentityConflict`; it is passed through as is.
     */
    unlinkProvider(provider: AuthProviderName): Observable<CurrentUser> {
        return this.store.updateUser(
            this.generatedAuthService.unlinkIdentity({
                provider: provider as GeneratedAuthProviderName,
            }),
        );
    }

    /** Which sign-in providers this server has switched on. Lazy. */
    getAuthProviders(): Observable<AuthProvidersResponse> {
        return this.generatedAuthService.getAuthProviders();
    }

    /**
     * The sign-in waiting to be linked after a flow returned with
     * `auth=link_required`, or null when nothing is pending (the API's 404).
     * Lazy.
     */
    getPendingLink(): Observable<PendingLink | null> {
        return this.generatedAuthService
            .getPendingLink()
            .pipe(catchError((error: unknown) => (isNotFound(error) ? of(null) : throwError(() => error))));
    }

    /**
     * Discards the pending link. Nothing pending (the API's 404) already is
     * the outcome asked for, so it completes normally too. Lazy.
     */
    cancelPendingLink(): Observable<void> {
        return this.generatedAuthService.cancelPendingLink().pipe(
            map(() => undefined),
            catchError((error: unknown) => (isNotFound(error) ? of(undefined) : throwError(() => error))),
        );
    }

    private startBrowserFlow(path: string, returnUrl = this.router.url): void {
        const params = new URLSearchParams({
            origin: window.location.origin, // e.g. https://local1.ttbudget.com
            returnUrl, // e.g. /dashboard
        });
        this.injector.get(AUTH_BROWSER_REDIRECT)(`${path}?${params.toString()}`);
    }

    /**
     * Signs in with a Google ID token. The API answers by setting the session
     * cookies and returns no credentials in the body (owner, LIB-05), so
     * there is no token here to store where script can read it. Then the
     * session is restored from those cookies (see {@link SessionStore.signIn}).
     *
     * With `includeAuthResult`, resolves to what the sign-in confirmed about
     * a pending link (`linked`, `link_mismatch`), or undefined when it
     * confirmed nothing. Without it, always undefined.
     *
     * Caller: pmd-online's Google Identity Services sign-in (see
     * {@link GoogleSignInAuthResult}). Not dead code.
     */
    async signInWithIdToken(
        idToken: string,
        options: SignInWithIdTokenOptions = {},
    ): Promise<GoogleSignInAuthResult | undefined> {
        const googleIdTokenRequest = options.includeAuthResult
            ? { idToken, includeAuthResult: true }
            : { idToken };
        const response = await this.store.signIn(
            this.generatedAuthService.authenticateWithGoogleIdToken({ googleIdTokenRequest }),
        );
        return options.includeAuthResult ? response.authResult : undefined;
    }

    /** See {@link SessionStore.logout}. */
    logout(): void {
        this.store.logout();
    }

    ngOnDestroy(): void {
        this.store.ngOnDestroy();
    }
}

function isNotFound(error: unknown): boolean {
    return error instanceof HttpErrorResponse && error.status === 404;
}

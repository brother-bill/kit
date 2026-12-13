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
} from '@singularity/auth-contract';
import { AuthApi } from './auth-api';
import { AUTH_CONFIG } from './auth-config.token';
import { AUTH_BROWSER_REDIRECT } from './auth-redirect.token';
import { SessionStore } from './session-store';
import type {
    AuthSnapshot,
    CurrentUser,
    LogoutState,
    SessionAccount,
    SessionAccountChange,
    SessionStatus,
} from './session-store';

export type {
    AuthSnapshot,
    CurrentUser,
    LogoutState,
    SessionAccount,
    SessionAccountChange,
    SessionStatus,
} from './session-store';

/**
 * The query parameter, and its one value, that asks api-time's
 * `GET /auth/google` start to show Google's account chooser
 * (`prompt=select_account`) instead of reusing the account Google's own
 * browser session prefers. api-time accepts that value and ignores any other.
 */
const GOOGLE_ACCOUNT_CHOOSER_PARAM = { name: 'prompt', value: 'select_account' } as const;

export interface GoogleSignInOptions {
    /**
     * Ask Google to show its account chooser, even when one Google account is
     * signed in or one was already chosen for this app. Off by default: Google
     * then picks the account its browser session prefers, often with no
     * screen at all. Sign-in pages that follow a sign-out, or that offer
     * another account, want it on.
     */
    chooser?: boolean;
}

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
    private readonly api = inject(AuthApi);
    private readonly injector = inject(Injector);
    private readonly store = inject<SessionStore<CurrentUser>>(SessionStore);
    private readonly authConfig = inject(AUTH_CONFIG);

    /** True once the first session restore has settled; stays true. */
    readonly isInitialized$: BehaviorSubject<boolean> = this.store.isInitialized$;
    readonly currentUser$: Observable<CurrentUser | null> = this.store.currentUser$;
    readonly isSignedIn$: Observable<boolean> = this.store.isSignedIn$;
    /** See {@link SessionStatus}. */
    readonly status: Signal<SessionStatus> = this.store.status;
    /** See {@link LogoutState}: `failed` means the cookies survived a logout. */
    readonly logoutState: Signal<LogoutState> = this.store.logoutState;
    /**
     * Who is signed in: `{ id, name, email }`, or null. See
     * {@link SessionStore.account}.
     */
    readonly account: Signal<SessionAccount | null> = this.store.account;
    /**
     * Another tab (or a re-check) found the shared cookies signed in to
     * another account, or to nobody. See {@link SessionStore.accountChanged$}.
     */
    readonly accountChanged$: Observable<SessionAccountChange> = this.store.accountChanged$;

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
     * which `router.url` is not yet. `{ chooser: true }` asks Google to show
     * its account chooser (see {@link GoogleSignInOptions}).
     */
    signInWithGoogle(returnUrl?: string, options: GoogleSignInOptions = {}): void {
        const extra: Record<string, string> = options.chooser
            ? { [GOOGLE_ACCOUNT_CHOOSER_PARAM.name]: GOOGLE_ACCOUNT_CHOOSER_PARAM.value }
            : {};
        this.startBrowserFlow('/api/auth/google', returnUrl, extra);
    }

    /**
     * Switch account: ends this app's session, then signs in again with
     * Google's account chooser. It does not sign the user out of Google, and
     * touches no other host's session.
     *
     * 1. Logs out through the store (`logoutState` `signing-out`). Signing out
     *    first revokes the old session's refresh token, which a new sign-in
     *    over it would leave valid.
     * 2. Only once the server confirmed it (a success, or a 401: no session
     *    left), it leaves for `signInWithGoogle(returnUrl, { chooser: true })`,
     *    or runs `AuthConfig.onSwitchAccount(returnUrl)` when the app set one.
     *    `AuthConfig.onLogout` and the default navigation to `/` do not run
     *    in between: on a host whose `/` is guarded, that would sign straight
     *    back in with the account Google prefers.
     * 3. If the logout fails, nothing navigates: the user is still signed in,
     *    and `logoutState` is `failed` for the app to show (as for
     *    {@link logout}). Starting Google over a live session would leave its
     *    refresh token unrevoked.
     *
     * `returnUrl` (a path and query on this origin) defaults to the route it
     * was called on. A user who cancels at Google comes back signed out, with
     * `?auth=denied`.
     */
    switchAccount(returnUrl: string = this.router.url): void {
        this.store.logoutThen(() => {
            const onSwitchAccount = this.authConfig.onSwitchAccount;
            if (onSwitchAccount) onSwitchAccount(returnUrl);
            else this.signInWithGoogle(returnUrl, { chooser: true });
        });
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
        return this.store.updateUser(this.api.unlinkIdentity(provider));
    }

    /** Which sign-in providers this server has switched on. Lazy. */
    getAuthProviders(): Observable<AuthProvidersResponse> {
        return this.api.getAuthProviders();
    }

    /**
     * The sign-in waiting to be linked after a flow returned with
     * `auth=link_required`, or null when nothing is pending (the API's 404).
     * Lazy.
     */
    getPendingLink(): Observable<PendingLink | null> {
        return this.api
            .getPendingLink()
            .pipe(catchError((error: unknown) => (isNotFound(error) ? of(null) : throwError(() => error))));
    }

    /**
     * Discards the pending link. Nothing pending (the API's 404) already is
     * the outcome asked for, so it completes normally too. Lazy.
     */
    cancelPendingLink(): Observable<void> {
        return this.api.cancelPendingLink().pipe(
            map(() => undefined),
            catchError((error: unknown) => (isNotFound(error) ? of(undefined) : throwError(() => error))),
        );
    }

    private startBrowserFlow(
        path: string,
        returnUrl = this.router.url,
        extra: Readonly<Record<string, string>> = {},
    ): void {
        const params = new URLSearchParams({
            origin: window.location.origin, // e.g. https://local1.ttbudget.com
            returnUrl, // e.g. /dashboard
            ...extra,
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
        const response = await this.store.signIn(this.api.authenticateWithGoogleIdToken(googleIdTokenRequest));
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

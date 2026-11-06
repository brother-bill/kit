// apps/client-time/src/app/core/services/auth.service.ts
import type { OnDestroy } from '@angular/core';
import { Injectable, inject, Injector, PLATFORM_ID, runInInjectionContext } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import type { Observable, Subscription } from 'rxjs';
import { BehaviorSubject, combineLatest, defer, firstValueFrom, of, throwError } from 'rxjs';
import { catchError, filter, map, tap } from 'rxjs/operators';
import { Router } from '@angular/router';
import type {
    AuthIdentity,
    AuthProviderName,
    AuthProvidersResponse,
    PendingLink,
    UserPublic,
} from '@singularity/contracts';
import { AuthService as GeneratedAuthService } from '@singularity/contracts/angular';
import type { AuthProviderName as GeneratedAuthProviderName } from '@singularity/contracts/angular';
import { toObservable } from '@angular/core/rxjs-interop';
import { ApiAvailabilityService } from '@singularity/ngx-ui';
import { AUTH_CONFIG } from './auth-config.token';
import { AUTH_BROWSER_REDIRECT } from './auth-redirect.token';

export interface CurrentUser {
    id: number;
    email: string;
    name: string;
    created_at: string;
    /** Every sign-in identity on the account, oldest first. */
    identities?: AuthIdentity[];
    /** Accounts linked besides the ones the user signs in with. */
    links?: UserPublic['links'];
}

/**
 * A settled answer to "who is signed in", as opposed to the defaults the
 * subjects hold while the session is still being restored. See
 * {@link AuthService.authResolved$}.
 */
export interface AuthSnapshot {
    isSignedIn: boolean;
    user: CurrentUser | null;
}

export function authProvider() {
    return () => {
        // trigger constructor init
        return inject(AuthService).initAuth();
    };
}

@Injectable({ providedIn: 'root' })
export class AuthService implements OnDestroy {
    private readonly http = inject(HttpClient);
    private readonly router = inject(Router);
    private readonly authConfig = inject(AUTH_CONFIG);
    private readonly generatedAuthService = inject(GeneratedAuthService);
    private readonly availability = inject(ApiAvailabilityService);
    private readonly injector = inject(Injector);
    private readonly platformId = inject(PLATFORM_ID);

    private readonly currentUserSubject = new BehaviorSubject<CurrentUser | null>(null);
    private readonly isSignedInSubject = new BehaviorSubject<boolean>(false);
    public readonly isInitialized$ = new BehaviorSubject(false);

    /**
     * True while a session restore has no definitive answer. `isInitialized$`
     * alone cannot express this: once a session restore has completed it stays
     * true forever, so a *second* restore (sign-in with an id token) would
     * otherwise look settled while it is still running.
     */
    private readonly isRestoringSession$ = new BehaviorSubject(false);

    private retryPending = false;
    private requestInFlight = false;
    private restoreVersion = 0;
    private destroyed = false;
    private retryIndex = 0;
    private retryTimer: ReturnType<typeof setTimeout> | undefined;
    private restoreSubscription: Subscription | undefined;
    private availabilitySubscription: Subscription | undefined;

    private sseToken: string | null = null;
    private sseTokenExpiry: number | null = null;
    private tokenRefreshTimer: ReturnType<typeof setInterval> | null = null;

    readonly currentUser$ = this.currentUserSubject.asObservable();
    readonly isSignedIn$ = this.isSignedInSubject.asObservable();

    /**
     * The auth state, emitted only once it actually means something.
     *
     * `currentUser$`/`isSignedIn$` are BehaviorSubjects seeded with "nobody is
     * signed in", which is indistinguishable from a real signed-out answer.
     * Anything that must not act on the seed — route guards above all — should
     * read this instead: it stays silent until the session restore has finished
     * AND its result has been published, then replays the settled snapshot to
     * every later subscriber.
     *
     * This is what makes F5 on a deep link work. On a cold navigation the guard
     * subscribes before the restore completes, so it waits here rather than
     * reading "signed out" and bouncing the admin to the landing page.
     */
    readonly authResolved$: Observable<AuthSnapshot> = combineLatest([
        this.isInitialized$,
        this.isRestoringSession$,
        this.isSignedInSubject,
        this.currentUserSubject,
    ]).pipe(
        filter(([isInitialized, isRestoring]) => isInitialized && !isRestoring),
        map(([, , isSignedIn, user]) => ({ isSignedIn, user })),
    );

    async initAuth(): Promise<void> {
        // Skip auth initialization on server - will run after hydration
        if (!isPlatformBrowser(this.platformId)) {
            this.isInitialized$.next(true);
            return;
        }

        if (this.destroyed) return;
        if (!this.availabilitySubscription) {
            let previous = this.availability.state();
            this.availabilitySubscription = toObservable(this.availability.state, {
                injector: this.injector,
            }).subscribe(state => {
                const recovered = state === 'available' && previous !== 'available';
                previous = state;
                if (state !== 'available') this.clearRetryTimer();
                else if (this.retryPending) {
                    if (recovered) {
                        this.clearRetryTimer();
                        this.requestCurrentUser(this.restoreVersion);
                    } else {
                        // A fast probe can coalesce checking/available into the same
                        // available value. Keep the endpoint fallback alive as well.
                        this.scheduleRetry(this.restoreVersion);
                    }
                }
            });
        }
        this.checkAuthStatus();
        if (!this.tokenRefreshTimer) this.setupTokenRefresh();
    }

    async getSseToken(): Promise<string> {
        // Check if current token is still valid (with 2-minute buffer)
        if (this.sseToken && this.sseTokenExpiry && Date.now() < this.sseTokenExpiry - 120000) {
            return this.sseToken;
        }

        // Refresh the token
        return this.refreshSseToken();
    }

    private async refreshSseToken(): Promise<string> {
        try {
            // Use your generated service for the refresh endpoint
            const response = await this.generatedAuthService.getSseToken().toPromise();

            this.sseToken = response!.sseToken;
            this.sseTokenExpiry = Date.now() + response!.expiresIn * 1000;

            return response!.sseToken;
        } catch (error) {
            console.error('Failed to refresh SSE token:', error);
            throw error;
        }
    }

    /**
     * Get the current access token
     * Note: This is stored in httpOnly cookie, so we can't access it directly
     * For SSE, we'll need to use a different approach
     */
    getAccessToken(): string | null {
        throw new Error(
            'Access token not available in httpOnly cookie mode. Use SSE token instead.',
        );
    }

    private cancelRestore(): void {
        this.restoreVersion++;
        this.clearRetryTimer();
        this.restoreSubscription?.unsubscribe();
        this.restoreSubscription = undefined;
        this.requestInFlight = false;
        this.retryPending = false;
        this.retryIndex = 0;
    }

    private clearRetryTimer(): void {
        if (this.retryTimer !== undefined) clearTimeout(this.retryTimer);
        this.retryTimer = undefined;
    }

    private checkAuthStatus(): void {
        this.cancelRestore();
        this.isRestoringSession$.next(true);
        this.requestCurrentUser(this.restoreVersion);
    }

    private scheduleRetry(version: number): void {
        if (this.availability.state() !== 'available' || this.retryTimer !== undefined) return;
        const delays = [5_000, 15_000, 30_000, 60_000];
        const delay = delays[Math.min(this.retryIndex++, delays.length - 1)];
        this.retryTimer = setTimeout(() => {
            this.retryTimer = undefined;
            if (this.availability.state() === 'available') this.requestCurrentUser(version);
        }, delay);
    }

    private requestCurrentUser(version: number): void {
        if (this.destroyed || version !== this.restoreVersion || this.requestInFlight) return;
        this.requestInFlight = true;
        this.retryPending = false;
        this.restoreSubscription = this.generatedAuthService.getCurrentUser().subscribe({
            next: user => {
                if (this.destroyed || version !== this.restoreVersion) return;
                this.requestInFlight = false;
                this.retryPending = false;
                this.retryIndex = 0;
                this.clearRetryTimer();
                // Publish identity before waking guards waiting for a settled session.
                this.currentUserSubject.next(user);
                this.isSignedInSubject.next(!!user);
                this.settleSessionRestore();

                const returnUrl = sessionStorage.getItem('authReturnUrl');
                if (returnUrl) {
                    sessionStorage.removeItem('authReturnUrl');
                    void this.router.navigateByUrl(returnUrl);
                }
            },
            error: (error: unknown) => {
                if (this.destroyed || version !== this.restoreVersion) return;
                this.requestInFlight = false;
                if (error instanceof HttpErrorResponse && error.status === 401) {
                    this.retryPending = false;
                    this.retryIndex = 0;
                    this.clearRetryTimer();
                    this.currentUserSubject.next(null);
                    this.isSignedInSubject.next(false);
                    this.settleSessionRestore();
                } else {
                    this.retryPending = true;
                    this.scheduleRetry(version);
                }
            },
        });
    }

    /**
     * Marks the session restore finished. Clears the pending-restoration flag first so
     * that the `isInitialized$` emission is the last thing to change — by then
     * every input to `authResolved$` already holds its final value, so the
     * snapshot subscribers receive is the real one.
     */
    private settleSessionRestore(): void {
        this.isRestoringSession$.next(false);
        this.isInitialized$.next(true);
    }

    private setupTokenRefresh(): void {
        // Refresh token every 10 minutes (before 15 min expiry)
        this.tokenRefreshTimer = setInterval(() => {
            if (this.isSignedInSubject.value) {
                this.refreshToken().subscribe();
            }
        }, 10 * 60 * 1000);
    }

    public refreshToken(): Observable<unknown> {
        if (this.authConfig.tokenMode === 'bearer') {
            const refreshToken = localStorage.getItem('refreshToken');
            if (!refreshToken) {
                return of(null);
            }
            return this.generatedAuthService
                .refreshToken({ refreshTokenRequest: { refreshToken } })
                .pipe(
                    tap(tokens => {
                        if (tokens.accessToken) {
                            localStorage.setItem('accessToken', tokens.accessToken);
                            localStorage.setItem('refreshToken', tokens.refreshToken);
                        }
                    }),
                );
        }
        return this.generatedAuthService.refreshToken({});
    }

    /**
     * Drops a session the server has refused to refresh: the interceptor calls
     * this when `/auth/refresh` answers 401. Stored credentials go, and a
     * signed-in user is published as signed out, then handed to
     * `AuthConfig.onSessionExpired`. Never navigates by itself.
     *
     * Someone who was never signed in (a visitor on a public page whose
     * session check was refused) changes nothing and triggers no callback. A
     * session restore still running owns the answer and publishes it itself.
     */
    expireSession(): void {
        if (this.destroyed) return;
        this.sseToken = null;
        this.sseTokenExpiry = null;
        if (this.authConfig.tokenMode === 'bearer') {
            localStorage.removeItem('accessToken');
            localStorage.removeItem('refreshToken');
        }
        if (!this.isSignedInSubject.value || this.isRestoringSession$.value) return;

        this.cancelRestore();
        this.isRestoringSession$.next(true);
        this.currentUserSubject.next(null);
        this.isSignedInSubject.next(false);
        this.settleSessionRestore();

        const onSessionExpired = this.authConfig.onSessionExpired;
        if (onSessionExpired) runInInjectionContext(this.injector, onSessionExpired);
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
        return defer(() => {
            const version = this.restoreVersion;
            return this.generatedAuthService
                .unlinkIdentity({ provider: provider as GeneratedAuthProviderName })
                .pipe(
                    tap(user => {
                        // A sign-out or another sign-in since the request
                        // started owns the published user now.
                        if (this.destroyed || version !== this.restoreVersion) return;
                        this.currentUserSubject.next(user);
                    }),
                );
        });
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

    async signInWithIdToken(idToken: string): Promise<void> {
        this.cancelRestore();
        this.isRestoringSession$.next(true);
        const version = this.restoreVersion;
        const tokens = await firstValueFrom(
            this.generatedAuthService.authenticateWithGoogleIdToken({
                googleIdTokenRequest: { idToken },
            }),
        ).catch((error: unknown) => {
            // The failed attempt superseded any previous restoration. Ask for
            // the actual session again rather than leaving guards stranded.
            if (!this.destroyed && version === this.restoreVersion) this.checkAuthStatus();
            throw error;
        });
        if (this.destroyed || version !== this.restoreVersion) return;
        localStorage.setItem('accessToken', tokens.accessToken);
        localStorage.setItem('refreshToken', tokens.refreshToken);
        this.checkAuthStatus();
    }

    logout(): void {
        this.generatedAuthService.logout().subscribe(() => {
            this.cancelRestore();
            this.isRestoringSession$.next(true);
            this.currentUserSubject.next(null);
            this.isSignedInSubject.next(false);

            this.settleSessionRestore();

            // Clear SSE token
            this.sseToken = null;
            this.sseTokenExpiry = null;

            // Clear stored tokens (bearer mode)
            if (this.authConfig.tokenMode === 'bearer') {
                localStorage.removeItem('accessToken');
                localStorage.removeItem('refreshToken');
            }

            // Clear refresh timer
            if (this.tokenRefreshTimer) {
                clearInterval(this.tokenRefreshTimer);
                this.tokenRefreshTimer = null;
            }

            void this.router.navigate(['/']);
        });
    }

    ngOnDestroy(): void {
        this.destroyed = true;
        this.cancelRestore();
        this.availabilitySubscription?.unsubscribe();
        if (this.tokenRefreshTimer) {
            clearInterval(this.tokenRefreshTimer);
        }
    }
}

function isNotFound(error: unknown): boolean {
    return error instanceof HttpErrorResponse && error.status === 404;
}

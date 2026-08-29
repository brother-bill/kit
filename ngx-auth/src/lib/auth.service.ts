// apps/client-time/src/app/core/services/auth.service.ts
import type { OnDestroy } from '@angular/core';
import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import type { Observable } from 'rxjs';
import { BehaviorSubject, EMPTY, combineLatest, firstValueFrom, of } from 'rxjs';
import { catchError, filter, map, tap } from 'rxjs/operators';
import { Router } from '@angular/router';
import { AuthService as GeneratedAuthService } from '@singularity/contracts/angular';
import { AUTH_CONFIG } from './auth-config.token';

export interface CurrentUser {
    id: number;
    email: string;
    name: string;
    created_at: string;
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
    private readonly platformId = inject(PLATFORM_ID);

    private readonly currentUserSubject = new BehaviorSubject<CurrentUser | null>(null);
    private readonly isSignedInSubject = new BehaviorSubject<boolean>(false);
    public readonly isInitialized$ = new BehaviorSubject(false);

    /**
     * True while a `getCurrentUser()` round-trip is in flight. `isInitialized$`
     * alone cannot express this: once a session restore has completed it stays
     * true forever, so a *second* restore (sign-in with an id token) would
     * otherwise look settled while it is still running.
     */
    private readonly isRestoringSession$ = new BehaviorSubject(false);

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

        this.checkAuthStatus();
        this.setupTokenRefresh();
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

    private checkAuthStatus(): void {
        this.isRestoringSession$.next(true);
        this.generatedAuthService
            .getCurrentUser()
            .pipe(
                catchError(_error => {
                    this.currentUserSubject.next(null);
                    this.isSignedInSubject.next(false);
                    this.settleSessionRestore();
                    return EMPTY;
                }),
            )
            .subscribe(user => {
                // Publish WHO before publishing THAT-WE-KNOW. Flipping
                // `isInitialized$` first used to wake every waiting guard
                // synchronously, while `currentUser$` still held its seeded
                // null — so a refresh on /admin/board resolved as "not the
                // admin" and redirected to "/". Order is the fix; the guards
                // additionally read `authResolved$` so it cannot regress.
                this.currentUserSubject.next(user);
                this.isSignedInSubject.next(!!user);
                this.settleSessionRestore();

                // Check if we have a stored return URL
                const returnUrl = sessionStorage.getItem('authReturnUrl');
                if (returnUrl) {
                    sessionStorage.removeItem('authReturnUrl');
                    void this.router.navigateByUrl(returnUrl);
                }
            });
    }

    /**
     * Marks the session restore finished. Clears the in-flight flag first so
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

    signInWithGoogle(): void {
        const origin = window.location.origin; // e.g. https://local1.ttbudget.com
        const returnUrl = this.router.url; // e.g. /dashboard

        const params = new URLSearchParams({
            origin, // NO encodeURIComponent here – URLSearchParams does it
            returnUrl,
        });

        window.location.href = `/api/auth/google?${params.toString()}`;
    }

    async signInWithIdToken(idToken: string): Promise<void> {
        const tokens = await firstValueFrom(
            this.generatedAuthService.authenticateWithGoogleIdToken({
                googleIdTokenRequest: { idToken },
            }),
        );
        localStorage.setItem('accessToken', tokens.accessToken);
        localStorage.setItem('refreshToken', tokens.refreshToken);
        this.checkAuthStatus();
    }

    logout(): void {
        this.generatedAuthService.logout().subscribe(() => {
            this.currentUserSubject.next(null);
            this.isSignedInSubject.next(false);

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
            }

            void this.router.navigate(['/']);
        });
    }

    ngOnDestroy(): void {
        if (this.tokenRefreshTimer) {
            clearInterval(this.tokenRefreshTimer);
        }
    }
}

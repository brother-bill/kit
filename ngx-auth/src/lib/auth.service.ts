// apps/client-time/src/app/core/services/auth.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import {
    BehaviorSubject,
    EMPTY,
    firstValueFrom,
    Observable,
    throwError,
    timer,
} from 'rxjs';
import { catchError, map, tap, switchMap, retry } from 'rxjs/operators';
import { Router } from '@angular/router';
import { AuthService as GeneratedAuthService } from '@singularity/ngx-api';
import { AUTH_CONFIG } from './auth-config.token';

export interface CurrentUser {
    id: number;
    email: string;
    name: string;
    created_at: any;
}

export function authProvider() {
    return () => {
        // trigger constructor init
        return inject(AuthService).initAuth();
    };
}

@Injectable({ providedIn: 'root' })
export class AuthService {
    private readonly http = inject(HttpClient);
    private readonly router = inject(Router);
    private readonly authConfig = inject(AUTH_CONFIG);
    private readonly generatedAuthService = inject(GeneratedAuthService);

    private readonly currentUserSubject =
        new BehaviorSubject<CurrentUser | null>(null);
    private readonly isSignedInSubject = new BehaviorSubject<boolean>(false);
    public readonly isInitialized$ = new BehaviorSubject(false);

    private sseToken: string | null = null;
    private sseTokenExpiry: number | null = null;
    private tokenRefreshTimer: any;

    readonly currentUser$ = this.currentUserSubject.asObservable();
    readonly isSignedIn$ = this.isSignedInSubject.asObservable();

    async initAuth(): Promise<void> {
        // ① check for a tempToken param on first load
        // const params = new URLSearchParams(window.location.search);
        // const tempToken = params.get('tempToken');
        // const returnUrl = decodeURIComponent(params.get('returnUrl') ?? '/');
        //
        // if (tempToken) {
        //     try {
        //         // ② send it to your new exchange endpoint
        //         await firstValueFrom(
        //             this.http.post('/api/auth/exchange-token', {
        //                 token: tempToken,
        //             }),
        //         );
        //
        //         // ③ remove the tempToken & returnUrl from the URL (so it doesn’t linger)
        //         window.history.replaceState({}, '', returnUrl);
        //
        //         // ④ now that cookies are set on this host, you can initialize auth as usual
        //     } catch (err) {
        //         console.error('Token exchange failed', err);
        //         // optionally redirect to an error page or clear returnUrl
        //     }
        // }

        this.checkAuthStatus();
        this.setupTokenRefresh();
    }

    async getSseToken(): Promise<string> {
        // Check if current token is still valid (with 2-minute buffer)
        if (
            this.sseToken &&
            this.sseTokenExpiry &&
            Date.now() < this.sseTokenExpiry - 120000
        ) {
            return this.sseToken;
        }

        // Refresh the token
        return this.refreshSseToken();
    }

    private async refreshSseToken(): Promise<string> {
        try {
            // Use your generated service for the refresh endpoint
            const response = await this.generatedAuthService
                .authControllerRefreshSseToken()
                .toPromise();

            this.sseToken = response.sseToken;
            this.sseTokenExpiry = Date.now() + response.expiresIn * 1000;

            return response.sseToken;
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
        this.generatedAuthService
            .authControllerGetCurrentUser()
            .pipe(
                catchError(error => {
                    this.currentUserSubject.next(null);
                    this.isSignedInSubject.next(false);
                    this.isInitialized$.next(true);
                    return EMPTY;
                }),
            )
            .subscribe(user => {
                this.isInitialized$.next(true);
                if (user) {
                    this.currentUserSubject.next(user);
                    this.isSignedInSubject.next(true);

                    // Check if we have a stored return URL
                    const returnUrl = sessionStorage.getItem('authReturnUrl');
                    if (returnUrl) {
                        sessionStorage.removeItem('authReturnUrl');
                        this.router.navigateByUrl(returnUrl);
                    }
                } else {
                    this.currentUserSubject.next(null);
                    this.isSignedInSubject.next(false);
                }
            });
    }

    private setupTokenRefresh(): void {
        // Refresh token every 10 minutes (before 15 min expiry)
        this.tokenRefreshTimer = setInterval(() => {
            if (this.isSignedInSubject.value) {
                this.refreshToken().subscribe();
            }
        }, 10 * 60 * 1000);
    }

    public refreshToken(): Observable<any> {
        return this.generatedAuthService.authControllerRefresh();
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

    logout(): void {
        this.generatedAuthService.authControllerLogout().subscribe(() => {
            this.currentUserSubject.next(null);
            this.isSignedInSubject.next(false);

            // Clear SSE token
            this.sseToken = null;
            this.sseTokenExpiry = null;

            // Clear refresh timer
            if (this.tokenRefreshTimer) {
                clearInterval(this.tokenRefreshTimer);
            }

            this.router.navigate(['/']);
        });
    }

    ngOnDestroy(): void {
        if (this.tokenRefreshTimer) {
            clearInterval(this.tokenRefreshTimer);
        }
    }
}

// apps/client-time/src/app/core/services/auth.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, EMPTY, Observable, throwError, timer } from 'rxjs';
import { catchError, map, tap, switchMap, retry } from 'rxjs/operators';
import { Router } from '@angular/router';
import { AuthService as GeneratedAuthService } from '@singularity/ngx-api';

export interface CurrentUser {
    id: number;
    email: string;
    name: string;
    createdAt: string;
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
    private readonly generatedAuthService = inject(GeneratedAuthService);

    private readonly currentUserSubject =
        new BehaviorSubject<CurrentUser | null>(null);
    private readonly isSignedInSubject = new BehaviorSubject<boolean>(false);
    public readonly isInitialized$ = new BehaviorSubject(false);

    // SSE token management
    private sseToken: string | null = null;
    private sseTokenExpiry: number | null = null;

    // Store access token in memory (not localStorage for security)
    private accessToken: string | null = null;
    private tokenRefreshTimer: any;

    readonly currentUser$ = this.currentUserSubject.asObservable();
    readonly isSignedIn$ = this.isSignedInSubject.asObservable();

    constructor() {}

    initAuth(): void {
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
    //
    // /**
    //  * Get SSE auth token - special endpoint that returns a short-lived token for SSE
    //  */
    // async getSseToken(): Promise<string> {
    //     try {
    //         const response = await this.http
    //             .post<{ token: string }>(
    //                 '/api/auth/sse-token',
    //                 {},
    //                 { withCredentials: true },
    //             )
    //             .toPromise();
    //         return response?.token || '';
    //     } catch (error) {
    //         console.error('Failed to get SSE token:', error);
    //         throw error;
    //     }
    // }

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
                this.refreshToken();
            }
        }, 10 * 60 * 1000);
    }

    public refreshToken(): Observable<any> {
        return this.generatedAuthService.authControllerRefresh();
    }

    signInWithGoogle(returnUrl?: string): void {
        // Store return URL in sessionStorage
        if (returnUrl) {
            sessionStorage.setItem('authReturnUrl', returnUrl);
        }

        // Redirect to Google OAuth
        window.location.href = '/api/auth/google';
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

// apps/client-time/src/app/core/services/auth.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, throwError, timer } from 'rxjs';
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

    /**
     * Get the current access token
     * Note: This is stored in httpOnly cookie, so we can't access it directly
     * For SSE, we'll need to use a different approach
     */
    getAccessToken(): string | null {
        // Since we use httpOnly cookies, we can't access the token directly
        // This method is here for compatibility but returns null
        return null;
    }

    /**
     * Get SSE auth token - special endpoint that returns a short-lived token for SSE
     */
    async getSseToken(): Promise<string> {
        try {
            const response = await this.http
                .post<{ token: string }>(
                    '/api/auth/sse-token',
                    {},
                    { withCredentials: true },
                )
                .toPromise();
            return response?.token || '';
        } catch (error) {
            console.error('Failed to get SSE token:', error);
            throw error;
        }
    }

    private checkAuthStatus(): void {
        this.generatedAuthService
            .authControllerGetCurrentUser()
            .pipe(
                catchError(error => {
                    console.error('Auth check failed:', error);
                    this.currentUserSubject.next(null);
                    this.isSignedInSubject.next(false);
                    this.isInitialized$.next(true);
                    return throwError(() => error);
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

    private refreshToken(): void {
        this.generatedAuthService
            .authControllerRefresh()
            .pipe(
                catchError(error => {
                    console.error('Token refresh failed:', error);
                    // If refresh fails, user needs to login again
                    this.logout();
                    return throwError(() => error);
                }),
            )
            .subscribe(() => {
                console.log('Token refreshed successfully');
            });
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
            this.router.navigate(['/']);

            // Clear refresh timer
            if (this.tokenRefreshTimer) {
                clearInterval(this.tokenRefreshTimer);
            }
        });
    }

    ngOnDestroy(): void {
        if (this.tokenRefreshTimer) {
            clearInterval(this.tokenRefreshTimer);
        }
    }
}

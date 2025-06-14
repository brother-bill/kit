// libs/ngx-auth/src/lib/service/auth/auth.service.ts
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import {
    BehaviorSubject,
    Observable,
    map,
    tap,
    catchError,
    of,
    distinctUntilChanged,
    filter,
    switchMap,
    timer,
    EMPTY,
} from 'rxjs';
import { Router } from '@angular/router';
import { UserResource } from '@singularity/api-models';
import { AUTH_CONFIG } from './auth-config.token';

interface AuthState {
    user: UserResource | null;
    isLoading: boolean;
    isInitialized: boolean;
}

export function authProvider() {
    return () => {
        // trigger constructor init
        return inject(AuthService).initAuth();
    };
}

@Injectable({
    providedIn: 'root',
})
export class AuthService {
    private readonly http = inject(HttpClient);
    private readonly router = inject(Router);
    private readonly config = inject(AUTH_CONFIG);

    // Single source of truth for auth state
    private readonly state$ = new BehaviorSubject<AuthState>({
        user: null,
        isLoading: true,
        isInitialized: false,
    });

    // Track if we're currently refreshing
    private refreshInProgress$ = new BehaviorSubject<boolean>(false);

    // Public observables
    readonly user$ = this.state$.pipe(
        map(state => state.user),
        distinctUntilChanged(),
    );

    readonly isSignedIn$ = this.user$.pipe(
        map(user => !!user),
        distinctUntilChanged(),
    );

    readonly isLoading$ = this.state$.pipe(
        map(state => state.isLoading),
        distinctUntilChanged(),
    );

    readonly isInitialized$ = this.state$.pipe(
        map(state => state.isInitialized),
        distinctUntilChanged(),
    );

    /**
     * Initialize authentication - called by APP_INITIALIZER
     */
    initAuth(): Observable<void> {
        console.log('INIT AUTH');
        return this.checkAuthStatus().pipe(
            tap(user => {
                this.state$.next({
                    user,
                    isLoading: false,
                    isInitialized: true,
                });

                // Set up automatic token refresh if user is logged in
                if (user) {
                    this.setupTokenRefresh();
                }
            }),
            map(() => void 0),
            catchError(() => {
                this.state$.next({
                    user: null,
                    isLoading: false,
                    isInitialized: true,
                });
                return of(void 0);
            }),
        );
    }

    /**
     * Set up automatic token refresh before expiry
     */
    private setupTokenRefresh(): void {
        // todo-bt important use auth interceptor. does timer tick if tabbed away?
        // Refresh token 1 minute before access token expires (14 minutes)
        timer(14 * 60 * 1000, 14 * 60 * 1000)
            .pipe(
                filter(() => this.state$.value.user !== null),
                switchMap(() => this.refreshToken()),
            )
            .subscribe();
    }

    /**
     * Check current auth status
     */
    checkAuthStatus(): Observable<UserResource | null> {
        return this.http
            .get<UserResource>(`${this.getApiUrl()}/auth/current-user`, {
                withCredentials: true,
            })
            .pipe(
                catchError((error: HttpErrorResponse) => {
                    if (error.status === 401) {
                        // Try to refresh token
                        return this.refreshToken().pipe(
                            // switchMap(() => this.checkAuthStatus()), todo-bt infinite loop
                            catchError(() => of(null)),
                        );
                    }
                    return of(null);
                }),
            );
    }

    /**
     * Refresh access token using refresh token
     */
    refreshToken(): Observable<any> {
        // Prevent multiple simultaneous refresh requests
        if (this.refreshInProgress$.value) {
            return EMPTY;
        }

        this.refreshInProgress$.next(true);

        return this.http
            .post(
                `${this.getApiUrl()}/auth/refresh`,
                {},
                {
                    withCredentials: true,
                },
            )
            .pipe(
                tap(() => this.refreshInProgress$.next(false)),
                catchError(error => {
                    this.refreshInProgress$.next(false);
                    // Don't redirect on refresh failure - just update state
                    this.state$.next({
                        ...this.state$.value,
                        user: null,
                    });
                    return of(null);
                }),
            );
    }

    /**
     * Initiate OAuth login flow
     */
    loginWithGoogle(returnUrl?: string): void {
        const currentUrl = returnUrl || this.router.url;
        const encodedUrl = encodeURIComponent(currentUrl);
        // window.location.href = `${this.getApiUrl()}/auth/google?returnUrl=${encodedUrl}`;
        window.location.href = `${this.getApiUrl()}/auth/google`;
    }

    /**
     * Logout user
     */
    logout(): Observable<any> {
        return this.http
            .post(
                `${this.getApiUrl()}/auth/logout`,
                {},
                {
                    withCredentials: true,
                },
            )
            .pipe(
                tap(() => {
                    this.state$.next({
                        user: null,
                        isLoading: false,
                        isInitialized: true,
                    });
                    this.router.navigate(['/']);
                }),
            );
    }

    /**
     * Get API URL based on environment
     */
    private getApiUrl(): string {
        return this.config.apiBaseUrl;
    }
}

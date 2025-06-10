import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, map, tap, catchError, of } from 'rxjs';
import { Router } from '@angular/router';
import { User } from '../../api/user.model';

@Injectable({
    providedIn: 'root',
})
export class AuthService {
    private _user$ = new BehaviorSubject<User | null>(null);
    public user$ = this._user$.asObservable();

    public isSignedIn$ = this.user$.pipe(map(user => !!user));

    constructor(private http: HttpClient, private router: Router) {
        // Check if user is logged in on app initialization
        this.checkAuthStatus();
    }

    /**
     * Initiates Google OAuth flow by redirecting to backend
     */
    loginWithGoogle(): void {
        // This will redirect to backend which will handle OAuth flow
        window.location.href = `${this.getApiUrl()}/auth/google`;
    }

    /**
     * Gets current user from backend
     */
    async getCurrentUser(): Promise<User | null | undefined> {
        return this.http
            .get<User>(`${this.getApiUrl()}/auth/current-user`, {
                withCredentials: true, // Important: sends cookies with request
            })
            .pipe(
                tap(user => this._user$.next(user)),
                catchError(() => {
                    this._user$.next(null);
                    return of(null);
                }),
            )
            .toPromise();
    }

    /**
     * Alias for getCurrentUser to match your existing code
     */
    async onGetCurrentUser(): Promise<User | null | undefined> {
        return this.getCurrentUser();
    }

    /**
     * Logs out the user
     */
    logout(): Observable<any> {
        return this.http
            .get(`${this.getApiUrl()}/auth/logout`, {
                withCredentials: true,
            })
            .pipe(
                tap(() => {
                    this._user$.next(null);
                    this.router.navigate(['/login']);
                }),
            );
    }

    /**
     * Checks if user is authenticated on app start
     */
    private checkAuthStatus(): void {
        this.getCurrentUser();
    }

    /**
     * Helper to get API URL
     */
    private getApiUrl(): string {
        // Adjust this based on your environment
        return 'http://localhost:3000/api';
    }

    /**
     * Returns true if user is currently signed in (synchronous)
     */
    isSignedIn(): boolean {
        return !!this._user$.getValue();
    }
}

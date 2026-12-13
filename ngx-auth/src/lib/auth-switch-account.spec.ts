import { PLATFORM_ID, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { ApiAvailabilityService } from '@singularity/ngx-utils';
import type { ApiAvailabilityState } from '@singularity/ngx-utils';
import { Subject, of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { vi } from 'vitest';
import { AuthApi } from './auth-api';
import type { AuthConfig } from './auth-config.token';
import { AUTH_CONFIG } from './auth-config.token';
import { AUTH_BROWSER_REDIRECT } from './auth-redirect.token';
import { AuthService } from './auth.service';
import type { CurrentUser, SessionAccountChange } from './auth.service';
import { SESSION_ACCOUNT_KEY } from './session-store';

const USER: CurrentUser = { id: 7, email: 'ada@example.com', name: 'Ada', created_at: '' };
const OTHER: CurrentUser = { id: 9, email: 'bea@example.com', name: 'Bea', created_at: '' };

function harness(config: Partial<AuthConfig> = {}) {
    const redirect = vi.fn<(url: string) => void>();
    const requests: Subject<CurrentUser>[] = [];
    const getCurrentUser = vi.fn(() => {
        const request = new Subject<CurrentUser>();
        requests.push(request);
        return request;
    });
    const logout = vi.fn((): Observable<unknown> => of(undefined));
    TestBed.configureTestingModule({
        providers: [
            provideRouter([{ path: '**', children: [] }]),
            { provide: PLATFORM_ID, useValue: 'browser' },
            { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '/api', ...config } },
            { provide: ApiAvailabilityService, useValue: { state: signal<ApiAvailabilityState>('available') } },
            { provide: AuthApi, useValue: { getCurrentUser, logout } },
            { provide: AUTH_BROWSER_REDIRECT, useValue: redirect },
        ],
    });
    const auth = TestBed.inject(AuthService);
    const router = TestBed.inject(Router);
    /** The URL the browser was sent to, split into path and query. */
    const leftFor = () => {
        expect(redirect).toHaveBeenCalledOnce();
        const target = new URL(redirect.mock.calls[0][0], 'http://placeholder');
        return { path: target.pathname, query: Object.fromEntries(target.searchParams) };
    };
    const signIn = async (user: CurrentUser = USER) => {
        await auth.initAuth();
        requests.at(-1)!.next(user);
    };
    return { auth, router, redirect, requests, logout, leftFor, signIn };
}

describe('AuthService accounts', () => {
    beforeEach(() => localStorage.clear());
    afterEach(() => {
        TestBed.resetTestingModule();
        localStorage.clear();
    });

    describe('signInWithGoogle', () => {
        it('asks for no chooser by default', async () => {
            const h = harness();
            await h.router.navigateByUrl('/budget');

            h.auth.signInWithGoogle();

            expect(h.leftFor()).toEqual({
                path: '/api/auth/google',
                query: { origin: window.location.origin, returnUrl: '/budget' },
            });
        });

        it('adds prompt=select_account with { chooser: true }', async () => {
            const h = harness();
            await h.router.navigateByUrl('/budget');

            h.auth.signInWithGoogle('/admin', { chooser: true });

            expect(h.leftFor()).toEqual({
                path: '/api/auth/google',
                query: { origin: window.location.origin, returnUrl: '/admin', prompt: 'select_account' },
            });
        });
    });

    describe('switchAccount', () => {
        it('logs out, then leaves for Google with the chooser and the current route', async () => {
            const onLogout = vi.fn();
            const h = harness({ onLogout });
            await h.signIn();
            await h.router.navigateByUrl('/admin/users?page=2');
            const navigate = vi.spyOn(h.router, 'navigate');

            h.auth.switchAccount();

            expect(h.logout).toHaveBeenCalledOnce();
            expect(h.leftFor()).toEqual({
                path: '/api/auth/google',
                query: {
                    origin: window.location.origin,
                    returnUrl: '/admin/users?page=2',
                    prompt: 'select_account',
                },
            });
            // `/` on the admin host is the guarded console: it would sign straight back in.
            expect(onLogout).not.toHaveBeenCalled();
            expect(navigate).not.toHaveBeenCalled();
            expect(h.auth.status()).toBe('signed-out');
        });

        it('returns to the URL it is given', async () => {
            const h = harness();
            await h.signIn();

            h.auth.switchAccount('/admin');

            expect(h.leftFor().query['returnUrl']).toBe('/admin');
        });

        it('waits for the server to confirm the logout before leaving', async () => {
            const h = harness();
            await h.signIn();
            const answer = new Subject<unknown>();
            h.logout.mockReturnValueOnce(answer);

            h.auth.switchAccount();
            expect(h.auth.logoutState()).toBe('signing-out');
            expect(h.redirect).not.toHaveBeenCalled();

            answer.next(undefined);
            expect(h.redirect).toHaveBeenCalledOnce();
        });

        it('leaves on a 401 too: the server holds no session to clear', async () => {
            const h = harness();
            await h.signIn();
            h.logout.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 401 })));

            h.auth.switchAccount();

            expect(h.leftFor().query['prompt']).toBe('select_account');
        });

        it.each([0, 500, 503])('stays put, still signed in, when the logout fails with %s', async status => {
            const onSwitchAccount = vi.fn();
            const h = harness({ onSwitchAccount });
            await h.signIn();
            h.logout.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status })));
            const navigate = vi.spyOn(h.router, 'navigate');

            h.auth.switchAccount();

            expect(h.redirect).not.toHaveBeenCalled();
            expect(onSwitchAccount).not.toHaveBeenCalled();
            expect(navigate).not.toHaveBeenCalled();
            expect(h.auth.logoutState()).toBe('failed');
            expect(h.auth.status()).toBe('signed-in');
            expect(h.auth.account()).toEqual({ id: 7, name: 'Ada', email: 'ada@example.com' });
        });

        it('runs onSwitchAccount instead of the redirect flow, in an injection context', async () => {
            let injected: Router | undefined;
            const onSwitchAccount = vi.fn((_returnUrl: string) => (injected = inject(Router)));
            const onLogout = vi.fn();
            const h = harness({ onSwitchAccount, onLogout });
            await h.signIn();
            await h.router.navigateByUrl('/play');

            h.auth.switchAccount();

            expect(onSwitchAccount).toHaveBeenCalledExactlyOnceWith('/play');
            expect(injected).toBe(h.router);
            expect(h.redirect).not.toHaveBeenCalled();
            expect(onLogout).not.toHaveBeenCalled();
        });
    });

    describe('account', () => {
        it('is the signed-in user\'s id, name and email, or null', async () => {
            const h = harness();
            expect(h.auth.account()).toBeNull();

            await h.signIn();
            expect(h.auth.account()).toEqual({ id: 7, name: 'Ada', email: 'ada@example.com' });

            h.auth.logout();
            expect(h.auth.account()).toBeNull();
        });

        it('announces another tab\'s switch on accountChanged$', async () => {
            const h = harness();
            await h.signIn();
            const changes: SessionAccountChange[] = [];
            h.auth.accountChanged$.subscribe(change => changes.push(change));

            localStorage.setItem(SESSION_ACCOUNT_KEY, JSON.stringify({ id: 9 }));
            window.dispatchEvent(new StorageEvent('storage', { key: SESSION_ACCOUNT_KEY }));
            h.requests.at(-1)!.next(OTHER);

            expect(changes).toEqual([
                {
                    previous: { id: 7, name: 'Ada', email: 'ada@example.com' },
                    account: { id: 9, name: 'Bea', email: 'bea@example.com' },
                },
            ]);
            expect(h.auth.account()?.email).toBe('bea@example.com');
        });
    });
});

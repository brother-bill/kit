import { PLATFORM_ID, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, provideRouter } from '@angular/router';
import { ApiAvailabilityService } from '@singularity/ngx-utils';
import type { ApiAvailabilityState } from '@singularity/ngx-utils';
import { Subject, of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { vi } from 'vitest';
import type { AuthConfig } from './auth-config.token';
import { AUTH_CONFIG } from './auth-config.token';
import type { AuthSnapshot, CurrentUser, SessionAccountChange } from './session-store';
import {
    SESSION_ACCOUNT_KEY,
    SessionStore,
    injectSessionStore,
    provideSessionEndpoints,
    sessionAccountOf,
} from './session-store';

const ADA: CurrentUser = { id: 7, email: 'ada@example.com', name: 'Ada', created_at: '' };
const BEA: CurrentUser = { id: 9, email: 'bea@example.com', name: 'Bea', created_at: '' };
const account = (user: CurrentUser) => ({ id: user.id, name: user.name, email: user.email });

const fail = (request: Pick<Subject<never>, 'error'>, status: number) =>
    request.error(new HttpErrorResponse({ status }));

/**
 * What another tab of this origin does to the shared key: write it, then the
 * browser fires `storage` in every OTHER tab (never in the writer, so this
 * page's own writes reach nobody here).
 */
function otherTabWrites(id: number | null): void {
    if (id === null) localStorage.removeItem(SESSION_ACCOUNT_KEY);
    else localStorage.setItem(SESSION_ACCOUNT_KEY, JSON.stringify({ id }));
    window.dispatchEvent(new StorageEvent('storage', { key: SESSION_ACCOUNT_KEY }));
}

const storedKey = () => localStorage.getItem(SESSION_ACCOUNT_KEY);

/** The store over endpoints the spec answers by hand. */
function harness(config: Partial<AuthConfig> = {}, platform = 'browser') {
    const state = signal<ApiAvailabilityState>('available');
    const requests: Subject<CurrentUser | null>[] = [];
    const currentUser = vi.fn(() => {
        const request = new Subject<CurrentUser | null>();
        requests.push(request);
        return request;
    });
    const refresh = vi.fn((): Observable<unknown> => of({}));
    const logout = vi.fn((): Observable<unknown> => of(null));
    TestBed.configureTestingModule({
        providers: [
            provideRouter([]),
            { provide: PLATFORM_ID, useValue: platform },
            { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '/api', ...config } },
            { provide: ApiAvailabilityService, useValue: { state } },
            provideSessionEndpoints<CurrentUser>(() => ({ currentUser, refresh, logout })),
        ],
    });
    const store = TestBed.runInInjectionContext(() => injectSessionStore<CurrentUser>());
    const snapshots: AuthSnapshot[] = [];
    store.authResolved$.subscribe(snapshot => snapshots.push(snapshot));
    const changes: SessionAccountChange[] = [];
    store.accountChanged$.subscribe(change => changes.push(change));
    /** The latest request, answered. */
    const answer = (user: CurrentUser | null) => requests.at(-1)!.next(user);
    return { store, state, requests, currentUser, refresh, logout, snapshots, changes, answer };
}

describe('SessionStore account', () => {
    beforeEach(() => {
        // Clear first: jsdom schedules a clear()'s storage event on a timer.
        localStorage.clear();
        vi.useFakeTimers();
    });
    afterEach(() => {
        TestBed.resetTestingModule();
        vi.useRealTimers();
        localStorage.clear();
    });

    describe('the account signal', () => {
        it('is null until a user is published, then their id, name and email', () => {
            const h = harness();
            expect(h.store.account()).toBeNull();
            h.store.init();
            expect(h.store.account()).toBeNull();

            h.answer(ADA);

            expect(h.store.account()).toEqual(account(ADA));
        });

        it('follows a republished user, and is null once signed out', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);

            h.store.updateUser(of({ ...ADA, name: 'Ada L.' })).subscribe();
            expect(h.store.account()).toEqual({ ...account(ADA), name: 'Ada L.' });

            h.store.logout();
            expect(h.store.account()).toBeNull();
        });

        it('keeps the account through an outage', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);

            h.store.restore();
            fail(h.requests.at(-1)!, 503);

            expect(h.store.status()).toBe('unreachable');
            expect(h.store.account()).toEqual(account(ADA));
        });

        it('reads id, name and email from any user type, and nothing without an id', () => {
            expect(sessionAccountOf({ id: 'u-1', email: 'a@b.c' })).toEqual({
                id: 'u-1',
                name: null,
                email: 'a@b.c',
            });
            expect(sessionAccountOf({ login: 'bro' })).toBeNull();
            expect(sessionAccountOf(null)).toBeNull();
        });
    });

    describe('the shared key', () => {
        it('names the account the server answered, never more than its id', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);
            expect(storedKey()).toBe(JSON.stringify({ id: 7 }));
        });

        it('is removed when the server answers signed out, and on logout', () => {
            const h = harness();
            localStorage.setItem(SESSION_ACCOUNT_KEY, JSON.stringify({ id: 7 }));
            h.store.init();
            fail(h.requests[0], 401);
            expect(storedKey()).toBeNull();

            h.store.restore();
            h.answer(ADA);
            h.store.logout();
            expect(storedKey()).toBeNull();
        });

        it('is left alone by an outage: an outage never says signed out', () => {
            const h = harness();
            localStorage.setItem(SESSION_ACCOUNT_KEY, JSON.stringify({ id: 7 }));
            h.store.init();
            fail(h.requests[0], 0);
            expect(storedKey()).toBe(JSON.stringify({ id: 7 }));
        });

        it('is not written on the server', () => {
            const h = harness({}, 'server');
            h.store.init();
            expect(storedKey()).toBeNull();
            otherTabWrites(9);
            expect(h.currentUser).not.toHaveBeenCalled();
        });
    });

    describe('another tab changing the account', () => {
        it('restores when another tab signs in as someone else, then announces the new account', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);

            otherTabWrites(9);

            expect(h.currentUser).toHaveBeenCalledTimes(2);
            expect(h.store.status()).toBe('restoring');
            expect(h.changes).toEqual([]);

            let seenAtChange: AuthSnapshot | undefined;
            h.store.accountChanged$.subscribe(() => (seenAtChange = h.snapshots.at(-1)));
            h.answer(BEA);

            expect(h.changes).toEqual([{ previous: account(ADA), account: account(BEA) }]);
            // Announced after the new user is published and settled.
            expect(seenAtChange).toEqual({ isSignedIn: true, user: BEA });
            expect(h.store.account()).toEqual(account(BEA));
        });

        it('publishes signed out when another tab signed out, and says so', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);

            otherTabWrites(null);
            fail(h.requests.at(-1)!, 401);

            expect(h.store.status()).toBe('signed-out');
            expect(h.snapshots.at(-1)).toEqual({ isSignedIn: false, user: null });
            expect(h.changes).toEqual([{ previous: account(ADA), account: null }]);
        });

        it('notices a sign-in in another tab while this one is signed out', () => {
            const h = harness();
            h.store.init();
            fail(h.requests[0], 401);

            otherTabWrites(7);
            h.answer(ADA);

            expect(h.changes).toEqual([{ previous: null, account: account(ADA) }]);
        });

        it('does nothing when the key names the account this page already holds', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);

            otherTabWrites(7);
            window.dispatchEvent(new StorageEvent('storage', { key: 'some-other-key' }));

            expect(h.currentUser).toHaveBeenCalledOnce();
            expect(h.store.status()).toBe('signed-in');
        });

        it('restores when the storage is cleared, and announces nothing if the account is the same', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);

            localStorage.removeItem(SESSION_ACCOUNT_KEY);
            window.dispatchEvent(new StorageEvent('storage', { key: null }));
            expect(h.currentUser).toHaveBeenCalledTimes(2);
            h.answer(ADA);

            expect(h.changes).toEqual([]);
            expect(storedKey()).toBe(JSON.stringify({ id: 7 }));
        });

        it('never publishes signed out through an outage, and announces once an answer arrives', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);

            otherTabWrites(null);
            fail(h.requests.at(-1)!, 503);

            expect(h.store.status()).toBe('unreachable');
            expect(h.store.account()).toEqual(account(ADA));
            expect(h.changes).toEqual([]);
            expect(storedKey()).toBeNull(); // the other tab's write, untouched

            vi.advanceTimersByTime(5_000);
            fail(h.requests.at(-1)!, 401);

            expect(h.store.status()).toBe('signed-out');
            expect(h.changes).toEqual([{ previous: account(ADA), account: null }]);
        });

        it('keeps the account it held first across several changes before the answer', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);

            otherTabWrites(9);
            otherTabWrites(null);
            otherTabWrites(9);
            h.answer(BEA);

            expect(h.changes).toEqual([{ previous: account(ADA), account: account(BEA) }]);
        });

        it('leaves this page\'s own sign-in to answer for itself, and announces nothing for it', async () => {
            const h = harness();
            h.store.init();
            fail(h.requests[0], 401);
            const request = new Subject<string>();

            const signedIn = h.store.signIn(request);
            otherTabWrites(7);
            expect(h.currentUser).toHaveBeenCalledOnce();
            request.next('cookies set');
            request.complete();
            await signedIn;
            otherTabWrites(9);
            expect(h.currentUser).toHaveBeenCalledTimes(2);
            h.answer(ADA);

            expect(h.store.account()).toEqual(account(ADA));
            expect(h.changes).toEqual([]);

            // Once the sign-in has its answer, another tab's change counts again.
            otherTabWrites(9);
            h.answer(BEA);
            expect(h.changes).toEqual([{ previous: account(ADA), account: account(BEA) }]);
        });

        it('announces nothing for this page\'s own logout', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);
            otherTabWrites(9);

            h.store.logout();

            expect(h.store.status()).toBe('signed-out');
            expect(h.changes).toEqual([]);
        });

        it('announces what an app\'s re-check finds, but not the first restore', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);
            expect(h.changes).toEqual([]);

            h.store.restore();
            h.answer(BEA);

            expect(h.changes).toEqual([{ previous: account(ADA), account: account(BEA) }]);
        });

        it('stops listening once destroyed', () => {
            const h = harness();
            h.store.init();
            h.answer(ADA);

            TestBed.inject(SessionStore).ngOnDestroy();
            otherTabWrites(9);

            expect(h.currentUser).toHaveBeenCalledOnce();
        });
    });

    describe('logoutThen', () => {
        it('runs next in an injection context instead of onLogout or the navigation to /', () => {
            const onLogout = vi.fn();
            const h = harness({ onLogout });
            const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
            const ended = vi.fn();
            h.store.sessionEnded$.subscribe(ended);
            h.store.init();
            h.answer(ADA);
            let injected: Router | undefined;
            const next = vi.fn(() => (injected = inject(Router)));

            h.store.logoutThen(next);

            expect(next).toHaveBeenCalledOnce();
            expect(injected).toBe(TestBed.inject(Router));
            expect(onLogout).not.toHaveBeenCalled();
            expect(navigate).not.toHaveBeenCalled();
            expect(ended).toHaveBeenCalledExactlyOnceWith('logout');
            expect(h.store.status()).toBe('signed-out');
            expect(h.store.logoutState()).toBe('idle');
        });

        it('runs next only once the server has answered', () => {
            const h = harness();
            const answer = new Subject<unknown>();
            h.logout.mockReturnValueOnce(answer);
            h.store.init();
            h.answer(ADA);
            const next = vi.fn();

            h.store.logoutThen(next);
            expect(h.store.logoutState()).toBe('signing-out');
            expect(next).not.toHaveBeenCalled();

            answer.next(null);
            expect(next).toHaveBeenCalledOnce();
        });

        it('runs next on a 401: the server holds no session to clear', () => {
            const h = harness();
            h.logout.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 401 })));
            h.store.init();
            h.answer(ADA);
            const next = vi.fn();

            h.store.logoutThen(next);

            expect(next).toHaveBeenCalledOnce();
            expect(h.store.status()).toBe('signed-out');
        });

        it.each([0, 500, 503])('runs nothing and stays signed in when the logout fails with %s', status => {
            const onLogout = vi.fn();
            const h = harness({ onLogout });
            h.logout.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status })));
            h.store.init();
            h.answer(ADA);
            const next = vi.fn();

            h.store.logoutThen(next);

            expect(next).not.toHaveBeenCalled();
            expect(onLogout).not.toHaveBeenCalled();
            expect(h.store.logoutState()).toBe('failed');
            expect(h.store.status()).toBe('signed-in');
            expect(h.store.account()).toEqual(account(ADA));
        });
    });
});

import { inject, PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
    HttpClient,
    HttpContext,
    HttpErrorResponse,
    provideHttpClient,
    withInterceptors,
} from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService as GeneratedAuthService } from '@singularity/contracts/angular';
import { ApiAvailabilityService } from '@singularity/ngx-utils';
import type { ApiAvailabilityState } from '@singularity/ngx-utils';
import { firstValueFrom, of, Subject, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { vi } from 'vitest';
import type { AuthConfig } from './auth-config.token';
import { AUTH_CONFIG } from './auth-config.token';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import type { AuthSnapshot } from './session-store';
import {
    injectSessionStore,
    provideSessionEndpoints,
    SessionStore,
    SKIP_SESSION_REFRESH,
} from './session-store';

/** A user type that is not api-time's, as another app's endpoint answers it. */
interface BotUser {
    login: string;
}

const BOT: BotUser = { login: 'bro' };
const fail = (request: Pick<Subject<never>, 'error'>, status: number) =>
    request.error(new HttpErrorResponse({ status }));

/** The store over endpoints the spec answers by hand. */
function harness(config: Partial<AuthConfig> = {}, platform = 'browser') {
    const state = signal<ApiAvailabilityState>('available');
    const requests: Subject<BotUser | null>[] = [];
    const currentUser = vi.fn(() => {
        const request = new Subject<BotUser | null>();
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
            provideSessionEndpoints<BotUser>(() => ({ currentUser, refresh, logout })),
        ],
    });
    const store = TestBed.runInInjectionContext(() => injectSessionStore<BotUser>());
    const snapshots: AuthSnapshot<BotUser>[] = [];
    store.authResolved$.subscribe(snapshot => snapshots.push(snapshot));
    return { store, state, requests, currentUser, refresh, logout, snapshots };
}

describe('SessionStore', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        sessionStorage.clear();
    });
    afterEach(() => {
        TestBed.resetTestingModule();
        vi.useRealTimers();
    });

    it('is restoring until the first answer', () => {
        const h = harness();
        expect(h.store.status()).toBe('restoring');
        h.store.init();
        expect(h.store.status()).toBe('restoring');
        expect(h.snapshots).toEqual([]);
    });

    it('answers signed-in with the user the endpoint returns', () => {
        const h = harness();
        h.store.init();
        h.requests[0].next(BOT);
        expect(h.store.status()).toBe('signed-in');
        expect(h.snapshots).toEqual([{ isSignedIn: true, user: BOT }]);
    });

    it('answers signed-out on a 401, and retries nothing', () => {
        const h = harness();
        h.store.init();
        fail(h.requests[0], 401);
        expect(h.store.status()).toBe('signed-out');
        expect(h.snapshots).toEqual([{ isSignedIn: false, user: null }]);
        vi.advanceTimersByTime(120_000);
        expect(h.requests).toHaveLength(1);
    });

    it.each([0, 500, 502, 503])(
        'is unreachable on %s, never signed-out, and retries until the API answers',
        status => {
            const h = harness();
            h.store.init();
            TestBed.tick();
            fail(h.requests[0], status);
            expect(h.store.status()).toBe('unreachable');
            expect(h.snapshots).toEqual([]);

            // The retry ladder keeps it unreachable, not restoring, between attempts.
            vi.advanceTimersByTime(5_000);
            expect(h.requests).toHaveLength(2);
            expect(h.store.status()).toBe('unreachable');
            fail(h.requests[1], status);
            vi.advanceTimersByTime(15_000);
            expect(h.requests).toHaveLength(3);

            h.requests[2].next(BOT);
            expect(h.store.status()).toBe('signed-in');
            expect(h.snapshots).toEqual([{ isSignedIn: true, user: BOT }]);
        },
    );

    it('waits out an outage without retrying, then restores as soon as availability returns', () => {
        const h = harness();
        h.store.init();
        TestBed.tick();
        h.state.set('outage');
        TestBed.tick();
        fail(h.requests[0], 503);
        vi.advanceTimersByTime(300_000);
        expect(h.requests).toHaveLength(1);
        expect(h.store.status()).toBe('unreachable');
        expect(h.snapshots).toEqual([]);

        h.state.set('available');
        TestBed.tick();
        expect(h.requests).toHaveLength(2);
        fail(h.requests[1], 401);
        expect(h.store.status()).toBe('signed-out');
        expect(h.snapshots).toEqual([{ isSignedIn: false, user: null }]);
    });

    it('keeps a signed-in user through an outage on a later restore', async () => {
        const h = harness();
        h.store.init();
        h.requests[0].next(BOT);
        const attempt = h.store.signIn(of('ok'));
        await expect(attempt).resolves.toBe('ok');
        expect(h.store.status()).toBe('restoring');
        fail(h.requests[1], 0);
        expect(h.store.status()).toBe('unreachable');
        expect(await firstValueFrom(h.store.currentUser$)).toEqual(BOT);
        expect(await firstValueFrom(h.store.isSignedIn$)).toBe(true);
        // Still one snapshot: the outage published nothing, signed out least of all.
        expect(h.snapshots).toEqual([{ isSignedIn: true, user: BOT }]);
    });

    it('ignores a stale answer once a newer restore has started', () => {
        const h = harness();
        h.store.init();
        h.store.restore();
        expect(h.requests).toHaveLength(2);
        h.requests[0].next({ login: 'stale' });
        fail(h.requests[0], 401);
        expect(h.store.status()).toBe('restoring');
        expect(h.snapshots).toEqual([]);
        h.requests[1].next(BOT);
        expect(h.snapshots).toEqual([{ isSignedIn: true, user: BOT }]);
    });

    it('ignores a stale outage once a newer restore has started', () => {
        const h = harness();
        h.store.init();
        h.store.restore();
        fail(h.requests[0], 502);
        expect(h.store.status()).toBe('restoring');
        vi.advanceTimersByTime(120_000);
        expect(h.requests).toHaveLength(2);
    });

    it('restores and refreshes through the endpoints it is given', () => {
        const h = harness();
        h.store.init();
        expect(h.currentUser).toHaveBeenCalledOnce();
        h.requests[0].next(BOT);
        h.store.refresh().subscribe();
        expect(h.refresh).toHaveBeenCalledOnce();
        // The keep-alive renews through them too.
        vi.advanceTimersByTime(10 * 60 * 1000);
        expect(h.refresh).toHaveBeenCalledTimes(2);
    });

    describe('refresh', () => {
        it('is lazy: nothing is sent until subscribed', () => {
            const h = harness();
            h.store.refresh();
            expect(h.refresh).not.toHaveBeenCalled();
        });

        it('sends one request for callers that overlap, and a new one once it settles', () => {
            const h = harness();
            const first = new Subject<unknown>();
            const second = new Subject<unknown>();
            h.refresh.mockReturnValueOnce(first).mockReturnValueOnce(second);
            const answers: unknown[] = [];

            h.store.refresh().subscribe(answer => answers.push(['a', answer]));
            h.store.refresh().subscribe(answer => answers.push(['b', answer]));
            expect(h.refresh).toHaveBeenCalledOnce();

            first.next('renewed');
            first.complete();
            expect(answers).toEqual([
                ['a', 'renewed'],
                ['b', 'renewed'],
            ]);

            h.store.refresh().subscribe(answer => answers.push(['c', answer]));
            expect(h.refresh).toHaveBeenCalledTimes(2);
            second.next('again');
            expect(answers.at(-1)).toEqual(['c', 'again']);
        });

        it('hands a failure to every caller, then tries afresh', () => {
            const h = harness();
            const refused = new Subject<unknown>();
            h.refresh.mockReturnValueOnce(refused);
            const failures: unknown[] = [];

            h.store.refresh().subscribe({ error: (e: unknown) => failures.push(e) });
            h.store.refresh().subscribe({ error: (e: unknown) => failures.push(e) });
            fail(refused, 401);

            expect(failures).toHaveLength(2);
            expect(failures[0]).toBe(failures[1]);
            expect(failures[0]).toMatchObject({ status: 401 });
            expect(h.refresh).toHaveBeenCalledOnce();

            h.store.refresh().subscribe();
            expect(h.refresh).toHaveBeenCalledTimes(2);
        });

        it('keeps running when a caller unsubscribes, for the others and for the cookies', () => {
            const h = harness();
            const renewal = new Subject<unknown>();
            h.refresh.mockReturnValueOnce(renewal);
            const answers: unknown[] = [];

            h.store.refresh().subscribe().unsubscribe();
            h.store.refresh().subscribe(answer => answers.push(answer));
            expect(h.refresh).toHaveBeenCalledOnce();
            expect(renewal.observed).toBe(true);

            renewal.next('renewed');
            expect(answers).toEqual(['renewed']);
        });
    });

    describe('keep-alive', () => {
        const KEEP_ALIVE_MS = 10 * 60 * 1000;

        /** Signed in as BOT, with the next keep-alive refresh answered by the spec. */
        function signedIn(config: Partial<AuthConfig> = {}) {
            const h = harness(config);
            const renewal = new Subject<unknown>();
            h.refresh.mockReturnValueOnce(renewal);
            const ended = vi.fn();
            h.store.sessionEnded$.subscribe(ended);
            h.store.init();
            TestBed.tick();
            h.requests[0].next(BOT);
            vi.advanceTimersByTime(KEEP_ALIVE_MS);
            expect(h.refresh).toHaveBeenCalledOnce();
            return { ...h, renewal, ended };
        }

        it('signs out when the server refuses the refresh token, and stops renewing', () => {
            const onSessionExpired = vi.fn();
            const h = signedIn({ onSessionExpired });

            fail(h.renewal, 401);

            expect(h.store.status()).toBe('signed-out');
            expect(h.snapshots.at(-1)).toEqual({ isSignedIn: false, user: null });
            expect(h.ended).toHaveBeenCalledExactlyOnceWith('expired');
            expect(onSessionExpired).toHaveBeenCalledOnce();
            vi.advanceTimersByTime(3 * KEEP_ALIVE_MS);
            expect(h.refresh).toHaveBeenCalledOnce();
            expect(h.requests).toHaveLength(1);
        });

        it.each([0, 500, 503])(
            'is unreachable on %s, keeps the user, and retries until the API answers',
            async status => {
                const h = signedIn();

                fail(h.renewal, status);

                expect(h.store.status()).toBe('unreachable');
                expect(h.ended).not.toHaveBeenCalled();
                expect(await firstValueFrom(h.store.currentUser$)).toEqual(BOT);
                // Guards keep the answer they had: no new snapshot, signed out least of all.
                expect(h.snapshots).toEqual([{ isSignedIn: true, user: BOT }]);

                // The restore's retry ladder, asking who is signed in.
                vi.advanceTimersByTime(5_000);
                expect(h.requests).toHaveLength(2);
                fail(h.requests[1], status);
                expect(h.store.status()).toBe('unreachable');
                vi.advanceTimersByTime(15_000);
                expect(h.requests).toHaveLength(3);
                // No renewal while the session is unconfirmed.
                expect(h.refresh).toHaveBeenCalledOnce();

                h.requests[2].next(BOT);
                expect(h.store.status()).toBe('signed-in');
                expect(h.snapshots.at(-1)).toEqual({ isSignedIn: true, user: BOT });

                // Renewing again once the session is confirmed.
                vi.advanceTimersByTime(KEEP_ALIVE_MS);
                expect(h.refresh).toHaveBeenCalledTimes(2);
            },
        );

        it('retries at once when availability returns, and signs out if the session is gone', () => {
            const h = signedIn();
            h.state.set('outage');
            TestBed.tick();

            fail(h.renewal, 0);
            vi.advanceTimersByTime(300_000);
            expect(h.requests).toHaveLength(1);
            expect(h.store.status()).toBe('unreachable');

            h.state.set('available');
            TestBed.tick();
            expect(h.requests).toHaveLength(2);
            fail(h.requests[1], 401);
            expect(h.store.status()).toBe('signed-out');
            expect(h.snapshots.at(-1)).toEqual({ isSignedIn: false, user: null });
        });

        it('ignores a renewal that fails after a logout has ended the session', () => {
            const h = signedIn();
            h.store.logout();
            expect(h.store.status()).toBe('signed-out');

            fail(h.renewal, 503);

            expect(h.store.status()).toBe('signed-out');
            vi.advanceTimersByTime(120_000);
            expect(h.requests).toHaveLength(1);
        });

        it('renews again after a logout and a new sign-in in the same page', async () => {
            const h = signedIn();
            h.renewal.complete();
            h.store.logout();
            vi.advanceTimersByTime(3 * KEEP_ALIVE_MS);
            expect(h.refresh).toHaveBeenCalledOnce();

            await h.store.signIn(of('cookies set'));
            h.requests[1].next(BOT);
            expect(h.store.status()).toBe('signed-in');

            vi.advanceTimersByTime(KEEP_ALIVE_MS);
            expect(h.refresh).toHaveBeenCalledTimes(2);
        });

        it('does not renew while a restore has no answer', () => {
            const h = harness();
            h.store.init();
            vi.advanceTimersByTime(KEEP_ALIVE_MS);
            expect(h.refresh).not.toHaveBeenCalled();
        });
    });

    describe('expireSession', () => {
        it('publishes signed-out, ends the session and runs onSessionExpired', () => {
            const onSessionExpired = vi.fn();
            const h = harness({ onSessionExpired });
            const ended = vi.fn();
            h.store.sessionEnded$.subscribe(ended);
            h.store.init();
            h.requests[0].next(BOT);

            h.store.expireSession();

            expect(h.store.status()).toBe('signed-out');
            expect(h.snapshots.at(-1)).toEqual({ isSignedIn: false, user: null });
            expect(ended).toHaveBeenCalledExactlyOnceWith('expired');
            expect(onSessionExpired).toHaveBeenCalledOnce();
        });

        it('changes nothing for someone who was never signed in', () => {
            const onSessionExpired = vi.fn();
            const h = harness({ onSessionExpired });
            h.store.init();
            fail(h.requests[0], 401);
            const before = [...h.snapshots];

            h.store.expireSession();

            expect(h.snapshots).toEqual(before);
            expect(onSessionExpired).not.toHaveBeenCalled();
        });

        it('leaves a running restore to answer for itself', async () => {
            const onSessionExpired = vi.fn();
            const h = harness({ onSessionExpired });
            h.store.init();
            h.requests[0].next(BOT);
            await h.store.signIn(of(undefined));

            h.store.expireSession();

            expect(h.store.status()).toBe('restoring');
            expect(onSessionExpired).not.toHaveBeenCalled();
            h.requests[1].next(BOT);
            expect(h.store.status()).toBe('signed-in');
        });
    });

    describe('logout', () => {
        it('publishes signed-out, stops renewing, and navigates to / by default', () => {
            const h = harness();
            const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
            const ended = vi.fn();
            h.store.sessionEnded$.subscribe(ended);
            h.store.init();
            h.requests[0].next(BOT);

            h.store.logout();

            expect(h.logout).toHaveBeenCalledOnce();
            expect(h.store.status()).toBe('signed-out');
            expect(h.snapshots.at(-1)).toEqual({ isSignedIn: false, user: null });
            expect(ended).toHaveBeenCalledExactlyOnceWith('logout');
            expect(navigate).toHaveBeenCalledExactlyOnceWith(['/']);
            vi.advanceTimersByTime(60 * 60 * 1000);
            expect(h.refresh).not.toHaveBeenCalled();
        });

        it('runs onLogout instead of navigating when it is configured', () => {
            const onLogout = vi.fn(() => TestBed.inject(Router));
            const h = harness({ onLogout });
            const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
            h.store.init();
            h.requests[0].next(BOT);

            h.store.logout();

            expect(onLogout).toHaveBeenCalledOnce();
            expect(navigate).not.toHaveBeenCalled();
            expect(h.store.status()).toBe('signed-out');
        });

        it('is signing-out until the server answers, then idle', () => {
            const h = harness();
            const answer = new Subject<unknown>();
            h.logout.mockReturnValueOnce(answer);
            h.store.init();
            h.requests[0].next(BOT);
            expect(h.store.logoutState()).toBe('idle');

            h.store.logout();
            expect(h.store.logoutState()).toBe('signing-out');
            expect(h.store.status()).toBe('signed-in');

            answer.next(null);
            expect(h.store.logoutState()).toBe('idle');
            expect(h.store.status()).toBe('signed-out');
        });

        // The cookies survive a logout the server never answered: a reload would sign
        // back in, so the store must not claim signed out (a shared computer's next user
        // would inherit the session) and says the logout failed instead.
        it.each([0, 500, 502, 503])(
            'fails visibly on %s: still signed in, still renewing, nowhere navigated',
            status => {
                const onLogout = vi.fn();
                const h = harness({ onLogout });
                const ended = vi.fn();
                h.store.sessionEnded$.subscribe(ended);
                h.logout.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status })));
                h.store.init();
                h.requests[0].next(BOT);

                h.store.logout();

                expect(h.store.logoutState()).toBe('failed');
                expect(h.store.status()).toBe('signed-in');
                expect(h.snapshots).toEqual([{ isSignedIn: true, user: BOT }]);
                expect(ended).not.toHaveBeenCalled();
                expect(onLogout).not.toHaveBeenCalled();
                vi.advanceTimersByTime(10 * 60 * 1000);
                expect(h.refresh).toHaveBeenCalledOnce();
            },
        );

        it('can be tried again after a failure, and clears the failure when it goes through', () => {
            const onLogout = vi.fn();
            const h = harness({ onLogout });
            h.logout.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
            h.store.init();
            h.requests[0].next(BOT);
            h.store.logout();
            expect(h.store.logoutState()).toBe('failed');

            h.store.logout();

            expect(h.logout).toHaveBeenCalledTimes(2);
            expect(h.store.logoutState()).toBe('idle');
            expect(h.store.status()).toBe('signed-out');
            expect(onLogout).toHaveBeenCalledOnce();
        });

        it('clears a failure once the session ends some other way', () => {
            const h = harness();
            h.logout.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
            h.store.init();
            h.requests[0].next(BOT);
            h.store.logout();
            expect(h.store.logoutState()).toBe('failed');

            h.store.expireSession();

            expect(h.store.status()).toBe('signed-out');
            expect(h.store.logoutState()).toBe('idle');
        });

        it('completes on a 401: the server holds no session to clear', () => {
            const onLogout = vi.fn();
            const h = harness({ onLogout });
            const ended = vi.fn();
            h.store.sessionEnded$.subscribe(ended);
            h.logout.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 401 })));
            h.store.init();
            h.requests[0].next(BOT);

            h.store.logout();

            expect(h.store.logoutState()).toBe('idle');
            expect(h.store.status()).toBe('signed-out');
            expect(ended).toHaveBeenCalledExactlyOnceWith('logout');
            expect(onLogout).toHaveBeenCalledOnce();
        });
    });

    it('settles as signed-out on the server without asking anyone', () => {
        const h = harness({}, 'server');
        h.store.init();
        expect(h.store.status()).toBe('signed-out');
        expect(h.snapshots).toEqual([{ isSignedIn: false, user: null }]);
        expect(h.currentUser).not.toHaveBeenCalled();
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe('authInterceptor with custom session endpoints', () => {
    afterEach(() => {
        TestBed.inject(HttpTestingController).verify();
        TestBed.resetTestingModule();
    });

    /** An app whose session is not api-time's, over the real HttpClient. */
    function setup() {
        const onSessionExpired = vi.fn();
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withInterceptors([authInterceptor])),
                provideHttpClientTesting(),
                provideRouter([]),
                { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '/api', onSessionExpired } },
                provideSessionEndpoints<BotUser>(() => {
                    const http = inject(HttpClient);
                    return {
                        currentUser: () => http.get<BotUser>('/api/me'),
                        refresh: () =>
                            http.post('/api/session/renew', null, {
                                context: new HttpContext().set(SKIP_SESSION_REFRESH, true),
                            }),
                        logout: () => http.post('/api/session/end', null),
                    };
                }),
            ],
        });
        return { http: TestBed.inject(HttpTestingController), onSessionExpired };
    }

    it('restores and refreshes through them, with no request to api-time', async () => {
        const h = setup();
        const store = TestBed.runInInjectionContext(() => injectSessionStore<BotUser>());
        store.init();
        h.http.expectOne('/api/me').flush(BOT);
        expect(store.status()).toBe('signed-in');

        const things = firstValueFrom(TestBed.inject(HttpClient).get('/api/things'));
        h.http.expectOne('/api/things').flush(null, { status: 401, statusText: 'Unauthorized' });
        h.http.expectOne('/api/session/renew').flush({});
        h.http.expectOne('/api/things').flush({ ok: true });

        expect(await things).toEqual({ ok: true });
        h.http.expectNone(request => request.url.includes('/auth/'));
        store.ngOnDestroy();
    });

    it('ends the session when their refresh is refused, without refreshing the refresh', async () => {
        const h = setup();
        const store = TestBed.runInInjectionContext(() => injectSessionStore<BotUser>());
        store.init();
        h.http.expectOne('/api/me').flush(BOT);

        const things = firstValueFrom(TestBed.inject(HttpClient).get('/api/things')).catch(
            (error: unknown) => error,
        );
        h.http.expectOne('/api/things').flush(null, { status: 401, statusText: 'Unauthorized' });
        h.http.expectOne('/api/session/renew').flush(null, { status: 401, statusText: 'Unauthorized' });

        expect(await things).toMatchObject({ status: 401 });
        expect(store.status()).toBe('signed-out');
        expect(h.onSessionExpired).toHaveBeenCalledOnce();
        store.ngOnDestroy();
    });

    it('answers two parallel 401s with one refresh, then retries both', async () => {
        const h = setup();
        const store = TestBed.runInInjectionContext(() => injectSessionStore<BotUser>());
        store.init();
        h.http.expectOne('/api/me').flush(BOT);
        const http = TestBed.inject(HttpClient);

        const things = firstValueFrom(http.get('/api/things'));
        const others = firstValueFrom(http.get('/api/others'));
        h.http.expectOne('/api/things').flush(null, { status: 401, statusText: 'Unauthorized' });
        h.http.expectOne('/api/others').flush(null, { status: 401, statusText: 'Unauthorized' });
        h.http.expectOne('/api/session/renew').flush({});
        h.http.expectOne('/api/things').flush({ ok: 'things' });
        h.http.expectOne('/api/others').flush({ ok: 'others' });

        expect(await things).toEqual({ ok: 'things' });
        expect(await others).toEqual({ ok: 'others' });
        store.ngOnDestroy();
    });

    it('ends the session once when the one refresh two 401s share is refused', async () => {
        const h = setup();
        const store = TestBed.runInInjectionContext(() => injectSessionStore<BotUser>());
        store.init();
        h.http.expectOne('/api/me').flush(BOT);
        const http = TestBed.inject(HttpClient);
        const settle = (url: string) =>
            firstValueFrom(http.get(url)).catch((error: unknown) => error);

        const things = settle('/api/things');
        const others = settle('/api/others');
        h.http.expectOne('/api/things').flush(null, { status: 401, statusText: 'Unauthorized' });
        h.http.expectOne('/api/others').flush(null, { status: 401, statusText: 'Unauthorized' });
        h.http
            .expectOne('/api/session/renew')
            .flush(null, { status: 401, statusText: 'Unauthorized' });

        expect(await things).toMatchObject({ status: 401 });
        expect(await others).toMatchObject({ status: 401 });
        expect(store.status()).toBe('signed-out');
        expect(h.onSessionExpired).toHaveBeenCalledOnce();
        store.ngOnDestroy();
    });

    // The cookies are httpOnly, so only the server can end the session: a logout it
    // never received leaves the user signed in, and says so (see SessionStore.logout).
    it('keeps the user signed in, and says the logout failed, when it is sent offline', () => {
        const h = setup();
        const store = TestBed.runInInjectionContext(() => injectSessionStore<BotUser>());
        store.init();
        h.http.expectOne('/api/me').flush(BOT);

        store.logout();
        expect(store.logoutState()).toBe('signing-out');
        h.http.expectOne('/api/session/end').error(new ProgressEvent('error'));

        expect(store.logoutState()).toBe('failed');
        expect(store.status()).toBe('signed-in');

        store.logout();
        h.http.expectOne('/api/session/end').flush(null);
        expect(store.logoutState()).toBe('idle');
        expect(store.status()).toBe('signed-out');
        store.ngOnDestroy();
    });

    it('ends the session once when the keep-alive refresh is refused', () => {
        vi.useFakeTimers();
        try {
            const h = setup();
            const store = TestBed.runInInjectionContext(() => injectSessionStore<BotUser>());
            store.init();
            h.http.expectOne('/api/me').flush(BOT);

            vi.advanceTimersByTime(10 * 60 * 1000);
            h.http
                .expectOne('/api/session/renew')
                .flush(null, { status: 401, statusText: 'Unauthorized' });

            expect(store.status()).toBe('signed-out');
            expect(h.onSessionExpired).toHaveBeenCalledOnce();
            store.ngOnDestroy();
        } finally {
            vi.useRealTimers();
        }
    });
});

describe('AuthService over the store', () => {
    afterEach(() => TestBed.resetTestingModule());

    function setup(response: Observable<unknown>) {
        const requests: Subject<unknown>[] = [];
        const authenticateWithGoogleIdToken = vi.fn(() => response);
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideRouter([]),
                { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '' } },
                {
                    provide: GeneratedAuthService,
                    useValue: {
                        authenticateWithGoogleIdToken,
                        getCurrentUser: () => {
                            const request = new Subject<unknown>();
                            requests.push(request);
                            return request;
                        },
                    },
                },
            ],
        });
        return { auth: TestBed.inject(AuthService), authenticateWithGoogleIdToken, requests };
    }

    it.each(['linked', 'link_mismatch'] as const)(
        'resolves signInWithIdToken to authResult %s when asked for it, and keeps no token',
        async authResult => {
            const h = setup(of({ accessToken: 'access', refreshToken: 'refresh', authResult }));

            const result = await h.auth.signInWithIdToken('id', { includeAuthResult: true });

            expect(result).toBe(authResult);
            expect(h.authenticateWithGoogleIdToken).toHaveBeenCalledExactlyOnceWith({
                googleIdTokenRequest: { idToken: 'id', includeAuthResult: true },
            });
            expect(h.requests).toHaveLength(1);
            expect(localStorage.length).toBe(0);
            expect(sessionStorage.length).toBe(0);
        },
    );

    it('resolves to undefined when the sign-in confirmed nothing', async () => {
        const h = setup(of({ accessToken: 'access', refreshToken: 'refresh' }));
        expect(await h.auth.signInWithIdToken('id', { includeAuthResult: true })).toBeUndefined();
    });

    it('resolves to undefined, and does not ask, without includeAuthResult', async () => {
        const h = setup(of({ accessToken: 'a', refreshToken: 'r', authResult: 'linked' }));
        expect(await h.auth.signInWithIdToken('id')).toBeUndefined();
        expect(h.authenticateWithGoogleIdToken).toHaveBeenCalledExactlyOnceWith({
            googleIdTokenRequest: { idToken: 'id' },
        });
    });

    it('shares the store’s state and status', async () => {
        const h = setup(of({}));
        const store = TestBed.inject(SessionStore);
        await h.auth.initAuth();
        expect(h.auth.isInitialized$).toBe(store.isInitialized$);
        h.requests[0].next({ id: 1, email: '', name: '', created_at: '' });
        expect(h.auth.status()).toBe('signed-in');
        expect(store.status()).toBe('signed-in');
        h.auth.ngOnDestroy();
    });
});

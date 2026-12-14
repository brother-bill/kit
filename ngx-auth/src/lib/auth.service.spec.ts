import { PLATFORM_ID, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import type { HttpContext, HttpRequest } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthApi } from './auth-api';
import { ApiAvailabilityService } from '@singularity/ngx-utils';
import type { ApiAvailabilityState } from '@singularity/ngx-utils';
import type { AuthIdentity, PendingLink } from '@singularity/auth-contract';
import type { Observable } from 'rxjs';
import { firstValueFrom, of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { AUTH_CONFIG } from './auth-config.token';
import { AUTH_BROWSER_REDIRECT } from './auth-redirect.token';
import { AuthService } from './auth.service';
import { AuthGuard } from './guards/auth.guard';
import { SESSION_ACCOUNT_KEY, SKIP_SESSION_REFRESH, SessionStore } from './session-store';
import type { AuthSnapshot, CurrentUser, GoogleSignInAuthResult } from './auth.service';

const USER: CurrentUser = { id: 7, email: 'user@example.com', name: 'User', created_at: '' };

/**
 * `signIn` runs a sign-in request through the store as the app's own sign-in
 * flow would (one whose answer sets the session cookies), by default the
 * `authentication` given here.
 */
function harness(platform = 'browser', authentication: Observable<unknown> = of('cookies set')) {
    const state = signal<ApiAvailabilityState>('available');
    const requests: Subject<CurrentUser>[] = [];
    const getCurrentUser = vi.fn(() => {
        const request = new Subject<CurrentUser>();
        requests.push(request);
        return request;
    });
    const authenticateWithGoogleIdToken = vi.fn(() => of({}));
    TestBed.configureTestingModule({
        providers: [
            provideHttpClient(),
            provideRouter([]),
            { provide: PLATFORM_ID, useValue: platform },
            { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '' } },
            { provide: ApiAvailabilityService, useValue: { state } },
            {
                provide: AuthApi,
                useValue: {
                    getCurrentUser,
                    logout: () => of(undefined),
                    authenticateWithGoogleIdToken,
                },
            },
        ],
    });
    const auth = TestBed.inject(AuthService);
    const store = TestBed.inject(SessionStore);
    const signIn = (request: Observable<unknown> = authentication) => store.signIn(request);
    const snapshots: AuthSnapshot[] = [];
    auth.authResolved$.subscribe(snapshot => snapshots.push(snapshot));
    return { auth, state, requests, snapshots, getCurrentUser, signIn, authenticateWithGoogleIdToken };
}
const fail = (request: Subject<CurrentUser>, status: number) =>
    request.error(new HttpErrorResponse({ status }));
const flush = () => TestBed.tick();

/** Everything in web storage, to show it holds no credential. */
function webStorage() {
    const read = (storage: Storage) =>
        Object.fromEntries(
            Array.from({ length: storage.length }, (_, i) => storage.key(i) as string).map(key => [
                key,
                storage.getItem(key),
            ]),
        );
    return { local: read(localStorage), session: read(sessionStorage) };
}

describe('AuthService restoration', () => {
    beforeEach(() => {
        // Clear first: jsdom's clear() of a non-empty Storage schedules its
        // storage event with setTimeout, which fake timers would count as the
        // service's own (see the server test below).
        sessionStorage.clear();
        localStorage.clear();
        vi.useFakeTimers();
    });
    afterEach(() => {
        TestBed.resetTestingModule();
        vi.useRealTimers();
    });

    it.each([0, 403, 502, 503, 530])(
        'keeps status %s unresolved and restores on recovery',
        async status => {
            const h = harness();
            await h.auth.initAuth();
            flush();
            h.state.set('outage');
            flush();
            fail(h.requests[0], status);
            expect(h.snapshots).toEqual([]);
            h.state.set('available');
            flush();
            expect(h.requests).toHaveLength(2);
            h.requests[1].next(USER);
            expect(h.snapshots.at(-1)).toEqual({ isSignedIn: true, user: USER });
        },
    );
    it('recovery can definitively resolve signed out', async () => {
        const h = harness();
        await h.auth.initAuth();
        flush();
        h.state.set('offline');
        flush();
        fail(h.requests[0], 502);
        h.state.set('available');
        flush();
        fail(h.requests[1], 401);
        expect(h.snapshots.at(-1)).toEqual({ isSignedIn: false, user: null });
        vi.advanceTimersByTime(120_000);
        expect(h.requests).toHaveLength(2);
    });
    it('uses capped backoff when health remains available, with no seed retry', async () => {
        const h = harness();
        await h.auth.initAuth();
        fail(h.requests[0], 502);
        flush();
        expect(h.requests).toHaveLength(1);
        for (const delay of [5000, 15000, 30000, 60000, 60000]) {
            const count = h.requests.length;
            vi.advanceTimersByTime(delay - 1);
            expect(h.requests).toHaveLength(count);
            vi.advanceTimersByTime(1);
            expect(h.requests).toHaveLength(count + 1);
            fail(h.requests.at(-1)!, 530);
        }
        expect(h.snapshots).toEqual([]);
    });
    it('schedules fallback when a failed request sees checking but recovery coalesces', async () => {
        const h = harness();
        await h.auth.initAuth();
        flush();
        h.state.set('checking');
        fail(h.requests[0], 502);
        h.state.set('available');
        flush();
        expect(h.requests).toHaveLength(1);
        vi.advanceTimersByTime(5000);
        expect(h.requests).toHaveLength(2);
        h.requests[1].next(USER);
    });

    it('retries after coalesced health transitions and resets backoff after a definitive result', async () => {
        const h = harness();
        await h.auth.initAuth();
        flush();
        fail(h.requests[0], 502);
        // Signals may collapse a successful probe's checking/available transitions.
        h.state.set('checking');
        h.state.set('available');
        flush();
        expect(h.requests).toHaveLength(1);
        vi.advanceTimersByTime(5000);
        fail(h.requests[1], 502);
        vi.advanceTimersByTime(15000);
        h.requests[2].next(USER);
        await h.signIn();
        fail(h.requests[3], 502);
        vi.advanceTimersByTime(4999);
        expect(h.requests).toHaveLength(4);
        vi.advanceTimersByTime(1);
        expect(h.requests).toHaveLength(5);
        h.requests[4].next(USER);
    });

    it('accelerates a timer on recovery without overlapping or duplicate requests', async () => {
        const h = harness();
        await h.auth.initAuth();
        flush();
        fail(h.requests[0], 502);
        h.state.set('checking');
        flush();
        h.state.set('available');
        flush();
        expect(h.requests).toHaveLength(2);
        h.state.set('available');
        flush();
        h.state.set('outage');
        flush();
        h.state.set('available');
        flush();
        vi.advanceTimersByTime(60_000);
        expect(h.requests).toHaveLength(2);
        h.requests[1].next(USER);
    });
    it.each(['checking', 'offline', 'outage'] as const)('waits while health is %s', async state => {
        const h = harness();
        await h.auth.initAuth();
        flush();
        fail(h.requests[0], 502);
        h.state.set(state);
        flush();
        vi.advanceTimersByTime(120_000);
        expect(h.requests).toHaveLength(1);
    });
    it('suppresses settled replay during a second failed restore and keeps the known user', async () => {
        const h = harness();
        await h.auth.initAuth();
        h.requests[0].next(USER);
        await h.signIn();
        fail(h.requests[1], 502);
        const later = vi.fn();
        h.auth.authResolved$.subscribe(later);
        expect(h.auth.isInitialized$.value).toBe(true);
        expect(later).not.toHaveBeenCalled();
        h.auth.currentUser$.subscribe(user => expect(user).toEqual(USER)).unsubscribe();
        vi.advanceTimersByTime(5000);
        h.requests[2].next(USER);
        expect(later).toHaveBeenCalledWith({ isSignedIn: true, user: USER });
    });
    describe('a failed sign-in', () => {
        it.each(['signed in', 'signed out', 'pending'] as const)(
            'restores a %s session after rejection and waits through transient failures',
            async initial => {
                const authentication = new Subject<unknown>();
                const h = harness('browser', authentication);
                await h.auth.initAuth();
                flush();
                if (initial === 'signed in') h.requests[0].next(USER);
                else if (initial === 'signed out') fail(h.requests[0], 401);
                else fail(h.requests[0], 502);
                const previousSnapshots = h.snapshots.length;
                const attempt = h.signIn();
                const failure = new HttpErrorResponse({ status: 503 });
                const rejection = expect(attempt).rejects.toBe(failure);
                const verdict = vi.fn();
                TestBed.runInInjectionContext(() => AuthGuard().subscribe(verdict));
                authentication.error(failure);
                await rejection;
                expect(h.requests).toHaveLength(2);
                expect(verdict).not.toHaveBeenCalled();
                expect(h.snapshots).toHaveLength(previousSnapshots);
                h.state.set('outage');
                flush();
                fail(h.requests[1], 530);
                h.auth.currentUser$
                    .subscribe(user => expect(user).toEqual(initial === 'signed in' ? USER : null))
                    .unsubscribe();
                expect(verdict).not.toHaveBeenCalled();
                h.state.set('available');
                flush();
                expect(h.requests).toHaveLength(3);
                h.requests[2].next(USER);
                expect(verdict).toHaveBeenCalledExactlyOnceWith(true);
                expect(h.snapshots.at(-1)).toEqual({ isSignedIn: true, user: USER });
            },
        );

        it.each(['signed in', 'signed out', 'pending'] as const)(
            'can definitively restore signed out after rejection from %s',
            async initial => {
                const authentication = new Subject<unknown>();
                const h = harness('browser', authentication);
                await h.auth.initAuth();
                if (initial === 'signed in') h.requests[0].next(USER);
                else if (initial === 'signed out') fail(h.requests[0], 401);
                const attempt = h.signIn();
                const failure = new HttpErrorResponse({ status: 401 });
                const rejection = expect(attempt).rejects.toBe(failure);
                authentication.error(failure);
                await rejection;
                const verdict = vi.fn();
                TestBed.runInInjectionContext(() => AuthGuard().subscribe(verdict));
                expect(verdict).not.toHaveBeenCalled();
                h.requests[0].next(USER); // A cancelled restore cannot settle the session.
                expect(verdict).not.toHaveBeenCalled();
                fail(h.requests[1], 401);
                expect(h.snapshots.at(-1)).toEqual({ isSignedIn: false, user: null });
                expect(TestBed.inject(Router).serializeUrl(verdict.mock.calls[0][0])).toBe('/');
            },
        );

        it.each(['superseded', 'logout', 'destroy'] as const)(
            'propagates a late rejection without changing state after %s',
            async action => {
                const authentication = new Subject<unknown>();
                const h = harness('browser', authentication);
                await h.auth.initAuth();
                const attempt = h.signIn();
                const failure = new HttpErrorResponse({ status: 502 });
                const rejection = expect(attempt).rejects.toBe(failure);
                if (action === 'superseded') {
                    await h.signIn(of('new cookies'));
                    h.requests[1].next({ ...USER, id: 9 });
                } else if (action === 'logout') h.auth.logout();
                else h.auth.ngOnDestroy();
                const previousSnapshots = [...h.snapshots];
                const requestCount = h.requests.length;
                authentication.error(failure);
                await rejection;
                vi.advanceTimersByTime(120_000);
                expect(h.requests).toHaveLength(requestCount);
                expect(h.snapshots).toEqual(previousSnapshots);
            },
        );
    });

    it('keeps an ID-token sign-in out of web storage', async () => {
        const h = harness();
        await h.auth.initAuth();
        await h.auth.signInWithIdToken('id');
        h.requests[1].next(USER);
        expect(h.authenticateWithGoogleIdToken).toHaveBeenCalledExactlyOnceWith({ idToken: 'id' });
        expect(h.snapshots.at(-1)).toEqual({ isSignedIn: true, user: USER });
        // The session is the httpOnly cookies the API set; the body carries
        // no tokens. Web storage holds the account's id for the other tabs
        // and nothing else.
        expect(webStorage()).toEqual({ local: { [SESSION_ACCOUNT_KEY]: '{"id":7}' }, session: {} });
    });
    it('refreshes through the session cookies, sending no token in the body', () => {
        const h = harness();
        const refreshToken = vi.fn((_context?: HttpContext) => of({}));
        (TestBed.inject(AuthApi) as unknown as Record<string, unknown>)[
            'refreshToken'
        ] = refreshToken;
        localStorage.setItem('refreshToken', 'left-over');
        h.auth.refreshToken().subscribe();
        expect(refreshToken).toHaveBeenCalledOnce();
        // Marked, so a refused refresh is not answered with another one.
        expect(refreshToken.mock.calls[0][0]?.get(SKIP_SESSION_REFRESH)).toBe(true);
    });
    it('drops a superseded response', async () => {
        const h = harness();
        await h.auth.initAuth();
        await h.signIn();
        h.requests[0].next(USER);
        expect(h.snapshots).toEqual([]);
        h.requests[1].next({ ...USER, id: 9 });
        expect(h.snapshots.at(-1)?.user?.id).toBe(9);
    });
    it.each(['logout', 'destroy'] as const)('cancels pending work on %s', async action => {
        const h = harness();
        await h.auth.initAuth();
        flush();
        fail(h.requests[0], 502);
        if (action === 'logout') h.auth.logout();
        else h.auth.ngOnDestroy();
        vi.advanceTimersByTime(120_000);
        h.state.set('outage');
        flush();
        h.state.set('available');
        flush();
        expect(h.requests).toHaveLength(1);
        if (action === 'logout') expect(h.snapshots.at(-1)?.isSignedIn).toBe(false);
    });
    it.each(['logout', 'destroy'] as const)(
        'invalidates an in-flight response on %s',
        async action => {
            const h = harness();
            await h.auth.initAuth();
            if (action === 'logout') h.auth.logout();
            else h.auth.ngOnDestroy();
            h.requests[0].next(USER);
            expect(h.snapshots.some(s => s.isSignedIn)).toBe(false);
        },
    );
    // Audit CT-11: nothing writes `authReturnUrl`, so the restore no longer
    // reads it: a value any script on the origin could plant must not steer
    // the first navigation after sign-in. A flow's return URL travels through
    // the API (`returnUrl` on the browser flow), never web storage.
    it('ignores an authReturnUrl left in sessionStorage when the restore succeeds', async () => {
        const h = harness();
        const router = TestBed.inject(Router);
        const navigateByUrl = vi.spyOn(router, 'navigateByUrl');
        const navigate = vi.spyOn(router, 'navigate');
        sessionStorage.setItem('authReturnUrl', '/admin?ticket=7');
        await h.auth.initAuth();
        fail(h.requests[0], 502);
        vi.advanceTimersByTime(5000);
        h.requests[1].next(USER);
        expect(h.snapshots.at(-1)).toEqual({ isSignedIn: true, user: USER });
        expect(navigateByUrl).not.toHaveBeenCalled();
        expect(navigate).not.toHaveBeenCalled();
        expect(sessionStorage.getItem('authReturnUrl')).toBe('/admin?ticket=7');
    });
    it('initializes on the server without requests, timers or recovery monitoring', async () => {
        const h = harness('server');
        await h.auth.initAuth();
        expect(h.snapshots.at(-1)?.isSignedIn).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
        h.state.set('outage');
        flush();
        h.state.set('available');
        flush();
        expect(h.getCurrentUser).not.toHaveBeenCalled();
    });
});

describe('AuthService', () => {
    let service: AuthService;
    let http: HttpTestingController;

    beforeEach(() => {
        // An earlier spec's signed-in session leaves its account id behind.
        localStorage.clear();
        sessionStorage.clear();
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '/api' } },
            ],
        });
        service = TestBed.inject(AuthService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        TestBed.resetTestingModule();
        http.verify();
        vi.useRealTimers();
    });

    it('should be created with the real auth routes client', () => {
        expect(service).toBeTruthy();
        expect(TestBed.inject(AuthApi)).toBeInstanceOf(AuthApi);
        http.expectNone(() => true);
    });

    // Audit CT-02: the SSE token was read only by ngx-utils' deleted
    // SseConnectionService. Every stream authenticates with the session cookie
    // (`resumableEventSource` in ngx-utils), so no token is minted or cached.
    it('has no SSE token client', () => {
        expect('getSseToken' in service).toBe(false);
        expect('refreshSseToken' in service).toBe(false);
    });

    // Bearer mode (tokens in localStorage) and `getAccessToken` are gone
    // (audit LIB-01, CT-11): the session is the httpOnly cookies alone.
    it('has no token accessor', () => {
        expect('getAccessToken' in service).toBe(false);
        http.expectNone(() => true);
    });

    // The session's default endpoints are api-time's auth routes (ngx-auth's
    // copies of @singularity/auth-contract's, auth-routes.ts), at apiBaseUrl.
    it('refreshes with an empty POST to /auth/refresh, marked for the interceptor', () => {
        service.refreshToken().subscribe();
        const refresh = http.expectOne('/api/auth/refresh');
        expect(refresh.request.method).toBe('POST');
        expect(refresh.request.body).toEqual({});
        expect(refresh.request.context.get(SKIP_SESSION_REFRESH)).toBe(true);
        refresh.flush({});
    });

    it('logs out with a bodiless POST to /auth/logout', () => {
        service.logout();
        const logout = http.expectOne('/api/auth/logout');
        expect(logout.request.method).toBe('POST');
        expect(logout.request.body).toBeNull();
        logout.flush(null, { status: 204, statusText: 'No Content' });
    });

    // NOT uncalled: pmd-online (a submodule, outside this tree's grep) signs
    // in with its Google Identity Services credential through
    // `signInWithIdToken(idToken, { includeAuthResult: true })` and imports
    // `GoogleSignInAuthResult`, in
    // apps/pmd-online/src/app/core/services/auth/pmd-auth.service.ts.
    // #1585 (audit CT-11) removed both as dead code and broke that build.
    it('signs in with a Google ID token for pmd-online through its route', async () => {
        await service.initAuth();
        http.expectOne(request => request.url.endsWith('/auth/current-user')).flush(null, {
            status: 401,
            statusText: 'Unauthorized',
        });
        const result: Promise<GoogleSignInAuthResult | undefined> = service.signInWithIdToken(
            'gis-credential',
            { includeAuthResult: true },
        );
        const signIn = http.expectOne(request => request.url.endsWith('/auth/google/id-token'));
        expect(signIn.request.method).toBe('POST');
        expect(signIn.request.body).toEqual({ idToken: 'gis-credential', includeAuthResult: true });
        signIn.flush({ authResult: 'linked' });
        await vi.waitFor(() =>
            http.expectOne(request => request.url.endsWith('/auth/current-user')).flush(USER),
        );
        expect(await result).toBe('linked');
        expect(webStorage()).toEqual({ local: { [SESSION_ACCOUNT_KEY]: '{"id":7}' }, session: {} });
    });

    it('restores through the real HTTP client after a sign-in fails', async () => {
        vi.useFakeTimers();
        await service.initAuth();
        http.expectOne(request => request.url.endsWith('/auth/current-user')).flush(USER);
        TestBed.tick();
        await vi.advanceTimersByTimeAsync(0);
        const attempt = TestBed.inject(SessionStore).signIn(
            TestBed.inject(HttpClient).post('/api/sign-in', { credential: 'invalid' }),
        );
        const rejected = attempt.catch((error: unknown) => error);
        const verdict = vi.fn();
        TestBed.runInInjectionContext(() => AuthGuard().subscribe(verdict));
        http.expectOne('/api/sign-in').flush(
            { message: 'temporarily unavailable' },
            { status: 502, statusText: 'Bad Gateway' },
        );
        expect(await rejected).toMatchObject({ status: 502 });
        expect(verdict).not.toHaveBeenCalled();
        http.expectOne(request => request.url.endsWith('/auth/current-user')).flush(null, {
            status: 503,
            statusText: 'Service Unavailable',
        });
        service.currentUser$.subscribe(user => expect(user).toEqual(USER)).unsubscribe();
        expect(verdict).not.toHaveBeenCalled();
        vi.advanceTimersByTime(5000);
        http.expectOne(request => request.url.endsWith('/auth/current-user')).flush(USER);
        expect(verdict).toHaveBeenCalledExactlyOnceWith(true);
    });

    it('runs no refresh timer for a visitor who is signed out', async () => {
        vi.useFakeTimers();
        await service.initAuth();
        http.expectOne(request => request.url.endsWith('/auth/current-user')).flush(null);
        TestBed.tick();
        await vi.advanceTimersByTimeAsync(0);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('clears its refresh timer when the injector is destroyed', async () => {
        vi.useFakeTimers();
        await service.initAuth();
        http.expectOne(request => request.url.endsWith('/auth/current-user')).flush(USER);
        // Recovery monitoring schedules Angular effect work; settle that work
        // before counting the service's long-lived refresh interval.
        TestBed.tick();
        await vi.advanceTimersByTimeAsync(0);
        expect(vi.getTimerCount()).toBe(1);

        TestBed.resetTestingModule();

        expect(vi.getTimerCount()).toBe(0);
    });
});

describe('AuthService identities', () => {
    let service: AuthService;
    let http: HttpTestingController;
    let router: Router;
    let redirect: ReturnType<typeof vi.fn<(url: string) => void>>;

    const TWITCH: AuthIdentity = {
        provider: 'twitch',
        displayName: 'Bro',
        email: null,
        emailVerified: false,
        linkedAt: '2026-10-01T00:00:00.000Z',
    };
    const GOOGLE: AuthIdentity = {
        provider: 'google',
        displayName: 'User',
        email: 'user@example.com',
        emailVerified: true,
        linkedAt: '2026-09-01T00:00:00.000Z',
    };
    const PENDING: PendingLink = {
        provider: 'twitch',
        displayName: 'Bro',
        existingProviders: ['google'],
        emailHint: 'u•••@example.com',
        expiresAt: '2026-10-13T00:15:00.000Z',
    };
    const url = (path: string) => (request: HttpRequest<unknown>) => request.url.endsWith(path);

    beforeEach(() => {
        redirect = vi.fn<(url: string) => void>();
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([{ path: '**', children: [] }]),
                { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '/api' } },
                { provide: AUTH_BROWSER_REDIRECT, useValue: redirect },
            ],
        });
        service = TestBed.inject(AuthService);
        http = TestBed.inject(HttpTestingController);
        router = TestBed.inject(Router);
    });

    afterEach(() => {
        TestBed.resetTestingModule();
        http.verify();
        vi.useRealTimers();
    });

    async function signIn(user: CurrentUser = { ...USER, identities: [GOOGLE, TWITCH] }) {
        await service.initAuth();
        http.expectOne(url('/auth/current-user')).flush(user);
        TestBed.tick();
    }

    it.each([
        ['signInWithTwitch', () => service.signInWithTwitch(), '/api/auth/twitch'],
        ['signInWithGoogle', () => service.signInWithGoogle(), '/api/auth/google'],
        ['linkProvider(twitch)', () => service.linkProvider('twitch'), '/api/auth/twitch/link'],
        ['linkProvider(google)', () => service.linkProvider('google'), '/api/auth/google/link'],
        ['linkProvider(discord)', () => service.linkProvider('discord'), '/api/auth/discord/link'],
    ])('%s leaves for the flow with origin and the current route', async (_, start, path) => {
        await router.navigateByUrl('/settings?tab=sign-in');

        start();

        expect(redirect).toHaveBeenCalledOnce();
        const target = new URL(redirect.mock.calls[0][0], 'http://placeholder');
        expect(target.pathname).toBe(path);
        expect(Object.fromEntries(target.searchParams)).toEqual({
            origin: window.location.origin,
            returnUrl: '/settings?tab=sign-in',
        });
        http.expectNone(() => true);
    });

    it('signInWithGoogle returns to the URL it is given rather than the current route', async () => {
        await router.navigateByUrl('/settings?tab=sign-in');

        service.signInWithGoogle('/admin/cli-login?code=ABCD-EFGH');

        expect(redirect).toHaveBeenCalledOnce();
        const target = new URL(redirect.mock.calls[0][0], 'http://placeholder');
        expect(target.pathname).toBe('/api/auth/google');
        expect(Object.fromEntries(target.searchParams)).toEqual({
            origin: window.location.origin,
            returnUrl: '/admin/cli-login?code=ABCD-EFGH',
        });
    });

    it('unlinkProvider sends nothing until subscribed, then republishes the user it returns', async () => {
        await signIn();
        const unlinked: CurrentUser = { ...USER, identities: [GOOGLE] };
        const published: (CurrentUser | null)[] = [];
        service.currentUser$.subscribe(user => published.push(user));

        const unlink = service.unlinkProvider('twitch');
        http.expectNone(url('/auth/identities/twitch'));
        let result: CurrentUser | undefined;
        unlink.subscribe(user => (result = user));
        const request = http.expectOne(url('/auth/identities/twitch'));
        expect(request.request.method).toBe('DELETE');
        request.flush(unlinked);

        expect(result).toEqual(unlinked);
        expect(published.at(-1)).toEqual(unlinked);
        expect(published).toHaveLength(2);
        expect(await firstValueFrom(service.isSignedIn$)).toBe(true);
    });

    it('unlinkProvider passes a refusal through and keeps the published user', async () => {
        const user = { ...USER, identities: [TWITCH] };
        await signIn(user);
        const error = vi.fn();

        service.unlinkProvider('twitch').subscribe({ error });
        http.expectOne(url('/auth/identities/twitch')).flush(
            { code: 'last_identity', message: 'the only way left to sign in' },
            { status: 409, statusText: 'Conflict' },
        );

        expect(error).toHaveBeenCalledOnce();
        expect(error.mock.calls[0][0]).toMatchObject({ status: 409, error: { code: 'last_identity' } });
        expect(await firstValueFrom(service.currentUser$)).toEqual(user);
    });

    it('unlinkProvider does not republish over a sign-out that happened meanwhile', async () => {
        await signIn();

        service.unlinkProvider('twitch').subscribe();
        const unlink = http.expectOne(url('/auth/identities/twitch'));
        service.logout();
        http.expectOne(url('/auth/logout')).flush(null);
        unlink.flush({ ...USER, identities: [GOOGLE] });

        expect(await firstValueFrom(service.currentUser$)).toBeNull();
    });

    it('getAuthProviders reads which providers are switched on, lazily', async () => {
        const providers = service.getAuthProviders();
        http.expectNone(url('/auth/providers'));

        const result = firstValueFrom(providers);
        http.expectOne(url('/auth/providers')).flush({ google: true, twitch: false });

        expect(await result).toEqual({ google: true, twitch: false });
    });

    it('getPendingLink returns the pending link, lazily', async () => {
        const pending = service.getPendingLink();
        http.expectNone(url('/auth/link/pending'));

        const result = firstValueFrom(pending);
        const request = http.expectOne(url('/auth/link/pending'));
        expect(request.request.method).toBe('GET');
        request.flush(PENDING);

        expect(await result).toEqual(PENDING);
    });

    it('getPendingLink answers null when nothing is pending', async () => {
        const result = firstValueFrom(service.getPendingLink());
        http.expectOne(url('/auth/link/pending')).flush(
            { message: 'Nothing is pending' },
            { status: 404, statusText: 'Not Found' },
        );

        expect(await result).toBeNull();
    });

    it('getPendingLink passes other failures through', async () => {
        const result = firstValueFrom(service.getPendingLink()).catch((error: unknown) => error);
        http.expectOne(url('/auth/link/pending')).flush(null, {
            status: 502,
            statusText: 'Bad Gateway',
        });

        expect(await result).toMatchObject({ status: 502 });
    });

    it.each([
        [204, 'No Content'],
        [404, 'Not Found'],
    ])('cancelPendingLink completes on %s, lazily', async (status, statusText) => {
        const cancel = service.cancelPendingLink();
        http.expectNone(url('/auth/link/pending'));

        const next = vi.fn();
        const error = vi.fn();
        const complete = vi.fn();
        cancel.subscribe({ next, error, complete });
        const request = http.expectOne(url('/auth/link/pending'));
        expect(request.request.method).toBe('DELETE');
        request.flush(null, { status, statusText });

        expect(next).toHaveBeenCalledExactlyOnceWith(undefined);
        expect(error).not.toHaveBeenCalled();
        expect(complete).toHaveBeenCalledOnce();
    });

    it('cancelPendingLink passes other failures through', async () => {
        const error = vi.fn();
        service.cancelPendingLink().subscribe({ error });
        http.expectOne(url('/auth/link/pending')).flush(null, {
            status: 500,
            statusText: 'Internal Server Error',
        });

        expect(error).toHaveBeenCalledWith(expect.objectContaining({ status: 500 }));
    });

    it('initAuth makes no request beyond restoring the session', async () => {
        vi.useFakeTimers();
        http.expectNone(() => true);

        await service.initAuth();
        http.expectOne(url('/auth/current-user')).flush({ ...USER, identities: [GOOGLE] });
        TestBed.tick();
        await vi.advanceTimersByTimeAsync(0);

        expect(http.match(() => true)).toEqual([]);
        expect((await firstValueFrom(service.currentUser$))?.identities).toEqual([GOOGLE]);
    });
});

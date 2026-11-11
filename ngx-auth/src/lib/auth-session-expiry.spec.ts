import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { Routes } from '@angular/router';
import type { CanActivateFn } from '@angular/router';
import { provideRouter, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import type { AuthConfig } from './auth-config.token';
import { AUTH_CONFIG } from './auth-config.token';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';
import type { AuthSnapshot, CurrentUser } from './auth.service';
import { AuthGuard } from './guards/auth.guard';
import { leaveGuardedRoutesOnExpiry } from './guards/route-guarded-by';

const USER: CurrentUser = { id: 7, email: 'user@example.com', name: 'User', created_at: '' };
const UNAUTHORIZED = { status: 401, statusText: 'Unauthorized' };

@Component({ template: '' })
class StubPageComponent {}

/** A second guarded area, with its own way out. */
const supportGuard: CanActivateFn = () => true;

const ROUTES: Routes = [
    { path: '', component: StubPageComponent },
    { path: 'minecraft', component: StubPageComponent },
    { path: 'report', component: StubPageComponent },
    { path: 'support', canActivate: [supportGuard], component: StubPageComponent },
    { path: 'support-admin', canActivate: [AuthGuard, supportGuard], component: StubPageComponent },
    { path: 'account', canActivate: [AuthGuard], component: StubPageComponent },
    {
        path: 'settings',
        canActivateChild: [AuthGuard],
        children: [{ path: 'profile', component: StubPageComponent }],
    },
];

/** What a consumer that leaves guarded pages on expiry would configure. */
const leaveGuardedPages = leaveGuardedRoutesOnExpiry(AuthGuard);

/**
 * The real service, guard, interceptor and router, with only the HTTP backend
 * faked: the path a 401 takes on a page load through to where the user ends up.
 */
function setup(config: Partial<AuthConfig> = {}) {
    TestBed.configureTestingModule({
        providers: [
            provideHttpClient(withInterceptors([authInterceptor])),
            provideHttpClientTesting(),
            provideRouter(ROUTES),
            { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '', ...config } },
        ],
    });
    const auth = TestBed.inject(AuthService);
    const router = TestBed.inject(Router);
    const http = TestBed.inject(HttpTestingController);
    const snapshots: AuthSnapshot[] = [];
    auth.authResolved$.subscribe(snapshot => snapshots.push(snapshot));
    return { auth, router, http, snapshots };
}

const currentUser = (http: HttpTestingController) =>
    http.expectOne(request => request.url.endsWith('/auth/current-user'));
const refresh = (http: HttpTestingController) =>
    http.expectOne(request => request.url.endsWith('/auth/refresh'));
const settle = () => new Promise(resolve => setTimeout(resolve, 0));

/** Signs USER in on `url`, as a page load with a live session does. */
async function signedInAt(h: ReturnType<typeof setup>, url: string): Promise<void> {
    await h.auth.initAuth();
    const navigation = h.router.navigateByUrl(url);
    currentUser(h.http).flush(USER);
    expect(await navigation).toBe(true);
    expect(h.router.url).toBe(url);
}

describe('a refused session refresh', () => {
    afterEach(() => {
        TestBed.inject(HttpTestingController).verify();
        TestBed.inject(AuthService).ngOnDestroy();
        TestBed.resetTestingModule();
    });

    it('leaves a logged-out visitor on the public page they loaded', async () => {
        const onSessionExpired = vi.fn();
        const h = setup({ onSessionExpired });
        await h.auth.initAuth();
        expect(await h.router.navigateByUrl('/minecraft')).toBe(true);
        const navigations = vi.fn();
        h.router.events.subscribe(navigations);

        currentUser(h.http).flush(null, UNAUTHORIZED);
        refresh(h.http).flush(null, UNAUTHORIZED);
        await settle();

        expect(h.router.url).toBe('/minecraft');
        expect(navigations).not.toHaveBeenCalled();
        expect(h.snapshots).toEqual([{ isSignedIn: false, user: null }]);
        expect(onSessionExpired).not.toHaveBeenCalled();
    });

    it("still ends a logged-out deep link to a guarded page at the guard's destination", async () => {
        const h = setup();
        await h.auth.initAuth();
        const navigation = h.router.navigateByUrl('/account');
        await settle();

        currentUser(h.http).flush(null, UNAUTHORIZED);
        refresh(h.http).flush(null, UNAUTHORIZED);
        await navigation;

        expect(h.router.url).toBe('/');
    });

    it('retries the original request after a successful refresh', async () => {
        const h = setup();
        await h.auth.initAuth();
        const navigation = h.router.navigateByUrl('/account');
        await settle();

        currentUser(h.http).flush(null, UNAUTHORIZED);
        refresh(h.http).flush({});
        currentUser(h.http).flush(USER);

        expect(await navigation).toBe(true);
        expect(h.router.url).toBe('/account');
        expect(h.snapshots.at(-1)).toEqual({ isSignedIn: true, user: USER });
    });

    describe('for a signed-in user', () => {
        async function expireOn(h: ReturnType<typeof setup>, url: string): Promise<void> {
            await signedInAt(h, url);
            const request = firstValueFrom(TestBed.inject(HttpClient).get('/api/things'));
            const rejected = request.catch((error: unknown) => error);
            h.http.expectOne('/api/things').flush(null, UNAUTHORIZED);
            refresh(h.http).flush(null, UNAUTHORIZED);
            expect(await rejected).toMatchObject({ status: 401 });
            await settle();
        }

        it('publishes signed out and, unconfigured, navigates nowhere', async () => {
            const h = setup();
            await expireOn(h, '/account');

            expect(h.router.url).toBe('/account');
            expect(h.snapshots.at(-1)).toEqual({ isSignedIn: false, user: null });
        });

        it('hands over to onSessionExpired once, after signed out is published', async () => {
            const seen: AuthSnapshot[][] = [];
            const h = setup({ onSessionExpired: () => seen.push([...h.snapshots]) });
            await expireOn(h, '/minecraft');

            expect(seen).toHaveLength(1);
            expect(seen[0].at(-1)).toEqual({ isSignedIn: false, user: null });
        });

        it.each([
            ['/account', '/'],
            ['/settings/profile', '/'],
            ['/minecraft', '/minecraft'],
        ])('lets a consumer leave guarded pages only: %s ends at %s', async (url, end) => {
            const h = setup({ onSessionExpired: leaveGuardedPages });
            await expireOn(h, url);

            expect(h.router.url).toBe(end);
        });

        it.each([
            ['/support-admin', '/', 'the first listed exit whose guard covers it'],
            ['/support', '/report', "its own exit's destination"],
            ['/settings/profile', '/', 'a bare guard: "/"'],
            ['/minecraft', '/minecraft', 'nowhere: no listed guard covers it'],
        ])('with several exits, leaves %s for %s (%s)', async (url, end) => {
            const h = setup({
                onSessionExpired: leaveGuardedRoutesOnExpiry(AuthGuard, {
                    guard: supportGuard,
                    redirectTo: '/report',
                }),
            });
            await expireOn(h, url);

            expect(h.router.url).toBe(end);
        });
    });

    it('leaves a session restore still running to publish its own answer', async () => {
        const onSessionExpired = vi.fn();
        const h = setup({ onSessionExpired });
        await signedInAt(h, '/minecraft');
        const restore = h.auth.signInWithIdToken('token');
        h.http
            .expectOne(request => request.url.endsWith('/auth/google/id-token'))
            .flush({
                accessToken: 'access',
                refreshToken: 'refresh',
            });
        await restore;

        h.auth.expireSession();
        expect(onSessionExpired).not.toHaveBeenCalled();
        currentUser(h.http).flush(USER);

        expect(h.snapshots.at(-1)).toEqual({ isSignedIn: true, user: USER });
        expect(onSessionExpired).not.toHaveBeenCalled();
    });
});

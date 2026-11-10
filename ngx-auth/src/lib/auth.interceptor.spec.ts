import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import type { HttpHandlerFn } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from './auth.service';
import type { AuthConfig } from './auth-config.token';
import { AUTH_CONFIG } from './auth-config.token';
import { authInterceptor } from './auth.interceptor';

const error = (status: number) => new HttpErrorResponse({ status });

describe('authInterceptor', () => {
    afterEach(() => {
        TestBed.resetTestingModule();
        localStorage.clear();
    });
    function setup(
        refresh = vi.fn(() => of({})),
        config: AuthConfig = { apiBaseUrl: '/api' },
    ) {
        const expireSession = vi.fn();
        TestBed.configureTestingModule({
            providers: [
                { provide: AuthService, useValue: { refreshToken: refresh, expireSession } },
                { provide: AUTH_CONFIG, useValue: config },
            ],
        });
        return { expireSession, refresh };
    }
    function run(next: HttpHandlerFn, url = '/api/auth/current-user') {
        return TestBed.runInInjectionContext(() =>
            firstValueFrom(authInterceptor(new HttpRequest('GET', url), next)),
        );
    }
    /** Runs `url` through the interceptor, failing with 401, and records what was sent. */
    async function sent(url: string): Promise<HttpRequest<unknown>[]> {
        const requests: HttpRequest<unknown>[] = [];
        await run(req => {
            requests.push(req);
            return requests.length === 1 ? throwError(() => error(401)) : of(new HttpResponse({}));
        }, url).catch(() => undefined);
        return requests;
    }

    describe('a request to the API', () => {
        it.each([502, 401])(
            'preserves refresh %s and expires the session only for 401',
            async status => {
                const failure = error(status);
                const h = setup(vi.fn(() => throwError(() => failure)));
                const next = vi.fn(() => throwError(() => error(401)));
                await expect(run(next)).rejects.toBe(failure);
                expect(h.refresh).toHaveBeenCalledTimes(1);
                expect(next).toHaveBeenCalledTimes(1);
                expect(h.expireSession).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
            },
        );
        it.each([530, 401])(
            'preserves retried request %s without expiring the refreshed session',
            async status => {
                const h = setup();
                const failure = error(status);
                const next = vi
                    .fn()
                    .mockReturnValueOnce(throwError(() => error(401)))
                    .mockReturnValueOnce(throwError(() => failure));
                await expect(run(next)).rejects.toBe(failure);
                expect(h.refresh).toHaveBeenCalledTimes(1);
                expect(next).toHaveBeenCalledTimes(2);
                expect(h.expireSession).not.toHaveBeenCalled();
            },
        );
        it('propagates direct 5xx without refresh or expiry', async () => {
            const h = setup();
            const failure = error(503);
            await expect(run(() => throwError(() => failure))).rejects.toBe(failure);
            expect(h.refresh).not.toHaveBeenCalled();
            expect(h.expireSession).not.toHaveBeenCalled();
        });
        it('does not refresh a failed refresh endpoint', async () => {
            const h = setup();
            const failure = error(401);
            await expect(run(() => throwError(() => failure), '/api/auth/refresh')).rejects.toBe(
                failure,
            );
            expect(h.refresh).not.toHaveBeenCalled();
            expect(h.expireSession).not.toHaveBeenCalled();
        });
        it('sends credentials, and only cookies, on the request and its retry', async () => {
            // A token some older build left in storage is never read.
            localStorage.setItem('accessToken', 'stale');
            const h = setup();
            const requests = await sent('/api/budget/accounts');
            expect(h.refresh).toHaveBeenCalledTimes(1);
            expect(requests).toHaveLength(2);
            expect(requests.every(req => req.withCredentials)).toBe(true);
            expect(requests.some(req => req.headers.has('Authorization'))).toBe(false);
        });
        it.each([
            ['the base path itself', '/api', '/api'],
            ['a path under it', '/api', '/api/auth/current-user'],
            ['the same origin spelled absolutely', '/api', `${location.origin}/api/x`],
            ['an absolute base', 'https://api.test/api', 'https://api.test/api/commands'],
            ['a base with a trailing slash', 'https://api.test/api/', 'https://api.test/api/x'],
            ['an origin-only base', 'https://api.test', 'https://api.test/auth/refresh/x'],
        ])('covers %s', async (_, apiBaseUrl, url) => {
            const h = setup(undefined, { apiBaseUrl });
            const requests = await sent(url);
            expect(requests.every(req => req.withCredentials)).toBe(true);
            expect(h.refresh).toHaveBeenCalledTimes(url.includes('/auth/refresh') ? 0 : 1);
        });
    });

    describe('a request anywhere else', () => {
        it.each([
            ['another origin', '/api', 'https://tracker.example/api/collect'],
            ['a page path beside the API', '/api', '/assets/i18n/en.json'],
            ['a path that only starts like the base', '/api', '/apix/data'],
            ['a dot segment climbing out', '/api', '/api/../login'],
            ['a lookalike host', 'https://api.test/api', 'https://api.test.evil.example/api/x'],
            ['another port', 'https://api.test/api', 'https://api.test:8443/api/x'],
            ['another scheme', 'https://api.test/api', 'http://api.test/api/x'],
            ['this origin, when the API is elsewhere', 'https://api.test/api', '/api/x'],
        ])('passes through untouched: %s', async (_, apiBaseUrl, url) => {
            localStorage.setItem('accessToken', 'stale');
            const h = setup(undefined, { apiBaseUrl });
            const original = new HttpRequest('GET', url);
            const next = vi.fn((req: HttpRequest<unknown>) => {
                expect(req).toBe(original);
                return throwError(() => error(401));
            });
            await expect(
                TestBed.runInInjectionContext(() =>
                    firstValueFrom(authInterceptor(original, next)),
                ),
            ).rejects.toMatchObject({ status: 401 });
            expect(next).toHaveBeenCalledTimes(1);
            expect(original.withCredentials).toBe(false);
            expect(original.headers.has('Authorization')).toBe(false);
            expect(h.refresh).not.toHaveBeenCalled();
            expect(h.expireSession).not.toHaveBeenCalled();
        });
    });
});

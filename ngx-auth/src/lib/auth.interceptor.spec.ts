import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import type { HttpHandlerFn } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from './auth.service';
import { AUTH_CONFIG } from './auth-config.token';
import { authInterceptor } from './auth.interceptor';

const error = (status: number) => new HttpErrorResponse({ status });

describe('authInterceptor', () => {
    afterEach(() => {
        TestBed.resetTestingModule();
        localStorage.clear();
    });
    function setup(mode: 'cookie' | 'bearer', refresh = vi.fn(() => of({}))) {
        const expireSession = vi.fn();
        TestBed.configureTestingModule({
            providers: [
                { provide: AuthService, useValue: { refreshToken: refresh, expireSession } },
                { provide: AUTH_CONFIG, useValue: { tokenMode: mode } },
            ],
        });
        return { expireSession, refresh };
    }
    function run(next: HttpHandlerFn, url = '/api/auth/current-user') {
        return TestBed.runInInjectionContext(() =>
            firstValueFrom(authInterceptor(new HttpRequest('GET', url), next)),
        );
    }
    describe.each(['cookie', 'bearer'] as const)('%s mode', mode => {
        it.each([502, 401])(
            'preserves refresh %s and expires the session only for 401',
            async status => {
                const failure = error(status);
                const h = setup(
                    mode,
                    vi.fn(() => throwError(() => failure)),
                );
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
                const h = setup(mode);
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
            const h = setup(mode);
            const failure = error(503);
            await expect(run(() => throwError(() => failure))).rejects.toBe(failure);
            expect(h.refresh).not.toHaveBeenCalled();
            expect(h.expireSession).not.toHaveBeenCalled();
        });
        it('does not refresh a failed refresh endpoint', async () => {
            const h = setup(mode);
            const failure = error(401);
            await expect(run(() => throwError(() => failure), '/api/auth/refresh')).rejects.toBe(
                failure,
            );
            expect(h.refresh).not.toHaveBeenCalled();
            expect(h.expireSession).not.toHaveBeenCalled();
        });
        it('keeps cookie credentials or updates bearer headers on retry', async () => {
            localStorage.setItem('accessToken', 'old');
            setup(
                mode,
                vi.fn(() => {
                    localStorage.setItem('accessToken', 'new');
                    return of({});
                }),
            );
            const requests: HttpRequest<unknown>[] = [];
            await run(req => {
                requests.push(req);
                return requests.length === 1
                    ? throwError(() => error(401))
                    : of(new HttpResponse({}));
            });
            expect(requests).toHaveLength(2);
            if (mode === 'cookie') expect(requests.every(req => req.withCredentials)).toBe(true);
            else
                expect(requests.map(req => req.headers.get('Authorization'))).toEqual([
                    'Bearer old',
                    'Bearer new',
                ]);
        });
    });
});

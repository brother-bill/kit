import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import type { Observable } from 'rxjs';
import { vi } from 'vitest';
import type { Mock } from 'vitest';
import { AuthFetch } from './auth-fetch';
import type { AuthConfig } from './auth-config.token';
import { AUTH_CONFIG } from './auth-config.token';
import { SessionStore } from './session-store';

const answer = (status: number) => new Response(status === 204 ? null : 'body', { status });

describe('AuthFetch', () => {
    let fetchMock: Mock<typeof fetch>;

    beforeEach(() => {
        fetchMock = vi.fn<typeof fetch>();
        vi.stubGlobal('fetch', fetchMock);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        TestBed.resetTestingModule();
    });

    function setup(
        refresh: () => Observable<unknown> = () => of({}),
        config: AuthConfig = { apiBaseUrl: '/api' },
    ) {
        const store = { refresh: vi.fn(refresh), expireSession: vi.fn() };
        TestBed.configureTestingModule({
            providers: [
                { provide: SessionStore, useValue: store },
                { provide: AUTH_CONFIG, useValue: config },
            ],
        });
        return { authFetch: TestBed.inject(AuthFetch), ...store };
    }

    it('sends credentials to the API and passes a success through untouched', async () => {
        const { authFetch, refresh } = setup();
        const ok = answer(200);
        fetchMock.mockResolvedValueOnce(ok);

        const response = await authFetch.fetch('/api/llm/chat', { method: 'POST', body: '{}' });

        expect(response).toBe(ok);
        expect(fetchMock).toHaveBeenCalledOnce();
        expect(fetchMock).toHaveBeenCalledWith('/api/llm/chat', {
            method: 'POST',
            body: '{}',
            credentials: 'include',
        });
        expect(refresh).not.toHaveBeenCalled();
    });

    it('answers a 401 by refreshing once and sending the same request again', async () => {
        const { authFetch, refresh, expireSession } = setup();
        const retried = answer(200);
        fetchMock.mockResolvedValueOnce(answer(401)).mockResolvedValueOnce(retried);
        const signal = new AbortController().signal;
        const init = { method: 'POST', body: '{"message":"hi"}', signal };

        const response = await authFetch.fetch('/api/llm/chat', init);

        expect(response).toBe(retried);
        expect(refresh).toHaveBeenCalledOnce();
        expect(expireSession).not.toHaveBeenCalled();
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(fetchMock.mock.calls[1]).toEqual([
            '/api/llm/chat',
            { ...init, credentials: 'include' },
        ]);
        // The retry goes out only once the refresh has answered.
        expect(refresh.mock.invocationCallOrder[0]).toBeLessThan(
            fetchMock.mock.invocationCallOrder[1],
        );
    });

    it('refreshes once only: a 401 on the retry is the answer', async () => {
        const { authFetch, refresh, expireSession } = setup();
        const second = answer(401);
        fetchMock.mockResolvedValueOnce(answer(401)).mockResolvedValueOnce(second);

        await expect(authFetch.fetch('/api/llm/chat')).resolves.toBe(second);
        expect(refresh).toHaveBeenCalledOnce();
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(expireSession).not.toHaveBeenCalled();
    });

    it('ends the session when the refresh is refused, and resolves with the 401', async () => {
        const { authFetch, expireSession } = setup(() =>
            throwError(() => new HttpErrorResponse({ status: 401 })),
        );
        const first = answer(401);
        fetchMock.mockResolvedValueOnce(first);

        await expect(authFetch.fetch('/api/llm/chat')).resolves.toBe(first);
        expect(expireSession).toHaveBeenCalledOnce();
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('rejects with a refresh failure that is not a refusal, keeping the session', async () => {
        const failure = new HttpErrorResponse({ status: 502 });
        const { authFetch, expireSession } = setup(() => throwError(() => failure));
        fetchMock.mockResolvedValueOnce(answer(401));

        await expect(authFetch.fetch('/api/llm/chat')).rejects.toBe(failure);
        expect(expireSession).not.toHaveBeenCalled();
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it('treats a refresh that completes without a value as a success', async () => {
        const { authFetch } = setup(() => of());
        const retried = answer(204);
        fetchMock.mockResolvedValueOnce(answer(401)).mockResolvedValueOnce(retried);

        await expect(authFetch.fetch('/api/llm/chat')).resolves.toBe(retried);
    });

    it.each([403, 429, 500, 503])('passes a %s through without a refresh', async status => {
        const { authFetch, refresh } = setup();
        const failed = answer(status);
        fetchMock.mockResolvedValueOnce(failed);

        await expect(authFetch.fetch('/api/llm/chat')).resolves.toBe(failed);
        expect(refresh).not.toHaveBeenCalled();
    });

    it('never answers a 401 from the refresh endpoint with another refresh', async () => {
        const { authFetch, refresh } = setup();
        const refused = answer(401);
        fetchMock.mockResolvedValueOnce(refused);

        await expect(authFetch.fetch('/api/auth/refresh', { method: 'POST' })).resolves.toBe(
            refused,
        );
        expect(refresh).not.toHaveBeenCalled();
    });

    it.each(['https://cdn.example.com/file', '/apix/chat'])(
        'sends %s, not the API, as a plain fetch: no credentials, no refresh',
        async url => {
            const { authFetch, refresh } = setup();
            const refused = answer(401);
            fetchMock.mockResolvedValueOnce(refused);
            const init = { method: 'GET' };

            await expect(authFetch.fetch(url, init)).resolves.toBe(refused);
            expect(fetchMock).toHaveBeenCalledWith(url, init);
            expect(refresh).not.toHaveBeenCalled();
        },
    );

    it('passes a network failure of the first request through', async () => {
        const { authFetch, refresh } = setup();
        const offline = new TypeError('Failed to fetch');
        fetchMock.mockRejectedValueOnce(offline);

        await expect(authFetch.fetch('/api/llm/chat')).rejects.toBe(offline);
        expect(refresh).not.toHaveBeenCalled();
    });
});

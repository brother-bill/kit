import { DOCUMENT, Injectable, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { isApiRequest } from './api-request';
import { AUTH_CONFIG } from './auth-config.token';
import { SessionStore } from './session-store';

/**
 * `fetch` with the {@link authInterceptor}'s session handling, for the
 * requests `HttpClient` cannot make well: a streamed (SSE) response above all.
 *
 * For a request to the API at `AuthConfig.apiBaseUrl` it sends credentials,
 * and answers a 401 by refreshing the session once through
 * {@link SessionStore.refresh} and sending the request again. Every other
 * request is a plain `fetch`: no credentials, no refresh.
 *
 * - The retry's answer is what resolves, whatever its status: a 401 after a
 *   successful refresh is not refreshed again.
 * - A refresh the server refuses (401) ends the session
 *   ({@link SessionStore.expireSession}, so `AuthConfig.onSessionExpired`
 *   runs) and resolves with the first 401, which the caller reads as "signed
 *   out". It never navigates.
 * - A refresh that fails any other way (offline, a 5xx) leaves the session
 *   alone and rejects with that error, as a network failure of `fetch` does.
 * - A request to the refresh endpoint itself (its URL contains
 *   `/auth/refresh`) is never answered with a refresh.
 *
 * The request is sent twice on a 401, so its body must be one `fetch` can send
 * again: a string, `Blob`, `FormData`, `URLSearchParams` or buffer, not a
 * `ReadableStream`. A `signal` aborted during the refresh rejects the retry
 * with an `AbortError`, as `fetch` does.
 */
@Injectable({ providedIn: 'root' })
export class AuthFetch {
    private readonly authConfig = inject(AUTH_CONFIG);
    private readonly session = inject(SessionStore);
    private readonly documentBase = inject(DOCUMENT, { optional: true })?.baseURI;

    async fetch(url: string, init: RequestInit = {}): Promise<Response> {
        if (!isApiRequest(url, this.authConfig.apiBaseUrl, this.documentBase)) {
            return fetch(url, init);
        }

        const authInit: RequestInit = { ...init, credentials: 'include' };
        const response = await fetch(url, authInit);
        if (response.status !== 401 || url.includes('/auth/refresh')) return response;

        try {
            await firstValueFrom(this.session.refresh(), { defaultValue: undefined });
        } catch (error: unknown) {
            if (error instanceof HttpErrorResponse && error.status === 401) {
                this.session.expireSession();
                return response;
            }
            throw error;
        }
        // The first answer is replaced; release its connection.
        void response.body?.cancel().catch(() => undefined);
        return fetch(url, authInit);
    }
}

import { EnvironmentInjector, PLATFORM_ID, createEnvironmentInjector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { ApiAvailabilityService } from '@singularity/ngx-utils';
import type { ApiAvailabilityState } from '@singularity/ngx-utils';
import { Observable, firstValueFrom, of } from 'rxjs';
import { vi } from 'vitest';
import { AUTH_CONFIG } from './auth-config.token';
import {
    SESSION_REFRESHED_AT_KEY,
    SESSION_REFRESH_LOCK,
    SessionStore,
    provideSessionEndpoints,
} from './session-store';

/**
 * Two tabs of one origin: two `SessionStore`s over one localStorage, one
 * cookie jar and one `navigator.locks`, against a server that rotates the
 * refresh token on every use and treats a spent one as theft (api-time #620).
 */

/** The browser's cookie jar and api-time's view of it. */
class RotatingServer {
    /** The refresh cookie every tab's next request carries. */
    jar = 'r0';
    private serial = 0;
    private readonly spent = new Set<string>();
    /** Every refresh token presented, in order. */
    readonly presented: string[] = [];
    /** Every spent token presented: each one ends the whole session. */
    readonly replays: string[] = [];
    /** Refreshes sent and not yet answered; the spec answers them by hand. */
    readonly pending: (() => void)[] = [];

    /** One tab's refresh endpoint: the cookie is read when the request leaves. */
    refresh(): Observable<unknown> {
        return new Observable(subscriber => {
            const token = this.jar;
            this.presented.push(token);
            this.pending.push(() => {
                if (this.spent.has(token)) {
                    this.replays.push(token);
                    subscriber.error(new HttpErrorResponse({ status: 401 }));
                    return;
                }
                this.spent.add(token);
                this.jar = `r${++this.serial}`;
                subscriber.next({});
                subscriber.complete();
            });
        });
    }

    answerNext(): void {
        const answer = this.pending.shift();
        if (!answer) throw new Error('no refresh is waiting for an answer');
        answer();
    }
}

/** An exclusive, FIFO Web Lock manager shared by every "tab". */
class FakeLocks {
    private readonly queues = new Map<string, (() => void)[]>();
    private readonly held = new Set<string>();
    readonly requested: string[] = [];

    request(name: string, callback: () => Promise<void> | undefined): Promise<unknown> {
        this.requested.push(name);
        return new Promise((resolve, reject) => {
            const run = () => {
                this.held.add(name);
                Promise.resolve()
                    .then(callback)
                    .then(resolve, reject)
                    .finally(() => {
                        this.held.delete(name);
                        this.queues.get(name)?.shift()?.();
                    });
            };
            if (this.held.has(name)) {
                const queue = this.queues.get(name) ?? [];
                queue.push(run);
                this.queues.set(name, queue);
            } else run();
        });
    }
}

let savedLocks: PropertyDescriptor | undefined;

function installLocks(locks: unknown): void {
    Object.defineProperty(navigator, 'locks', { value: locks, configurable: true });
}

/** One tab: its own store, over the shared server's refresh. */
function openTab(server: RotatingServer): SessionStore {
    const state = signal<ApiAvailabilityState>('available');
    const injector = createEnvironmentInjector(
        [
            { provide: SessionStore, useClass: SessionStore },
            { provide: ApiAvailabilityService, useValue: { state } },
            provideSessionEndpoints(() => ({
                currentUser: () => of(null),
                refresh: () => server.refresh(),
                logout: () => of(null),
            })),
        ],
        TestBed.inject(EnvironmentInjector),
    );
    return injector.get(SessionStore);
}

/** Lets the lock queue's promise chains run. */
const settle = () => vi.advanceTimersByTimeAsync(0);

describe('SessionStore across tabs', () => {
    let server: RotatingServer;
    let locks: FakeLocks;

    beforeEach(() => {
        vi.useFakeTimers();
        localStorage.clear();
        savedLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');
        locks = new FakeLocks();
        installLocks(locks);
        server = new RotatingServer();
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: PLATFORM_ID, useValue: 'browser' },
                { provide: AUTH_CONFIG, useValue: { apiBaseUrl: '/api' } },
            ],
        });
    });

    afterEach(() => {
        TestBed.resetTestingModule();
        if (savedLocks) Object.defineProperty(navigator, 'locks', savedLocks);
        else Reflect.deleteProperty(navigator, 'locks');
        localStorage.clear();
        vi.useRealTimers();
    });

    it('sends one refresh when two tabs ask at once; the waiting tab adopts the rotated cookies', async () => {
        const tab1 = openTab(server);
        const tab2 = openTab(server);
        const answers: string[] = [];

        tab1.refresh().subscribe(() => answers.push('tab1'));
        tab2.refresh().subscribe(() => answers.push('tab2'));
        await settle();
        expect(server.presented).toEqual(['r0']);
        expect(locks.requested).toEqual([SESSION_REFRESH_LOCK, SESSION_REFRESH_LOCK]);

        await vi.advanceTimersByTimeAsync(300);
        server.answerNext();
        await settle();

        expect(answers).toEqual(['tab1', 'tab2']);
        expect(server.presented).toEqual(['r0']);
        expect(server.replays).toEqual([]);
        expect(server.pending).toEqual([]);
        expect(localStorage.getItem(SESSION_REFRESHED_AT_KEY)).toBe(String(Date.now()));
    });

    it('a tab that refreshes after another rotated presents the new token, never the spent one', async () => {
        const tab1 = openTab(server);
        const tab2 = openTab(server);

        const first = firstValueFrom(tab1.refresh());
        await settle();
        server.answerNext();
        await first;

        // Tab 2's keep-alive, an hour of tab 1's rotations later.
        await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
        const second = firstValueFrom(tab2.refresh());
        await settle();
        server.answerNext();
        await second;

        expect(server.presented).toEqual(['r0', 'r1']);
        expect(server.replays).toEqual([]);
    });

    it('refreshes after the other tab when that tab’s refresh was refused, and hears the same refusal', async () => {
        const tab1 = openTab(server);
        const tab2 = openTab(server);
        const failures: string[] = [];
        // The session was revoked: whatever the jar holds is spent.
        server.jar = 'revoked';
        server['spent'].add('revoked');

        tab1.refresh().subscribe({ error: () => failures.push('tab1') });
        tab2.refresh().subscribe({ error: () => failures.push('tab2') });
        await settle();
        await vi.advanceTimersByTimeAsync(100);
        server.answerNext();
        await settle();

        // Nothing was rotated, so tab 2 asks for itself once the lock is free.
        expect(server.presented).toEqual(['revoked', 'revoked']);
        server.answerNext();
        await settle();
        expect(failures).toEqual(['tab1', 'tab2']);
    });

    it('still shares one request between callers in the same tab under the lock', async () => {
        const tab = openTab(server);
        const answers: number[] = [];

        tab.refresh().subscribe(() => answers.push(1));
        tab.refresh().subscribe(() => answers.push(2));
        await settle();
        server.answerNext();
        await settle();

        expect(locks.requested).toHaveLength(1);
        expect(server.presented).toEqual(['r0']);
        expect(answers).toEqual([1, 2]);
    });

    it('refreshes unserialized when the lock manager refuses the request', async () => {
        installLocks({ request: () => Promise.reject(new DOMException('opaque origin', 'SecurityError')) });
        const tab = openTab(server);

        const renewed = firstValueFrom(tab.refresh());
        await settle();
        server.answerNext();
        await expect(renewed).resolves.toEqual({});
        expect(server.presented).toEqual(['r0']);
    });

    it('refreshes as before where navigator.locks is missing', async () => {
        installLocks(undefined);
        const tab = openTab(server);

        const renewed = firstValueFrom(tab.refresh());
        // No lock: the request leaves synchronously, as it always did.
        expect(server.presented).toEqual(['r0']);
        server.answerNext();
        await expect(renewed).resolves.toEqual({});
    });
});

import type { OnDestroy, Provider, Signal } from '@angular/core';
import {
    Injectable,
    InjectionToken,
    Injector,
    PLATFORM_ID,
    inject,
    runInInjectionContext,
    signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { HttpContext, HttpContextToken, HttpErrorResponse } from '@angular/common/http';
import { toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import type { AuthIdentity, UserPublic } from '@singularity/auth-contract';
import { ApiAvailabilityService } from '@singularity/ngx-utils';
import type { Subscription } from 'rxjs';
import { BehaviorSubject, Observable, Subject, combineLatest, defer, firstValueFrom } from 'rxjs';
import { filter, finalize, map, shareReplay, tap } from 'rxjs/operators';
import { AuthApi } from './auth-api';
import { AUTH_CONFIG } from './auth-config.token';

/** The signed-in user as api-time's `/auth/current-user` answers it. */
export interface CurrentUser {
    id: number;
    email: string;
    name: string;
    created_at: string;
    /** Every sign-in identity on the account, oldest first. */
    identities?: AuthIdentity[];
    /** Accounts linked besides the ones the user signs in with. */
    links?: UserPublic['links'];
}

/**
 * A settled answer to "who is signed in", as opposed to the defaults the
 * subjects hold while the session is still being restored. See
 * {@link SessionStore.authResolved$}.
 */
export interface AuthSnapshot<TUser = CurrentUser> {
    isSignedIn: boolean;
    user: TUser | null;
}

/**
 * Where the session is, as one value:
 *
 * - `restoring`: a restore is running and has no answer yet (the initial
 *   value, and again whenever a sign-in starts a new restore).
 * - `signed-in` / `signed-out`: the server has answered.
 * - `unreachable`: a restore, or the keep-alive renewal of a signed-in
 *   session, failed with anything but a 401 (an outage, status 0, offline)
 *   and is waiting to retry. It is not an answer: the user published before,
 *   if any, is kept, and an outage never publishes signed-out. It turns into
 *   `signed-in` or `signed-out` once a retry gets through.
 */
export type SessionStatus = 'restoring' | 'signed-in' | 'signed-out' | 'unreachable';

/**
 * Where the latest {@link SessionStore.logout} is:
 *
 * - `idle`: no logout is running, and the last one (if any) went through.
 * - `signing-out`: the logout request has not answered yet.
 * - `failed`: the server could not be reached, or answered with anything but
 *   a success or a 401, so the session cookies are still set and a reload
 *   signs the user back in. The store still publishes the user as signed in,
 *   because they are. Show it: on a shared computer, "signed out" on screen
 *   with a live session behind it is the failure that matters. It stays
 *   `failed` until another logout starts or the session is published signed
 *   out some other way.
 */
export type LogoutState = 'idle' | 'signing-out' | 'failed';

/** Why {@link SessionStore.sessionEnded$} emitted. */
export type SessionEndReason = 'logout' | 'expired';

/**
 * Who is signed in, as an account menu shows it: the published user's `id`,
 * `name` and `email`, read once by the store so menus do not each re-derive
 * it. api-time's {@link CurrentUser} carries all three. A user type that
 * lacks `name` or `email` (or holds something other than a string there)
 * gets `null` for it.
 */
export interface SessionAccount {
    readonly id: number | string;
    readonly name: string | null;
    readonly email: string | null;
}

/**
 * What {@link SessionStore.accountChanged$} emits: the account this page held
 * before (null: nobody) and the one the server named now (null: signed out).
 */
export interface SessionAccountChange {
    readonly previous: SessionAccount | null;
    readonly account: SessionAccount | null;
}

/**
 * The requests a cookie session is built on. Each is lazy (nothing is sent
 * until subscribed) and the session itself travels as httpOnly cookies: no
 * call takes or returns a credential the store keeps.
 *
 * - `currentUser`: who the cookies belong to. A 401 means signed out;
 *   any other failure is an outage and is retried. `null` also means signed
 *   out.
 * - `refresh`: renews the cookies. The interceptor calls it on a 401 and a
 *   401 from it ends the session. Mark the request with
 *   {@link SKIP_SESSION_REFRESH} unless its URL contains `/auth/refresh`,
 *   or a refused refresh is answered with another refresh.
 * - `logout`: clears the cookies.
 */
export interface SessionEndpoints<TUser = CurrentUser> {
    currentUser(): Observable<TUser | null>;
    refresh(): Observable<unknown>;
    logout(): Observable<unknown>;
}

/**
 * Marks a request whose 401 {@link authInterceptor} passes straight back to
 * the caller instead of refreshing the session: the refresh request itself
 * above all. A request whose URL contains `/auth/refresh` is treated the same
 * without it.
 */
export const SKIP_SESSION_REFRESH = new HttpContextToken<boolean>(() => false);

/**
 * The session's endpoints. Defaults to api-time's, through ngx-auth's
 * zod-free copies of `@singularity/auth-contract`'s route definitions
 * (`auth-routes.ts`) at `AuthConfig.apiBaseUrl`:
 * `/auth/current-user`, `/auth/refresh`, `/auth/logout`. An app whose
 * session lives elsewhere provides its own with {@link provideSessionEndpoints}.
 */
export const SESSION_ENDPOINTS = new InjectionToken<SessionEndpoints<unknown>>(
    'SESSION_ENDPOINTS',
    {
        providedIn: 'root',
        factory: (): SessionEndpoints<CurrentUser> => {
            const api = inject(AuthApi);
            return {
                currentUser: () => api.getCurrentUser(),
                refresh: () => api.refreshToken(new HttpContext().set(SKIP_SESSION_REFRESH, true)),
                logout: () => api.logout(),
            };
        },
    },
);

/**
 * Provides the session's endpoints, for an app whose current-user, refresh or
 * logout endpoint is not api-time's. `endpoints` is a factory run in an
 * injection context, so it can `inject(HttpClient)`. Read the store it
 * drives with {@link injectSessionStore}.
 */
export function provideSessionEndpoints<TUser>(endpoints: () => SessionEndpoints<TUser>): Provider {
    return { provide: SESSION_ENDPOINTS, useFactory: endpoints };
}

/** The {@link SessionStore}, typed with the user the app's endpoints answer. */
export function injectSessionStore<TUser = CurrentUser>(): SessionStore<TUser> {
    return inject<SessionStore<TUser>>(SessionStore);
}

/**
 * The Web Lock every tab of an origin takes around a session refresh, so two
 * tabs never send the same refresh cookie at once (see
 * {@link SessionStore.refresh}).
 */
export const SESSION_REFRESH_LOCK = 'singularity-auth:session-refresh';

/**
 * localStorage: when (epoch ms) a tab of this origin last had a refresh
 * answered. A tab that waited for {@link SESSION_REFRESH_LOCK} and finds this
 * later than its own ask skips its refresh. A time, never a credential.
 */
export const SESSION_REFRESHED_AT_KEY = 'singularity-auth:session-refreshed-at';

interface RefreshLocks {
    request(name: string, callback: () => Promise<void> | undefined): Promise<unknown>;
}

function browserLocks(): RefreshLocks | undefined {
    const locks = (globalThis.navigator as { locks?: Partial<RefreshLocks> } | undefined)?.locks;
    return typeof locks?.request === 'function' ? (locks as RefreshLocks) : undefined;
}

function lastRefreshedAt(): number {
    try {
        const at = Number(localStorage.getItem(SESSION_REFRESHED_AT_KEY));
        return Number.isFinite(at) ? at : 0;
    } catch {
        return 0;
    }
}

function stampRefreshed(): void {
    try {
        localStorage.setItem(SESSION_REFRESHED_AT_KEY, String(Date.now()));
    } catch {
        /* storage unavailable: other tabs refresh for themselves */
    }
}

/**
 * localStorage: the account the origin's shared cookies were last answered
 * for, as `{"id":<id>}` (removed: signed out). Written by whichever tab
 * publishes a definitive answer, never on an outage, and read by the others
 * through the `storage` event (see {@link SessionStore.accountChanged$}).
 * An account id, never a credential, an email or a name.
 */
export const SESSION_ACCOUNT_KEY = 'singularity-auth:session-account';

type AccountId = SessionAccount['id'] | null;

/** The account id the key names; null when it names nobody or is unreadable. */
function storedAccountId(): AccountId {
    try {
        const raw = localStorage.getItem(SESSION_ACCOUNT_KEY);
        if (!raw) return null;
        const { id } = JSON.parse(raw) as { id?: unknown };
        return isAccountId(id) ? id : null;
    } catch {
        return null;
    }
}

function storeAccountId(account: SessionAccount | null): void {
    try {
        // Setting the value it already holds fires no `storage` event elsewhere.
        if (account) localStorage.setItem(SESSION_ACCOUNT_KEY, JSON.stringify({ id: account.id }));
        else localStorage.removeItem(SESSION_ACCOUNT_KEY);
    } catch {
        /* storage unavailable: other tabs notice at their next answer instead */
    }
}

function isAccountId(id: unknown): id is SessionAccount['id'] {
    return (typeof id === 'number' && Number.isFinite(id)) || (typeof id === 'string' && id !== '');
}

/**
 * Reads a published user's account (see {@link SessionAccount}). A user with
 * no usable `id` has no account to tell apart from another: null.
 */
export function sessionAccountOf(user: unknown): SessionAccount | null {
    if (typeof user !== 'object' || user === null) return null;
    const { id, name, email } = user as { id?: unknown; name?: unknown; email?: unknown };
    if (!isAccountId(id)) return null;
    return {
        id,
        name: typeof name === 'string' ? name : null,
        email: typeof email === 'string' ? email : null,
    };
}

function sameAccount(a: SessionAccount | null, b: SessionAccount | null): boolean {
    if (a === null || b === null) return a === b;
    return a.id === b.id && a.name === b.name && a.email === b.email;
}

/** How long to wait between retries of a failed restore while the API looks up. */
const RETRY_DELAYS_MS = [5_000, 15_000, 30_000, 60_000];

/** How often a signed-in session's cookies are renewed (before the 15 min expiry). */
const KEEP_ALIVE_MS = 10 * 60 * 1000;

/**
 * The cookie session: restores it from the cookies, retries the restore
 * through an outage, renews it, and ends it on logout or a refused refresh.
 * It owns who is signed in; {@link AuthService} delegates to it.
 *
 * A restore asks `currentUser()`. A 401 publishes signed out. Any other
 * failure publishes nothing (status `unreachable`) and retries: at once when
 * `ApiAvailabilityService` reports the API back, otherwise after 5, 15, 30 and
 * then every 60 s while it reports the API available. A newer restore (a
 * sign-in, a logout) supersedes an older one, whose late answer is ignored.
 */
@Injectable({ providedIn: 'root' })
export class SessionStore<TUser = CurrentUser> implements OnDestroy {
    private readonly endpoints = inject(SESSION_ENDPOINTS) as SessionEndpoints<TUser>;
    private readonly router = inject(Router);
    private readonly authConfig = inject(AUTH_CONFIG);
    private readonly availability = inject(ApiAvailabilityService);
    private readonly injector = inject(Injector);
    private readonly platformId = inject(PLATFORM_ID);

    private readonly currentUserSubject = new BehaviorSubject<TUser | null>(null);
    private readonly isSignedInSubject = new BehaviorSubject<boolean>(false);
    private readonly statusSignal = signal<SessionStatus>('restoring');
    private readonly logoutStateSignal = signal<LogoutState>('idle');
    private readonly sessionEndedSubject = new Subject<SessionEndReason>();
    private readonly accountSignal = signal<SessionAccount | null>(null, { equal: sameAccount });
    private readonly accountChangedSubject = new Subject<SessionAccountChange>();

    /** True once the first restore has settled; stays true. */
    readonly isInitialized$ = new BehaviorSubject(false);

    /**
     * True while a session restore has no definitive answer. `isInitialized$`
     * alone cannot express this: once a session restore has completed it stays
     * true forever, so a *second* restore (sign-in with an id token) would
     * otherwise look settled while it is still running.
     */
    private readonly isRestoringSession$ = new BehaviorSubject(false);

    private retryPending = false;
    private requestInFlight = false;
    private restoreVersion = 0;
    private destroyed = false;
    private retryIndex = 0;
    private retryTimer: ReturnType<typeof setTimeout> | undefined;
    private keepAliveTimer: ReturnType<typeof setInterval> | undefined;
    private keepAliveSubscription: Subscription | undefined;
    /** The refresh every caller shares while it runs; see {@link refresh}. */
    private refreshInFlight: Observable<unknown> | undefined;
    private restoreSubscription: Subscription | undefined;
    private availabilitySubscription: Subscription | undefined;
    private listeningForStorage = false;
    /**
     * The account this page held when a restore it did not start for its own
     * sign-in began (another tab's change, an app's {@link restore}), kept
     * until that restore's answer is published and compared with it there.
     * Undefined while no such restore is waiting for an answer.
     */
    private accountBefore: { account: SessionAccount | null } | undefined;
    /**
     * The restore version a sign-in owns, from its request until its restore
     * publishes an answer; see {@link onStorage}.
     */
    private signInVersion: number | undefined;

    /** See {@link SessionStatus}. */
    readonly status: Signal<SessionStatus> = this.statusSignal.asReadonly();
    /** See {@link LogoutState}. */
    readonly logoutState: Signal<LogoutState> = this.logoutStateSignal.asReadonly();
    readonly currentUser$ = this.currentUserSubject.asObservable();
    readonly isSignedIn$ = this.isSignedInSubject.asObservable();

    /**
     * Who is signed in (see {@link SessionAccount}), or null. Follows the
     * published user: it changes when `currentUser$` does, and an outage
     * (`unreachable`) keeps the account published before.
     */
    readonly account: Signal<SessionAccount | null> = this.accountSignal.asReadonly();

    /**
     * Emits when a restore this page did not start for its own sign-in or
     * logout published another account than the one it held: another tab of
     * this origin signed in as someone else or signed out (they share one
     * cookie jar), or an app's {@link restore} found the cookies belong to
     * someone else now. It emits after the new user is published and
     * `authResolved$` has settled, so a listener reads the new state. Act on
     * it: re-read permissions, reload the account's data, leave a page now
     * closed to the account, say "changed in another tab". An outage never
     * emits: it publishes nothing.
     */
    readonly accountChanged$: Observable<SessionAccountChange> = this.accountChangedSubject.asObservable();

    /**
     * Emits, synchronously, when credentials derived from the session must be
     * dropped: `logout` once a logout has published signed out, `expired`
     * whenever the server refuses a refresh ({@link expireSession}), even if
     * nobody was published as signed in.
     */
    readonly sessionEnded$: Observable<SessionEndReason> = this.sessionEndedSubject.asObservable();

    /**
     * The auth state, emitted only once it actually means something.
     *
     * `currentUser$`/`isSignedIn$` are BehaviorSubjects seeded with "nobody is
     * signed in", which is indistinguishable from a real signed-out answer.
     * Anything that must not act on the seed — route guards above all — should
     * read this instead: it stays silent until the session restore has finished
     * AND its result has been published, then replays the settled snapshot to
     * every later subscriber. An outage (`unreachable`) is not finished.
     *
     * This is what makes F5 on a deep link work. On a cold navigation the guard
     * subscribes before the restore completes, so it waits here rather than
     * reading "signed out" and bouncing the admin to the landing page.
     */
    readonly authResolved$: Observable<AuthSnapshot<TUser>> = combineLatest([
        this.isInitialized$,
        this.isRestoringSession$,
        this.isSignedInSubject,
        this.currentUserSubject,
    ]).pipe(
        filter(([isInitialized, isRestoring]) => isInitialized && !isRestoring),
        map(([, , isSignedIn, user]) => ({ isSignedIn, user })),
    );

    /**
     * Starts the session: restores it, watches API availability to retry a
     * restore an outage interrupted, and renews signed-in cookies every 10
     * minutes (from whenever a user is published signed in, so a sign-in
     * after a logout renews again). A renewal refused with a 401 ends the session
     * ({@link expireSession}); any other failure makes the status
     * `unreachable` and is retried like a restore. On the server it only
     * settles as signed out; the browser restores after hydration. Calling it
     * again restores again.
     */
    init(): void {
        if (!isPlatformBrowser(this.platformId)) {
            this.statusSignal.set('signed-out');
            this.isInitialized$.next(true);
            return;
        }

        if (this.destroyed) return;
        if (!this.listeningForStorage && typeof window !== 'undefined') {
            window.addEventListener('storage', this.onStorage);
            this.listeningForStorage = true;
        }
        if (!this.availabilitySubscription) {
            let previous = this.availability.state();
            this.availabilitySubscription = toObservable(this.availability.state, {
                injector: this.injector,
            }).subscribe(state => {
                const recovered = state === 'available' && previous !== 'available';
                previous = state;
                if (state !== 'available') this.clearRetryTimer();
                else if (this.retryPending) {
                    if (recovered) {
                        this.clearRetryTimer();
                        this.requestCurrentUser(this.restoreVersion);
                    } else {
                        // A fast probe can coalesce checking/available into the same
                        // available value. Keep the endpoint fallback alive as well.
                        this.scheduleRetry(this.restoreVersion);
                    }
                }
            });
        }
        this.restore();
    }

    /**
     * Starts a new restore, superseding any still running. Once the first
     * restore has settled, an answer naming another account than the one
     * published is announced on {@link accountChanged$}.
     */
    restore(): void {
        if (this.isInitialized$.value) this.accountBefore ??= { account: this.accountSignal() };
        this.restoreSession();
    }

    /**
     * Runs `request`, a sign-in that answers by setting the session cookies,
     * as a new restore: guards wait through it, then the session is restored
     * from the cookies it set. Resolves to what `request` emitted; keeping any
     * credential in it is the caller's choice, and should not be made.
     *
     * When `request` fails, the session is restored as it was and the failure
     * is rethrown. A sign-in, logout or teardown since `request` started owns
     * the session: then nothing is restored either way.
     */
    async signIn<T>(request: Observable<T>): Promise<T> {
        this.beginRestore();
        const version = this.restoreVersion;
        // This page's own sign-in owns whatever account it lands on.
        this.accountBefore = undefined;
        this.signInVersion = version;
        const result = await firstValueFrom(request).catch((error: unknown) => {
            // The failed attempt superseded any previous restoration. Ask for
            // the actual session again rather than leaving guards stranded.
            if (this.isCurrent(version)) this.restoreAfterSignIn();
            throw error;
        });
        if (this.isCurrent(version)) this.restoreAfterSignIn();
        return result;
    }

    /**
     * Republishes the user `request` answers with (a profile change), unless a
     * sign-in or sign-out since it was subscribed owns the published user now.
     * Lazy: nothing is sent until subscribed. Failures pass through.
     */
    updateUser<T extends TUser>(request: Observable<T>): Observable<T> {
        return defer(() => {
            const version = this.restoreVersion;
            return request.pipe(
                tap(user => {
                    if (this.isCurrent(version)) this.publishUser(user);
                }),
            );
        });
    }

    /**
     * Renews the session cookies through the session endpoints. Lazy.
     *
     * Single-flight: while a refresh is running, every caller (each request
     * the interceptor saw answered 401, the keep-alive) subscribes to that one
     * request and gets its answer, success or failure; the next call once it
     * has settled sends a new one. Unsubscribing does not cancel it: the new
     * cookies are worth having even if the request that asked for them went
     * away. A server that rotated refresh tokens on use would otherwise see
     * the second of two parallel refreshes replay a spent token.
     *
     * Across tabs too: every tab of the origin shares one cookie jar, so a
     * tab never holds a stale copy of a rotated refresh token, but two tabs
     * that refresh at once (both woken from sleep, both answered 401) would
     * send the SAME one. So the request runs under one Web Lock per origin
     * ({@link SESSION_REFRESH_LOCK}), and a tab that waited for it while
     * another tab's refresh went through ({@link SESSION_REFRESHED_AT_KEY}
     * names when) sends nothing: the jar already holds the new cookies, and
     * it answers as if it had renewed them. Where `navigator.locks` is
     * missing, or refuses the request, each tab refreshes on its own as
     * before.
     */
    refresh(): Observable<unknown> {
        return defer(
            () =>
                (this.refreshInFlight ??= this.crossTabRefresh().pipe(
                    finalize(() => (this.refreshInFlight = undefined)),
                    shareReplay({ bufferSize: 1, refCount: false }),
                )),
        );
    }

    /**
     * Drops a session the server has refused to refresh: the interceptor calls
     * this when the refresh answers 401. A signed-in user is published as
     * signed out, then handed to `AuthConfig.onSessionExpired`. Never
     * navigates by itself.
     *
     * Someone who was never signed in (a visitor on a public page whose
     * session check was refused) changes nothing and triggers no callback. A
     * session restore still running owns the answer and publishes it itself.
     */
    expireSession(): void {
        if (this.destroyed) return;
        this.sessionEndedSubject.next('expired');
        if (!this.isSignedInSubject.value || this.isRestoringSession$.value) return;

        this.publishSignedOut();

        const onSessionExpired = this.authConfig.onSessionExpired;
        if (onSessionExpired) runInInjectionContext(this.injector, onSessionExpired);
    }

    /**
     * Logs out through the session endpoints, with {@link logoutState}
     * `signing-out` until the server answers.
     *
     * - **The server cleared the cookies** (or answered 401: it holds no
     *   session to clear, and a refused refresh has already ended it):
     *   publishes signed out, stops renewing, sets `logoutState` back to
     *   `idle`, emits `logout` on {@link sessionEnded$}, then runs
     *   `AuthConfig.onLogout` in an injection context, or navigates to `/`
     *   when it is unset.
     * - **Anything else** (an outage, status 0, a 5xx): the cookies are still
     *   set, so nothing is published. The user stays signed in, renewal goes
     *   on, nothing navigates, and `logoutState` is `failed` for the app to
     *   say so and offer another try. Never publish signed out yourself on a
     *   failed logout: the screen would say signed out while a reload signs
     *   the user back in.
     */
    logout(): void {
        this.endSession(() => {
            const onLogout = this.authConfig.onLogout;
            if (onLogout) runInInjectionContext(this.injector, onLogout);
            else void this.router.navigate(['/']);
        });
    }

    /**
     * Logs out exactly as {@link logout} does, except for what follows a
     * logout the server confirmed: `next` runs, in an injection context,
     * INSTEAD of `AuthConfig.onLogout` and the default navigation to `/`.
     * `AuthService.switchAccount` starts the next sign-in from it, where a
     * navigation to `/` would land on a guarded page that signs straight back
     * in. A failed logout runs nothing and leaves `logoutState` `failed`.
     */
    logoutThen(next: () => void): void {
        this.endSession(next);
    }

    ngOnDestroy(): void {
        this.destroyed = true;
        if (this.listeningForStorage) window.removeEventListener('storage', this.onStorage);
        this.listeningForStorage = false;
        this.cancelRestore();
        this.availabilitySubscription?.unsubscribe();
        this.availabilitySubscription = undefined;
        this.clearKeepAlive();
        this.keepAliveSubscription?.unsubscribe();
        this.keepAliveSubscription = undefined;
    }

    /**
     * Renews a signed-in session's cookies; the keep-alive timer calls it
     * every 10 minutes. It runs only while the status is `signed-in`: not
     * during a restore, not while a failed renewal waits to retry.
     *
     * - A 401 means the server refused the refresh token (revoked, expired,
     *   signed out elsewhere): the session is over, as when the interceptor's
     *   refresh is refused ({@link expireSession}).
     * - Any other failure is an outage: the status becomes `unreachable`, the
     *   user stays published (guards keep their answer), and the restore's
     *   retry asks `currentUser()` again, at once when the API comes back,
     *   otherwise after 5, 15, 30 and then every 60 s. Its request goes
     *   through the interceptor, which renews expired cookies on the way.
     *
     * A sign-in, logout or teardown since the renewal started owns the
     * session, and its late answer is ignored.
     */
    private keepAlive(): void {
        if (this.destroyed || this.statusSignal() !== 'signed-in') return;
        const version = this.restoreVersion;
        this.keepAliveSubscription?.unsubscribe();
        this.keepAliveSubscription = this.refresh().subscribe({
            error: (error: unknown) => {
                if (!this.isCurrent(version)) return;
                if (isUnauthorized(error)) {
                    this.expireSession();
                    return;
                }
                // Not a restore: guards keep the answer they have.
                this.cancelRestore();
                this.statusSignal.set('unreachable');
                this.retryPending = true;
                this.scheduleRetry(this.restoreVersion);
            },
        });
    }

    /**
     * One refresh request, serialized with every other tab's (see
     * {@link refresh}). An answer under the lock is stamped for the tabs
     * queued behind it; with no lock there is no queue, and no stamp.
     */
    private crossTabRefresh(): Observable<unknown> {
        const locks = isPlatformBrowser(this.platformId) ? browserLocks() : undefined;
        const plain = () => this.endpoints.refresh();
        if (!locks) return plain();
        return new Observable<unknown>(subscriber => {
            const asked = Date.now();
            let granted = false;
            locks
                .request(SESSION_REFRESH_LOCK, () => {
                    granted = true;
                    if (lastRefreshedAt() > asked) {
                        // Another tab renewed the shared cookies while this one waited.
                        subscriber.next(null);
                        subscriber.complete();
                        return undefined;
                    }
                    return new Promise<void>(release => {
                        plain()
                            .pipe(
                                tap({ next: () => stampRefreshed() }),
                                finalize(release),
                            )
                            .subscribe(subscriber);
                    });
                })
                .catch((error: unknown) => {
                    if (granted) subscriber.error(error);
                    // The lock was refused (an opaque origin, say): refresh unserialized.
                    else plain().subscribe(subscriber);
                });
        });
    }

    /** See {@link logout}: `after` is what follows a logout the server confirmed. */
    private endSession(after: () => void): void {
        if (this.destroyed) return;
        this.logoutStateSignal.set('signing-out');
        this.endpoints.logout().subscribe({
            next: () => this.completeLogout(after),
            error: (error: unknown) => {
                if (this.destroyed) return;
                if (isUnauthorized(error)) this.completeLogout(after);
                else this.logoutStateSignal.set('failed');
            },
        });
    }

    /** A logout the server has answered: the session is over here too. */
    private completeLogout(after: () => void): void {
        if (this.destroyed) return;
        this.publishSignedOut();
        this.clearKeepAlive();
        this.sessionEndedSubject.next('logout');
        runInInjectionContext(this.injector, after);
    }

    /**
     * Another tab wrote {@link SESSION_ACCOUNT_KEY} (the `storage` event
     * never fires in the tab that wrote), or cleared the storage (`key`
     * null). A key naming the account this page holds is that tab restoring
     * the same session, and changes nothing. Anything else means the shared
     * cookies are no longer this page's session: ask the server whose they
     * are, and announce the answer on {@link accountChanged$}.
     */
    private readonly onStorage = (event: StorageEvent): void => {
        if (this.destroyed || (event.key !== SESSION_ACCOUNT_KEY && event.key !== null)) return;
        // This page's own sign-in is running: its restore asks the server
        // whose the cookies are anyway, and superseding it would lose the
        // restore it owes once its request answers.
        if (this.signInVersion === this.restoreVersion) return;
        if (storedAccountId() === (this.accountSignal()?.id ?? null)) return;
        this.restore();
    };

    /** A restore, with no account change to announce for its own sake. */
    private restoreSession(): void {
        this.beginRestore();
        this.requestCurrentUser(this.restoreVersion);
    }

    /** The restore a sign-in's request owes once it has answered. */
    private restoreAfterSignIn(): void {
        this.beginRestore();
        // Before the request: an endpoint may answer synchronously.
        this.signInVersion = this.restoreVersion;
        this.requestCurrentUser(this.restoreVersion);
    }

    private isCurrent(version: number): boolean {
        return !this.destroyed && version === this.restoreVersion;
    }

    private beginRestore(): void {
        this.cancelRestore();
        this.statusSignal.set('restoring');
        this.isRestoringSession$.next(true);
    }

    private cancelRestore(): void {
        this.restoreVersion++;
        this.clearRetryTimer();
        this.restoreSubscription?.unsubscribe();
        this.restoreSubscription = undefined;
        this.requestInFlight = false;
        this.retryPending = false;
        this.retryIndex = 0;
    }

    private clearRetryTimer(): void {
        if (this.retryTimer !== undefined) clearTimeout(this.retryTimer);
        this.retryTimer = undefined;
    }

    /** Renews a signed-in session every 10 minutes; a logout stops it. */
    private startKeepAlive(): void {
        if (this.destroyed || !isPlatformBrowser(this.platformId)) return;
        this.keepAliveTimer ??= setInterval(() => this.keepAlive(), KEEP_ALIVE_MS);
    }

    private clearKeepAlive(): void {
        if (this.keepAliveTimer !== undefined) clearInterval(this.keepAliveTimer);
        this.keepAliveTimer = undefined;
    }

    private scheduleRetry(version: number): void {
        if (this.availability.state() !== 'available' || this.retryTimer !== undefined) return;
        const delay = RETRY_DELAYS_MS[Math.min(this.retryIndex++, RETRY_DELAYS_MS.length - 1)];
        this.retryTimer = setTimeout(() => {
            this.retryTimer = undefined;
            if (this.availability.state() === 'available') this.requestCurrentUser(version);
        }, delay);
    }

    private requestCurrentUser(version: number): void {
        if (!this.isCurrent(version) || this.requestInFlight) return;
        this.requestInFlight = true;
        this.retryPending = false;
        this.restoreSubscription = this.endpoints.currentUser().subscribe({
            next: user => {
                if (!this.isCurrent(version)) return;
                this.publishAnswer(user);
            },
            error: (error: unknown) => {
                if (!this.isCurrent(version)) return;
                this.requestInFlight = false;
                if (isUnauthorized(error)) {
                    this.publishAnswer(null);
                } else {
                    // An outage is not an answer: keep what was published.
                    this.statusSignal.set('unreachable');
                    this.retryPending = true;
                    this.scheduleRetry(version);
                }
            },
        });
    }

    /** Publishes a restore's definitive answer and settles it. */
    private publishAnswer(user: TUser | null): void {
        this.requestInFlight = false;
        this.retryPending = false;
        this.retryIndex = 0;
        this.clearRetryTimer();
        this.statusSignal.set(user ? 'signed-in' : 'signed-out');
        // No session is left for a failed logout to have missed.
        if (!user) this.logoutStateSignal.set('idle');
        else this.startKeepAlive();
        // Publish identity before waking guards waiting for a settled session.
        this.publishUser(user);
        this.isSignedInSubject.next(!!user);
        // A definitive answer: tell the other tabs whose the cookies are.
        const account = this.accountSignal();
        if (isPlatformBrowser(this.platformId) && (account || !user)) storeAccountId(account);
        const before = this.accountBefore;
        this.accountBefore = undefined;
        this.signInVersion = undefined;
        this.settleSessionRestore();
        if (before && before.account?.id !== account?.id) {
            this.accountChangedSubject.next({ previous: before.account, account });
        }
    }

    /** Publishes `user` and the account read from it. */
    private publishUser(user: TUser | null): void {
        this.accountSignal.set(sessionAccountOf(user));
        this.currentUserSubject.next(user);
    }

    /** Ends the session locally, superseding any restore still running. */
    private publishSignedOut(): void {
        // This page's own logout or expiry, not a change to announce.
        this.accountBefore = undefined;
        this.cancelRestore();
        this.isRestoringSession$.next(true);
        this.publishAnswer(null);
    }

    /**
     * Marks the session restore finished. Clears the pending-restoration flag first so
     * that the `isInitialized$` emission is the last thing to change — by then
     * every input to `authResolved$` already holds its final value, so the
     * snapshot subscribers receive is the real one.
     */
    private settleSessionRestore(): void {
        this.isRestoringSession$.next(false);
        this.isInitialized$.next(true);
    }
}

function isUnauthorized(error: unknown): boolean {
    return error instanceof HttpErrorResponse && error.status === 401;
}

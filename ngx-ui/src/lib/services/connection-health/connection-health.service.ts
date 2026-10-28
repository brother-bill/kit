import type { EnvironmentProviders, Provider, Signal } from '@angular/core';
import {
    DestroyRef,
    Injectable,
    InjectionToken,
    PLATFORM_ID,
    inject,
    provideEnvironmentInitializer,
    signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { HttpInterceptorFn } from '@angular/common/http';
import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { TimeoutError, catchError, finalize, tap, throwError } from 'rxjs';
import type {
    ConnectionHealthState,
    ConnectionHealthThresholds,
    ConnectionSample,
    ConnectionSampleOutcome,
} from './connection-health';
import {
    DEFAULT_CONNECTION_HEALTH_THRESHOLDS,
    judgeConnection,
    outcomeForStatus,
    recentSamples,
} from './connection-health';

export interface ConnectionHealthConfig {
    /** The API's base, as the app calls it (`/api`). */
    apiBaseUrl: string;
    /**
     * What the "retrying" probe reads, relative to `apiBaseUrl`. Defaults to
     * `health/live`, for the reason `ApiAvailabilityConfig.healthPath` gives:
     * the bare base is answered by the static host.
     */
    healthPath?: string;
    /**
     * Origins besides the page's own whose loads count: an asset CDN. Its
     * slowness is the player's slowness as much as the API's is.
     */
    watchOrigins?: readonly string[];
    /** Measure API calls made with native fetch, not only HttpClient. */
    monitorFetch?: boolean;
    /**
     * Measure every script, stylesheet, image and XHR the browser loads from
     * a watched origin (Resource Timing), boot included: the observer is
     * buffered, so loads before the app started count too.
     */
    observeResources?: boolean;
    /** Where the banner's "what is going on" link goes. No link when unset. */
    statusUrl?: string;
    thresholds?: Partial<ConnectionHealthThresholds>;
    /** Gaps between "retrying" probes while degraded; the last repeats. */
    probeDelaysMs?: readonly number[];
}

export const CONNECTION_HEALTH_CONFIG = new InjectionToken<ConnectionHealthConfig>(
    'CONNECTION_HEALTH_CONFIG',
    { providedIn: 'root', factory: () => ({ apiBaseUrl: '/api' }) },
);

const DEFAULT_PROBE_DELAYS = [5_000, 10_000, 20_000, 30_000] as const;
const DEFAULT_HEALTH_PATH = 'health/live';
/** How often a degraded verdict is re-read, so old samples age out. */
const REJUDGE_MS = 2_000;

/**
 * What browsers say when a dynamic `import()` could not fetch its chunk:
 * Chromium, Firefox and Safari, in that order.
 */
const CHUNK_FAILURE =
    /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;

/** One request being timed. End it once; a second end is ignored. */
export interface ConnectionTicket {
    end(outcome: ConnectionSampleOutcome): void;
    /** Cancelled by the caller: no sample, unless it had already stalled. */
    cancel(): void;
}

/** Resource Timing initiators that are streams or pings, not loads. */
const IGNORED_INITIATORS = new Set(['video', 'audio', 'beacon', 'track']);

/**
 * Connection health (2026-10-28): is the player's link to the servers slow,
 * failing, or fine — and say so while it lasts.
 *
 * It hears every request it can: HttpClient through
 * `connectionHealthInterceptor`, native fetch to the API when
 * `monitorFetch`, every load from a watched origin through Resource Timing
 * when `observeResources`, a `<script>` or `<link>` that fails, a dynamic
 * import that cannot fetch its chunk, and whatever the app reports itself
 * (`begin` / `record`: a game's asset loader). A request still running after
 * `stallMs` counts as a timeout at that moment, not whenever it ends.
 *
 * While the verdict is not `ok` it probes the API's health route with
 * backoff, which is the "retrying" the banner promises: recovery is noticed
 * even when nothing else is being loaded. It never retries the app's own
 * requests.
 *
 * Offline is not its business: a device with no network is
 * `ApiAvailabilityService`'s `offline`, and nothing is recorded meanwhile.
 */
@Injectable({ providedIn: 'root' })
export class ConnectionHealthService {
    private readonly config = inject(CONNECTION_HEALTH_CONFIG);
    private readonly destroyRef = inject(DestroyRef);
    private readonly platformId = inject(PLATFORM_ID);
    private readonly thresholds: ConnectionHealthThresholds = {
        ...DEFAULT_CONNECTION_HEALTH_THRESHOLDS,
        ...this.config.thresholds,
    };
    private readonly current = signal<ConnectionHealthState>('ok');
    private samples: ConnectionSample[] = [];
    private started = false;
    private rejudgeTimer: ReturnType<typeof setInterval> | undefined;
    private probeTimer: ReturnType<typeof setTimeout> | undefined;
    private probeIndex = 0;
    private probing = false;
    private observer: PerformanceObserver | undefined;
    private rawFetch: typeof fetch | undefined;
    private fetchWrapper: typeof fetch | undefined;

    readonly state: Signal<ConnectionHealthState> = this.current.asReadonly();
    readonly statusUrl = this.config.statusUrl ?? null;

    constructor() {
        this.destroyRef.onDestroy(() => this.stop());
    }

    start(): void {
        if (this.started || !isPlatformBrowser(this.platformId)) return;
        this.started = true;
        window.addEventListener('error', this.onElementError, true);
        window.addEventListener('unhandledrejection', this.onRejection);
        if (this.config.monitorFetch && typeof globalThis.fetch === 'function') {
            this.installFetchMonitor();
        }
        if (this.config.observeResources) this.observeResources();
    }

    /** Start timing one request. */
    begin(): ConnectionTicket {
        const startedAt = Date.now();
        let open = true;
        const stall = setTimeout(() => {
            if (!open) return;
            open = false;
            this.record('timeout', Date.now() - startedAt);
        }, this.thresholds.stallMs);
        const close = (): boolean => {
            clearTimeout(stall);
            if (!open) return false;
            open = false;
            return true;
        };
        return {
            end: outcome => {
                if (close()) this.record(outcome, Date.now() - startedAt);
            },
            cancel: () => void close(),
        };
    }

    /** One finished request. */
    record(outcome: ConnectionSampleOutcome, durationMs: number): void {
        if (this.destroyRef.destroyed || !this.online()) return;
        const now = Date.now();
        this.samples.push({ at: now, durationMs: Math.max(0, durationMs), outcome });
        // Keep the list bounded: only the window's newest ever count.
        this.samples = recentSamples(this.samples, now, this.thresholds);
        this.judge();
    }

    /** A dynamic import that could not fetch its chunk. */
    recordChunkFailure(): void {
        this.record('failed', 0);
    }

    /** Does a load from this URL say anything about the player's link? */
    isWatched(url: string): boolean {
        const target = this.parse(url);
        if (!target) return false;
        if (target.origin === window.location.origin) return true;
        return (this.config.watchOrigins ?? []).some(origin => this.parse(origin)?.origin === target.origin);
    }

    isApiRequest(url: string): boolean {
        const target = this.parse(url);
        const base = this.parse(this.config.apiBaseUrl);
        if (!target || !base) return false;
        const basePath = base.pathname.replace(/\/+$/, '');
        return (
            target.origin === base.origin &&
            (target.pathname === basePath || target.pathname.startsWith(`${basePath}/`))
        );
    }

    private parse(url: string): URL | null {
        try {
            return new URL(url, window.location.href);
        } catch {
            return null;
        }
    }

    private online(): boolean {
        return typeof navigator === 'undefined' || navigator.onLine !== false;
    }

    private judge(): void {
        const next = judgeConnection(this.samples, Date.now(), this.current(), this.thresholds);
        if (next !== this.current()) this.current.set(next);
        if (next === 'ok') this.settle();
        else this.keepRetrying();
    }

    /** Degraded: re-read the verdict as samples age, and probe with backoff. */
    private keepRetrying(): void {
        if (!this.started) return;
        this.rejudgeTimer ??= setInterval(() => this.judge(), REJUDGE_MS);
        if (this.probeTimer || this.probing) return;
        const delays = this.config.probeDelaysMs?.length ? this.config.probeDelaysMs : DEFAULT_PROBE_DELAYS;
        const delay = delays[Math.min(this.probeIndex, delays.length - 1)];
        this.probeIndex++;
        this.probeTimer = setTimeout(() => {
            this.probeTimer = undefined;
            void this.probe();
        }, delay);
    }

    private settle(): void {
        if (this.rejudgeTimer) clearInterval(this.rejudgeTimer);
        this.rejudgeTimer = undefined;
        if (this.probeTimer) clearTimeout(this.probeTimer);
        this.probeTimer = undefined;
        this.probeIndex = 0;
    }

    private async probe(): Promise<void> {
        if (this.destroyRef.destroyed) return;
        const fetcher = this.rawFetch ?? globalThis.fetch;
        if (typeof fetcher !== 'function') return;
        const base = this.config.apiBaseUrl.replace(/\/+$/, '');
        const path = (this.config.healthPath ?? DEFAULT_HEALTH_PATH).replace(/^\/+/, '');
        const controller = new AbortController();
        const ticket = this.begin();
        const abort = setTimeout(() => controller.abort(), this.thresholds.stallMs);
        this.probing = true;
        try {
            const response = await fetcher(path ? `${base}/${path}` : base, {
                method: 'HEAD',
                cache: 'no-store',
                credentials: 'include',
                signal: controller.signal,
            });
            ticket.end(outcomeForStatus(response.status));
        } catch {
            ticket.end(controller.signal.aborted ? 'timeout' : 'failed');
        } finally {
            clearTimeout(abort);
            this.probing = false;
        }
        if (this.current() !== 'ok') this.keepRetrying();
    }

    private installFetchMonitor(): void {
        const rawFetch = globalThis.fetch;
        this.rawFetch = rawFetch;
        const wrapper: typeof fetch = async (input, init) => {
            const url = input instanceof Request ? input.url : String(input);
            if (!this.isApiRequest(url)) return rawFetch(input, init);
            const ticket = this.begin();
            try {
                const response = await rawFetch(input, init);
                ticket.end(outcomeForStatus(response.status));
                return response;
            } catch (error) {
                // An abort is the caller's choice, not the network's answer.
                if ((error as { name?: unknown } | null)?.name === 'AbortError') ticket.cancel();
                else ticket.end('failed');
                throw error;
            }
        };
        this.fetchWrapper = wrapper;
        globalThis.fetch = wrapper;
    }

    private observeResources(): void {
        if (typeof PerformanceObserver === 'undefined') return;
        try {
            this.observer = new PerformanceObserver(list => {
                for (const entry of list.getEntries()) this.onResource(entry as PerformanceResourceTiming);
            });
            this.observer.observe({ type: 'resource', buffered: true });
        } catch {
            this.observer = undefined;
        }
    }

    /**
     * One load the browser finished. Time to first byte where the browser
     * shows it (same origin, or `Timing-Allow-Origin`), so a big file on a
     * fine link is not mistaken for a slow one; the whole duration otherwise.
     */
    private onResource(entry: PerformanceResourceTiming): void {
        if (IGNORED_INITIATORS.has(entry.initiatorType)) return;
        if (!this.isWatched(entry.name)) return;
        // HttpClient and the fetch monitor time these themselves.
        if (this.isApiRequest(entry.name)) return;
        const sameOrigin = this.parse(entry.name)?.origin === window.location.origin;
        if (sameOrigin && (entry.initiatorType === 'xmlhttprequest' || entry.initiatorType === 'fetch')) return;
        // A cache hit says nothing about the network.
        if (entry.transferSize === 0 && entry.encodedBodySize > 0) return;
        const latency = entry.responseStart > 0 ? entry.responseStart - entry.startTime : entry.duration;
        const status = (entry as { responseStatus?: number }).responseStatus;
        const outcome = typeof status === 'number' && status >= 500 ? 'server-error' : 'ok';
        this.record(outcome, latency);
    }

    private readonly onElementError = (event: Event): void => {
        const target = event.target;
        let url: string | null = null;
        if (typeof HTMLScriptElement !== 'undefined' && target instanceof HTMLScriptElement) url = target.src;
        else if (typeof HTMLLinkElement !== 'undefined' && target instanceof HTMLLinkElement) url = target.href;
        if (url && this.isWatched(url)) this.record('failed', 0);
    };

    private readonly onRejection = (event: PromiseRejectionEvent): void => {
        const reason = event.reason as { message?: unknown } | null | undefined;
        const message = typeof reason?.message === 'string' ? reason.message : String(reason ?? '');
        if (CHUNK_FAILURE.test(message)) this.recordChunkFailure();
    };

    private stop(): void {
        this.settle();
        if (!this.started) return;
        window.removeEventListener('error', this.onElementError, true);
        window.removeEventListener('unhandledrejection', this.onRejection);
        this.observer?.disconnect();
        this.observer = undefined;
        if (this.fetchWrapper && globalThis.fetch === this.fetchWrapper && this.rawFetch) {
            globalThis.fetch = this.rawFetch;
        }
        this.fetchWrapper = undefined;
        this.rawFetch = undefined;
        this.started = false;
    }
}

/** Is this the message a dynamic import gives when its chunk did not load? */
export function isChunkLoadFailure(error: unknown): boolean {
    const message = (error as { message?: unknown } | null | undefined)?.message;
    return typeof message === 'string' && CHUNK_FAILURE.test(message);
}

/**
 * Times every HttpClient request to a watched origin (the page's own, the
 * API, `watchOrigins`). Observes only: nothing is retried or altered.
 */
export const connectionHealthInterceptor: HttpInterceptorFn = (request, next) => {
    const health = inject(ConnectionHealthService);
    if (!health.isWatched(request.url)) return next(request);
    const ticket = health.begin();
    return next(request).pipe(
        tap(event => {
            if (event instanceof HttpResponse) ticket.end(outcomeForStatus(event.status));
        }),
        catchError((error: unknown) => {
            if (error instanceof HttpErrorResponse) ticket.end(outcomeForStatus(error.status));
            else if (error instanceof TimeoutError) ticket.end('timeout');
            else ticket.cancel();
            return throwError(() => error);
        }),
        // Unsubscribed before an answer (a cancelled request): no sample.
        finalize(() => ticket.cancel()),
    );
};

export function provideConnectionHealth(
    config: ConnectionHealthConfig,
): (Provider | EnvironmentProviders)[] {
    return [
        { provide: CONNECTION_HEALTH_CONFIG, useValue: config },
        provideEnvironmentInitializer(() => inject(ConnectionHealthService).start()),
    ];
}

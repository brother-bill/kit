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
import { HttpErrorResponse, HttpResponseBase } from '@angular/common/http';
import { catchError, finalize, tap, throwError } from 'rxjs';
import { ConnectionQualityService } from '../connection-quality/connection-quality.service';

export type ApiAvailabilityState = 'available' | 'checking' | 'offline' | 'outage';
export type ApiFailureKind = 'unauthorized' | 'offline' | 'endpoint' | 'probe';

export interface ApiAvailabilityConfig {
    apiBaseUrl: string;
    /**
     * A safe read, relative to `apiBaseUrl`, used only to establish whether the
     * API as a whole is reachable. Defaults to `health/live`. It must be a path
     * the edge forwards to the origin: the Pages Worker and the tunnel route
     * only `<apiBaseUrl>/*`, so the bare base is answered by the static host
     * and would report `available` through a 502/530 outage.
     */
    healthPath?: string;
    /** Opt in for apps whose API clients use native fetch rather than HttpClient. */
    monitorFetch?: boolean;
    probeTimeoutMs?: number;
    retryDelaysMs?: readonly number[];
    /**
     * Time API requests for ConnectionQualityService, so slow responses show
     * the slow-connection banner. Off by default: an app opts in once it has
     * listed its slow-by-design endpoints in `latencyExempt`.
     */
    trackLatency?: boolean;
    /**
     * Requests that are slow by design (an LLM answer, a bank sync), as
     * patterns over the path after `apiBaseUrl` (`llm/chat`, no leading
     * slash). They are not timed for ConnectionQualityService, so waiting on
     * one never reads as a slow connection. Availability still counts them.
     */
    latencyExempt?: readonly RegExp[];
    /**
     * The API contract this build was compiled against, and the response
     * header the API sends its own on: `CONTRACTS_HASH` and
     * `CONTRACTS_HASH_HEADER` from `@singularity/contracts/contracts-hash`.
     * An API response carrying a different hash is reported once per session
     * through `API_CONTRACTS_MISMATCH_REPORTER`: this build and the API it is
     * talking to were generated from different specs, so a strict request
     * schema may refuse what this build sends (audit LIB-36). A response
     * without the header is not compared. Off when unset.
     */
    contracts?: { hash: string; header: string };
}

/** This build's contracts hash, and the one an API response carried. */
export interface ApiContractsMismatch {
    client: string;
    server: string;
}

/**
 * Where a contracts mismatch goes. An app points it at its crash reporter;
 * the default logs it. Called at most once per session.
 */
export const API_CONTRACTS_MISMATCH_REPORTER = new InjectionToken<
    (mismatch: ApiContractsMismatch) => void
>('API_CONTRACTS_MISMATCH_REPORTER', {
    providedIn: 'root',
    factory: () => mismatch =>
        console.warn('[api-availability] the API was built from other contracts', mismatch),
});

const DEFAULT_RETRY_DELAYS = [5_000, 15_000, 30_000, 60_000] as const;
const DEFAULT_HEALTH_PATH = 'health/live';

export const API_AVAILABILITY_CONFIG = new InjectionToken<ApiAvailabilityConfig>(
    'API_AVAILABILITY_CONFIG',
    { providedIn: 'root', factory: () => ({ apiBaseUrl: '/api' }) },
);

/**
 * Whether a request to `url` (under `apiBaseUrl`) should be timed for
 * ConnectionQualityService: `trackLatency` is on and no `latencyExempt`
 * pattern matches.
 */
export function tracksApiLatency(config: ApiAvailabilityConfig, url: string): boolean {
    if (!config.trackLatency) return false;
    const exempt = config.latencyExempt ?? [];
    if (exempt.length === 0) return true;
    const origin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
    try {
        const base = new URL(config.apiBaseUrl, origin).pathname.replace(/\/+$/, '');
        const path = new URL(url, origin).pathname.slice(base.length).replace(/^\/+/, '');
        return !exempt.some(pattern => pattern.test(path));
    } catch {
        return true;
    }
}

/**
 * Classifies an endpoint failure without mistaking authentication, offline
 * devices, or one broken endpoint for a service-wide outage.
 */
export function classifyApiFailure(status: number, online: boolean): ApiFailureKind {
    if (status === 401 || status === 403) return 'unauthorized';
    if (!online) return 'offline';
    if (status === 0 || status >= 500) return 'probe';
    return 'endpoint';
}

@Injectable({ providedIn: 'root' })
export class ApiAvailabilityService {
    private readonly config = inject(API_AVAILABILITY_CONFIG);
    private readonly destroyRef = inject(DestroyRef);
    private readonly platformId = inject(PLATFORM_ID);
    private readonly quality = inject(ConnectionQualityService);
    private readonly reportContractsMismatch = inject(API_CONTRACTS_MISMATCH_REPORTER);
    private readonly current = signal<ApiAvailabilityState>('available');
    private contractsMismatchReported = false;
    private started = false;
    private retryIndex = 0;
    private retryTimer: ReturnType<typeof setTimeout> | undefined;
    private probeTimeout: ReturnType<typeof setTimeout> | undefined;
    private probeAbort: AbortController | undefined;
    private rawFetch: typeof fetch | undefined;
    private fetchWrapper: typeof fetch | undefined;

    readonly state: Signal<ApiAvailabilityState> = this.current.asReadonly();

    constructor() {
        this.destroyRef.onDestroy(() => this.stop());
    }

    start(): void {
        if (this.started || !isPlatformBrowser(this.platformId)) return;
        this.started = true;
        window.addEventListener('offline', this.onOffline);
        window.addEventListener('online', this.onOnline);

        if (!navigator.onLine) this.current.set('offline');
        if (this.config.monitorFetch && typeof globalThis.fetch === 'function') {
            this.installFetchMonitor();
        }
    }

    /** Records one API response. Original requests are observed, never retried. */
    recordResponse(status: number): void {
        if (this.destroyRef.destroyed) return;
        const kind = classifyApiFailure(status, this.online());
        if (kind === 'offline') {
            this.setOffline();
        } else if (kind === 'probe') {
            this.confirmWithProbe();
        } else {
            // A 401, 403, or endpoint-local 4xx still proves the API answered.
            this.setAvailable();
        }
    }

    /**
     * Compares the contracts hash an API response carried with this build's
     * (`ApiAvailabilityConfig.contracts`). The first difference is reported;
     * later ones in the same session are not, whatever they say.
     */
    recordContracts(headers: { get(name: string): string | null }): void {
        const contracts = this.config.contracts;
        if (!contracts || this.contractsMismatchReported || this.destroyRef.destroyed) return;
        const server = headers.get(contracts.header);
        if (!server || server === contracts.hash) return;
        this.contractsMismatchReported = true;
        this.reportContractsMismatch({ client: contracts.hash, server });
    }

    private readonly onOffline = (): void => this.setOffline();
    private readonly onOnline = (): void => this.confirmWithProbe();

    private online(): boolean {
        return typeof navigator === 'undefined' || navigator.onLine;
    }

    private isApiRequest(input: RequestInfo | URL): boolean {
        const requestUrl = input instanceof Request ? input.url : String(input);
        try {
            const base = new URL(this.config.apiBaseUrl, window.location.origin);
            const target = new URL(requestUrl, window.location.origin);
            const basePath = base.pathname.replace(/\/+$/, '');
            return (
                target.origin === base.origin &&
                (target.pathname === basePath || target.pathname.startsWith(`${basePath}/`))
            );
        } catch {
            return false;
        }
    }

    private installFetchMonitor(): void {
        this.rawFetch = globalThis.fetch;
        const rawFetch = this.rawFetch;
        const wrapper: typeof fetch = async (input, init) => {
            if (!this.isApiRequest(input)) return rawFetch(input, init);
            const url = input instanceof Request ? input.url : String(input);
            const settle = tracksApiLatency(this.config, url)
                ? this.quality.begin('api')
                : () => undefined;
            try {
                const response = await rawFetch(input, init);
                settle('ok');
                this.recordResponse(response.status);
                this.recordContracts(response.headers);
                return response;
            } catch (error) {
                const aborted = error instanceof DOMException && error.name === 'AbortError';
                settle(aborted ? 'canceled' : 'failed');
                this.recordResponse(0);
                throw error;
            }
        };
        this.fetchWrapper = wrapper;
        globalThis.fetch = wrapper;
    }

    private confirmWithProbe(): void {
        if (!this.online()) {
            this.setOffline();
            return;
        }
        if (this.probeAbort || this.retryTimer) return;

        if (this.current() !== 'outage') this.current.set('checking');
        const controller = new AbortController();
        this.probeAbort = controller;
        this.probeTimeout = setTimeout(
            () => controller.abort(),
            this.config.probeTimeoutMs ?? 5_000,
        );
        const base = this.config.apiBaseUrl.replace(/\/+$/, '');
        const path = (this.config.healthPath ?? DEFAULT_HEALTH_PATH).replace(/^\/+/, '');
        const url = path ? `${base}/${path}` : base;
        const probe = this.rawFetch ?? globalThis.fetch;

        void probe(url, {
            method: 'HEAD',
            credentials: 'include',
            cache: 'no-store',
            signal: controller.signal,
        })
            .then(response => {
                if (this.probeAbort !== controller || controller.signal.aborted) return;
                if (response.status >= 500) {
                    this.setOutage();
                } else {
                    // 401/403/404 are healthy here: the server answered the probe.
                    this.setAvailable();
                }
            })
            .catch(() => {
                if (this.probeAbort !== controller) return;
                if (!this.online()) this.setOffline();
                else this.setOutage();
            })
            .finally(() => {
                if (this.probeAbort !== controller) return;
                if (this.probeTimeout) clearTimeout(this.probeTimeout);
                this.probeTimeout = undefined;
                if (this.probeAbort === controller) this.probeAbort = undefined;
            });
    }

    private setAvailable(): void {
        this.clearRetry();
        this.retryIndex = 0;
        this.current.set('available');
    }

    private setOffline(): void {
        this.clearRetry();
        this.current.set('offline');
    }

    private setOutage(): void {
        this.current.set('outage');
        const delays = this.config.retryDelaysMs ?? DEFAULT_RETRY_DELAYS;
        const delay = delays[Math.min(this.retryIndex, delays.length - 1)];
        this.retryIndex++;
        this.retryTimer = setTimeout(() => {
            this.retryTimer = undefined;
            this.confirmWithProbe();
        }, delay);
    }

    private clearRetry(): void {
        if (this.retryTimer) clearTimeout(this.retryTimer);
        this.retryTimer = undefined;
        if (this.probeTimeout) clearTimeout(this.probeTimeout);
        this.probeTimeout = undefined;
        // Dropped, not aborted: a late answer is ignored once this reference is
        // gone, and scripts that wrap fetch turn an abort into an unhandled error.
        this.probeAbort = undefined;
    }

    private stop(): void {
        this.clearRetry();
        if (!this.started) return;
        window.removeEventListener('offline', this.onOffline);
        window.removeEventListener('online', this.onOnline);
        this.clearRetry();
        if (this.fetchWrapper && globalThis.fetch === this.fetchWrapper && this.rawFetch) {
            globalThis.fetch = this.rawFetch;
        }
        this.fetchWrapper = undefined;
        this.rawFetch = undefined;
        this.started = false;
    }
}

export const apiAvailabilityInterceptor: HttpInterceptorFn = (request, next) => {
    const availability = inject(ApiAvailabilityService);
    const config = inject(API_AVAILABILITY_CONFIG);
    const base = config.apiBaseUrl.replace(/\/+$/, '');
    const isApiRequest = request.url === base || request.url.startsWith(`${base}/`);
    if (!isApiRequest) return next(request);

    // Latency is timed to the first answer (headers, or the whole response
    // when progress events are off). A request the caller drops is neither
    // fast nor slow.
    const settle = tracksApiLatency(config, request.url)
        ? inject(ConnectionQualityService).begin('api')
        : () => undefined;
    return next(request).pipe(
        tap(response => {
            if ('status' in response) {
                settle('ok');
                availability.recordResponse(response.status);
            }
            if (response instanceof HttpResponseBase) availability.recordContracts(response.headers);
        }),
        catchError((error: unknown) => {
            if (error instanceof HttpErrorResponse) {
                settle(error.status === 0 ? 'failed' : 'ok');
                availability.recordResponse(error.status);
                // A refusal carries the header too, and a 400 is the likeliest
                // symptom of the skew it detects.
                availability.recordContracts(error.headers);
            }
            return throwError(() => error);
        }),
        finalize(() => settle('canceled')),
    );
};

export function provideApiAvailability(
    config: ApiAvailabilityConfig,
): (Provider | EnvironmentProviders)[] {
    if (config.retryDelaysMs?.length === 0) {
        throw new Error('ApiAvailabilityConfig.retryDelaysMs must contain at least one delay');
    }
    return [
        { provide: API_AVAILABILITY_CONFIG, useValue: config },
        provideEnvironmentInitializer(() => inject(ApiAvailabilityService).start()),
    ];
}

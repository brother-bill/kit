import type { Signal } from '@angular/core';
import {
    DestroyRef,
    Injectable,
    InjectionToken,
    PLATFORM_ID,
    computed,
    inject,
    signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface ConnectionQualityConfig {
    /**
     * A request or chunk that takes at least this long counts as slow, and one
     * still in flight at this age makes the connection slow at once: the
     * person is staring at a spinner now, not after the response lands.
     */
    slowAfterMs?: number;
    /** How many finished operations to remember. */
    sampleSize?: number;
    /** How many of the remembered operations must be slow (or failed). */
    slowSamples?: number;
}

export const CONNECTION_QUALITY_CONFIG = new InjectionToken<ConnectionQualityConfig>(
    'CONNECTION_QUALITY_CONFIG',
    { providedIn: 'root', factory: () => ({}) },
);

const DEFAULT_SLOW_AFTER_MS = 4_000;
const DEFAULT_SAMPLE_SIZE = 4;
const DEFAULT_SLOW_SAMPLES = 2;

/** What one tracked operation came to. */
export type ConnectionOutcome =
    /** The server answered (any status) or the chunk loaded. */
    | 'ok'
    /** No answer at all: a network error, a timeout, a chunk that failed. */
    | 'failed'
    /** The caller gave up (an unsubscribed request): says nothing either way. */
    | 'cancelled';

export type ConnectionOperation = 'api' | 'chunk';

/**
 * Whether the connection to the app's own servers is slow, as opposed to
 * down. ApiAvailabilityService answers "can we reach the API at all";
 * this answers "is it taking long enough that the person should be told",
 * from API latency and failures and from lazy chunk loads. The two stay
 * separate on purpose: consumers act on `state === 'available'` (auth
 * retries, guards) and a slow-but-answering API must not change that.
 *
 * Slow means any of:
 * - an operation still in flight past `slowAfterMs`;
 * - `slowSamples` of the last `sampleSize` finished operations were slow or
 *   failed (so one slow request does not flash a banner, and three quick
 *   ones in a row clear it);
 * - the last lazy chunk failed to load, until one loads.
 */
@Injectable({ providedIn: 'root' })
export class ConnectionQualityService {
    private readonly config = inject(CONNECTION_QUALITY_CONFIG);
    private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly stalled = signal(0);
    private readonly samples = signal<readonly boolean[]>([]);
    private readonly chunkFailed = signal(false);
    private readonly timers = new Set<ReturnType<typeof setTimeout>>();

    private readonly slowAfterMs = this.config.slowAfterMs ?? DEFAULT_SLOW_AFTER_MS;
    private readonly sampleSize = this.config.sampleSize ?? DEFAULT_SAMPLE_SIZE;
    private readonly slowSamples = this.config.slowSamples ?? DEFAULT_SLOW_SAMPLES;

    readonly slow: Signal<boolean> = computed(
        () =>
            this.stalled() > 0 ||
            this.chunkFailed() ||
            this.samples().filter(Boolean).length >= this.slowSamples,
    );

    constructor() {
        inject(DestroyRef).onDestroy(() => {
            this.timers.forEach(timer => clearTimeout(timer));
            this.timers.clear();
        });
    }

    /**
     * Starts timing one operation. Call the returned function exactly once
     * when it settles; later calls are ignored.
     */
    begin(operation: ConnectionOperation): (outcome: ConnectionOutcome) => void {
        if (!this.browser) return () => undefined;
        const startedAt = Date.now();
        let stalled = false;
        let settled = false;
        const timer = setTimeout(() => {
            this.timers.delete(timer);
            stalled = true;
            this.stalled.update(count => count + 1);
        }, this.slowAfterMs);
        this.timers.add(timer);

        return outcome => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            this.timers.delete(timer);
            if (stalled) this.stalled.update(count => count - 1);
            if (outcome === 'cancelled') return;

            if (operation === 'chunk') this.chunkFailed.set(outcome === 'failed');
            const slow = outcome === 'failed' || Date.now() - startedAt >= this.slowAfterMs;
            this.samples.update(samples => [...samples, slow].slice(-this.sampleSize));
        };
    }
}

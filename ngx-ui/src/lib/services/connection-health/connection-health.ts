/**
 * The connection-health verdict, with no Angular, no DOM and no clock of its
 * own: samples in, one of three states out. `ConnectionHealthService` feeds
 * it; this file is where the thresholds are decided, so a spec can hold them.
 *
 * Why it exists: on 2026-10-27/28 a Cloudflare edge degraded for about
 * twenty hours. For players behind it, half of every static file and API call
 * took 5–20s or timed out, and nothing said so. A game sat on its loading
 * screen, and its owner thought the server was down. The availability
 * service only saw outright failures; slowness was invisible.
 */

/** `ok`: nothing to say. `slow`: amber. `unreachable`: red. */
export type ConnectionHealthState = 'ok' | 'slow' | 'unreachable';

/**
 * How one request ended. `ok` is any answer from the server, a 4xx included
 * (the server answered). `timeout` is a request still in flight past the
 * stall limit, or aborted by its own timeout. `failed` is a network error
 * (status 0). `server-error` is a 5xx, the edge's 520–530 among them.
 */
export type ConnectionSampleOutcome = 'ok' | 'timeout' | 'failed' | 'server-error';

export interface ConnectionSample {
    /** When it ended, in the tracker's clock (ms). */
    readonly at: number;
    /** How long it took; for a timeout, how long it had waited. */
    readonly durationMs: number;
    readonly outcome: ConnectionSampleOutcome;
}

export interface ConnectionHealthThresholds {
    /** Samples older than this no longer count. */
    readonly windowMs: number;
    /** Only the newest this many samples count. */
    readonly maxSamples: number;
    /** Fewer samples than this cannot say `slow` on latency alone. */
    readonly minSamples: number;
    /** Median latency above this turns `ok` into `slow`. */
    readonly slowMedianMs: number;
    /**
     * …and `slow` back into `ok` only once the median is at or below this.
     * Lower than `slowMedianMs`, so a median hovering at the line does not
     * flash the banner on and off.
     */
    readonly recoverMedianMs: number;
    /** This many failures (any kind) in the window is `slow` on its own. */
    readonly slowFailures: number;
    /**
     * The newest this many samples ALL failed: `unreachable`. Consecutive,
     * so one answer in between is proof the servers can still be reached.
     */
    readonly unreachableFailures: number;
    /** A request still in flight after this long counts as a timeout. */
    readonly stallMs: number;
}

export const DEFAULT_CONNECTION_HEALTH_THRESHOLDS: ConnectionHealthThresholds = {
    windowMs: 60_000,
    maxSamples: 20,
    minSamples: 3,
    slowMedianMs: 3_000,
    recoverMedianMs: 2_000,
    slowFailures: 2,
    unreachableFailures: 3,
    stallMs: 10_000,
};

/** A status to an outcome: 0 is the network, 5xx is the server or its edge. */
export function outcomeForStatus(status: number): ConnectionSampleOutcome {
    if (status === 0) return 'failed';
    if (status >= 500) return 'server-error';
    return 'ok';
}

/** The median of a non-empty list; the upper middle for an even count. */
export function median(values: readonly number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
}

/** The samples that still count at `now`, oldest first. */
export function recentSamples(
    samples: readonly ConnectionSample[],
    now: number,
    thresholds: ConnectionHealthThresholds,
): ConnectionSample[] {
    const fresh = samples.filter(sample => now - sample.at <= thresholds.windowMs);
    return fresh.slice(-thresholds.maxSamples);
}

/**
 * The verdict at `now`. `previous` is the last verdict, which only moves the
 * latency line (`recoverMedianMs` once already slow).
 */
export function judgeConnection(
    samples: readonly ConnectionSample[],
    now: number,
    previous: ConnectionHealthState,
    thresholds: ConnectionHealthThresholds = DEFAULT_CONNECTION_HEALTH_THRESHOLDS,
): ConnectionHealthState {
    const recent = recentSamples(samples, now, thresholds);
    if (recent.length === 0) return 'ok';

    const tail = recent.slice(-thresholds.unreachableFailures);
    if (
        tail.length === thresholds.unreachableFailures &&
        tail.every(sample => sample.outcome !== 'ok')
    ) {
        return 'unreachable';
    }

    const failures = recent.filter(sample => sample.outcome !== 'ok').length;
    if (failures >= thresholds.slowFailures) return 'slow';

    // Too few samples never RAISE the banner on latency; once it is up, the
    // few there are still decide whether it can come down.
    if (recent.length < thresholds.minSamples && previous === 'ok') return 'ok';
    const line = previous === 'ok' ? thresholds.slowMedianMs : thresholds.recoverMedianMs;
    return median(recent.map(sample => sample.durationMs)) > line ? 'slow' : 'ok';
}

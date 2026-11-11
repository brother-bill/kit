import { signal, type Signal } from '@angular/core';

/** Reconnect backoff, capped. A dead server must not be hammered. */
export const RESUMABLE_EVENT_SOURCE_BACKOFF_MS: readonly number[] = [
    1_000, 2_000, 5_000, 10_000, 30_000,
];

/**
 * Where a {@link ResumableEventSource} is up to.
 *
 * - `idle`       — not started yet.
 * - `connecting` — a socket is open, nothing heard back yet.
 * - `live`       — the server has been heard from (see `liveOnOpen`).
 * - `stale`      — live, but silent for longer than `staleMs`. The socket is
 *                  kept: a stream that dies quietly looks healthy, so the
 *                  consumer is expected to SAY this, or to poll.
 * - `retrying`   — dropped; the next attempt is at `retryAt` (epoch ms) and
 *                  resumes from the cursor.
 * - `suspended`  — the tab is hidden: no socket and no timers. Showing the tab
 *                  again reconnects from the cursor.
 * - `closed`     — the browser gave up for good (an HTTP error, not a blip)
 *                  and `retryHttpErrors` is off. Nothing more until `start()`.
 * - `ended`      — a handler called `end()`: the server said it is finished.
 */
export type ResumableEventSourceState =
    | { readonly kind: 'idle' }
    | { readonly kind: 'connecting' }
    | { readonly kind: 'live' }
    | { readonly kind: 'stale' }
    | { readonly kind: 'retrying'; readonly retryAt: number }
    | { readonly kind: 'suspended' }
    | { readonly kind: 'closed' }
    | { readonly kind: 'ended' };

/**
 * Handles one named event. `data` is the parsed JSON payload, unvalidated (the
 * stream is a raw `EventSource`, outside any typed client), or `undefined`
 * when the payload is not JSON.
 */
export type ResumableEventHandler = (data: unknown, stream: ResumableEventSource) => void;

/**
 * An event whose `seq` is not a stream position, such as a handshake that
 * announces the server's newest seq before replay reaches it. It is
 * dispatched without the duplicate filter and never moves the cursor; the
 * handler can call `setCursor` itself.
 */
export interface ResumableUntrackedEvent {
    readonly cursor: false;
    readonly handle: ResumableEventHandler;
}

export interface ResumableEventSourceOptions {
    /**
     * The URL for one connection attempt, given the resume cursor (`null`
     * until a cursor is known). A string relative to the document is fine:
     * `EventSource` resolves it against the page.
     */
    readonly url: (cursor: number | null) => string;
    /**
     * The named events to listen for. A payload carrying a numeric `seq` at or
     * below the cursor is a replayed duplicate and is dropped; a higher one
     * moves the cursor to it before the handler runs. A payload without `seq`
     * is dispatched and leaves the cursor alone, and so is one that is not
     * JSON, as `undefined`. Every event, dropped or not, is proof of life.
     */
    readonly events: Readonly<Record<string, ResumableEventHandler | ResumableUntrackedEvent>>;
    /** Silence for this long marks the stream `stale`. Omit for no stale timer. */
    readonly staleMs?: number;
    /** Treat the socket opening as `live`, before any event. Default false. */
    readonly liveOnOpen?: boolean;
    /**
     * Keep retrying when the browser closes the source itself (a non-200 or a
     * wrong content type). Default true. Off, the stream goes `closed`.
     */
    readonly retryHttpErrors?: boolean;
    /** The cursor before anything is seen. Default `null`. */
    readonly cursor?: number | null;
    /** Reconnect delays, the last repeated. Default {@link RESUMABLE_EVENT_SOURCE_BACKOFF_MS}. */
    readonly backoffMs?: readonly number[];
    /** Default true: the session is a cookie, which is all `EventSource` can send. */
    readonly withCredentials?: boolean;
    /**
     * Runs before each new socket opens, before any event of it can arrive:
     * the moment to stop trusting what the previous connection said.
     */
    readonly onConnect?: () => void;
}

/** One resumable stream. Created idle; nothing connects until `start()`. */
export interface ResumableEventSource {
    readonly state: Signal<ResumableEventSourceState>;
    /** The highest `seq` seen, or what `setCursor` last set. */
    readonly cursor: number | null;
    /** True while an `EventSource` exists (connecting or open). */
    readonly connected: boolean;
    /**
     * Connect, resuming from the cursor, with a fresh backoff. Idempotent while
     * running; after `stop()`, `end()` or `closed` it starts again.
     */
    start(): void;
    /** Close the socket, clear every timer and stop following visibility. */
    stop(): void;
    /** `stop()`, and say why: the server finished. State `ended`. */
    end(): void;
    /** Move the cursor. The next connection resumes from here. */
    setCursor(cursor: number | null): void;
}

/**
 * An `EventSource` that survives what a long-lived page puts it through, for a
 * server that numbers its events with `seq` and replays after `since_seq` (or
 * whatever the `url` builder names it).
 *
 * - An error closes the socket and reconnects on a capped backoff from the
 *   last `seq` seen. The browser's own retry is never used: it reopens the
 *   ORIGINAL url, which replays from wherever the first connection started.
 * - A hidden tab holds no socket and no timer, and reconnects from the cursor
 *   when shown.
 * - Silence past `staleMs` is reported as `stale`, not hidden behind `live`.
 * - Replayed events at or below the cursor are dropped, so a resume never
 *   delivers the same event twice.
 *
 * Authentication is the session cookie (`withCredentials`), same-origin
 * through the proxy: `EventSource` cannot send a header, and a token in the
 * query string would land in access logs.
 */
export function resumableEventSource(options: ResumableEventSourceOptions): ResumableEventSource {
    const backoff = options.backoffMs?.length
        ? options.backoffMs
        : RESUMABLE_EVENT_SOURCE_BACKOFF_MS;
    const retryHttpErrors = options.retryHttpErrors ?? true;
    const state = signal<ResumableEventSourceState>({ kind: 'idle' });

    let cursor: number | null = options.cursor ?? null;
    let source: EventSource | null = null;
    let staleTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let running = false;

    const hidden = () => document.visibilityState === 'hidden';

    const disconnect = () => {
        source?.close();
        source = null;
        if (staleTimer) clearTimeout(staleTimer);
        if (reconnectTimer) clearTimeout(reconnectTimer);
        staleTimer = null;
        reconnectTimer = null;
    };

    const halt = () => {
        running = false;
        document.removeEventListener('visibilitychange', onVisibility);
        disconnect();
    };

    const markLive = () => {
        attempt = 0;
        if (state().kind !== 'live') state.set({ kind: 'live' });
        if (options.staleMs === undefined) return;
        if (staleTimer) clearTimeout(staleTimer);
        staleTimer = setTimeout(() => {
            staleTimer = null;
            state.set({ kind: 'stale' });
        }, options.staleMs);
    };

    const scheduleReconnect = () => {
        if (!running || reconnectTimer) return;
        if (hidden()) {
            state.set({ kind: 'suspended' });
            return;
        }
        const wait = backoff[Math.min(attempt, backoff.length - 1)];
        attempt += 1;
        state.set({ kind: 'retrying', retryAt: Date.now() + wait });
        reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
        }, wait);
    };

    const connect = () => {
        if (!running) return;
        disconnect();
        if (hidden()) {
            state.set({ kind: 'suspended' });
            return;
        }
        options.onConnect?.();
        const es = new EventSource(options.url(cursor), {
            withCredentials: options.withCredentials ?? true,
        });
        source = es;
        state.set({ kind: 'connecting' });

        es.onopen = () => {
            if (source === es && options.liveOnOpen) markLive();
        };
        for (const [name, spec] of Object.entries(options.events)) {
            const tracked = typeof spec === 'function';
            const handle = tracked ? spec : spec.handle;
            es.addEventListener(name, event => {
                if (source !== es) return;
                markLive();
                const data = parse((event as MessageEvent<unknown>).data);
                if (tracked) {
                    const seq = seqOf(data);
                    if (seq !== null) {
                        if (cursor !== null && seq <= cursor) return;
                        cursor = seq;
                    }
                }
                handle(data, handleApi);
            });
        }
        es.onerror = () => {
            if (source !== es) return;
            // CLOSED is the browser giving up (an HTTP error); anything else it
            // would retry by itself, from the original url. Take over either way.
            const gaveUp = es.readyState === EventSource.CLOSED;
            disconnect();
            if (gaveUp && !retryHttpErrors) {
                halt();
                state.set({ kind: 'closed' });
            } else {
                scheduleReconnect();
            }
        };
    };

    function onVisibility(): void {
        if (!running) return;
        if (hidden()) {
            disconnect();
            state.set({ kind: 'suspended' });
        } else if (state().kind === 'suspended') {
            attempt = 0;
            connect();
        }
    }

    const handleApi: ResumableEventSource = {
        state: state.asReadonly(),
        get cursor() {
            return cursor;
        },
        get connected() {
            return source !== null;
        },
        start() {
            if (running) return;
            running = true;
            attempt = 0;
            document.addEventListener('visibilitychange', onVisibility);
            connect();
        },
        stop: halt,
        end() {
            halt();
            state.set({ kind: 'ended' });
        },
        setCursor(next) {
            cursor = next;
        },
    };
    return handleApi;
}

/** JSON, or `undefined` for anything that is not. */
function parse(data: unknown): unknown {
    if (typeof data !== 'string') return undefined;
    try {
        return JSON.parse(data) as unknown;
    } catch {
        return undefined;
    }
}

function seqOf(data: unknown): number | null {
    if (!data || typeof data !== 'object' || !('seq' in data)) return null;
    return typeof data.seq === 'number' && Number.isFinite(data.seq) ? data.seq : null;
}

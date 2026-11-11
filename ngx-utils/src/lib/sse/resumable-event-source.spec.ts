import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    RESUMABLE_EVENT_SOURCE_BACKOFF_MS,
    resumableEventSource,
    type ResumableEventSource,
    type ResumableEventSourceOptions,
} from './resumable-event-source';

class StubEventSource {
    static readonly CONNECTING = 0;
    static readonly OPEN = 1;
    static readonly CLOSED = 2;

    /** Every connection made during a test, in order. */
    static opened: StubEventSource[] = [];

    readyState = StubEventSource.CONNECTING;
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    closed = false;
    private readonly listeners = new Map<string, (e: MessageEvent) => void>();

    constructor(readonly url: string, readonly init?: EventSourceInit) {
        StubEventSource.opened.push(this);
    }

    addEventListener(type: string, fn: (e: MessageEvent) => void): void {
        this.listeners.set(type, fn);
    }

    close(): void {
        this.closed = true;
        this.readyState = StubEventSource.CLOSED;
    }

    open(): void {
        this.readyState = StubEventSource.OPEN;
        this.onopen?.();
    }

    /** Deliver a server event the way the real stream would. */
    emit(type: string, payload: unknown): void {
        this.raw(type, JSON.stringify(payload));
    }

    raw(type: string, data: string): void {
        this.listeners.get(type)?.({ data } as MessageEvent);
    }

    /** A network blip: the browser would retry the original url by itself. */
    drop(): void {
        this.readyState = StubEventSource.CONNECTING;
        this.onerror?.();
    }

    /** A non-200: the browser has given up on this source. */
    refuse(): void {
        this.readyState = StubEventSource.CLOSED;
        this.onerror?.();
    }
}

const last = () => StubEventSource.opened[StubEventSource.opened.length - 1];

describe('resumableEventSource', () => {
    let visibility: DocumentVisibilityState;
    let stream: ResumableEventSource | null;
    const tick = vi.fn();
    const hello = vi.fn();
    const show = (next: DocumentVisibilityState) => {
        visibility = next;
        document.dispatchEvent(new Event('visibilitychange'));
    };
    const make = (options: Partial<ResumableEventSourceOptions> = {}) => {
        stream = resumableEventSource({
            url: since => `/api/stream${since === null ? '' : `?since_seq=${since}`}`,
            events: {
                tick: (data, s) => tick(data, s.cursor),
                hello: {
                    cursor: false,
                    handle: (data, s) => {
                        const p = data as { seq: number; resumed: boolean };
                        if (!p.resumed) s.setCursor(p.seq);
                        hello(p);
                    },
                },
            },
            ...options,
        });
        return stream;
    };

    beforeEach(() => {
        vi.useFakeTimers();
        visibility = 'visible';
        vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
        vi.stubGlobal('EventSource', StubEventSource);
        StubEventSource.opened = [];
        tick.mockClear();
        hello.mockClear();
        stream = null;
    });

    afterEach(() => {
        stream?.stop();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('stays idle until started, then opens one cookie-authenticated socket', () => {
        const s = make();
        expect(s.state()).toEqual({ kind: 'idle' });
        expect(StubEventSource.opened).toHaveLength(0);
        s.start();
        s.start();
        expect(StubEventSource.opened).toHaveLength(1);
        expect(last().url).toBe('/api/stream');
        expect(last().init).toEqual({ withCredentials: true });
        expect(s.state()).toEqual({ kind: 'connecting' });
        expect(s.connected).toBe(true);
    });

    it('starts from the given cursor', () => {
        make({ cursor: 0 }).start();
        expect(last().url).toBe('/api/stream?since_seq=0');
    });

    it('advances the cursor, drops replayed duplicates and resumes from the last seq seen', () => {
        const s = make();
        s.start();
        last().emit('tick', { seq: 5 });
        last().emit('tick', { seq: 6 });
        last().emit('tick', { seq: 6 });
        last().emit('tick', { seq: 4 });
        expect(tick).toHaveBeenCalledTimes(2);
        // The cursor has moved before the handler runs.
        expect(tick).toHaveBeenLastCalledWith({ seq: 6 }, 6);
        last().drop();
        vi.advanceTimersByTime(1_000);
        expect(last().url).toBe('/api/stream?since_seq=6');
        expect(StubEventSource.opened[0].closed).toBe(true);
    });

    it('dispatches payloads without a seq, and non-JSON as undefined, leaving the cursor alone', () => {
        const s = make({ cursor: 3 });
        s.start();
        last().emit('tick', { status: 'done' });
        last().raw('tick', 'not json');
        expect(tick).toHaveBeenNthCalledWith(1, { status: 'done' }, 3);
        expect(tick).toHaveBeenNthCalledWith(2, undefined, 3);
        expect(s.state()).toEqual({ kind: 'live' });
    });

    it('never moves the cursor or filters for an untracked event; its handler can', () => {
        const s = make();
        s.start();
        last().emit('tick', { seq: 90 });
        // A resumed hello names the server's newest seq, ahead of replay.
        last().emit('hello', { seq: 100, resumed: true });
        expect(s.cursor).toBe(90);
        // A foreign reset starts the sequence over, below the old cursor.
        last().emit('hello', { seq: 3, resumed: false });
        expect(hello).toHaveBeenCalledTimes(2);
        expect(s.cursor).toBe(3);
        last().emit('tick', { seq: 4 });
        expect(tick).toHaveBeenLastCalledWith({ seq: 4 }, 4);
    });

    it('backs off on the capped ladder, and a live connection resets it', () => {
        make().start();
        const waits: number[] = [];
        for (let i = 0; i < RESUMABLE_EVENT_SOURCE_BACKOFF_MS.length + 2; i++) {
            const before = StubEventSource.opened.length;
            const at = Date.now();
            last().drop();
            const state = stream!.state();
            expect(state.kind).toBe('retrying');
            if (state.kind === 'retrying') waits.push(state.retryAt - at);
            vi.advanceTimersByTime(waits[waits.length - 1] - 1);
            expect(StubEventSource.opened).toHaveLength(before);
            vi.advanceTimersByTime(1);
            expect(StubEventSource.opened).toHaveLength(before + 1);
        }
        expect(waits).toEqual([1_000, 2_000, 5_000, 10_000, 30_000, 30_000, 30_000]);

        last().emit('tick', { seq: 1 });
        last().drop();
        const state = stream!.state();
        expect(state.kind === 'retrying' && state.retryAt - Date.now()).toBe(1_000);
    });

    it('retries an HTTP error by default', () => {
        make().start();
        last().refuse();
        expect(stream!.state().kind).toBe('retrying');
        vi.advanceTimersByTime(1_000);
        expect(StubEventSource.opened).toHaveLength(2);
    });

    it('closes for good on an HTTP error when told not to retry, until started again', () => {
        const s = make({ retryHttpErrors: false });
        s.start();
        last().emit('tick', { seq: 2 });
        last().refuse();
        expect(s.state()).toEqual({ kind: 'closed' });
        expect(s.connected).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
        show('hidden');
        show('visible');
        expect(StubEventSource.opened).toHaveLength(1);
        s.start();
        expect(last().url).toBe('/api/stream?since_seq=2');
    });

    it('takes over a blip even when HTTP errors are final', () => {
        make({ retryHttpErrors: false }).start();
        last().drop();
        expect(stream!.state().kind).toBe('retrying');
    });

    it('marks silence past staleMs as stale and any event as live again', () => {
        const s = make({ staleMs: 90_000 });
        s.start();
        last().emit('tick', { seq: 1 });
        vi.advanceTimersByTime(89_999);
        expect(s.state()).toEqual({ kind: 'live' });
        vi.advanceTimersByTime(1);
        expect(s.state()).toEqual({ kind: 'stale' });
        // A duplicate is still proof of life.
        last().emit('tick', { seq: 1 });
        expect(s.state()).toEqual({ kind: 'live' });
        expect(tick).toHaveBeenCalledTimes(1);
    });

    it('has no stale timer without staleMs', () => {
        make().start();
        last().emit('tick', { seq: 1 });
        expect(vi.getTimerCount()).toBe(0);
    });

    it('is live on open only with liveOnOpen', () => {
        make().start();
        last().open();
        expect(stream!.state()).toEqual({ kind: 'connecting' });
        stream!.stop();
        make({ liveOnOpen: true }).start();
        last().open();
        expect(stream!.state()).toEqual({ kind: 'live' });
    });

    it('holds no socket or timer while hidden and resumes from the cursor on return', () => {
        const s = make({ staleMs: 90_000 });
        show('hidden');
        s.start();
        expect(s.state()).toEqual({ kind: 'suspended' });
        expect(StubEventSource.opened).toHaveLength(0);
        show('visible');
        show('visible');
        expect(StubEventSource.opened).toHaveLength(1);
        last().emit('tick', { seq: 7 });
        const first = last();
        show('hidden');
        expect(first.closed).toBe(true);
        expect(s.state()).toEqual({ kind: 'suspended' });
        expect(vi.getTimerCount()).toBe(0);
        // Late callbacks from the closed socket are ignored.
        first.emit('tick', { seq: 8 });
        first.drop();
        vi.advanceTimersByTime(300_000);
        expect(tick).toHaveBeenCalledTimes(1);
        expect(StubEventSource.opened).toHaveLength(1);
        show('visible');
        expect(last().url).toBe('/api/stream?since_seq=7');
    });

    it('suspends rather than retrying when an error lands while hidden', () => {
        const s = make();
        s.start();
        visibility = 'hidden';
        last().drop();
        expect(s.state()).toEqual({ kind: 'suspended' });
        expect(vi.getTimerCount()).toBe(0);
        show('visible');
        expect(StubEventSource.opened).toHaveLength(2);
    });

    it('suspends during a pending retry and cancels it', () => {
        make().start();
        last().drop();
        show('hidden');
        expect(vi.getTimerCount()).toBe(0);
        vi.advanceTimersByTime(300_000);
        expect(StubEventSource.opened).toHaveLength(1);
        show('visible');
        expect(StubEventSource.opened).toHaveLength(2);
    });

    it('stop() closes, clears timers and ignores visibility; start() resumes', () => {
        const s = make({ staleMs: 90_000 });
        s.start();
        last().emit('tick', { seq: 9 });
        s.stop();
        expect(last().closed).toBe(true);
        expect(vi.getTimerCount()).toBe(0);
        show('hidden');
        show('visible');
        vi.advanceTimersByTime(300_000);
        expect(StubEventSource.opened).toHaveLength(1);
        s.start();
        expect(last().url).toBe('/api/stream?since_seq=9');
    });

    it('end() from a handler closes the stream for good, ignoring the rest of that socket', () => {
        const s = resumableEventSource({
            url: () => '/api/job',
            events: {
                status: (_data, self) => self.end(),
                tick,
            },
        });
        stream = s;
        s.start();
        last().emit('status', { status: 'succeeded' });
        expect(s.state()).toEqual({ kind: 'ended' });
        last().emit('tick', { seq: 1 });
        last().drop();
        show('hidden');
        show('visible');
        vi.advanceTimersByTime(300_000);
        expect(tick).not.toHaveBeenCalled();
        expect(StubEventSource.opened).toHaveLength(1);
        expect(vi.getTimerCount()).toBe(0);
    });

    it('calls onConnect before each socket opens', () => {
        const order: string[] = [];
        const s = make({ onConnect: () => order.push(`connect ${StubEventSource.opened.length}`) });
        s.start();
        last().drop();
        vi.advanceTimersByTime(1_000);
        expect(order).toEqual(['connect 0', 'connect 1']);
    });
});

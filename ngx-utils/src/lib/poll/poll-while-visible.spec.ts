import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pollWhileVisible } from './poll-while-visible';

/**
 * A background tab is not a reader. These pin the two halves of that: nothing
 * is fetched while hidden, and coming back costs exactly one catch-up — not
 * one per missed tick, and none at all if no tick was missed.
 */
describe('pollWhileVisible', () => {
    let state: DocumentVisibilityState = 'visible';
    let stop: () => void = () => undefined;

    const setVisibility = (next: DocumentVisibilityState) => {
        state = next;
        document.dispatchEvent(new Event('visibilitychange'));
    };

    beforeEach(() => {
        vi.useFakeTimers();
        state = 'visible';
        vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => state);
    });

    afterEach(() => {
        stop();
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('ticks on the interval while the tab is visible', () => {
        const tick = vi.fn();
        stop = pollWhileVisible(tick, 60_000);

        vi.advanceTimersByTime(180_000);

        expect(tick).toHaveBeenCalledTimes(3);
    });

    it('skips every tick while hidden, then catches up once on return', () => {
        const tick = vi.fn();
        stop = pollWhileVisible(tick, 60_000);

        setVisibility('hidden');
        vi.advanceTimersByTime(600_000);
        expect(tick).not.toHaveBeenCalled();

        setVisibility('visible');
        expect(tick).toHaveBeenCalledTimes(1);
    });

    it('does not catch up after a glance away shorter than one interval', () => {
        const tick = vi.fn();
        stop = pollWhileVisible(tick, 60_000);

        setVisibility('hidden');
        vi.advanceTimersByTime(10_000);
        setVisibility('visible');

        expect(tick).not.toHaveBeenCalled();
    });

    it('leaves the decision to fetch to tick, so it can back a live stream', () => {
        let streamLive = true;
        const fetch = vi.fn();
        stop = pollWhileVisible(() => {
            if (!streamLive) fetch();
        }, 60_000);

        vi.advanceTimersByTime(120_000);
        expect(fetch).not.toHaveBeenCalled();

        streamLive = false;
        vi.advanceTimersByTime(60_000);
        expect(fetch).toHaveBeenCalledTimes(1);
    });

    it('does not catch up when it was not hidden for a tick', () => {
        const tick = vi.fn();
        stop = pollWhileVisible(tick, 60_000);

        vi.advanceTimersByTime(60_000);
        expect(tick).toHaveBeenCalledTimes(1);
        // A visibilitychange to visible with nothing missed is not a fetch.
        setVisibility('visible');
        expect(tick).toHaveBeenCalledTimes(1);
    });

    it('stops for good', () => {
        const tick = vi.fn();
        stop = pollWhileVisible(tick, 60_000);
        stop();

        vi.advanceTimersByTime(600_000);
        setVisibility('hidden');
        setVisibility('visible');

        expect(tick).not.toHaveBeenCalled();
    });
});

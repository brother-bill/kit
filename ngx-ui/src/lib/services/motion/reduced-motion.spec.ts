import { afterEach, describe, expect, it, vi } from 'vitest';
import { reducedMotion } from './reduced-motion';

/**
 * A controllable `prefers-reduced-motion` query: `fire()` flips the OS answer
 * and calls every listener the store attached, as a real MediaQueryList would.
 */
function stubMedia(matches: boolean) {
    const listeners = new Set<() => void>();
    const state = { matches };
    const original = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        get matches() {
            return state.matches;
        },
        media: query,
        addEventListener: (_: string, l: () => void) => listeners.add(l),
        removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    })) as unknown as typeof window.matchMedia;
    return {
        listeners,
        fire(next: boolean) {
            state.matches = next;
            for (const l of [...listeners]) l();
        },
        restore() {
            window.matchMedia = original;
        },
    };
}

describe('reducedMotion store', () => {
    let media: ReturnType<typeof stubMedia> | undefined;

    afterEach(() => {
        reducedMotion.setOverride(undefined);
        media?.restore();
        media = undefined;
    });

    it('follows the OS when no override is set', () => {
        media = stubMedia(true);
        expect(reducedMotion.get()).toBe(true);
        expect(reducedMotion.system()).toBe(true);
        expect(reducedMotion.override()).toBeUndefined();
    });

    it('lets an override win in either direction, and clearing it returns to the OS', () => {
        media = stubMedia(true);

        reducedMotion.setOverride(false);
        expect(reducedMotion.get()).toBe(false);
        expect(reducedMotion.system()).toBe(true);

        media.restore();
        media = stubMedia(false);
        reducedMotion.setOverride(true);
        expect(reducedMotion.get()).toBe(true);

        reducedMotion.setOverride(undefined);
        expect(reducedMotion.get()).toBe(false);
    });

    it('reads the media query fresh, so a swapped matchMedia is honoured', () => {
        media = stubMedia(false);
        expect(reducedMotion.get()).toBe(false);
        media.restore();
        media = stubMedia(true);
        expect(reducedMotion.get()).toBe(true);
    });

    it('treats a missing matchMedia as "no preference"', () => {
        const original = window.matchMedia;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (window as any).matchMedia = undefined;
        try {
            expect(reducedMotion.get()).toBe(false);
            const stop = reducedMotion.subscribe(() => undefined);
            stop();
        } finally {
            window.matchMedia = original;
        }
    });

    it('notifies subscribers of an override change with the new answer, once per change', () => {
        media = stubMedia(false);
        const seen: boolean[] = [];
        const stop = reducedMotion.subscribe(r => seen.push(r));

        reducedMotion.setOverride(true);
        reducedMotion.setOverride(true);
        reducedMotion.setOverride(undefined);
        stop();
        reducedMotion.setOverride(true);

        expect(seen).toEqual([true, false]);
    });

    it('notifies subscribers when the OS setting changes, and detaches on cleanup', () => {
        media = stubMedia(false);
        const seen: boolean[] = [];
        const stop = reducedMotion.subscribe(r => seen.push(r));
        expect(media.listeners.size).toBe(1);

        media.fire(true);
        expect(seen).toEqual([true]);

        stop();
        expect(media.listeners.size).toBe(0);
    });

    it('reports the override, not the OS, to subscribers while one is set', () => {
        media = stubMedia(false);
        reducedMotion.setOverride(false);
        const seen: boolean[] = [];
        const stop = reducedMotion.subscribe(r => seen.push(r));

        media.fire(true);
        stop();

        expect(seen).toEqual([false]);
    });

    it('keeps two subscriptions of the same listener independent', () => {
        media = stubMedia(false);
        const listener = vi.fn();
        const first = reducedMotion.subscribe(listener);
        const second = reducedMotion.subscribe(listener);

        first();
        reducedMotion.setOverride(true);
        second();

        expect(listener).toHaveBeenCalledTimes(1);
    });
});

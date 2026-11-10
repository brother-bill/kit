/**
 * The one answer to "should this animate?", with no framework attached.
 *
 * `LibMotionService` wraps this store for Angular; code that cannot inject a
 * service — a Phaser scene, a three.js render loop, a worker-free helper
 * module — reads the same store directly, so an app-level "reduce motion"
 * switch reaches canvases and templates alike.
 *
 * ```ts
 * import { reducedMotion } from '@singularity/ngx-ui';
 *
 * if (!reducedMotion.get()) startAmbience();
 * const stop = reducedMotion.subscribe(reduced => (reduced ? pause() : resume()));
 * ```
 *
 * Two inputs decide the answer:
 *
 * - the OS setting (`prefers-reduced-motion: reduce`), read live;
 * - an app override, `setOverride(true | false)`, which wins in **either**
 *   direction until it is cleared with `setOverride(undefined)`. A game's own
 *   "animations on" setting may deliberately turn motion back on for a player
 *   whose OS asks for less; that is the caller's decision to make.
 *   `LibMotionService.disabled` is the one-way door built on top: it can only
 *   set `true` or clear its own `true`.
 *
 * The media query is read fresh on every call and every `subscribe()`, never
 * cached at import: a test that swaps `window.matchMedia` for one case, and a
 * page that loads before `matchMedia` is shimmed, both see the current answer.
 * A missing `matchMedia` (SSR, jsdom) means "no preference": animation allowed.
 *
 * The state is per JavaScript realm (module scope). On a server that renders
 * many requests in one process an override would leak between them, so only
 * set one in the browser.
 */
export interface ReducedMotionStore {
    /** `true` when motion should be reduced: the override if set, else the OS. */
    get(): boolean;
    /** The OS answer alone, ignoring any override. */
    system(): boolean;
    /** The current app override; `undefined` follows the OS. */
    override(): boolean | undefined;
    /**
     * Set an app-level choice, or clear it (`undefined`) to follow the OS again.
     * Notifies subscribers only when the value changes.
     */
    setOverride(value: boolean | undefined): void;
    /**
     * Called with the new {@link get} answer whenever the override or the OS
     * setting changes. Not called on subscribe. Returns the cleanup, which the
     * caller owns.
     */
    subscribe(listener: (reduced: boolean) => void): () => void;
}

const MEDIA_QUERY = '(prefers-reduced-motion: reduce)';

let override: boolean | undefined;
const listeners = new Set<(reduced: boolean) => void>();

function mediaQuery(): MediaQueryList | undefined {
    // Guarded on the function, not on `window`: jsdom and some SSR shims
    // provide a window object without matchMedia.
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia(MEDIA_QUERY)
        : undefined;
}

function system(): boolean {
    return mediaQuery()?.matches === true;
}

function get(): boolean {
    return override ?? system();
}

export const reducedMotion: ReducedMotionStore = {
    get,
    system,
    override: () => override,
    setOverride(value) {
        if (override === value) return;
        override = value;
        const reduced = get();
        for (const listener of [...listeners]) listener(reduced);
    },
    subscribe(listener) {
        const media = mediaQuery();
        // A wrapper per subscription, so the same listener subscribed twice is
        // two subscriptions and each cleanup removes exactly its own.
        const notify = (reduced: boolean) => listener(reduced);
        const onMedia = () => notify(get());
        listeners.add(notify);
        media?.addEventListener('change', onMedia);
        return () => {
            listeners.delete(notify);
            media?.removeEventListener('change', onMedia);
        };
    },
};

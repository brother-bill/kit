/**
 * A poll that only runs while someone can see the page.
 *
 * A background tab polling on a timer is load the operator never reads: on
 * 2026-09-22 one idle client-time Configure tab was 84 requests a minute, most
 * of them for a page nobody was looking at. This keeps the interval but skips
 * a tick while `document.visibilityState` is `hidden`, and catches up once on
 * return — only if a tick was actually missed, so flicking between tabs does
 * not turn into a burst of requests.
 *
 * `tick` is called with no arguments and decides for itself whether there is
 * anything to fetch, which is what lets a caller use this as a fallback (poll
 * only while a live stream is down) as well as a plain poll:
 *
 * ```ts
 * pollWhileVisible(() => {
 *     if (stream.state().kind !== 'live') refresh();
 * }, 15_000);
 * ```
 *
 * Outside a browser (no `document`) it is a plain interval. Returns the
 * function that stops it; pass that to `DestroyRef.onDestroy` or an effect's
 * `onCleanup`.
 *
 * Lived in client-time's admin feature until audit CT-03 moved it here.
 */
export function pollWhileVisible(tick: () => void, intervalMs: number): () => void {
    let missed = false;
    const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

    const timer = setInterval(() => {
        if (hidden()) {
            missed = true;
            return;
        }
        tick();
    }, intervalMs);

    const onVisibility = () => {
        if (hidden() || !missed) return;
        missed = false;
        tick();
    };
    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibility);
    }

    return () => {
        clearInterval(timer);
        if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', onVisibility);
        }
    };
}

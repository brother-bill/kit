import { vi } from 'vitest';

/**
 * Bumped per-test and per-hook timeouts.
 *
 * Why: many tests in ngx-ui spin up the Angular TestBed with CDK modules,
 * which is heavier than a plain Vitest test. The Vitest defaults (testTimeout
 * 5000, hookTimeout 10000) are fine when ngx-ui runs alone (verified: 169/169
 * pass), but they break under `npm run test:coverage` because:
 *   1. v8 coverage instrumentation adds CPU + memory overhead per call
 *   2. turbo runs ngx-ui in parallel with the other apps' test:coverage,
 *      so the host machine is contended
 *   3. CDK overlay first-load cost can blow past 5s under load, timing out
 *      specs like `lib-resizable.directive.spec` and the
 *      `day-night-toggle.component.spec` beforeEach hook.
 *
 * Bumping to 30s/30s is generous but cheap — successful tests still finish
 * in milliseconds; only the rare slow case gets the headroom it needs.
 */
vi.setConfig({
    testTimeout: 30_000,
    hookTimeout: 30_000,
});


/**
 * jsdom doesn't implement `matchMedia`. Several ngx-ui consumers (theme service,
 * breakpoint service, prefers-reduced-motion checks) call it during construction.
 */
Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
    })),
});

/**
 * jsdom's ResizeObserver shim. Used by CDK overlay positioning and lib-grid-calendar
 * virtual scrolling. (Real ResizeObserver-driven behaviour is now covered in the
 * browser by the Storybook test-runner; this shim only keeps jsdom unit tests from
 * crashing when those components instantiate.)
 *
 * NOTE: the former IntersectionObserver shim was removed in the Phase-4 mock prune —
 * no ngx-ui source references it, and the unit suite stays green without it.
 */
class MockResizeObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
}

(globalThis as unknown as { ResizeObserver: typeof MockResizeObserver }).ResizeObserver =
    MockResizeObserver;

/**
 * jsdom doesn't implement Element.scrollIntoView / scrollTo. The TS lib types
 * declare them as always-defined methods, so we cast through a partial shape
 * to do the runtime "is this missing?" check ESLint can't see otherwise.
 */
const elProto =
    typeof Element !== 'undefined'
        ? (Element.prototype as Partial<{ scrollIntoView: unknown; scrollTo: unknown }>)
        : undefined;

// jsdom's requestAnimationFrame is a frame loop, and a frame loop can stop.
//
// A throw inside ANY rAF callback tears it down for the rest of the process:
// rAF keeps accepting callbacks and returning ids and never invokes one again.
// With `isolate: false` one worker is shared by many spec files, so a single
// bad frame silently disables rAF for every spec after it — measured in
// tt-budget on 2026-09-20, where it timed out three klippy tests on CI while
// passing on a many-core dev box, because which files share a worker depends
// on the host's core count.
//
// This library is where those frames are scheduled (`LibOverlayController`
// defers both its reposition and its initial focus by one), so it is the last
// place that should be able to lose them. Backing rAF with a timer leaves no
// loop to lose: a throw now fails the spec that caused it instead of the next
// twenty.
{
    const raf = (callback: FrameRequestCallback): number =>
        setTimeout(() => callback(performance.now()), 0) as unknown as number;
    Object.defineProperty(globalThis, 'requestAnimationFrame', {
        writable: true,
        configurable: true,
        value: raf,
    });
    Object.defineProperty(globalThis, 'cancelAnimationFrame', {
        writable: true,
        configurable: true,
        value: (handle: number): void => clearTimeout(handle as never),
    });
}

if (elProto && !elProto.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
}
if (elProto && !elProto.scrollTo) {
    Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
}

import { vi } from 'vitest';

/**
 * Bumped per-test and per-hook timeouts.
 *
 * Why: many tests in ngx-ui spin up the Angular TestBed with Material modules,
 * which is heavier than a plain Vitest test. The Vitest defaults (testTimeout
 * 5000, hookTimeout 10000) are fine when ngx-ui runs alone (verified: 169/169
 * pass), but they break under `npm run test:coverage` because:
 *   1. v8 coverage instrumentation adds CPU + memory overhead per call
 *   2. turbo runs ngx-ui in parallel with the other apps' test:coverage,
 *      so the host machine is contended
 *   3. CDK overlay / Material's first-load cost can blow past 5s under load,
 *      timing out specs like `lib-resizable.directive.spec` and the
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
 * jsdom's IntersectionObserver shim. Used by CDK virtual scroll, MatSidenav, and
 * any directive that observes element visibility.
 */
class MockIntersectionObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
    takeRecords = vi.fn(() => []);
    readonly root = null;
    readonly rootMargin = '';
    readonly thresholds: readonly number[] = [];
}

(
    globalThis as unknown as { IntersectionObserver: typeof MockIntersectionObserver }
).IntersectionObserver = MockIntersectionObserver;

/**
 * jsdom's ResizeObserver shim. Used by CDK overlay positioning, MatTooltip, and
 * lib-grid-table virtual scrolling.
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

if (elProto && !elProto.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
}
if (elProto && !elProto.scrollTo) {
    Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
}

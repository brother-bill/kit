import { vi } from 'vitest';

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
    readonly thresholds: ReadonlyArray<number> = [];
}

(globalThis as unknown as { IntersectionObserver: typeof MockIntersectionObserver }).IntersectionObserver =
    MockIntersectionObserver;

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
 * jsdom doesn't implement Element.scrollIntoView. Components use it for skip-link
 * focus targeting and grid-table active-cell scrolling.
 */
if (typeof Element !== 'undefined' && !Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = vi.fn();
}
/**
 * jsdom doesn't implement Element.scrollTo on most elements.
 */
if (typeof Element !== 'undefined' && !Element.prototype.scrollTo) {
    Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
}

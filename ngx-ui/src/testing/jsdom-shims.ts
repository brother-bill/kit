import { vi } from 'vitest';

/**
 * The jsdom gaps every Angular app on ngx-ui hits, filled once. Call
 * {@link installJsdomShims} from a vitest setup file; an app adds only what
 * is its own (timeouts, mocks, teardown) after it.
 *
 * Each shim is also exported on its own, for a setup file that wants fewer.
 */
export interface JsdomShimOptions {
    /**
     * Also install {@link stubResizeObserver}: an observer that never reports.
     * Off by default: an app spec that drives its own observer installs it
     * only where `ResizeObserver` is missing, and a stub would hide that.
     */
    resizeObserver?: boolean;
}

/** {@link shimMatchMedia}, {@link backAnimationFramesWithTimers}, {@link stubMissingElementMethods}. */
export function installJsdomShims(options: JsdomShimOptions = {}): void {
    shimMatchMedia();
    backAnimationFramesWithTimers();
    stubMissingElementMethods();
    if (options.resizeObserver) stubResizeObserver();
}

/**
 * jsdom has no `matchMedia`, and `ThemeService` (prefers-color-scheme,
 * prefers-contrast), the breakpoint service and `LibMotionService`
 * (prefers-reduced-motion) read it while they are constructed: without it a
 * spec fails at DI, not at an assertion.
 *
 * Every query answers `matches: false`: the OS prefers light, standard
 * contrast and motion. The property stays writable, so a spec that needs
 * another answer installs its own.
 */
export function shimMatchMedia(): void {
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
}

/**
 * jsdom's `requestAnimationFrame` is a frame loop, and a frame loop can stop.
 *
 * A throw inside ANY rAF callback tears it down for the rest of the process:
 * rAF keeps accepting callbacks and returning ids and never invokes one
 * again. `@angular/build:unit-test` runs vitest with `isolate: false`, so one
 * worker is shared by many spec files, and a single bad frame silently
 * disables rAF for every spec after it. Which files share a worker depends on
 * the host's core count: measured in tt-budget on 2026-09-20, where it timed
 * out three klippy tests on CI while passing on a many-core dev box.
 *
 * Backing rAF with a timer leaves no loop to lose: a throw now fails the spec
 * that caused it instead of the next twenty. Timers are what vitest's fake
 * timers control, so specs on a fake clock keep working; the callback still
 * receives a timestamp.
 */
export function backAnimationFramesWithTimers(): void {
    const raf = (callback: FrameRequestCallback): number =>
        setTimeout(() => callback(performance.now()), 0) as unknown as number;
    const cancel = (handle: number): void => clearTimeout(handle as never);
    Object.defineProperty(globalThis, 'requestAnimationFrame', {
        writable: true,
        configurable: true,
        value: raf,
    });
    Object.defineProperty(globalThis, 'cancelAnimationFrame', {
        writable: true,
        configurable: true,
        value: cancel,
    });
}

/**
 * jsdom implements no layout and no pointer capture, so these `Element`
 * methods do not exist on it:
 *
 * - `scrollIntoView`: `LibOverlayController` calls it from inside a frame
 *   callback (its initial focus), so the missing method was the throw that
 *   killed rAF (see {@link backAnimationFramesWithTimers});
 * - `scrollTo`: `lib-log-view` pins its tail with it;
 * - `setPointerCapture` / `releasePointerCapture`: drags.
 *
 * Each becomes a no-op, and only where jsdom lacks it. A spec that asserts on
 * one replaces it itself.
 */
export function stubMissingElementMethods(): void {
    const noops: Record<string, () => void> = {
        scrollIntoView(): void {
            /* no layout in jsdom: nothing to scroll */
        },
        scrollTo(): void {
            /* no layout in jsdom: nothing to scroll */
        },
        setPointerCapture(): void {
            /* jsdom implements no pointer capture */
        },
        releasePointerCapture(): void {
            /* jsdom implements no pointer capture */
        },
    };
    if (typeof Element === 'undefined') return;
    for (const [name, value] of Object.entries(noops)) {
        if (name in Element.prototype) continue;
        Object.defineProperty(Element.prototype, name, {
            writable: true,
            configurable: true,
            value,
        });
    }
}

/**
 * A `ResizeObserver` that observes nothing and never reports. Enough for
 * code that constructs one (CDK overlay positioning, lib-grid-calendar's
 * virtual scrolling) to run; behaviour that depends on a resize is for a
 * spec's own fake or the Storybook browser run.
 */
export function stubResizeObserver(): void {
    class StubResizeObserver {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
    }
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = StubResizeObserver;
}

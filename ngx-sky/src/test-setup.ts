import { vi } from 'vitest';

/**
 * jsdom implements neither of the two APIs this component reads before it can
 * decide anything, so without these the spec fails in the constructor rather
 * than telling you about the fallback.
 *
 * `matchMedia` — `ThemeService` (prefers-color-scheme / prefers-contrast) and
 * `LibMotionService` (prefers-reduced-motion) both call it while being
 * constructed. Left writable so a spec can install a controllable mock.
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
 * `showPopover` — the constellation tooltip is a manual popover, and jsdom has
 * no top layer. Only the tooltip effect touches it, and only when there IS a
 * tooltip; a stub keeps that path from throwing if a spec ever gets there.
 */
if (!('showPopover' in HTMLElement.prototype)) {
    Object.defineProperty(HTMLElement.prototype, 'showPopover', {
        writable: true,
        configurable: true,
        value: vi.fn(),
    });
}

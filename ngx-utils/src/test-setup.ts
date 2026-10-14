import { vi } from 'vitest';

// Angular bundles specs with shared module instances. One SDK mock ensures
// attribution and service consumers observe the same implementation.
vi.mock('posthog-js', async () => ({
    default: (await import('./posthog-test-sdk')).posthogTestSdk,
}));

/**
 * jsdom doesn't implement `matchMedia`. ThemeService calls it during
 * construction (prefers-color-scheme / prefers-contrast reads). Specs that
 * need to drive media-query changes install their own controllable mock —
 * the property is left writable for exactly that.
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

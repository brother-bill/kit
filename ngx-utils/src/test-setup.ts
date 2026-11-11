import { vi } from 'vitest';
import { shimMatchMedia } from '@singularity/ngx-ui/testing';

// Angular bundles specs with shared module instances. One SDK mock ensures
// attribution and service consumers observe the same implementation.
vi.mock('posthog-js', async () => ({
    default: (await import('./posthog-test-sdk')).posthogTestSdk,
}));

/**
 * jsdom doesn't implement `matchMedia`. ThemeService calls it during
 * construction (prefers-color-scheme / prefers-contrast reads). Specs that
 * need to drive media-query changes install their own controllable mock;
 * the property is left writable for exactly that. The shared shim, as every
 * app on ngx-ui installs it (`@singularity/ngx-ui/testing`).
 */
shimMatchMedia();

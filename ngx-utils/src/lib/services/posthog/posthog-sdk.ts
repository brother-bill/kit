import type { PostHog } from 'posthog-js';

// Type imports only: `attribution.ts` reads the loaded SDK through this file,
// and must not pull Angular or the SDK into a page that only decorates links.

/** The slice of the `posthog-js` instance this library calls. */
export type PosthogSdk = Pick<PostHog, 'init' | 'identify' | 'reset' | 'capture' | 'get_distinct_id'>;

let loadedSdk: PosthogSdk | undefined;

/** The SDK once `PosthogService` has loaded and initialised it; undefined before. */
export function loadedPosthog(): PosthogSdk | undefined {
    return loadedSdk;
}

/**
 * Set by `PosthogService` after `init`, for code outside DI (link
 * decoration). Apps call it only from specs, to stand in a loaded SDK.
 */
export function setLoadedPosthog(sdk: PosthogSdk | undefined): void {
    loadedSdk = sdk;
}

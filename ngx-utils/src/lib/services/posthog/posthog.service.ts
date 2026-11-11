import { afterNextRender, inject, Injectable, InjectionToken, Injector, isDevMode, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { analyticsDistinctId, ATTRIBUTION_PARAMS } from '@singularity/contracts/analytics-events';
import type { FUNNEL_EVENTS, FunnelEventProperties } from '@singularity/contracts/analytics-events';
import type { CaptureResult, PostHogConfig } from 'posthog-js';
import { UTILS_CONFIG } from '../../utils-config.token';
import { analyticsPrivacyOptOut } from './attribution';
import { setLoadedPosthog } from './posthog-sdk';
import type { PosthogSdk } from './posthog-sdk';

export type ClientFunnelEvent = Extract<(typeof FUNNEL_EVENTS)[number], { source: 'client' }>['name'];

function sanitiseUrl(value: string): string {
    try {
        const url = new URL(value);
        for (const key of [...url.searchParams.keys()]) {
            if (!(ATTRIBUTION_PARAMS as readonly string[]).includes(key)) url.searchParams.delete(key);
        }
        url.hash = '';
        url.username = '';
        url.password = '';
        return url.toString();
    } catch {
        return '';
    }
}

/** Sanitize nested properties too, including initial person properties in $set_once. */
function sanitiseProperties(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(sanitiseProperties);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).flatMap(([key, property]) => {
        if (key === '$el_text' || key === '$elements_chain' || key === 'text') return [];
        return [[key, typeof property === 'string' && /(?:url|referrer|href)$/i.test(key)
            ? sanitiseUrl(property) : sanitiseProperties(property)]];
    }));
}

export function sanitisePosthogEvent(event: CaptureResult | null): CaptureResult | null {
    try {
        if (!event) return null;
        return { ...event, properties: sanitiseProperties(event.properties) as CaptureResult['properties'] };
    } catch {
        return null;
    }
}

/**
 * Fetches the SDK, a lazy chunk from the app's own origin. Only `import()`
 * may reach `posthog-js` at run time (type imports are erased): a static
 * import would put the SDK in the initial bundle of every app using this
 * library. A token so a spec can hand over a fake SDK, or one that never
 * arrives.
 */
export const POSTHOG_SDK_LOADER = new InjectionToken<() => Promise<PosthogSdk>>('POSTHOG_SDK_LOADER', {
    providedIn: 'root',
    factory: () => () => import('posthog-js').then(module => module.default),
});

export function posthogProvider() {
    return () => inject(PosthogService).initPosthog();
}

/** Calls made before the SDK arrives are replayed once it does, up to this many. */
const MAX_PENDING = 50;

/**
 * Product analytics, in both modes:
 * - **Privacy preferences win.** A Do-Not-Track or Global Privacy Control
 *   signal (`analyticsPrivacyOptOut`) at boot means the SDK is never fetched;
 *   one that appears later drops every call and every event (`before_send`).
 * - **Lazy.** `posthog-js` is a separate chunk, fetched after the first
 *   render, so it is in no initial bundle and never delays the first paint.
 *   Calls made before it arrives are queued, then replayed.
 * - **Masked.** Text, attributes and inputs are masked and URLs stripped to
 *   attribution parameters (`sanitisePosthogEvent`).
 *
 * `app` (the signed-in product) never records sessions: autocaptured clicks
 * and pageviews only. `marketing` keeps persistence in memory.
 */
@Injectable({ providedIn: 'root' })
export class PosthogService {
    private config = inject(UTILS_CONFIG);
    private platformId = inject(PLATFORM_ID);
    private injector = inject(Injector);
    private loadSdk = inject(POSTHOG_SDK_LOADER);
    private initialized = false;
    private sdk?: PosthogSdk;
    private pending: ((sdk: PosthogSdk) => void)[] = [];

    private enabled(): boolean {
        return isPlatformBrowser(this.platformId) && !isDevMode() && !analyticsPrivacyOptOut();
    }

    /** Schedule the SDK for after the first render. Idempotent; a no-op when opted out. */
    initPosthog(): void {
        try {
            if (this.initialized || !this.enabled()) return;
            this.initialized = true;
            afterNextRender(() => void this.load(), { injector: this.injector });
        } catch { /* Analytics must never break the application. */ }
    }

    /** The `posthog.init` options for this app's mode. */
    private options(): Partial<PostHogConfig> {
        const marketing = this.config.POSTHOG_MODE === 'marketing';
        return {
            api_host: this.config.POSTHOG_HOST,
            person_profiles: 'identified_only',
            autocapture: true,
            mask_all_text: true,
            mask_all_element_attributes: true,
            session_recording: { maskAllInputs: true, maskTextSelector: '*' },
            // The finance app shows balances and charts: no replay of it,
            // whatever the PostHog project setting says (audit TTB-16).
            ...(marketing ? {} : { disable_session_recording: true }),
            respect_dnt: true,
            before_send: (event) => analyticsPrivacyOptOut() ? null : sanitisePosthogEvent(event),
            ...(marketing ? { persistence: 'memory' as const } : {}),
            ...(this.config.POSTHOG_BOOTSTRAP_DISTINCT_ID ? {
                bootstrap: { distinctID: this.config.POSTHOG_BOOTSTRAP_DISTINCT_ID, isIdentifiedID: false },
            } : {}),
        };
    }

    private async load(): Promise<void> {
        try {
            const sdk = await this.loadSdk();
            // The preference may have changed while the chunk was in flight.
            if (!this.enabled()) return;
            sdk.init(this.config.POSTHOG_KEY, this.options());
            this.sdk = sdk;
            setLoadedPosthog(sdk);
            for (const call of this.pending) {
                try { call(sdk); } catch { /* Analytics is best effort. */ }
            }
        } catch { /* An unreachable chunk or a failing SDK leaves analytics off. */ } finally {
            this.pending = [];
            // Not loaded: drop later calls rather than queue them for nothing.
            if (!this.sdk) this.initialized = false;
        }
    }

    private run(call: (sdk: PosthogSdk) => void): void {
        try {
            if (!this.initialized || !this.enabled()) return;
            if (this.sdk) call(this.sdk);
            else if (this.pending.length < MAX_PENDING) this.pending.push(call);
        } catch { /* Analytics is best effort. */ }
    }

    identify(userId: number, setOnce?: Record<string, unknown>): void {
        this.run(sdk => sdk.identify(analyticsDistinctId(userId), undefined, setOnce));
    }

    reset(): void {
        this.run(sdk => sdk.reset());
    }

    capture<E extends ClientFunnelEvent>(event: E, props: FunnelEventProperties[E]): void {
        this.run(sdk => sdk.capture(event, props));
    }

    /** Undefined until the SDK has loaded. */
    distinctId(): string | undefined {
        try {
            return this.sdk && this.enabled() ? this.sdk.get_distinct_id() : undefined;
        } catch {
            return undefined;
        }
    }
}

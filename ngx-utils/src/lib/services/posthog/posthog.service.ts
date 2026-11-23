import { afterNextRender, inject, Injectable, InjectionToken, Injector, isDevMode, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import type { CaptureResult, PostHogConfig } from 'posthog-js';
import { UTILS_CONFIG } from '../../utils-config.token';
import { ANALYTICS_CONTRACT } from './analytics-contract';
import { analyticsPrivacyOptOut } from './attribution';
import { setLoadedPosthog } from './posthog-sdk';
import type { PosthogSdk } from './posthog-sdk';

/**
 * The events an app may capture, each with the only properties it allows,
 * e.g. `{ cta_clicked: { location: string } }`. The default allows none, so
 * an app captures only through its own map (`PosthogService<Events>`).
 */
export type AnalyticsEventMap<Events> = { [E in keyof Events]: Record<string, unknown> };

function sanitiseUrl(value: string, attributionParams: readonly string[]): string {
    try {
        const url = new URL(value);
        for (const key of [...url.searchParams.keys()]) {
            if (!attributionParams.includes(key)) url.searchParams.delete(key);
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
function sanitiseProperties(value: unknown, attributionParams: readonly string[]): unknown {
    if (Array.isArray(value)) return value.map(item => sanitiseProperties(item, attributionParams));
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).flatMap(([key, property]) => {
        if (key === '$el_text' || key === '$elements_chain' || key === 'text') return [];
        return [[key, typeof property === 'string' && /(?:url|referrer|href)$/i.test(key)
            ? sanitiseUrl(property, attributionParams) : sanitiseProperties(property, attributionParams)]];
    }));
}

/** Drop element text and strip every URL to `attributionParams`, the app's allowlist. */
export function sanitisePosthogEvent(event: CaptureResult | null, attributionParams: readonly string[]): CaptureResult | null {
    try {
        if (!event) return null;
        return { ...event, properties: sanitiseProperties(event.properties, attributionParams) as CaptureResult['properties'] };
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
 *
 * The app provides `ANALYTICS_CONTRACT` (the URL allowlist and the user's
 * analytics identity) and names its event map in the type it injects:
 * `const analytics: PosthogService<Events> = inject(PosthogService)`. The
 * annotation is what types `capture` (a bare `inject` infers `any` for a
 * generic class); there is one instance whatever the type argument.
 */
@Injectable({ providedIn: 'root' })
export class PosthogService<Events extends AnalyticsEventMap<Events> = Record<never, never>> {
    private config = inject(UTILS_CONFIG);
    private contract = inject(ANALYTICS_CONTRACT);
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
            before_send: (event) => analyticsPrivacyOptOut() ? null : sanitisePosthogEvent(event, this.contract.attributionParams),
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
        this.run(sdk => sdk.identify(this.contract.distinctId(userId), undefined, setOnce));
    }

    reset(): void {
        this.run(sdk => sdk.reset());
    }

    capture<E extends keyof Events & string>(event: E, props: Events[E]): void {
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

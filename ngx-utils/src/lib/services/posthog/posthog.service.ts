import { inject, Injectable, isDevMode, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { analyticsDistinctId, ATTRIBUTION_PARAMS } from '@singularity/contracts/analytics-events';
import type { FUNNEL_EVENTS, FunnelEventProperties } from '@singularity/contracts/analytics-events';
import posthog from 'posthog-js';
import type { CaptureResult } from 'posthog-js';
import { UTILS_CONFIG } from '../../utils-config.token';
import { analyticsPrivacyOptOut } from './attribution';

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

export function posthogProvider() {
    return () => inject(PosthogService).initPosthog();
}

@Injectable({ providedIn: 'root' })
export class PosthogService {
    private config = inject(UTILS_CONFIG);
    private platformId = inject(PLATFORM_ID);
    private initialized = false;

    private enabled(): boolean {
        return isPlatformBrowser(this.platformId) && !isDevMode()
            && (this.config.POSTHOG_MODE !== 'marketing' || !analyticsPrivacyOptOut());
    }

    initPosthog(): void {
        try {
            if (!isPlatformBrowser(this.platformId) || isDevMode() || this.initialized) return;
            const marketing = this.config.POSTHOG_MODE === 'marketing';
            posthog.init(this.config.POSTHOG_KEY, {
                api_host: this.config.POSTHOG_HOST,
                person_profiles: 'identified_only',
                autocapture: true,
                mask_all_text: true,
                mask_all_element_attributes: true,
                session_recording: { maskAllInputs: true, maskTextSelector: '*' },
                before_send: marketing
                    ? (event) => analyticsPrivacyOptOut() ? null : sanitisePosthogEvent(event)
                    : sanitisePosthogEvent,
                ...(marketing ? {
                    persistence: 'memory',
                    respect_dnt: true,
                    opt_out_capturing_by_default: analyticsPrivacyOptOut(),
                    loaded: (instance) => {
                        try {
                            if (analyticsPrivacyOptOut()) instance.opt_out_capturing();
                        } catch { /* The send hook still enforces privacy preferences. */ }
                    },
                } : {}),
                ...(this.config.POSTHOG_BOOTSTRAP_DISTINCT_ID ? {
                    bootstrap: { distinctID: this.config.POSTHOG_BOOTSTRAP_DISTINCT_ID, isIdentifiedID: false },
                } : {}),
            });
            this.initialized = true;
        } catch { /* Analytics must never break the application. */ }
    }

    identify(userId: number, setOnce?: Record<string, unknown>): void {
        try {
            if (this.initialized && this.enabled()) posthog.identify(analyticsDistinctId(userId), undefined, setOnce);
        } catch { /* Analytics is best effort. */ }
    }

    reset(): void {
        try { if (this.initialized && this.enabled()) posthog.reset(); } catch { /* Analytics is best effort. */ }
    }

    capture<E extends ClientFunnelEvent>(event: E, props: FunnelEventProperties[E]): void {
        try { if (this.initialized && this.enabled()) posthog.capture(event, props); } catch { /* Analytics is best effort. */ }
    }

    distinctId(): string | undefined {
        try {
            return this.initialized && this.enabled() ? posthog.get_distinct_id() : undefined;
        } catch {
            return undefined;
        }
    }
}

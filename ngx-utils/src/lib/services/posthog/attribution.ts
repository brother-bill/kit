import { ATTRIBUTION_PARAMS } from '@singularity/contracts/analytics-events';
import { loadedPosthog } from './posthog-sdk';

const STORAGE_KEY = 'singularity.analytics.attribution';
const TTL = 30 * 24 * 60 * 60 * 1000;
const MAX_PARAM_LENGTH = 128;
// posthog-js mints anonymous ids with uuidv7(); anything else is not a handoff id.
const ANONYMOUS_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type AttributionParams = Partial<Record<(typeof ATTRIBUTION_PARAMS)[number], string>>;
export interface Attribution {
    params: AttributionParams;
    expiresAt: number;
    distinctId?: string;
}

/** Fail closed when browser privacy preferences cannot be read. */
export function analyticsPrivacyOptOut(): boolean {
    try {
        if (typeof navigator === 'undefined') return true;
        return navigator.doNotTrack === '1' || navigator.doNotTrack === 'yes'
            || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
    } catch {
        return true;
    }
}

function isAttributionValue(value: unknown): value is string {
    return typeof value === 'string' && value.length <= MAX_PARAM_LENGTH;
}

function isAnonymousId(value: unknown): value is string {
    return typeof value === 'string' && ANONYMOUS_ID.test(value);
}

function parseUrl(url: string): URL {
    return new URL(url, typeof window === 'undefined' ? undefined : window.location.href);
}

function paramsFromUrl(url: URL): AttributionParams {
    const params: AttributionParams = {};
    for (const key of ATTRIBUTION_PARAMS) {
        const value = url.searchParams.get(key);
        if (isAttributionValue(value)) params[key] = value;
    }
    return params;
}

export function readAttribution(): Attribution | undefined {
    try {
        if (typeof window === 'undefined' || analyticsPrivacyOptOut()) return undefined;
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return undefined;
        const stored = JSON.parse(raw) as Attribution;
        if (!Number.isFinite(stored.expiresAt) || stored.expiresAt <= Date.now()) {
            window.localStorage.removeItem(STORAGE_KEY);
            return undefined;
        }
        const params: AttributionParams = {};
        for (const key of ATTRIBUTION_PARAMS) {
            if (isAttributionValue(stored.params[key])) params[key] = stored.params[key];
        }
        return { params, expiresAt: stored.expiresAt,
            ...(isAnonymousId(stored.distinctId) ? { distinctId: stored.distinctId } : {}) };
    } catch {
        return undefined;
    }
}

function storeTouch(url: URL, handoffId?: string | null): void {
    if (typeof window === 'undefined' || analyticsPrivacyOptOut()) return;
    const distinctId = isAnonymousId(handoffId) ? handoffId : undefined;
    const existing = readAttribution();
    const params = existing?.params ?? paramsFromUrl(url);
    if (Object.keys(params).length === 0 && !distinctId) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        params, expiresAt: existing?.expiresAt ?? Date.now() + TTL,
        ...(distinctId ?? existing?.distinctId ? { distinctId: distinctId ?? existing?.distinctId } : {}),
    } satisfies Attribution));
}

export function captureAttributionFromUrl(url: string): void {
    try { storeTouch(parseUrl(url)); } catch { /* Storage and malformed URLs must not break navigation. */ }
}

/** Decorate an app link with first-touch attribution and the anonymous PostHog id. */
export function decorateAppUrl(href: string): string {
    try {
        if (typeof window === 'undefined' || analyticsPrivacyOptOut()) return href;
        const url = parseUrl(href);
        if (url.protocol !== 'https:' && url.protocol !== 'http:') return href;
        const attribution = readAttribution();
        for (const key of ATTRIBUTION_PARAMS) {
            const value = attribution?.params[key];
            if (value !== undefined) url.searchParams.set(key, value);
        }
        let distinctId = attribution?.distinctId;
        try {
            // An empty id (not yet minted) falls back to the stored handoff id.
            const live = loadedPosthog()?.get_distinct_id();
            if (live) distinctId = live;
        } catch { /* SDK may be unavailable. */ }
        if (distinctId) url.searchParams.set('ph_did', distinctId);
        return url.toString();
    } catch {
        return href;
    }
}

/** Store a landing handoff, then remove only its analytics parameters. */
export function consumeHandoffParams(href: string): string {
    try {
        const url = parseUrl(href);
        try { storeTouch(url, url.searchParams.get('ph_did')); } catch { /* Still clean the URL. */ }
        for (const key of ATTRIBUTION_PARAMS) url.searchParams.delete(key);
        url.searchParams.delete('ph_did');
        return url.toString();
    } catch {
        return href;
    }
}

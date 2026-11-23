import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import posthog from 'posthog-js';
import { createAttribution } from './attribution';
import { setLoadedPosthog } from './posthog-sdk';

/** A consuming app's allowlist; the library has none of its own. */
const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'msclkid', 'ref'] as const;
const { captureAttributionFromUrl, consumeHandoffParams, decorateAppUrl, readAttribution } = createAttribution(PARAMS);

const HANDOFF_ID = '019a4b2c-3d4e-7f60-8a1b-2c3d4e5f6a7b';

beforeEach(() => {
    vi.mocked(posthog.get_distinct_id).mockReset().mockReturnValue('anonymous');
    setLoadedPosthog(posthog);
    window.localStorage.clear();
    Object.defineProperty(navigator, 'doNotTrack', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'globalPrivacyControl', { configurable: true, value: false });
    vi.spyOn(Date, 'now').mockReturnValue(1000);
});
afterEach(() => vi.restoreAllMocks());

describe('attribution', () => {
    it('reads, stores, forwards and removes only the allowlist it was given', () => {
        const referrals = createAttribution(['ref']);
        referrals.captureAttributionFromUrl('https://example.com/?utm_source=ad&ref=friend');
        expect(referrals.readAttribution()?.params).toEqual({ ref: 'friend' });
        expect(Object.fromEntries(new URL(referrals.decorateAppUrl('https://app.example/')).searchParams))
            .toEqual({ ref: 'friend', ph_did: 'anonymous' });
        expect(referrals.consumeHandoffParams('https://app.example/?utm_source=ad&ref=friend'))
            .toBe('https://app.example/?utm_source=ad');
    });
    it('keeps only the first touch until its 30-day expiry', () => {
        captureAttributionFromUrl('https://example.com/?utm_source=first&token=secret');
        captureAttributionFromUrl('https://example.com/?utm_source=second');
        expect(readAttribution()).toEqual({ params: { utm_source: 'first' }, expiresAt: 1000 + 30 * 86400000 });
        vi.mocked(Date.now).mockReturnValue(1000 + 30 * 86400000);
        expect(readAttribution()).toBeUndefined();
        captureAttributionFromUrl('https://example.com/?utm_source=new');
        expect(readAttribution()?.params).toEqual({ utm_source: 'new' });
    });
    it('does not reserve a first touch for an unattributed visit', () => {
        captureAttributionFromUrl('https://example.com/?token=secret');
        expect(readAttribution()).toBeUndefined();
        captureAttributionFromUrl('https://example.com/?ref=friend');
        expect(readAttribution()?.params).toEqual({ ref: 'friend' });
    });
    it.each(['doNotTrack', 'globalPrivacyControl'])('skips storage and decoration for %s', (preference) => {
        captureAttributionFromUrl('https://example.com/?utm_source=first');
        Object.defineProperty(navigator, preference, { configurable: true, value: preference === 'doNotTrack' ? '1' : true });
        const write = vi.spyOn(Storage.prototype, 'setItem');
        captureAttributionFromUrl('https://example.com/?utm_source=second');
        expect(readAttribution()).toBeUndefined();
        expect(decorateAppUrl('https://app.example/')).toBe('https://app.example/');
        expect(consumeHandoffParams('https://app.example/?ph_did=id&utm_source=ad&token=invite'))
            .toBe('https://app.example/?token=invite');
        expect(write).not.toHaveBeenCalled();
    });
    it('decorates links with attribution and the anonymous id, preserving other params', () => {
        captureAttributionFromUrl('https://example.com/?utm_source=first&gclid=click');
        const url = new URL(decorateAppUrl('https://app.example/signup?plan=monthly#form'));
        expect(Object.fromEntries(url.searchParams)).toEqual({ plan: 'monthly', utm_source: 'first', gclid: 'click', ph_did: 'anonymous' });
        expect(url.hash).toBe('#form');
    });
    it('decorates with the stored handoff id until the SDK has loaded', () => {
        consumeHandoffParams(`https://app.example/?ph_did=${HANDOFF_ID}`);
        setLoadedPosthog(undefined);
        expect(new URL(decorateAppUrl('https://app.example/')).searchParams.get('ph_did')).toBe(HANDOFF_ID);
        expect(posthog.get_distinct_id).not.toHaveBeenCalled();
    });
    it('consumes handoff while preserving first touch and unrelated landing params', () => {
        captureAttributionFromUrl('https://app.example/?utm_source=first');
        expect(consumeHandoffParams(`https://app.example/?utm_source=second&ph_did=${HANDOFF_ID}&token=invite#join`))
            .toBe('https://app.example/?token=invite#join');
        expect(readAttribution()).toEqual({ params: { utm_source: 'first' }, distinctId: HANDOFF_ID, expiresAt: 1000 + 30 * 86400000 });
        vi.mocked(posthog.get_distinct_id).mockImplementationOnce(() => { throw new Error('uninitialized'); });
        expect(new URL(decorateAppUrl('https://app.example/')).searchParams.get('ph_did')).toBe(HANDOFF_ID);
    });
    it.each([
        ['an oversized id', HANDOFF_ID + 'a'.repeat(100 * 1024)],
        ['a non-id string', 'marketing-id'],
        ['a non-v7 uuid', '019a4b2c-3d4e-4f60-8a1b-2c3d4e5f6a7b'],
    ])('drops %s as ph_did while still cleaning the URL', (_, id) => {
        expect(consumeHandoffParams(`https://app.example/?ph_did=${encodeURIComponent(id)}&token=invite`))
            .toBe('https://app.example/?token=invite');
        expect(readAttribution()).toBeUndefined();
        vi.mocked(posthog.get_distinct_id).mockReturnValue('');
        expect(new URL(decorateAppUrl('https://app.example/')).searchParams.has('ph_did')).toBe(false);
    });
    it('drops attribution values over 128 characters rather than truncating them', () => {
        const atLimit = 'a'.repeat(128);
        consumeHandoffParams(`https://app.example/?utm_source=${atLimit}&utm_campaign=${'b'.repeat(129)}&ph_did=${HANDOFF_ID}`);
        expect(readAttribution()?.params).toEqual({ utm_source: atLimit });
        window.localStorage.clear();
        captureAttributionFromUrl(`https://example.com/?ref=${'c'.repeat(100 * 1024)}`);
        expect(readAttribution()).toBeUndefined();
    });
    it('ignores invalid values already in storage', () => {
        window.localStorage.setItem('singularity.analytics.attribution', JSON.stringify({
            params: { utm_source: 'x'.repeat(129), ref: 'friend' }, distinctId: 'not-an-id', expiresAt: 5000,
        }));
        expect(readAttribution()).toEqual({ params: { ref: 'friend' }, expiresAt: 5000 });
    });
    it('handles malformed URLs, corrupt or unavailable storage and SSR without throwing', () => {
        expect(() => captureAttributionFromUrl('http://[')).not.toThrow();
        expect(decorateAppUrl('http://[')).toBe('http://[');
        expect(consumeHandoffParams('http://[')).toBe('http://[');
        window.localStorage.setItem('singularity.analytics.attribution', '{');
        expect(readAttribution()).toBeUndefined();
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
        expect(() => captureAttributionFromUrl('https://example.com/?ref=friend')).not.toThrow();
        expect(consumeHandoffParams('https://example.com/?ref=friend&ph_did=id')).toBe('https://example.com/');
        vi.stubGlobal('window', undefined);
        try {
            expect(readAttribution()).toBeUndefined();
            expect(decorateAppUrl('https://example.com/')).toBe('https://example.com/');
            expect(() => captureAttributionFromUrl('https://example.com/')).not.toThrow();
        } finally { vi.unstubAllGlobals(); }
    });
});

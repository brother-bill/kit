import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import posthog from 'posthog-js';
import { captureAttributionFromUrl, consumeHandoffParams, decorateAppUrl, readAttribution } from './attribution';

vi.mock('posthog-js', () => ({ default: { get_distinct_id: vi.fn(() => 'anonymous') } }));
beforeEach(() => {
    window.localStorage.clear();
    Object.defineProperty(navigator, 'doNotTrack', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'globalPrivacyControl', { configurable: true, value: false });
    vi.spyOn(Date, 'now').mockReturnValue(1000);
});
afterEach(() => vi.restoreAllMocks());

describe('attribution', () => {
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
    it('consumes handoff while preserving first touch and unrelated landing params', () => {
        captureAttributionFromUrl('https://app.example/?utm_source=first');
        expect(consumeHandoffParams('https://app.example/?utm_source=second&ph_did=handoff&token=invite#join'))
            .toBe('https://app.example/?token=invite#join');
        expect(readAttribution()).toEqual({ params: { utm_source: 'first' }, distinctId: 'handoff', expiresAt: 1000 + 30 * 86400000 });
        vi.mocked(posthog.get_distinct_id).mockImplementationOnce(() => { throw new Error('uninitialized'); });
        expect(new URL(decorateAppUrl('https://app.example/')).searchParams.get('ph_did')).toBe('handoff');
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

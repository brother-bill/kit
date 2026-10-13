import { TestBed } from '@angular/core/testing';
import { isDevMode, PLATFORM_ID } from '@angular/core';
import type * as AngularCore from '@angular/core';
import posthog from 'posthog-js';
import type { CaptureResult, PostHogConfig } from 'posthog-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UTILS_CONFIG } from '../../utils-config.token';
import type { UtilsConfig } from '../../utils-config.token';
import { PosthogService, sanitisePosthogEvent } from './posthog.service';

vi.mock('@angular/core', async (original) => ({
    ...await original<typeof AngularCore>(), isDevMode: vi.fn(() => false),
}));
vi.mock('posthog-js', () => ({ default: {
    init: vi.fn(), identify: vi.fn(), reset: vi.fn(), capture: vi.fn(), opt_out_capturing: vi.fn(), get_distinct_id: vi.fn(() => 'anonymous'),
} }));

function create(config: Partial<UtilsConfig> = {}, platform = 'browser') {
    TestBed.configureTestingModule({ providers: [
        { provide: UTILS_CONFIG, useValue: { POSTHOG_KEY: 'key', POSTHOG_HOST: 'https://analytics.example', ...config } },
        { provide: PLATFORM_ID, useValue: platform },
    ] });
    return TestBed.inject(PosthogService);
}
function options(): Partial<PostHogConfig> {
    return vi.mocked(posthog.init).mock.calls[0][1] ?? {};
}

beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isDevMode).mockReturnValue(false);
    Object.defineProperty(navigator, 'doNotTrack', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'globalPrivacyControl', { configurable: true, value: false });
});

describe('PosthogService', () => {
    it('masks app autocapture and recordings with default persistence', () => {
        const service = create();
        service.initPosthog();
        service.initPosthog();
        expect(posthog.init).toHaveBeenCalledTimes(1);
        expect(options()).toMatchObject({ person_profiles: 'identified_only', autocapture: true,
            mask_all_text: true, mask_all_element_attributes: true,
            session_recording: { maskAllInputs: true, maskTextSelector: '*' }, before_send: sanitisePosthogEvent });
        expect(options().persistence).toBeUndefined();
    });
    it('uses memory and an anonymous bootstrap in marketing mode', () => {
        create({ POSTHOG_MODE: 'marketing', POSTHOG_BOOTSTRAP_DISTINCT_ID: 'handoff' }).initPosthog();
        expect(options()).toMatchObject({ persistence: 'memory', respect_dnt: true,
            opt_out_capturing_by_default: false, bootstrap: { distinctID: 'handoff', isIdentifiedID: false } });
    });
    it.each(['doNotTrack', 'globalPrivacyControl'])('opts marketing out for %s', (preference) => {
        Object.defineProperty(navigator, preference, { configurable: true, value: preference === 'doNotTrack' ? '1' : true });
        const service = create({ POSTHOG_MODE: 'marketing' });
        service.initPosthog();
        expect(options().opt_out_capturing_by_default).toBe(true);
        options().loaded?.(posthog);
        expect(posthog.opt_out_capturing).toHaveBeenCalledOnce();
        const beforeSend = options().before_send;
        expect(typeof beforeSend === 'function' ? beforeSend({ uuid: 'test', event: '$pageview', properties: {} }) : undefined).toBeNull();
        service.capture('signup_started', {});
        service.identify(42);
        service.reset();
        expect(service.distinctId()).toBeUndefined();
        expect(posthog.capture).not.toHaveBeenCalled();
        expect(posthog.identify).not.toHaveBeenCalled();
        expect(posthog.reset).not.toHaveBeenCalled();
    });
    it('identifies using the shared id, resets and captures client events', () => {
        const service = create();
        service.initPosthog();
        service.identify(42, { origin_host: 'example.com' });
        service.capture('bank_link_started', { provider: 'plaid' });
        service.reset();
        expect(posthog.identify).toHaveBeenCalledWith('42', undefined, { origin_host: 'example.com' });
        expect(posthog.capture).toHaveBeenCalledWith('bank_link_started', { provider: 'plaid' });
        expect(posthog.reset).toHaveBeenCalledOnce();
        expect(service.distinctId()).toBe('anonymous');
    });
    it.each(['server', 'dev'])('is a no-op in %s', (mode) => {
        vi.mocked(isDevMode).mockReturnValue(mode === 'dev');
        const service = create({}, mode === 'server' ? 'server' : 'browser');
        service.initPosthog();
        service.identify(42);
        service.capture('signup_started', {});
        service.reset();
        expect(service.distinctId()).toBeUndefined();
        expect(posthog.init).not.toHaveBeenCalled();
        expect(posthog.capture).not.toHaveBeenCalled();
        expect(posthog.identify).not.toHaveBeenCalled();
        expect(posthog.reset).not.toHaveBeenCalled();
    });
    it('swallows SDK failures', () => {
        const service = create();
        const fail = () => { throw new Error('SDK unavailable'); };
        vi.mocked(posthog.init).mockImplementationOnce(fail);
        expect(() => service.initPosthog()).not.toThrow();
        service.initPosthog();
        vi.mocked(posthog.capture).mockImplementationOnce(fail);
        vi.mocked(posthog.identify).mockImplementationOnce(fail);
        vi.mocked(posthog.reset).mockImplementationOnce(fail);
        vi.mocked(posthog.get_distinct_id).mockImplementationOnce(fail);
        expect(() => service.capture('signup_started', {})).not.toThrow();
        expect(() => service.identify(42)).not.toThrow();
        expect(() => service.reset()).not.toThrow();
        expect(service.distinctId()).toBeUndefined();
    });
});

describe('sanitisePosthogEvent', () => {
    it('removes secrets from current, referrer, initial and nested URLs and removes text', () => {
        const secret = 'https://app.example/invite?token=secret&oauth_state_id=private&ph_did=id&utm_source=ad#secret';
        const event = { uuid: 'test', event: '$autocapture', properties: {
            $current_url: secret, $referrer: secret, $initial_current_url: secret,
            $set_once: { $initial_referrer: secret }, $el_text: 'household',
            $elements_chain: 'button:text="private"', $elements: [{ text: 'private', tag_name: 'button' }],
        } } as CaptureResult;
        const clean = sanitisePosthogEvent(event);
        expect(clean?.properties).toEqual({
            $current_url: 'https://app.example/invite?utm_source=ad',
            $referrer: 'https://app.example/invite?utm_source=ad',
            $initial_current_url: 'https://app.example/invite?utm_source=ad',
            $set_once: { $initial_referrer: 'https://app.example/invite?utm_source=ad' },
            $elements: [{ tag_name: 'button' }],
        });
        expect(event.properties['$current_url']).toBe(secret);
    });
    it('fails closed for malformed URLs and events', () => {
        expect(sanitisePosthogEvent({ uuid: 'test', event: 'event', properties: { $current_url: '?token=secret' } } as CaptureResult)?.properties['$current_url']).toBe('');
        expect(sanitisePosthogEvent(null)).toBeNull();
    });
});

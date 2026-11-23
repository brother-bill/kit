import { TestBed } from '@angular/core/testing';
import { isDevMode, PLATFORM_ID } from '@angular/core';
import type * as AngularCore from '@angular/core';
import posthog from 'posthog-js';
import type { CaptureResult, PostHogConfig } from 'posthog-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UTILS_CONFIG } from '../../utils-config.token';
import type { UtilsConfig } from '../../utils-config.token';
import { ANALYTICS_CONTRACT } from './analytics-contract';
import type { AnalyticsContract } from './analytics-contract';
import { POSTHOG_SDK_LOADER, PosthogService, sanitisePosthogEvent } from './posthog.service';
import { loadedPosthog, setLoadedPosthog } from './posthog-sdk';
import type { PosthogSdk } from './posthog-sdk';

vi.mock('@angular/core', async (original) => ({
    ...await original<typeof AngularCore>(), isDevMode: vi.fn(() => false),
}));

const loader = vi.fn<() => Promise<PosthogSdk>>();

/** A consuming app's contract and events; the library has none of its own. */
const contract: AnalyticsContract = { attributionParams: ['utm_source', 'ref'], distinctId: userId => `user-${userId}` };
interface TestEvents {
    signup_started: Record<string, never>;
    bank_link_started: { provider: 'plaid' | 'simplefin' };
}

function create(config: Partial<UtilsConfig> = {}, platform = 'browser') {
    TestBed.configureTestingModule({ providers: [
        { provide: UTILS_CONFIG, useValue: { POSTHOG_KEY: 'key', POSTHOG_HOST: 'https://analytics.example', ...config } },
        { provide: PLATFORM_ID, useValue: platform },
        { provide: POSTHOG_SDK_LOADER, useValue: loader },
        { provide: ANALYTICS_CONTRACT, useValue: contract },
    ] });
    const service: PosthogService<TestEvents> = TestBed.inject(PosthogService);
    return service;
}
/** The first render, then the SDK chunk's arrival. */
async function render(): Promise<void> {
    TestBed.tick();
    await new Promise(resolve => setTimeout(resolve));
}
function options(): Partial<PostHogConfig> {
    return vi.mocked(posthog.init).mock.calls[0][1] ?? {};
}
function beforeSend(event: CaptureResult): CaptureResult | null | undefined {
    const hook = options().before_send;
    return typeof hook === 'function' ? hook(event) : undefined;
}
function optOut(preference: string): void {
    Object.defineProperty(navigator, preference, { configurable: true, value: preference === 'doNotTrack' ? '1' : true });
}
const pageview: CaptureResult = { uuid: 'test', event: '$pageview', properties: { $current_url: 'https://app.example/?token=x' } };

beforeEach(() => {
    vi.clearAllMocks();
    loader.mockReset().mockResolvedValue(posthog);
    setLoadedPosthog(undefined);
    vi.mocked(isDevMode).mockReturnValue(false);
    Object.defineProperty(navigator, 'doNotTrack', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'globalPrivacyControl', { configurable: true, value: false });
});

describe('PosthogService', () => {
    it('fetches the SDK only after the first render, once', async () => {
        const service = create();
        service.initPosthog();
        service.initPosthog();
        expect(loader).not.toHaveBeenCalled();
        TestBed.tick();
        expect(loader).toHaveBeenCalledOnce();
        expect(posthog.init).not.toHaveBeenCalled();
        await render();
        expect(loader).toHaveBeenCalledOnce();
        expect(posthog.init).toHaveBeenCalledOnce();
        expect(loadedPosthog()).toBe(posthog);
    });
    it('requires the app to provide its analytics contract', () => {
        TestBed.configureTestingModule({ providers: [
            { provide: UTILS_CONFIG, useValue: { POSTHOG_KEY: 'key', POSTHOG_HOST: 'https://analytics.example' } },
        ] });
        expect(() => TestBed.inject(PosthogService)).toThrow(/ANALYTICS_CONTRACT/);
    });
    it('types captured events by the app\'s event map', () => {
        const service = create();
        // @ts-expect-error An event outside the map cannot be captured.
        service.capture('signup_completed', { origin_host: 'example.com' });
        // @ts-expect-error Event properties remain constrained.
        service.capture('bank_link_started', { provider: 'unknown' });
        const untyped: PosthogService = service;
        // @ts-expect-error Without an event map, nothing can be captured.
        untyped.capture('signup_started', {});
        expect(posthog.capture).not.toHaveBeenCalled();
    });
    it('loads posthog-js through a dynamic import by default', async () => {
        TestBed.configureTestingModule({});
        await expect(TestBed.inject(POSTHOG_SDK_LOADER)()).resolves.toBe(posthog);
    });
    it('masks app autocapture, disables session replay and honours DNT, with default persistence', async () => {
        create({ POSTHOG_MODE: 'app' }).initPosthog();
        await render();
        expect(vi.mocked(posthog.init).mock.calls[0][0]).toBe('key');
        expect(options()).toMatchObject({ api_host: 'https://analytics.example', person_profiles: 'identified_only',
            autocapture: true, mask_all_text: true, mask_all_element_attributes: true,
            session_recording: { maskAllInputs: true, maskTextSelector: '*' },
            disable_session_recording: true, respect_dnt: true });
        expect(options().persistence).toBeUndefined();
        expect(beforeSend(pageview)?.properties['$current_url']).toBe('https://app.example/');
    });
    it('disables session replay when no mode is configured', async () => {
        create().initPosthog();
        await render();
        expect(options().disable_session_recording).toBe(true);
    });
    it('uses memory and an anonymous bootstrap in marketing mode', async () => {
        create({ POSTHOG_MODE: 'marketing', POSTHOG_BOOTSTRAP_DISTINCT_ID: 'handoff' }).initPosthog();
        await render();
        expect(options()).toMatchObject({ persistence: 'memory', respect_dnt: true,
            bootstrap: { distinctID: 'handoff', isIdentifiedID: false } });
        expect(options().disable_session_recording).toBeUndefined();
    });
    describe.each(['app', 'marketing'] as const)('in %s mode', (mode) => {
        it.each(['doNotTrack', 'globalPrivacyControl'])('never fetches the SDK for %s', async (preference) => {
            optOut(preference);
            const service = create({ POSTHOG_MODE: mode });
            service.initPosthog();
            service.capture('signup_started', {});
            service.identify(42);
            service.reset();
            await render();
            expect(service.distinctId()).toBeUndefined();
            expect(loader).not.toHaveBeenCalled();
            expect(posthog.init).not.toHaveBeenCalled();
            expect(posthog.capture).not.toHaveBeenCalled();
            expect(posthog.identify).not.toHaveBeenCalled();
            expect(posthog.reset).not.toHaveBeenCalled();
        });
        it.each(['doNotTrack', 'globalPrivacyControl'])('stops sending once %s appears', async (preference) => {
            const service = create({ POSTHOG_MODE: mode });
            service.initPosthog();
            await render();
            optOut(preference);
            expect(beforeSend(pageview)).toBeNull();
            service.capture('signup_started', {});
            service.identify(42);
            service.reset();
            expect(service.distinctId()).toBeUndefined();
            expect(posthog.capture).not.toHaveBeenCalled();
            expect(posthog.identify).not.toHaveBeenCalled();
            expect(posthog.reset).not.toHaveBeenCalled();
        });
    });
    it('does not initialise an SDK that arrives after the visitor opted out', async () => {
        let arrive!: (sdk: PosthogSdk) => void;
        loader.mockReturnValue(new Promise(resolve => { arrive = resolve; }));
        const service = create({ POSTHOG_MODE: 'app' });
        service.initPosthog();
        service.capture('bank_link_started', { provider: 'plaid' });
        TestBed.tick();
        optOut('globalPrivacyControl');
        arrive(posthog);
        await new Promise(resolve => setTimeout(resolve));
        expect(posthog.init).not.toHaveBeenCalled();
        expect(posthog.capture).not.toHaveBeenCalled();
        expect(loadedPosthog()).toBeUndefined();
    });
    it('replays calls made before the SDK arrived, in order, after init', async () => {
        const service = create();
        service.initPosthog();
        service.identify(42, { origin_host: 'example.com' });
        service.capture('bank_link_started', { provider: 'plaid' });
        service.reset();
        expect(service.distinctId()).toBeUndefined();
        expect(posthog.identify).not.toHaveBeenCalled();
        await render();
        expect(posthog.identify).toHaveBeenCalledWith('user-42', undefined, { origin_host: 'example.com' });
        expect(posthog.capture).toHaveBeenCalledWith('bank_link_started', { provider: 'plaid' });
        expect(posthog.reset).toHaveBeenCalledOnce();
        const order = (fn: unknown) => vi.mocked(fn as () => void).mock.invocationCallOrder[0];
        expect(order(posthog.init)).toBeLessThan(order(posthog.identify));
        expect(order(posthog.identify)).toBeLessThan(order(posthog.capture));
        expect(order(posthog.capture)).toBeLessThan(order(posthog.reset));
    });
    it('identifies using the shared id, resets and captures client events once loaded', async () => {
        const service = create();
        service.initPosthog();
        await render();
        service.identify(42, { origin_host: 'example.com' });
        service.capture('bank_link_started', { provider: 'plaid' });
        service.reset();
        expect(posthog.identify).toHaveBeenCalledWith('user-42', undefined, { origin_host: 'example.com' });
        expect(posthog.capture).toHaveBeenCalledWith('bank_link_started', { provider: 'plaid' });
        expect(posthog.reset).toHaveBeenCalledOnce();
        expect(service.distinctId()).toBe('anonymous');
    });
    it('drops calls made before initPosthog', async () => {
        const service = create();
        service.capture('signup_started', {});
        service.initPosthog();
        await render();
        expect(posthog.capture).not.toHaveBeenCalled();
    });
    it.each(['server', 'dev'])('is a no-op in %s', async (mode) => {
        vi.mocked(isDevMode).mockReturnValue(mode === 'dev');
        const service = create({}, mode === 'server' ? 'server' : 'browser');
        service.initPosthog();
        service.identify(42);
        service.capture('signup_started', {});
        service.reset();
        await render();
        expect(service.distinctId()).toBeUndefined();
        expect(loader).not.toHaveBeenCalled();
        expect(posthog.init).not.toHaveBeenCalled();
        expect(posthog.capture).not.toHaveBeenCalled();
        expect(posthog.identify).not.toHaveBeenCalled();
        expect(posthog.reset).not.toHaveBeenCalled();
    });
    it('leaves analytics off when the chunk cannot be fetched', async () => {
        loader.mockRejectedValue(new Error('ChunkLoadError'));
        const service = create();
        service.initPosthog();
        service.capture('signup_started', {});
        await render();
        service.capture('signup_started', {});
        expect(service.distinctId()).toBeUndefined();
        expect(posthog.init).not.toHaveBeenCalled();
        expect(posthog.capture).not.toHaveBeenCalled();
        expect(loadedPosthog()).toBeUndefined();
    });
    it('swallows SDK failures', async () => {
        const service = create();
        const fail = () => { throw new Error('SDK unavailable'); };
        vi.mocked(posthog.init).mockImplementationOnce(fail);
        service.initPosthog();
        await expect(render()).resolves.toBeUndefined();
        expect(loadedPosthog()).toBeUndefined();
        service.initPosthog();
        await render();
        expect(posthog.init).toHaveBeenCalledTimes(2);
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
        const clean = sanitisePosthogEvent(event, contract.attributionParams);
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
        expect(sanitisePosthogEvent({ uuid: 'test', event: 'event', properties: { $current_url: '?token=secret' } } as CaptureResult, contract.attributionParams)?.properties['$current_url']).toBe('');
        expect(sanitisePosthogEvent(null, contract.attributionParams)).toBeNull();
    });
    it('keeps only the allowlist it was given', () => {
        const event = { uuid: 'test', event: '$pageview', properties: { $current_url: 'https://app.example/?utm_source=ad&ref=friend' } } as CaptureResult;
        expect(sanitisePosthogEvent(event, ['ref'])?.properties['$current_url']).toBe('https://app.example/?ref=friend');
    });
});

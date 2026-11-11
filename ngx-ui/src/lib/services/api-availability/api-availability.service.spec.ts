import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiAvailabilityConfig } from './api-availability.service';
import {
    API_AVAILABILITY_CONFIG,
    API_CONTRACTS_MISMATCH_REPORTER,
    ApiAvailabilityService,
    apiAvailabilityInterceptor,
    classifyApiFailure,
    tracksApiLatency,
} from './api-availability.service';
import { LibApiAvailabilityBannerComponent } from './api-availability-banner.component';
import {
    CONNECTION_QUALITY_CONFIG,
    ConnectionQualityService,
} from '../connection-quality/connection-quality.service';

class AvailabilityTranslations {
    getTranslation() {
        return of({
            service_availability: {
                outage_title: 'Service temporarily unavailable',
                outage_description: 'Cached features remain available.',
                offline_title: 'You are offline',
                offline_description: 'Offline features remain available.',
                slow_title: 'Slow connection',
                slow_description: 'Things are taking longer than usual.',
            },
        });
    }
}

describe('classifyApiFailure', () => {
    it('keeps offline, unauthorized, endpoint-local, and outage candidates distinct', () => {
        expect(classifyApiFailure(0, false)).toBe('offline');
        expect(classifyApiFailure(401, true)).toBe('unauthorized');
        expect(classifyApiFailure(404, true)).toBe('endpoint');
        expect(classifyApiFailure(503, true)).toBe('probe');
        expect(classifyApiFailure(0, true)).toBe('probe');
    });
});

describe('ApiAvailabilityService', () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
        vi.useRealTimers();
        globalThis.fetch = originalFetch;
        TestBed.resetTestingModule();
    });

    function setup(
        fetchMock: ReturnType<typeof vi.fn>,
        overrides: Partial<ApiAvailabilityConfig> = {},
    ) {
        globalThis.fetch = fetchMock as typeof fetch;
        TestBed.configureTestingModule({
            providers: [
                ApiAvailabilityService,
                {
                    provide: API_AVAILABILITY_CONFIG,
                    useValue: {
                        apiBaseUrl: '/api',
                        monitorFetch: false,
                        probeTimeoutMs: 1_000,
                        retryDelaysMs: [100, 200],
                        ...overrides,
                    },
                },
            ],
        });
        return TestBed.inject(ApiAvailabilityService);
    }

    it('probes a path the edge forwards to the origin, not the bare API base', () => {
        // The Pages Worker forwards only /api/*: a probe of /api itself is
        // answered 200 by the static host and would hide a 502/530 outage.
        const fetchMock = vi.fn(() => new Promise(() => undefined));
        const service = setup(fetchMock);

        service.recordResponse(502);

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/health/live',
            expect.objectContaining({ method: 'HEAD' }),
        );
    });

    it('probes a configured health path relative to the API base', () => {
        const fetchMock = vi.fn(() => new Promise(() => undefined));
        const service = setup(fetchMock, { apiBaseUrl: '/api/', healthPath: '/health' });

        service.recordResponse(503);

        expect(fetchMock).toHaveBeenCalledWith('/api/health', expect.anything());
    });

    it('requires a health probe before one endpoint failure becomes a global outage', async () => {
        let finishProbe!: (value: { status: number }) => void;
        const fetchMock = vi.fn(
            () => new Promise<{ status: number }>(resolve => (finishProbe = resolve)),
        );
        const service = setup(fetchMock);

        service.recordResponse(503);
        expect(service.state()).toBe('checking');
        expect(fetchMock).toHaveBeenCalledTimes(1);

        finishProbe({ status: 503 });
        await vi.waitFor(() => expect(service.state()).toBe('outage'));
    });

    it('clears the outage and its pending backoff when API traffic recovers', async () => {
        vi.useFakeTimers();
        const fetchMock = vi.fn().mockResolvedValue({ status: 503 });
        const service = setup(fetchMock);

        service.recordResponse(500);
        await Promise.resolve();
        expect(service.state()).toBe('outage');
        expect(vi.getTimerCount()).toBeGreaterThan(0);

        service.recordResponse(200);
        expect(service.state()).toBe('available');
        expect(vi.getTimerCount()).toBe(0);
    });

    it('recovers automatically when a bounded backoff probe succeeds', async () => {
        vi.useFakeTimers();
        const fetchMock = vi
            .fn()
            .mockResolvedValueOnce({ status: 503 })
            .mockResolvedValueOnce({ status: 204 });
        const service = setup(fetchMock);

        service.recordResponse(503);
        await Promise.resolve();
        expect(service.state()).toBe('outage');

        // Advance exactly the scheduled retry. Keeping the probe's own timeout
        // outside the step proves the backoff and timeout are separate bounds.
        await vi.advanceTimersToNextTimerAsync();
        expect(fetchMock).toHaveBeenCalledTimes(2);
        expect(service.state()).toBe('available');
    });

    it('ignores an aborted old probe without clearing a replacement probe timeout', async () => {
        vi.useFakeTimers();
        const rejectors: ((reason: Error) => void)[] = [];
        const fetchMock = vi.fn(() => new Promise((_resolve, reject) => rejectors.push(reject)));
        const service = setup(fetchMock);

        service.recordResponse(503);
        service.recordResponse(200);
        service.recordResponse(503);
        expect(fetchMock).toHaveBeenCalledTimes(2);
        rejectors[0](new Error('Old request aborted'));
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();

        expect(service.state()).toBe('checking');
        expect(vi.getTimerCount()).toBe(1);
        TestBed.resetTestingModule();
        rejectors[1](new Error('Destroyed request aborted'));
        await Promise.resolve();
        await Promise.resolve();
        await Promise.resolve();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('does not probe for unauthorized or individual endpoint failures', () => {
        const fetchMock = vi.fn();
        const service = setup(fetchMock);

        service.recordResponse(401);
        service.recordResponse(404);

        expect(service.state()).toBe('available');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('restores a monitored fetch and cancels recovery work on cleanup', async () => {
        vi.useFakeTimers();
        const fetchMock = vi.fn().mockResolvedValue({ status: 503 });
        globalThis.fetch = fetchMock as typeof fetch;
        TestBed.configureTestingModule({
            providers: [
                ApiAvailabilityService,
                {
                    provide: API_AVAILABILITY_CONFIG,
                    useValue: {
                        apiBaseUrl: '/api',
                        monitorFetch: true,
                        retryDelaysMs: [100],
                    },
                },
            ],
        });
        const service = TestBed.inject(ApiAvailabilityService);
        service.start();
        expect(globalThis.fetch).not.toBe(fetchMock);

        service.recordResponse(503);
        await Promise.resolve();
        TestBed.resetTestingModule();

        expect(globalThis.fetch).toBe(fetchMock);
        expect(vi.getTimerCount()).toBe(0);
    });
});

describe('LibApiAvailabilityBannerComponent', () => {
    it('announces an outage while leaving cached route content mounted and focus alone', () => {
        const state = signal<'outage'>('outage');
        @Component({
            imports: [LibApiAvailabilityBannerComponent],
            template: `
                <lib-api-availability-banner />
                <article id="cached-view" tabindex="-1">Previously loaded expedition</article>
            `,
        })
        class CachedViewHost {}

        TestBed.configureTestingModule({
            imports: [
                CachedViewHost,
                TranslateModule.forRoot({
                    loader: { provide: TranslateLoader, useClass: AvailabilityTranslations },
                }),
            ],
            providers: [
                {
                    provide: ApiAvailabilityService,
                    useValue: { state: state.asReadonly() },
                },
            ],
        });
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('en', {
            service_availability: {
                outage_title: 'Service temporarily unavailable',
                outage_description: 'Cached features remain available.',
            },
        });
        translate.use('en');
        const fixture = TestBed.createComponent(CachedViewHost);
        const cached = fixture.nativeElement.querySelector('#cached-view') as HTMLElement;
        cached.focus();
        fixture.detectChanges();

        const banner = fixture.nativeElement.querySelector('.lib-alert-banner') as HTMLElement;
        expect(banner.getAttribute('role')).toBe('alert');
        expect(banner.getAttribute('aria-live')).toBe('polite');
        expect(banner.textContent).toContain('Service temporarily unavailable');
        expect(cached.textContent).toContain('Previously loaded expedition');
        expect(document.activeElement).toBe(cached);
    });
});

describe('API latency feeds ConnectionQualityService', () => {
    const originalFetch = globalThis.fetch;

    afterEach(() => {
        vi.useRealTimers();
        globalThis.fetch = originalFetch;
        TestBed.resetTestingModule();
    });

    function setup(monitorFetch = false) {
        vi.useFakeTimers();
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withInterceptors([apiAvailabilityInterceptor])),
                provideHttpClientTesting(),
                {
                    provide: API_AVAILABILITY_CONFIG,
                    useValue: {
                        apiBaseUrl: '/api',
                        monitorFetch,
                        trackLatency: true,
                        latencyExempt: [/^llm\//],
                    },
                },
                { provide: CONNECTION_QUALITY_CONFIG, useValue: { slowAfterMs: 1_000 } },
            ],
        });
        return {
            http: TestBed.inject(HttpClient),
            backend: TestBed.inject(HttpTestingController),
            quality: TestBed.inject(ConnectionQualityService),
        };
    }

    it('reports an API request still pending past the threshold as slow', () => {
        const { http, backend, quality } = setup();
        http.get('/api/transactions').subscribe();

        vi.advanceTimersByTime(1_000);
        expect(quality.slow()).toBe(true);

        backend.expectOne('/api/transactions').flush([]);
        expect(quality.slow()).toBe(false);
    });

    it('counts network failures, but not canceled requests or other hosts', () => {
        const { http, backend, quality } = setup();

        http.get('/api/a').subscribe({ error: () => undefined });
        backend.expectOne('/api/a').error(new ProgressEvent('error'));
        http.get('/api/b').subscribe({ error: () => undefined });
        backend.expectOne('/api/b').error(new ProgressEvent('error'));
        expect(quality.slow()).toBe(true);

        TestBed.resetTestingModule();
        const second = setup();
        second.http.get('/api/c').subscribe().unsubscribe();
        second.http.get('https://cdn.example.com/x').subscribe();
        vi.advanceTimersByTime(5_000);
        expect(second.quality.slow()).toBe(false);
    });

    it('does not time requests that are slow by design', () => {
        const { http, backend, quality } = setup();
        http.post('/api/llm/chat', {}).subscribe();
        vi.advanceTimersByTime(30_000);
        expect(quality.slow()).toBe(false);
        backend.expectOne('/api/llm/chat').flush({});

        const exempt = { trackLatency: true, latencyExempt: [/sync$/] };
        expect(tracksApiLatency({ apiBaseUrl: '/api/', ...exempt }, '/api/x/sync')).toBe(false);
        expect(tracksApiLatency({ apiBaseUrl: '/api', ...exempt }, '/api/x?y=1')).toBe(true);
        expect(tracksApiLatency({ apiBaseUrl: '/api', trackLatency: true }, '/api/llm/chat')).toBe(
            true,
        );
    });

    it('times nothing unless the app opts in', () => {
        expect(tracksApiLatency({ apiBaseUrl: '/api' }, '/api/transactions')).toBe(false);
    });

    it('times monitored fetch calls too', async () => {
        let answer!: (response: Response) => void;
        globalThis.fetch = vi.fn(
            () => new Promise<Response>(resolve => (answer = resolve)),
        ) as typeof fetch;
        const { quality } = setup(true);
        TestBed.inject(ApiAvailabilityService).start();

        const pending = globalThis.fetch('/api/budget');
        vi.advanceTimersByTime(1_000);
        expect(quality.slow()).toBe(true);

        answer(new Response(null, { status: 200 }));
        await pending;
        expect(quality.slow()).toBe(false);
    });
});

describe('contracts hash: this build against the API it talks to', () => {
    const HEADER = 'X-Contracts-Hash';
    const OURS = '0123456789abcdef';
    const originalFetch = globalThis.fetch;

    afterEach(() => {
        globalThis.fetch = originalFetch;
        TestBed.resetTestingModule();
    });

    function setup(overrides: Partial<ApiAvailabilityConfig> = {}) {
        const report = vi.fn();
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withInterceptors([apiAvailabilityInterceptor])),
                provideHttpClientTesting(),
                {
                    provide: API_AVAILABILITY_CONFIG,
                    useValue: { apiBaseUrl: '/api', contracts: { hash: OURS, header: HEADER }, ...overrides },
                },
                { provide: API_CONTRACTS_MISMATCH_REPORTER, useValue: report },
            ],
        });
        return { http: TestBed.inject(HttpClient), backend: TestBed.inject(HttpTestingController), report };
    }

    it('reports a different hash once per session, with both sides', () => {
        const { http, backend, report } = setup();
        http.get('/api/a').subscribe();
        backend.expectOne('/api/a').flush({}, { headers: { [HEADER]: 'feedfacefeedface' } });
        http.get('/api/b').subscribe();
        backend.expectOne('/api/b').flush({}, { headers: { [HEADER]: 'beefbeefbeefbeef' } });
        expect(report).toHaveBeenCalledTimes(1);
        expect(report).toHaveBeenCalledWith({ client: OURS, server: 'feedfacefeedface' });
    });

    it('reads the hash off a refusal: the 400 a strict schema answers to a field it does not know', () => {
        const { http, backend, report } = setup();
        http.post('/api/budget', { addedLater: true }).subscribe({ error: () => undefined });
        backend.expectOne('/api/budget').flush(
            { message: 'Validation failed' },
            { status: 400, statusText: 'Bad Request', headers: { [HEADER]: 'feedfacefeedface' } },
        );
        expect(report).toHaveBeenCalledWith({ client: OURS, server: 'feedfacefeedface' });
    });

    it('stays quiet on a match, on a response without the header, and off the API', () => {
        const { http, backend, report } = setup();
        http.get('/api/a').subscribe();
        backend.expectOne('/api/a').flush({}, { headers: { [HEADER]: OURS } });
        http.get('/api/b').subscribe();
        backend.expectOne('/api/b').flush({});
        http.get('https://cdn.example.com/x').subscribe();
        backend.expectOne('https://cdn.example.com/x').flush({}, { headers: { [HEADER]: 'feedfacefeedface' } });
        http.get('/api/c').subscribe({ error: () => undefined });
        backend.expectOne('/api/c').error(new ProgressEvent('error'));
        expect(report).not.toHaveBeenCalled();
    });

    it('a match first does not use up the report: a deploy mid-session still shows', () => {
        const { http, backend, report } = setup();
        http.get('/api/a').subscribe();
        backend.expectOne('/api/a').flush({}, { headers: { [HEADER]: OURS } });
        http.get('/api/b').subscribe();
        backend.expectOne('/api/b').flush({}, { headers: { [HEADER]: 'feedfacefeedface' } });
        expect(report).toHaveBeenCalledTimes(1);
    });

    it('compares nothing unless the app gives its own hash', () => {
        const { http, backend, report } = setup({ contracts: undefined });
        http.get('/api/a').subscribe();
        backend.expectOne('/api/a').flush({}, { headers: { [HEADER]: 'feedfacefeedface' } });
        expect(report).not.toHaveBeenCalled();
    });

    it('compares monitored fetch responses too', async () => {
        globalThis.fetch = vi.fn(async () =>
            new Response(null, { status: 200, headers: { [HEADER]: 'feedfacefeedface' } }),
        ) as typeof fetch;
        const { report } = setup({ monitorFetch: true });
        TestBed.inject(ApiAvailabilityService).start();
        await globalThis.fetch('/api/budget');
        await globalThis.fetch('/api/budget');
        expect(report).toHaveBeenCalledTimes(1);
        expect(report).toHaveBeenCalledWith({ client: OURS, server: 'feedfacefeedface' });
    });

    it('logs by default, for an app that has not pointed it at a crash reporter', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        TestBed.configureTestingModule({
            providers: [{ provide: API_AVAILABILITY_CONFIG, useValue: { apiBaseUrl: '/api' } }],
        });
        TestBed.inject(API_CONTRACTS_MISMATCH_REPORTER)({ client: OURS, server: 'feedfacefeedface' });
        expect(warn).toHaveBeenCalledWith('[api-availability] the API was built from other contracts', {
            client: OURS,
            server: 'feedfacefeedface',
        });
        warn.mockRestore();
    });
});

describe('LibApiAvailabilityBannerComponent: slow connection', () => {
    afterEach(() => TestBed.resetTestingModule());

    function render(state: 'available' | 'outage' | 'offline', slow: boolean) {
        TestBed.configureTestingModule({
            imports: [
                LibApiAvailabilityBannerComponent,
                TranslateModule.forRoot({
                    loader: { provide: TranslateLoader, useClass: AvailabilityTranslations },
                }),
            ],
            providers: [
                { provide: ApiAvailabilityService, useValue: { state: signal(state) } },
                { provide: ConnectionQualityService, useValue: { slow: signal(slow) } },
            ],
        });
        TestBed.inject(TranslateService).use('en');
        const fixture = TestBed.createComponent(LibApiAvailabilityBannerComponent);
        fixture.detectChanges();
        return fixture.nativeElement as HTMLElement;
    }

    it('tells the person the connection is slow, politely, without claiming an outage', () => {
        const host = render('available', true);
        const banner = host.querySelector('.lib-alert-banner') as HTMLElement;

        expect(banner.textContent).toContain('Slow connection');
        expect(banner.getAttribute('role')).toBe('status');
        expect(banner.getAttribute('aria-live')).toBe('polite');
    });

    it('shows the more serious notice when the API is also down or the device offline', () => {
        expect(render('outage', true).textContent).toContain('Service temporarily unavailable');
        TestBed.resetTestingModule();
        expect(render('offline', true).textContent).toContain('You are offline');
    });

    it('shows nothing on a healthy connection', () => {
        expect(render('available', false).querySelector('.lib-alert-banner')).toBeNull();
    });
});

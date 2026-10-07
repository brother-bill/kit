import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiAvailabilityConfig } from './api-availability.service';
import {
    API_AVAILABILITY_CONFIG,
    ApiAvailabilityService,
    classifyApiFailure,
} from './api-availability.service';
import { LibApiAvailabilityBannerComponent } from './api-availability-banner.component';

class AvailabilityTranslations {
    getTranslation() {
        return of({
            service_availability: {
                outage_title: 'Service temporarily unavailable',
                outage_description: 'Cached features remain available.',
                offline_title: 'You are offline',
                offline_description: 'Offline features remain available.',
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

import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConnectionSample } from './connection-health';
import {
    DEFAULT_CONNECTION_HEALTH_THRESHOLDS as T,
    judgeConnection,
    median,
    outcomeForStatus,
} from './connection-health';
import type { ConnectionHealthConfig } from './connection-health.service';
import {
    CONNECTION_HEALTH_CONFIG,
    ConnectionHealthService,
    connectionHealthInterceptor,
    isChunkLoadFailure,
} from './connection-health.service';
import {
    LibConnectionHealthBannerComponent,
    connectionBannerState,
} from './connection-health-banner.component';
import { ApiAvailabilityService } from '../api-availability/api-availability.service';
import type { ApiAvailabilityState } from '../api-availability/api-availability.service';

const ok = (durationMs: number, at = 0): ConnectionSample => ({ at, durationMs, outcome: 'ok' });
const fail = (outcome: ConnectionSample['outcome'] = 'timeout', at = 0): ConnectionSample => ({
    at,
    durationMs: T.stallMs,
    outcome,
});

describe('judgeConnection — the thresholds', () => {
    it('is ok with nothing to go on, and with quick answers', () => {
        expect(judgeConnection([], 0, 'ok')).toBe('ok');
        expect(judgeConnection([ok(120), ok(300), ok(90)], 0, 'ok')).toBe('ok');
    });

    it('goes slow when the median is over 3s', () => {
        expect(judgeConnection([ok(3_200), ok(500), ok(3_400)], 0, 'ok')).toBe('slow');
        // The median, not the mean: one 20s outlier among quick answers is not slow.
        expect(judgeConnection([ok(20_000), ok(200), ok(250)], 0, 'ok')).toBe('ok');
    });

    it('never raises slow on latency from fewer than three samples', () => {
        expect(judgeConnection([ok(9_000), ok(9_000)], 0, 'ok')).toBe('ok');
    });

    it('goes slow on two failures in the window, whatever the latency', () => {
        expect(judgeConnection([ok(100), fail('server-error'), ok(100), fail()], 0, 'ok')).toBe('slow');
    });

    it('goes unreachable when the newest three all failed, and one answer breaks the run', () => {
        expect(judgeConnection([ok(100), fail(), fail('failed'), fail('server-error')], 0, 'ok')).toBe(
            'unreachable',
        );
        expect(judgeConnection([fail(), fail(), ok(100), fail()], 0, 'ok')).toBe('slow');
    });

    it('needs the median at 2s or under to come back down (hysteresis)', () => {
        const hovering = [ok(2_500), ok(2_600), ok(2_400)];
        expect(judgeConnection(hovering, 0, 'ok')).toBe('ok');
        expect(judgeConnection(hovering, 0, 'slow')).toBe('slow');
        expect(judgeConnection([ok(1_900), ok(2_000), ok(400)], 0, 'slow')).toBe('ok');
    });

    it('forgets samples older than the window', () => {
        const old = [fail('timeout', 0), fail('timeout', 0), fail('timeout', 0)];
        expect(judgeConnection(old, T.windowMs, 'unreachable')).toBe('unreachable');
        expect(judgeConnection(old, T.windowMs + 1, 'unreachable')).toBe('ok');
    });

    it('reads 0 as the network and every 5xx, the edge 520s included, as the server', () => {
        expect(outcomeForStatus(0)).toBe('failed');
        expect(outcomeForStatus(520)).toBe('server-error');
        expect(outcomeForStatus(503)).toBe('server-error');
        expect(outcomeForStatus(404)).toBe('ok');
        expect(outcomeForStatus(401)).toBe('ok');
        expect(median([5, 1, 3, 2])).toBe(3);
    });
});

describe('ConnectionHealthService', () => {
    const originalFetch = globalThis.fetch;

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        globalThis.fetch = originalFetch;
        TestBed.resetTestingModule();
    });

    function setup(overrides: Partial<ConnectionHealthConfig> = {}) {
        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withInterceptors([connectionHealthInterceptor])),
                provideHttpClientTesting(),
                {
                    provide: CONNECTION_HEALTH_CONFIG,
                    useValue: {
                        apiBaseUrl: '/api',
                        watchOrigins: ['https://assets.example.com'],
                        probeDelaysMs: [1_000, 2_000],
                        ...overrides,
                    },
                },
            ],
        });
        return {
            health: TestBed.inject(ConnectionHealthService),
            http: TestBed.inject(HttpClient),
            backend: TestBed.inject(HttpTestingController),
        };
    }

    it('times HttpClient calls through the interceptor and goes slow when they crawl', () => {
        const { health, http, backend } = setup();
        for (let i = 0; i < 3; i++) {
            http.get('/api/pmd/save').subscribe();
            vi.advanceTimersByTime(4_000);
            backend.expectOne('/api/pmd/save').flush({});
        }
        expect(health.state()).toBe('slow');
    });

    it('counts 5xx and 520 answers, and goes unreachable after three in a row', () => {
        const { health, http, backend } = setup();
        for (const status of [502, 520, 503]) {
            http.get('/api/pmd/daily').subscribe({ error: () => undefined });
            backend.expectOne('/api/pmd/daily').flush('', { status, statusText: 'edge' });
        }
        expect(health.state()).toBe('unreachable');
    });

    it('counts a request still in flight past the stall limit as a timeout, at that moment', () => {
        const { health, http, backend } = setup();
        for (let i = 0; i < 3; i++) http.get(`/i18n/en.json?n=${i}`).subscribe();
        expect(health.state()).toBe('ok');
        vi.advanceTimersByTime(T.stallMs);
        expect(health.state()).toBe('unreachable');
        // The late answers add nothing: each stall was already counted once.
        for (let i = 0; i < 3; i++) backend.expectOne(`/i18n/en.json?n=${i}`).flush({});
        expect(health.state()).toBe('unreachable');
    });

    it('ignores requests to origins it does not watch, and a cancelled request', () => {
        const { health, http, backend } = setup();
        for (let i = 0; i < 3; i++) http.get(`https://elsewhere.example.org/x${i}`).subscribe();
        const cancelled = http.get('/api/slow').subscribe();
        cancelled.unsubscribe();
        vi.advanceTimersByTime(T.stallMs * 2);
        expect(health.state()).toBe('ok');
        backend.match(() => true);
    });

    it('retries while degraded with a backoff probe, and clears on recovery', async () => {
        const probe = vi.fn(async () => new Response(null, { status: 200 }));
        globalThis.fetch = probe as typeof fetch;
        const { health } = setup({ thresholds: { windowMs: 5_000 } });
        health.start();
        for (let i = 0; i < 3; i++) health.record('timeout', T.stallMs);
        expect(health.state()).toBe('unreachable');

        await vi.advanceTimersByTimeAsync(1_000);
        expect(probe).toHaveBeenCalledWith('/api/health/live', expect.objectContaining({ method: 'HEAD' }));
        // One answer breaks the run of failures: amber while they age out…
        expect(health.state()).toBe('slow');
        // …then the window forgets them and the probe's quick answers decide.
        await vi.advanceTimersByTimeAsync(6_000);
        expect(health.state()).toBe('ok');
        const probesWhenOk = probe.mock.calls.length;
        await vi.advanceTimersByTimeAsync(60_000);
        expect(probe.mock.calls.length).toBe(probesWhenOk);
    });

    it('records nothing while the device is offline (that is the availability banner)', () => {
        const { health } = setup();
        const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
        for (let i = 0; i < 3; i++) health.record('failed', 0);
        expect(health.state()).toBe('ok');
        onLine.mockRestore();
    });

    it('hears a dynamic import that could not fetch its chunk', () => {
        const { health } = setup();
        health.start();
        for (let i = 0; i < 3; i++) {
            const event = new Event('unhandledrejection') as PromiseRejectionEvent;
            Object.defineProperty(event, 'reason', {
                value: new TypeError('Failed to fetch dynamically imported module: https://x/chunk-ABC.js'),
            });
            window.dispatchEvent(event);
        }
        expect(health.state()).toBe('unreachable');
        expect(isChunkLoadFailure(new TypeError('Importing a module script failed.'))).toBe(true);
        expect(isChunkLoadFailure(new Error('nope'))).toBe(false);
    });

    it('watches its own origin, the API and the configured CDN', () => {
        const { health } = setup();
        expect(health.isWatched('/i18n/en.json')).toBe(true);
        expect(health.isWatched('https://assets.example.com/ui/a.png')).toBe(true);
        expect(health.isWatched('https://elsewhere.example.org/a.png')).toBe(false);
        expect(health.isApiRequest('/api/pmd/save')).toBe(true);
        expect(health.isApiRequest('/apix')).toBe(false);
    });
});

class BannerTranslations {
    getTranslation() {
        return of({
            connection_health: {
                slow_title: 'Connection to the game servers is slow — retrying',
                slow_description: 'Slow.',
                unreachable_title: "Can't reach the game servers — retrying",
                unreachable_description: 'Unreachable.',
                status_link: "What's going on?",
            },
            service_availability: { offline_title: 'You are offline', offline_description: 'Offline.' },
        });
    }
}

describe('LibConnectionHealthBannerComponent — the banner states', () => {
    afterEach(() => TestBed.resetTestingModule());

    it('ranks offline over unreachable over slow, and an outage as unreachable', () => {
        expect(connectionBannerState('offline', 'unreachable')).toBe('offline');
        expect(connectionBannerState('outage', 'ok')).toBe('unreachable');
        expect(connectionBannerState('available', 'unreachable')).toBe('unreachable');
        expect(connectionBannerState('checking', 'slow')).toBe('slow');
        expect(connectionBannerState('available', 'ok')).toBe('none');
    });

    function render(statusUrl: string | null = '/status.html') {
        const availability = signal<ApiAvailabilityState>('available');
        const health = signal<'ok' | 'slow' | 'unreachable'>('ok');
        TestBed.configureTestingModule({
            imports: [
                LibConnectionHealthBannerComponent,
                TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: BannerTranslations } }),
            ],
            providers: [
                { provide: ApiAvailabilityService, useValue: { state: availability } },
                { provide: ConnectionHealthService, useValue: { state: health, statusUrl } },
            ],
        });
        TestBed.inject(TranslateService).use('en');
        const fixture = TestBed.createComponent(LibConnectionHealthBannerComponent);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const show = (a: ApiAvailabilityState, h: 'ok' | 'slow' | 'unreachable') => {
            availability.set(a);
            health.set(h);
            fixture.detectChanges();
        };
        return { fixture, el, show };
    }

    it('is absent while all is well, amber when slow, red when unreachable, and clears itself', () => {
        const { el, show } = render();
        expect(el.querySelector('.lib-alert-banner')).toBeNull();

        show('available', 'slow');
        expect(el.querySelector('.lib-alert-banner')?.getAttribute('data-variant')).toBe('warn');
        expect(el.textContent).toContain('Connection to the game servers is slow — retrying');

        show('available', 'unreachable');
        expect(el.querySelector('.lib-alert-banner')?.getAttribute('data-variant')).toBe('error');
        expect(el.textContent).toContain("Can't reach the game servers — retrying");

        show('available', 'ok');
        expect(el.querySelector('.lib-alert-banner')).toBeNull();
    });

    it('links the status page in a new tab, in the tab order, and never takes focus', () => {
        const { el, show } = render();
        const before = document.activeElement;
        show('available', 'unreachable');
        const link = el.querySelector<HTMLAnchorElement>('a.lib-connection-health-status');
        expect(link?.getAttribute('href')).toBe('/status.html');
        expect(link?.getAttribute('target')).toBe('_blank');
        expect(link?.tabIndex).toBe(0);
        expect(document.activeElement).toBe(before);
    });

    it('shows no status link for offline (the device is the problem) or with no URL', () => {
        const { el, show } = render();
        show('offline', 'ok');
        expect(el.textContent).toContain('You are offline');
        expect(el.querySelector('a')).toBeNull();
        TestBed.resetTestingModule();
        const second = render(null);
        second.show('available', 'slow');
        expect(second.el.querySelector('a')).toBeNull();
    });

    it('lets every click through except on its own link', () => {
        // A loading curtain that swallowed pointer events failed 47 of
        // pmd-online's e2e tests and was reverted (2026-10-28). The banner can
        // sit over an app's top bar for as long as the link is slow, so only
        // the status link may take a click.
        const css = ((LibConnectionHealthBannerComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp
            .styles).join('\n');
        // Each compiled rule, by its selector.
        const rules = new Map(
            [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, selector, body]) => [selector.trim(), body]),
        );
        const declarations = (prefix: string) =>
            [...rules].find(([selector]) => selector.startsWith(prefix))?.[1] ?? '';
        expect(declarations('[_nghost-')).toMatch(/pointer-events:\s*none/);
        expect(declarations('.lib-connection-health-banner')).not.toMatch(/pointer-events/);
        expect(declarations('.lib-connection-health-status')).toMatch(/pointer-events:\s*auto/);
    });

    it('opens the status page for a controller through openStatus()', () => {
        const { fixture, show } = render();
        const open = vi.spyOn(window, 'open').mockReturnValue(null);
        fixture.componentInstance.openStatus();
        expect(open).not.toHaveBeenCalled();
        show('available', 'slow');
        fixture.componentInstance.openStatus();
        expect(open).toHaveBeenCalledWith('/status.html', '_blank', 'noopener');
        open.mockRestore();
    });
});

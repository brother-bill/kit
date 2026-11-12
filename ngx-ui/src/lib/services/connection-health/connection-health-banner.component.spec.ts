import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { ApiAvailabilityService, ConnectionHealthService } from '@singularity/ngx-utils';
import type { ApiAvailabilityState } from '@singularity/ngx-utils';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    LibConnectionHealthBannerComponent,
    connectionBannerState,
} from './connection-health-banner.component';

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

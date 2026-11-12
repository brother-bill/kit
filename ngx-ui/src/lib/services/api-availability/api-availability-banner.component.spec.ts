import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { ApiAvailabilityService, ConnectionQualityService } from '@singularity/ngx-utils';
import { of } from 'rxjs';
import { afterEach, describe, expect, it } from 'vitest';
import { LibApiAvailabilityBannerComponent } from './api-availability-banner.component';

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

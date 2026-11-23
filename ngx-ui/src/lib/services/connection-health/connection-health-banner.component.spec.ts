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

    function render(statusUrl: string | null = '/status.html', inputs: Record<string, unknown> = {}) {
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
        for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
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
        const link = [...rules].find(([selector]) => selector.includes('.lib-connection-health-status'))?.[1] ?? '';
        expect(link).toMatch(/pointer-events:\s*auto/);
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

    describe('the game look', () => {
        it('is a lib-game-notice in the state\'s tone, with the same words and link', () => {
            const { el, show } = render('/status.html', { look: 'game' });
            show('available', 'slow');
            const notice = el.querySelector('lib-game-notice');
            expect(el.querySelector('lib-alert-banner')).toBeNull();
            expect(notice?.getAttribute('data-tone')).toBe('warn');
            expect(notice?.getAttribute('data-state')).toBe('slow');
            expect(notice?.querySelector('[role="alert"]')).not.toBeNull();
            expect(el.textContent).toContain('Connection to the game servers is slow — retrying');
            expect(el.textContent).toContain('Slow.');
            const link = el.querySelector<HTMLAnchorElement>('a.lib-connection-health-status');
            expect(link?.getAttribute('href')).toBe('/status.html');
            expect(link?.hasAttribute('libGameNoticeAction')).toBe(true);

            show('available', 'unreachable');
            expect(el.querySelector('lib-game-notice')?.getAttribute('data-tone')).toBe('error');
            show('offline', 'ok');
            expect(el.querySelector('lib-game-notice')?.getAttribute('data-tone')).toBe('info');
            expect(el.querySelector('a')).toBeNull();
            show('available', 'ok');
            expect(el.querySelector('lib-game-notice')).toBeNull();
        });

        it('has no dismiss button unless asked for one', () => {
            const { el, show } = render('/status.html', { look: 'game' });
            show('available', 'slow');
            expect(el.querySelector('.lib-game-notice__dismiss')).toBeNull();
        });
    });

    describe('dismissing', () => {
        for (const look of ['game', 'alert'] as const) {
            it(`hides the notice for the state it showed and brings it back when the state changes (${look})`, () => {
                const { el, show, fixture } = render('/status.html', {
                    look,
                    dismissible: true,
                    dismissLabel: 'Hide this notice',
                });
                const dismiss = () => {
                    const button = el.querySelector<HTMLButtonElement>(
                        look === 'game' ? '.lib-game-notice__dismiss' : '.lib-alert-banner-dismiss',
                    );
                    expect(button, 'a dismiss button').not.toBeNull();
                    button!.click();
                    fixture.detectChanges();
                };
                const shown = () => el.querySelector('.lib-connection-health-banner') !== null;

                show('available', 'slow');
                if (look === 'game') {
                    expect(el.querySelector('.lib-game-notice__dismiss')?.getAttribute('aria-label')).toBe(
                        'Hide this notice',
                    );
                }
                dismiss();
                expect(shown()).toBe(false);
                expect(fixture.componentInstance.visible()).toBe(false);

                // Still slow: still hidden.
                show('checking', 'slow');
                expect(shown()).toBe(false);

                // Worse: a new notice.
                show('available', 'unreachable');
                expect(shown()).toBe(true);
                dismiss();
                expect(shown()).toBe(false);

                // Clear, then slow again: a new notice.
                show('available', 'ok');
                show('available', 'slow');
                expect(shown()).toBe(true);
            });
        }

        it('dismiss() with nothing on screen dismisses nothing ahead of time', () => {
            const { fixture, show, el } = render('/status.html', { look: 'game', dismissible: true });
            fixture.componentInstance.dismiss();
            show('available', 'slow');
            expect(el.querySelector('lib-game-notice')).not.toBeNull();
        });
    });

    it('places itself through custom properties, so an app can keep it clear of its own chrome', () => {
        const css = ((LibConnectionHealthBannerComponent as unknown as { ɵcmp: { styles: string[] } }).ɵcmp
            .styles).join('\n');
        const host = /\[_nghost-[^\]]*\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
        for (const token of ['top', 'bottom', 'left', 'right', 'align', 'z']) {
            expect(host).toContain(`var(--lib-connection-health-banner-${token},`);
        }
        expect(css).toContain('var(--lib-connection-health-banner-max-width, 44rem)');
    });
});

import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import {
    ChunkLoadRecoveryService,
    ConnectionQualityService,
    FULL_PAGE_NAVIGATION,
    provideChunkLoadRecovery,
    withChunkLoadRetry,
} from '@singularity/ngx-utils';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LibPageLoadErrorComponent } from './page-load-error.component';

const chromeError = () =>
    new TypeError(
        'Failed to fetch dynamically imported module: https://app.example.com/chunk-ABC.js',
    );

@Component({ template: '<p>Transactions page</p>' })
class TransactionsPage {}

class PageErrorTranslations {
    getTranslation() {
        return of({
            service_availability: {
                page_error_title: 'This page didn’t load',
                page_error_description: 'Check your connection and try again.',
                page_error_retry: 'Retry',
            },
        });
    }
}

describe('ChunkLoadRecoveryService + LibPageLoadErrorComponent', () => {
    afterEach(() => {
        vi.useRealTimers();
        TestBed.resetTestingModule();
    });

    function setup(loadComponent: () => Promise<typeof TransactionsPage>) {
        const assign = vi.fn();
        TestBed.configureTestingModule({
            imports: [
                LibPageLoadErrorComponent,
                TranslateModule.forRoot({
                    loader: { provide: TranslateLoader, useClass: PageErrorTranslations },
                }),
            ],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter(
                    withChunkLoadRetry(
                        [
                            { path: 'transactions', loadComponent },
                            { path: 'home', component: TransactionsPage },
                        ],
                        { retryDelaysMs: [] },
                    ),
                ),
                provideChunkLoadRecovery(),
                { provide: FULL_PAGE_NAVIGATION, useValue: assign },
            ],
        });
        TestBed.inject(TranslateService).use('en');
        const fixture = TestBed.createComponent(LibPageLoadErrorComponent);
        fixture.detectChanges();
        return {
            fixture,
            assign,
            router: TestBed.inject(Router),
            recovery: TestBed.inject(ChunkLoadRecoveryService),
            quality: TestBed.inject(ConnectionQualityService),
        };
    }

    it('shows a visible error with Retry instead of a blank page, and reloads the page on Retry', async () => {
        const { fixture, assign, router, recovery, quality } = setup(() =>
            Promise.reject(chromeError()),
        );
        expect(fixture.nativeElement.textContent.trim()).toBe('');

        await router.navigateByUrl('/transactions').catch(() => undefined);
        await fixture.whenStable();

        expect(recovery.failedUrl()).toBe('/transactions');
        expect(quality.slow()).toBe(true);
        const banner = fixture.nativeElement.querySelector('.lib-alert-banner') as HTMLElement;
        expect(banner.getAttribute('role')).toBe('alert');
        expect(banner.textContent).toContain('This page didn’t load');

        const retry = banner.querySelector('button') as HTMLButtonElement;
        expect(retry.textContent.trim()).toBe('Retry');
        retry.click();
        expect(assign).toHaveBeenCalledWith('/transactions');
    });

    it('renders no element while idle, so :host:empty hides it and a sizing parent gives it no room', async () => {
        const { fixture, router } = setup(() => Promise.reject(chromeError()));
        const host = fixture.nativeElement as HTMLElement;
        expect(host.childElementCount).toBe(0);
        expect(host.matches(':empty')).toBe(true);

        await router.navigateByUrl('/transactions').catch(() => undefined);
        await fixture.whenStable();
        expect(host.childElementCount).toBe(1);
        expect(host.matches(':empty')).toBe(false);

        await router.navigateByUrl('/home');
        await fixture.whenStable();
        expect(host.childElementCount).toBe(0);
        expect(host.matches(':empty')).toBe(true);
    });

    it('clears the error after the next successful navigation', async () => {
        const { fixture, router, recovery } = setup(() => Promise.reject(chromeError()));
        await router.navigateByUrl('/transactions').catch(() => undefined);
        expect(recovery.failedUrl()).toBe('/transactions');

        await router.navigateByUrl('/home');
        await fixture.whenStable();
        expect(recovery.failedUrl()).toBeNull();
        expect(fixture.nativeElement.querySelector('.lib-alert-banner')).toBeNull();
    });

    it('does not treat a page that threw as a connection problem', async () => {
        const { router, recovery } = setup(() => Promise.reject(new Error('bug in page')));
        await router.navigateByUrl('/transactions').catch(() => undefined);
        expect(recovery.failedUrl()).toBeNull();
    });

    it('reports a chunk that failed outside the router as a slow connection', () => {
        const { quality } = setup(() => Promise.resolve(TransactionsPage));
        const event = new Event('unhandledrejection') as PromiseRejectionEvent;
        Object.defineProperty(event, 'reason', { value: chromeError() });

        window.dispatchEvent(event);
        expect(quality.slow()).toBe(true);
    });
});

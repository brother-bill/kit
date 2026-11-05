import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { Routes } from '@angular/router';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    CONNECTION_QUALITY_CONFIG,
    ConnectionQualityService,
} from '../connection-quality/connection-quality.service';
import { isChunkLoadError, loadChunkWithRetry, withChunkLoadRetry } from './chunk-load';
import {
    ChunkLoadRecoveryService,
    FULL_PAGE_NAVIGATION,
    provideChunkLoadRecovery,
} from './chunk-load-recovery.service';
import { LibPageLoadErrorComponent } from './page-load-error.component';

const chromeError = () =>
    new TypeError(
        'Failed to fetch dynamically imported module: https://app.example.com/chunk-ABC.js',
    );

@Component({ template: '<p>Transactions page</p>' })
class TransactionsPage {}

describe('isChunkLoadError', () => {
    it('recognizes every browser’s failed-import message and webpack’s named error', () => {
        expect(isChunkLoadError(chromeError())).toBe(true);
        expect(
            isChunkLoadError(new TypeError('error loading dynamically imported module: x.js')),
        ).toBe(true);
        expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
        expect(isChunkLoadError(Object.assign(new Error('x'), { name: 'ChunkLoadError' }))).toBe(
            true,
        );
    });

    it('leaves real bugs and non-errors alone', () => {
        expect(isChunkLoadError(new TypeError('x is not a function'))).toBe(false);
        expect(isChunkLoadError('Failed to fetch dynamically imported module')).toBe(false);
        expect(isChunkLoadError(null)).toBe(false);
    });
});

describe('loadChunkWithRetry', () => {
    afterEach(() => vi.useRealTimers());

    it('retries a failed chunk with backoff and resolves when it arrives', async () => {
        vi.useFakeTimers();
        const load = vi
            .fn<() => Promise<string>>()
            .mockRejectedValueOnce(chromeError())
            .mockRejectedValueOnce(chromeError())
            .mockResolvedValueOnce('module');

        const result = loadChunkWithRetry(load, { retryDelaysMs: [100, 400] });
        await vi.advanceTimersByTimeAsync(99);
        expect(load).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(load).toHaveBeenCalledTimes(2);
        await vi.advanceTimersByTimeAsync(400);

        await expect(result).resolves.toBe('module');
        expect(load).toHaveBeenCalledTimes(3);
    });

    it('gives up after the last delay with the chunk error', async () => {
        vi.useFakeTimers();
        const load = vi.fn<() => Promise<string>>().mockRejectedValue(chromeError());

        const result = loadChunkWithRetry(load, { retryDelaysMs: [10] });
        const settled = expect(result).rejects.toThrow('dynamically imported module');
        await vi.advanceTimersByTimeAsync(10);
        await settled;
        expect(load).toHaveBeenCalledTimes(2);
    });

    it('does not retry a chunk that loaded and threw', async () => {
        const load = vi.fn<() => Promise<string>>().mockRejectedValue(new Error('bug'));
        await expect(loadChunkWithRetry(load)).rejects.toThrow('bug');
        expect(load).toHaveBeenCalledTimes(1);
    });
});

describe('withChunkLoadRetry', () => {
    afterEach(() => {
        vi.useRealTimers();
        TestBed.resetTestingModule();
    });

    it('wraps nested loadComponent and loadChildren and keeps everything else', () => {
        const loadComponent = () => Promise.resolve(TransactionsPage);
        const loadChildren = () => Promise.resolve([]);
        const routes: Routes = [
            { path: 'a', loadComponent, title: 'A' },
            { path: 'b', children: [{ path: 'c', loadChildren }] },
            { path: 'old', redirectTo: 'a' },
        ];

        const wrapped = withChunkLoadRetry(routes);

        expect(wrapped[0].loadComponent).not.toBe(loadComponent);
        expect(wrapped[0].title).toBe('A');
        expect(wrapped[1].children?.[0].loadChildren).not.toBe(loadChildren);
        expect(wrapped[2]).toEqual(routes[2]);
        expect(routes[0].loadComponent).toBe(loadComponent);
    });

    it('lets the router recover a route whose chunk failed once', async () => {
        vi.useFakeTimers();
        const loadComponent = vi
            .fn()
            .mockRejectedValueOnce(chromeError())
            .mockResolvedValue(TransactionsPage);
        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                provideRouter(
                    withChunkLoadRetry(
                        [{ path: 'transactions', loadComponent }],
                        { retryDelaysMs: [50] },
                    ),
                ),
            ],
        });

        const navigation = TestBed.inject(Router).navigateByUrl('/transactions');
        await vi.advanceTimersByTimeAsync(50);

        await expect(navigation).resolves.toBe(true);
        expect(loadComponent).toHaveBeenCalledTimes(2);
    });

    it('reports a slow chunk to ConnectionQualityService while it loads', async () => {
        vi.useFakeTimers();
        let arrive!: (page: typeof TransactionsPage) => void;
        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                { provide: CONNECTION_QUALITY_CONFIG, useValue: { slowAfterMs: 1_000 } },
                provideRouter(
                    withChunkLoadRetry([
                        {
                            path: 'transactions',
                            loadComponent: () =>
                                new Promise<typeof TransactionsPage>(r => (arrive = r)),
                        },
                    ]),
                ),
            ],
        });
        const quality = TestBed.inject(ConnectionQualityService);

        const navigation = TestBed.inject(Router).navigateByUrl('/transactions');
        await vi.advanceTimersByTimeAsync(1_000);
        expect(quality.slow()).toBe(true);

        arrive(TransactionsPage);
        await navigation;
        expect(quality.slow()).toBe(false);
    });
});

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

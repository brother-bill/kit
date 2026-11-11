import { ApplicationInitStatus, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TranslateService } from '@ngx-translate/core';
import { TranslateHttpLoader } from '@ngx-translate/http-loader';
import { config, firstValueFrom } from 'rxjs';
import { describe, it, expect, afterEach } from 'vitest';
import {
    createServerAwareTranslateLoader,
    provideTranslation,
    ServerTranslateLoader,
} from './translation.provider';

// PLATFORM_ID is typed `object` but Angular's values are the strings
// 'browser' and 'server', which is what isPlatformBrowser compares against.
const BROWSER = 'browser' as unknown as object;
const SERVER = 'server' as unknown as object;

function setup(platform: 'browser' | 'server', defaultLang?: string) {
    TestBed.configureTestingModule({
        providers: [
            provideHttpClient(),
            provideHttpClientTesting(),
            { provide: PLATFORM_ID, useValue: platform },
            provideTranslation(defaultLang),
        ],
    });
    // The first inject compiles the test module and starts the app initializers.
    const status = TestBed.inject(ApplicationInitStatus);
    return { status, http: TestBed.inject(HttpTestingController) };
}

describe('createServerAwareTranslateLoader', () => {
    afterEach(() => {
        TestBed.inject(HttpTestingController).verify();
        TestBed.resetTestingModule();
    });

    function inject() {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        return { http: TestBed.inject(HttpClient), mock: TestBed.inject(HttpTestingController) };
    }

    it('fetches the language file over HTTP in the browser, from i18n/ by default', async () => {
        const { http, mock } = inject();
        const loader = createServerAwareTranslateLoader(http, BROWSER);
        expect(loader).toBeInstanceOf(TranslateHttpLoader);

        const translation = firstValueFrom(loader.getTranslation('fr'));
        mock.expectOne('i18n/fr.json').flush({ hello: 'bonjour' });
        expect(await translation).toEqual({ hello: 'bonjour' });
    });

    it('honours a custom path in the browser', async () => {
        const { http, mock } = inject();
        const loader = createServerAwareTranslateLoader(http, BROWSER, 'assets/lang/');
        const translation = firstValueFrom(loader.getTranslation('en'));
        mock.expectOne('assets/lang/en.json').flush({});
        await translation;
    });

    it('returns empty translations on the server without any request', async () => {
        const { http } = inject();
        const loader = createServerAwareTranslateLoader(http, SERVER);
        expect(loader).toBeInstanceOf(ServerTranslateLoader);
        expect(await firstValueFrom(loader.getTranslation('en'))).toEqual({});
        // afterEach's verify() fails on any request the server loader made.
    });
});

describe('provideTranslation', () => {
    afterEach(() => {
        TestBed.inject(HttpTestingController).verify();
        TestBed.resetTestingModule();
    });

    it('holds bootstrap in the browser until the default language file lands', async () => {
        const { status, http } = setup('browser');
        expect(status.done).toBe(false);

        http.expectOne('i18n/en.json').flush({ greeting: 'Hello' });
        await status.donePromise;

        expect(status.done).toBe(true);
        const translate = TestBed.inject(TranslateService);
        expect(translate.currentLang).toBe('en');
        expect(translate.instant('greeting')).toBe('Hello');
    });

    it('loads the requested default language', async () => {
        const { status, http } = setup('browser', 'de');
        http.expectOne('i18n/de.json').flush({ greeting: 'Hallo' });
        await status.donePromise;
        expect(TestBed.inject(TranslateService).instant('greeting')).toBe('Hallo');
    });

    it('lets bootstrap finish with raw keys when the language file is missing', async () => {
        // ngx-translate's own setDefaultLang()/use() subscriptions have no
        // error handler, so the failed load still surfaces as unhandled errors
        // (reported, not swallowed); only the bootstrap wait is shielded.
        const unhandled: unknown[] = [];
        const previous = config.onUnhandledError;
        config.onUnhandledError = err => unhandled.push(err);
        try {
            const { status, http } = setup('browser');
            http.expectOne('i18n/en.json').flush('Not Found', {
                status: 404,
                statusText: 'Not Found',
            });
            await status.donePromise;

            expect(status.done).toBe(true);
            expect(TestBed.inject(TranslateService).instant('greeting')).toBe('greeting');

            // rxjs reports unhandled errors on a later macrotask.
            await new Promise(resolve => setTimeout(resolve));
            expect(unhandled.length).toBeGreaterThan(0);
            for (const err of unhandled) {
                expect(err).toMatchObject({ status: 404, url: 'i18n/en.json' });
            }
        } finally {
            config.onUnhandledError = previous;
        }
    });

    it('does not fetch on the server and bootstraps straight away', async () => {
        const { status } = setup('server');
        await status.donePromise;

        expect(status.done).toBe(true);
        expect(TestBed.inject(TranslateService).instant('greeting')).toBe('greeting');
        // afterEach's verify() fails on any request made on the server.
    });
});

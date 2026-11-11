import { DOCUMENT } from '@angular/common';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, TitleStrategy, provideRouter } from '@angular/router';
import type { Routes } from '@angular/router';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { Subject, type Observable } from 'rxjs';
import { describe, expect, it } from 'vitest';
import type { LibRouteTitleOptions } from './lib-title-strategy';
import { LibTitleStrategy, defaultRouteTitleFormat, provideLibRouteTitles } from './lib-title-strategy';

const routes: Routes = [
    { path: '', children: [] },
    { path: 'transactions', title: 'page_titles.transactions', children: [] },
    {
        path: 'household',
        title: 'page_titles.household',
        children: [
            { path: '', children: [] },
            { path: 'join', title: 'household_join.title', children: [] },
        ],
    },
    { path: 'literal', title: 'Plain words', children: [] },
];

const EN = {
    app: { name: 'TT Budget' },
    page_titles: { transactions: 'Transactions', household: 'Household' },
    household_join: { title: 'Join household' },
};
const ES = {
    app: { name: 'TT Budget' },
    page_titles: { transactions: 'Transacciones', household: 'Hogar' },
    household_join: { title: 'Unirse al hogar' },
};

function setup(options: LibRouteTitleOptions, translate: 'none' | 'ready' | Subject<object>) {
    const imports = [];
    if (translate === 'ready') {
        imports.push(TranslateModule.forRoot());
    } else if (translate !== 'none') {
        // A loader whose file arrives when the test says so.
        const file = translate;
        imports.push(
            TranslateModule.forRoot({
                loader: {
                    provide: TranslateLoader,
                    useValue: { getTranslation: (): Observable<object> => file },
                },
            }),
        );
    }
    TestBed.configureTestingModule({
        imports,
        providers: [
            provideZonelessChangeDetection(),
            provideRouter(routes),
            provideLibRouteTitles(options),
        ],
    });
    if (translate === 'ready') {
        const service = TestBed.inject(TranslateService);
        service.setTranslation('en', EN);
        service.setTranslation('es', ES);
        service.use('en');
    }
    return {
        router: TestBed.inject(Router),
        document: TestBed.inject(DOCUMENT),
        strategy: TestBed.inject(LibTitleStrategy),
    };
}

describe('LibTitleStrategy', () => {
    it('is the router’s TitleStrategy once provided', () => {
        setup({ appName: 'app.name' }, 'none');
        expect(TestBed.inject(TitleStrategy)).toBe(TestBed.inject(LibTitleStrategy));
    });

    it('translates the deepest route’s title and appends the app name', async () => {
        const { router, document, strategy } = setup({ appName: 'app.name' }, 'ready');

        await router.navigateByUrl('/transactions');
        expect(document.title).toBe('Transactions — TT Budget');
        expect(strategy.pageTitleKey()).toBe('page_titles.transactions');

        await router.navigateByUrl('/household/join');
        expect(document.title).toBe('Join household — TT Budget');
        expect(strategy.pageTitleKey()).toBe('household_join.title');
    });

    it('names a route without a title after the app alone, and clears the key', async () => {
        const { router, document, strategy } = setup({ appName: 'app.name' }, 'ready');
        await router.navigateByUrl('/transactions');

        await router.navigateByUrl('/');
        expect(document.title).toBe('TT Budget');
        expect(strategy.pageTitleKey()).toBeNull();
    });

    it('passes a literal title through when it is not a key', async () => {
        const { router, document } = setup({ appName: 'app.name' }, 'ready');
        await router.navigateByUrl('/literal');
        expect(document.title).toBe('Plain words — TT Budget');
    });

    it('re-titles the current page when the language changes', async () => {
        const { router, document } = setup({ appName: 'app.name' }, 'ready');
        await router.navigateByUrl('/transactions');

        TestBed.inject(TranslateService).use('es');
        expect(document.title).toBe('Transacciones — TT Budget');
    });

    it('stops following the previous page’s keys after navigating away', async () => {
        const { router, document } = setup({ appName: 'app.name' }, 'ready');
        await router.navigateByUrl('/transactions');
        await router.navigateByUrl('/household');

        TestBed.inject(TranslateService).use('es');
        expect(document.title).toBe('Hogar — TT Budget');
    });

    it('waits for a translation file still loading instead of showing the key', async () => {
        const file = new Subject<object>();
        const { router, document } = setup({ appName: 'app.name' }, file);
        TestBed.inject(TranslateService).use('en');
        document.title = 'TT Budget';

        await router.navigateByUrl('/transactions');
        expect(document.title).toBe('TT Budget');

        file.next(EN);
        file.complete();
        expect(document.title).toBe('Transactions — TT Budget');
    });

    it('uses titles as written in an app without ngx-translate', async () => {
        const { router, document } = setup({ appName: 'Example' }, 'none');
        await router.navigateByUrl('/literal');
        expect(document.title).toBe('Plain words — Example');
    });

    it('takes the app’s own format', async () => {
        const { router, document } = setup(
            { appName: 'app.name', format: (page, app) => `${app} | ${page}` },
            'ready',
        );
        await router.navigateByUrl('/transactions');
        expect(document.title).toBe('TT Budget | Transactions');
    });
});

describe('defaultRouteTitleFormat', () => {
    it('puts the page first and drops the separator when either half is missing', () => {
        expect(defaultRouteTitleFormat('Billing', 'TT Budget')).toBe('Billing — TT Budget');
        expect(defaultRouteTitleFormat('', 'TT Budget')).toBe('TT Budget');
        expect(defaultRouteTitleFormat('Billing', '')).toBe('Billing');
    });
});

import { Component, type ElementRef, afterNextRender, provideZonelessChangeDetection, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, RouterOutlet, provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { provideFocusOnNavigate } from './lib-focus-on-navigate';

@Component({ template: '<h1>Overview</h1><p>Story cards</p>' })
class OverviewPage {}

@Component({
    template: `
        <h1 aria-hidden="true">Transactions (shell copy)</h1>
        <h1 hidden>Not shown</h1>
        <h1 id="transactions-heading">Transactions</h1>
    `,
})
class TransactionsPage {}

@Component({ template: '<p>No heading here</p>' })
class BarePage {}

@Component({ template: '<label>Search <input #search /></label>' })
class SearchPage {
    private readonly search = viewChild.required<ElementRef<HTMLInputElement>>('search');
    constructor() {
        afterNextRender(() => this.search().nativeElement.focus());
    }
}

@Component({
    imports: [RouterOutlet],
    template: `
        <nav><button id="nav-link" type="button">Transactions</button></nav>
        <main id="main-content"><router-outlet /></main>
    `,
})
class Shell {}

async function setup(options?: Parameters<typeof provideFocusOnNavigate>[0]) {
    TestBed.configureTestingModule({
        providers: [
            provideZonelessChangeDetection(),
            provideRouter([
                { path: 'overview', component: OverviewPage },
                { path: 'transactions', component: TransactionsPage },
                { path: 'bare', component: BarePage },
                { path: 'search', component: SearchPage },
                { path: 'old-overview', redirectTo: 'overview' },
            ]),
            provideFocusOnNavigate(options),
        ],
    });
    const fixture = TestBed.createComponent(Shell);
    const router = TestBed.inject(Router);
    const host = fixture.nativeElement as HTMLElement;
    const navigate = async (url: string) => {
        await router.navigateByUrl(url);
        await fixture.whenStable();
    };
    const navLink = host.querySelector<HTMLElement>('#nav-link')!;
    const main = host.querySelector<HTMLElement>('#main-content')!;
    return { fixture, host, navigate, navLink, main };
}

describe('provideFocusOnNavigate', () => {
    afterEach(() => (document.activeElement as HTMLElement | null)?.blur());

    it('leaves focus alone on the first navigation (the document just loaded)', async () => {
        const { navigate, navLink } = await setup();
        navLink.focus();
        await navigate('/overview');
        expect(document.activeElement).toBe(navLink);
    });

    it('moves focus from the nav link to the new page’s heading', async () => {
        const { navigate, navLink, host } = await setup();
        await navigate('/overview');
        navLink.focus();

        await navigate('/transactions');
        expect(document.activeElement).toBe(host.querySelector('#transactions-heading'));
    });

    it('skips a heading the shell hides from assistive tech, or with [hidden]', async () => {
        const { navigate, host } = await setup();
        await navigate('/overview');
        await navigate('/transactions');
        const active = document.activeElement as HTMLElement;
        expect(active.id).toBe('transactions-heading');
        expect(host.querySelector('h1[aria-hidden="true"]')).not.toBe(active);
    });

    it('focuses the main region when the page has no heading', async () => {
        const { navigate, navLink, main } = await setup();
        await navigate('/overview');
        navLink.focus();

        await navigate('/bare');
        expect(document.activeElement).toBe(main);
    });

    it('makes the target focusable only while it holds focus', async () => {
        const { navigate, navLink, host } = await setup();
        await navigate('/bare');
        await navigate('/overview');
        const heading = host.querySelector('h1')!;
        expect(document.activeElement).toBe(heading);
        expect(heading.getAttribute('tabindex')).toBe('-1');

        navLink.focus();
        expect(heading.hasAttribute('tabindex')).toBe(false);
    });

    it('moves focus that fell to <body> when the old page was destroyed', async () => {
        const { navigate, host } = await setup();
        await navigate('/overview');
        (document.activeElement as HTMLElement | null)?.blur();
        expect(document.activeElement).toBe(document.body);

        await navigate('/transactions');
        expect(document.activeElement).toBe(host.querySelector('#transactions-heading'));
    });

    it('does not move focus on a query- or fragment-only change', async () => {
        const { navigate, navLink } = await setup();
        await navigate('/transactions');
        navLink.focus();

        await navigate('/transactions?category=dining');
        expect(document.activeElement).toBe(navLink);
        await navigate('/transactions?category=dining#results');
        expect(document.activeElement).toBe(navLink);
    });

    it('compares the path after redirects', async () => {
        const { navigate, navLink } = await setup();
        await navigate('/overview');
        navLink.focus();

        await navigate('/old-overview');
        expect(document.activeElement).toBe(navLink);
    });

    it('keeps focus a page put inside the content region on purpose', async () => {
        const { navigate, host } = await setup();
        await navigate('/overview');

        await navigate('/search');
        expect(document.activeElement).toBe(host.querySelector('input'));
    });

    it('keeps focus inside an open modal', async () => {
        const { navigate, host } = await setup();
        await navigate('/overview');
        const dialog = document.createElement('div');
        dialog.setAttribute('role', 'dialog');
        dialog.setAttribute('aria-modal', 'true');
        const button = document.createElement('button');
        dialog.appendChild(button);
        document.body.appendChild(dialog);
        button.focus();

        try {
            await navigate('/transactions');
            expect(document.activeElement).toBe(button);
            expect(host.querySelector('#transactions-heading')).not.toBe(document.activeElement);
        } finally {
            dialog.remove();
        }
    });

    it('honours a custom target region', async () => {
        const { navigate, navLink, host } = await setup({ target: 'nav' });
        await navigate('/overview');
        host.querySelector<HTMLElement>('main h1')!.focus();

        await navigate('/bare');
        expect(document.activeElement).toBe(host.querySelector('nav'));
        expect(navLink).not.toBe(document.activeElement);
    });
});

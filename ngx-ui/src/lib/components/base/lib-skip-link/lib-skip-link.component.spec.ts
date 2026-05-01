import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibSkipLinkComponent } from './lib-skip-link.component';

class FakeLoader {
    getTranslation() {
        return of({});
    }
}

const setup = () =>
    TestBed.configureTestingModule({
        imports: [
            LibSkipLinkComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
    });

describe('LibSkipLinkComponent', () => {
    beforeEach(() => (document.body.innerHTML = ''));

    it('renders one anchor per link', () => {
        setup();
        const fixture = TestBed.createComponent(LibSkipLinkComponent);
        fixture.componentRef.setInput('links', [
            { targetId: 'main', label: 'Skip to main' },
            { targetId: 'nav', label: 'Skip to nav' },
        ]);
        fixture.detectChanges();
        const links = fixture.nativeElement.querySelectorAll('.lib-skip-link__link');
        expect(links.length).toBe(2);
        expect(links[0].getAttribute('href')).toBe('#main');
        expect(links[1].getAttribute('href')).toBe('#nav');
    });

    it('moves focus to the target element on click', () => {
        const main = document.createElement('main');
        main.id = 'main';
        const heading = document.createElement('h1');
        heading.textContent = 'Page title';
        main.appendChild(heading);
        document.body.appendChild(main);

        setup();
        const fixture = TestBed.createComponent(LibSkipLinkComponent);
        fixture.componentRef.setInput('links', [{ targetId: 'main', label: 'Skip' }]);
        fixture.detectChanges();

        const link = fixture.nativeElement.querySelector(
            '.lib-skip-link__link',
        ) as HTMLAnchorElement;
        link.click();

        // Focus should land on the inner <h1> when the target is <main>.
        expect(document.activeElement).toBe(heading);
    });

    it('focuses the target itself when no <h1> is present', () => {
        const main = document.createElement('main');
        main.id = 'main';
        document.body.appendChild(main);

        setup();
        const fixture = TestBed.createComponent(LibSkipLinkComponent);
        fixture.componentRef.setInput('links', [{ targetId: 'main', label: 'Skip' }]);
        fixture.detectChanges();

        const link = fixture.nativeElement.querySelector(
            '.lib-skip-link__link',
        ) as HTMLAnchorElement;
        link.click();

        // <main> isn't natively focusable; the component must add tabindex=-1.
        expect(main.getAttribute('tabindex')).toBe('-1');
        expect(document.activeElement).toBe(main);
    });

    it('does not throw when target id is missing (logs in dev mode only)', () => {
        setup();
        const fixture = TestBed.createComponent(LibSkipLinkComponent);
        fixture.componentRef.setInput('links', [{ targetId: 'missing', label: 'Skip' }]);
        fixture.detectChanges();

        const link = fixture.nativeElement.querySelector(
            '.lib-skip-link__link',
        ) as HTMLAnchorElement;
        expect(() => link.click()).not.toThrow();
    });
});

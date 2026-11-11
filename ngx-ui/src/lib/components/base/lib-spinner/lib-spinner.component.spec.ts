import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { TranslateLoader, TranslateModule, TranslateService } from '@ngx-translate/core';
import { of, type Observable } from 'rxjs';
import { describe, it, expect } from 'vitest';
import { LibSpinnerComponent } from './lib-spinner.component';

class FakeLoader implements TranslateLoader {
    getTranslation(lang: string): Observable<Record<string, unknown>> {
        if (lang === 'es') return of({ common: { loading: 'Cargando…' } });
        if (lang === 'ja') return of({ common: { loading: '読み込み中…' } });
        return of({});
    }
}

@Component({
    standalone: true,
    imports: [LibSpinnerComponent],
    template: `<lib-spinner />`,
})
class BareHostComponent {}

@Component({
    standalone: true,
    imports: [LibSpinnerComponent],
    template: `<lib-spinner [diameter]="diameter()" [label]="label()" />`,
})
class HostComponent {
    diameter = signal(24);
    label = signal('');
}

describe('LibSpinnerComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        return {
            fixture,
            host: () => fixture.nativeElement.querySelector('lib-spinner') as HTMLElement,
            circle: () =>
                fixture.nativeElement.querySelector('.lib-spinner__circle') as HTMLElement,
        };
    };

    it('exposes a busy progressbar role', () => {
        const { fixture, host } = setup();
        fixture.detectChanges();
        expect(host().getAttribute('role')).toBe('progressbar');
        expect(host().getAttribute('aria-busy')).toBe('true');
    });

    it('is named "Loading" when no label is given, and by the label otherwise', () => {
        const { fixture, host } = setup();
        fixture.detectChanges();
        expect(host().getAttribute('aria-label')).toBe('Loading');

        fixture.componentInstance.label.set('Saving payee');
        fixture.detectChanges();
        expect(host().getAttribute('aria-label')).toBe('Saving payee');

        fixture.componentInstance.label.set('');
        fixture.detectChanges();
        expect(host().getAttribute('aria-label')).toBe('Loading');
    });

    it('is named when used with no inputs at all (axe aria-progressbar-name)', () => {
        TestBed.configureTestingModule({ imports: [BareHostComponent] });
        const fixture = TestBed.createComponent(BareHostComponent);
        fixture.detectChanges();
        const host = fixture.nativeElement.querySelector('lib-spinner') as HTMLElement;
        expect(host.getAttribute('role')).toBe('progressbar');
        expect(host.getAttribute('aria-label')).toBe('Loading');
    });

    it('sizes the ring from the diameter input, px floor and px/16 rem', () => {
        const { fixture, circle } = setup();
        fixture.componentInstance.diameter.set(40);
        fixture.detectChanges();
        // The stylesheet reads the custom property for width and height; the
        // rem term grows the ring with --lib-ui-scale, the px floor keeps 40px
        // where a look's root is a fraction of the default (styles/_tokens.scss).
        expect(circle().style.getPropertyValue('--lib-spinner-diameter')).toBe('max(40px, 2.5rem)');
    });
});

describe('LibSpinnerComponent — translated default name', () => {
    const setup = () => {
        TestBed.configureTestingModule({
            imports: [
                BareHostComponent,
                TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
            ],
        });
        const translate = TestBed.inject(TranslateService);
        const fixture = TestBed.createComponent(BareHostComponent);
        const host = () => fixture.nativeElement.querySelector('lib-spinner') as HTMLElement;
        return { fixture, translate, host };
    };

    it("uses the app's common.loading and follows a language change", () => {
        const { fixture, translate, host } = setup();
        translate.use('es');
        fixture.detectChanges();
        expect(host().getAttribute('aria-label')).toBe('Cargando…');

        translate.use('ja');
        fixture.detectChanges();
        expect(host().getAttribute('aria-label')).toBe('読み込み中…');
    });

    it('falls back to English when the app lacks the key', () => {
        const { fixture, translate, host } = setup();
        translate.use('en');
        fixture.detectChanges();
        expect(host().getAttribute('aria-label')).toBe('Loading');
    });

    it('falls back to English over a TranslateService stand-in with `instant` alone', () => {
        TestBed.configureTestingModule({
            imports: [BareHostComponent],
            providers: [{ provide: TranslateService, useValue: { instant: (key: string) => key } }],
        });
        const fixture = TestBed.createComponent(BareHostComponent);
        fixture.detectChanges();
        const host = fixture.nativeElement.querySelector('lib-spinner') as HTMLElement;
        expect(host.getAttribute('aria-label')).toBe('Loading');
    });
});

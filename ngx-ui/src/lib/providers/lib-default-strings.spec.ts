import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { describe, expect, it } from 'vitest';
import { LIB_DEFAULT_STRINGS, resolveLibText } from './lib-default-strings';
import { LibTranslatePipe } from './lib-translate.pipe';

/**
 * Audit LIB-29: the lib's own accessible names go through the app's
 * translations, and an app without the key (or without ngx-translate) gets
 * English, never the raw `a11y.*` key read aloud.
 */
describe('resolveLibText', () => {
    const catalogue = (entries: Record<string, string>) => ({
        instant: (key: string, params?: Record<string, unknown>) =>
            key in entries
                ? entries[key].replace(/{{\s*(\w+)\s*}}/g, (_m, n: string) => String(params?.[n]))
                : key,
    });

    it('prefers the app translation', () => {
        expect(resolveLibText(catalogue({ 'a11y.go_to_today': 'Ir a hoy' }), 'a11y.go_to_today')).toBe(
            'Ir a hoy',
        );
    });

    it('falls back to the English default when the app lacks the key', () => {
        expect(resolveLibText(catalogue({}), 'a11y.go_to_today')).toBe('Go to today');
    });

    it('falls back to the English default without ngx-translate, interpolating params', () => {
        expect(resolveLibText(null, 'a11y.cancel')).toBe('Cancel');
        expect(resolveLibText(null, 'a11y.previous_years', { count: 24 })).toBe('Previous 24 years');
        // libGameDragHandle's default names, by mode.
        expect(resolveLibText(null, 'a11y.move_panel')).toBe('Move panel');
        expect(resolveLibText(null, 'a11y.resize_panel')).toBe('Resize panel');
    });

    it('passes an unknown key (a consumer plain label) through unchanged', () => {
        expect(resolveLibText(null, 'Delete payee')).toBe('Delete payee');
        expect(resolveLibText(catalogue({}), 'Delete payee')).toBe('Delete payee');
    });

    it('has an English default for every lib-owned a11y key', () => {
        for (const [key, text] of Object.entries(LIB_DEFAULT_STRINGS)) {
            expect(key).toMatch(/^a11y\./);
            expect(text?.trim()).toBeTruthy();
        }
    });
});

@Component({
    standalone: true,
    imports: [LibTranslatePipe],
    template: `<span>{{ 'a11y.go_to_today' | translate }}</span>`,
})
class PipeHostComponent {}

describe('LibTranslatePipe with lib defaults', () => {
    it('renders the English default without ngx-translate', () => {
        TestBed.configureTestingModule({
            imports: [PipeHostComponent],
            providers: [provideZonelessChangeDetection()],
        });
        const fixture = TestBed.createComponent(PipeHostComponent);
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).textContent).toBe('Go to today');
    });

    it('renders the app translation, and follows a language change', async () => {
        TestBed.configureTestingModule({
            imports: [PipeHostComponent, TranslateModule.forRoot()],
            providers: [provideZonelessChangeDetection()],
        });
        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('en', {});
        translate.setTranslation('es', { a11y: { go_to_today: 'Ir a hoy' } });
        translate.use('en');
        const fixture = TestBed.createComponent(PipeHostComponent);
        fixture.detectChanges();
        // English catalogue lacks the key: the lib default, not "a11y.go_to_today".
        expect((fixture.nativeElement as HTMLElement).textContent).toBe('Go to today');

        translate.use('es');
        await fixture.whenStable();
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).textContent).toBe('Ir a hoy');
    });
});

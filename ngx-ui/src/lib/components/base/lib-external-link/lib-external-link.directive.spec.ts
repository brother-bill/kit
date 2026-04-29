import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibExternalLinkDirective } from './lib-external-link.directive';

class FakeLoader {
    getTranslation() {
        return of({ a11y: { opens_in_new_tab: 'opens in new tab' } });
    }
}

@Component({
    standalone: true,
    imports: [LibExternalLinkDirective],
    template: `<a [href]="href()" [libExternalLink]="override()">link</a>`,
})
class HostComponent {
    href = signal('https://example.com/');
    override = signal<boolean | 'auto' | ''>('auto');
}

const setup = () =>
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
    });

describe('LibExternalLinkDirective', () => {
    it('marks an external link with target="_blank" and rel="noopener noreferrer"', async () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        await fixture.whenStable();

        const a = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
        expect(a.target).toBe('_blank');
        expect(a.rel).toContain('noopener');
        expect(a.rel).toContain('noreferrer');
    });

    it('appends a screen-reader-only "opens in new tab" affordance', async () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        await fixture.whenStable();

        const a = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
        // The directive injects a visually-hidden span describing the new-tab behavior.
        const sr = a.querySelector('span');
        expect(sr).not.toBeNull();
        expect(sr?.textContent).toContain('opens in new tab');
    });

    it('leaves same-origin links alone (no target/rel/sr-text)', async () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.href.set('/internal-route');
        fixture.detectChanges();
        await fixture.whenStable();

        const a = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
        expect(a.target).not.toBe('_blank');
        expect(a.querySelector('span')).toBeNull();
    });

    it('forces external behavior when [libExternalLink]="true" overrides auto-detection', async () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.href.set('/internal');
        fixture.componentInstance.override.set(true);
        fixture.detectChanges();
        await fixture.whenStable();

        const a = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
        expect(a.target).toBe('_blank');
    });

    it('opts out when [libExternalLink]="false" even on a cross-host URL', async () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.override.set(false);
        fixture.detectChanges();
        await fixture.whenStable();

        const a = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
        expect(a.target).not.toBe('_blank');
    });

    it('ignores mailto: and tel: URLs (not classified as external)', async () => {
        setup();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.href.set('mailto:test@example.com');
        fixture.detectChanges();
        await fixture.whenStable();

        const a = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
        expect(a.target).not.toBe('_blank');
    });
});

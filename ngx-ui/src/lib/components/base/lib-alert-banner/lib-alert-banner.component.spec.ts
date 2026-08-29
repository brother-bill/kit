import { TestBed } from '@angular/core/testing';
import { Component, signal, type WritableSignal } from '@angular/core';
import { describe, it, expect, vi } from 'vitest';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LibAlertBannerComponent, type AlertBannerVariant } from './lib-alert-banner.component';

class FakeLoader {
    getTranslation() {
        return of({ a11y: { dismiss_alert: 'Dismiss alert' } });
    }
}

@Component({
    standalone: true,
    imports: [LibAlertBannerComponent, TranslateModule],
    template: `
        <lib-alert-banner
            [variant]="variant()"
            [dismissible]="dismissible()"
            (dismissed)="onDismiss()">
            <span libAlertTitle>Title</span>
            <span libAlertDescription>Description</span>
        </lib-alert-banner>
    `,
})
class HostComponent {
    variant: WritableSignal<AlertBannerVariant> = signal<AlertBannerVariant>('info');
    dismissible = signal(false);
    dismissCount = 0;
    onDismiss() {
        this.dismissCount++;
    }
}

const setupHost = () =>
    TestBed.configureTestingModule({
        imports: [
            HostComponent,
            TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
        ],
    });

describe('LibAlertBannerComponent', () => {
    it('uses role="status" + aria-live="polite" for non-error variants', () => {
        setupHost();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.variant.set('info');
        fixture.detectChanges();

        const banner = fixture.nativeElement.querySelector('.lib-alert-banner') as HTMLElement;
        expect(banner.getAttribute('role')).toBe('status');
        expect(banner.getAttribute('aria-live')).toBe('polite');
    });

    it('uses role="alert" + aria-live="assertive" for error variant', () => {
        setupHost();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.variant.set('error');
        fixture.detectChanges();

        const banner = fixture.nativeElement.querySelector('.lib-alert-banner') as HTMLElement;
        expect(banner.getAttribute('role')).toBe('alert');
        expect(banner.getAttribute('aria-live')).toBe('assertive');
    });

    it('uses role="alert" + aria-live="polite" for warn variant (alert role with polite override)', () => {
        setupHost();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.variant.set('warn');
        fixture.detectChanges();

        const banner = fixture.nativeElement.querySelector('.lib-alert-banner') as HTMLElement;
        expect(banner.getAttribute('role')).toBe('alert');
        expect(banner.getAttribute('aria-live')).toBe('polite');
    });

    it('omits the dismiss button by default', () => {
        setupHost();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector('.lib-alert-banner-dismiss');
        expect(button).toBeNull();
    });

    it('emits `dismissed` when the dismiss button is clicked', () => {
        setupHost();
        const fixture = TestBed.createComponent(HostComponent);
        fixture.componentInstance.dismissible.set(true);
        fixture.detectChanges();

        const button = fixture.nativeElement.querySelector(
            '.lib-alert-banner-dismiss',
        ) as HTMLButtonElement;
        expect(button).not.toBeNull();
        button.click();
        expect(fixture.componentInstance.dismissCount).toBe(1);
    });

    it('renders bare content that matches none of the named slots', () => {
        // Regression guard. This banner used to project only its named slots,
        // so `<lib-alert-banner variant="error">{{ message }}</lib-alert-banner>`
        // — which reads as obviously correct — rendered a lone icon and threw
        // the message away. An admin console shipped that way, and a server's
        // refusal reached the operator as an error icon with no words.
        @Component({
            standalone: true,
            imports: [LibAlertBannerComponent, TranslateModule],
            template: `<lib-alert-banner variant="error">{{ message }}</lib-alert-banner>`,
        })
        class BareHost {
            message = 'Ticket #17: job #93 finished but never published.';
        }

        TestBed.configureTestingModule({
            imports: [
                BareHost,
                TranslateModule.forRoot({
                    loader: { provide: TranslateLoader, useClass: FakeLoader },
                }),
            ],
        });
        const fixture = TestBed.createComponent(BareHost);
        fixture.detectChanges();

        const content = fixture.nativeElement.querySelector(
            '.lib-alert-banner-content',
        ) as HTMLElement;
        expect(content.textContent).toContain('job #93 finished but never published');
    });

    it('renders the variant-mapped icon', () => {
        setupHost();
        const cases: Record<AlertBannerVariant, string> = {
            success: 'check_circle',
            error: 'error',
            warn: 'warning',
            info: 'info',
            neutral: 'info',
        };
        for (const [variant, expectedIcon] of Object.entries(cases) as [
            AlertBannerVariant,
            string,
        ][]) {
            const fixture = TestBed.createComponent(HostComponent);
            fixture.componentInstance.variant.set(variant);
            fixture.detectChanges();
            const icon = fixture.nativeElement.querySelector(
                '.lib-alert-banner-icon lib-icon',
            ) as HTMLElement;
            expect(icon.getAttribute('data-icon')).toBe(expectedIcon);
            fixture.destroy();
        }
    });
});

// Suppress unused import warning when running in strict mode
void vi;

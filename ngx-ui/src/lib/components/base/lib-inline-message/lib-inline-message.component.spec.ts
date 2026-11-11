import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibInlineMessageComponent, type LibInlineMessageTone } from './lib-inline-message.component';

@Component({
    standalone: true,
    imports: [LibInlineMessageComponent],
    template: `<lib-inline-message
        [tone]="tone()"
        [icon]="icon()"
        [announce]="announce()"
        [dismissible]="dismissible()"
        (dismissed)="dismissCount = dismissCount + 1">{{ text() }}</lib-inline-message>`,
})
class HostComponent {
    tone = signal<LibInlineMessageTone>('error');
    icon = signal<string | undefined>(undefined);
    announce = signal(true);
    dismissible = signal(false);
    text = signal('Could not save the account.');
    dismissCount = 0;
}

describe('LibInlineMessageComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const el = () => fixture.nativeElement.querySelector('lib-inline-message') as HTMLElement;
        const body = () => el().querySelector('.lib-inline-message__body') as HTMLElement;
        const icon = () => body().querySelector('lib-icon') as HTMLElement;
        const dismiss = () => el().querySelector('.lib-inline-message__dismiss') as HTMLButtonElement | null;
        const liveRegions = () => el().querySelectorAll('[role="alert"], [role="status"], [aria-live]');
        const set = (fn: (h: HostComponent) => void) => {
            fn(fixture.componentInstance);
            fixture.detectChanges();
        };
        return { fixture, el, body, icon, dismiss, liveRegions, set };
    };

    describe('role', () => {
        it('is an assertive alert for an error, on the body that holds the words', () => {
            const { el, body } = setup();
            expect(body().getAttribute('role')).toBe('alert');
            expect(body().textContent).toContain('Could not save the account.');
            expect(el().getAttribute('data-tone')).toBe('error');
        });

        it.each<[LibInlineMessageTone, string]>([
            ['success', 'check_circle'],
            ['info', 'info'],
        ])('is a polite status for %s, with the %s icon', (tone, iconName) => {
            const { body, icon, set } = setup();
            set((h) => h.tone.set(tone));
            expect(body().getAttribute('role')).toBe('status');
            expect(icon().querySelector('use')?.getAttribute('href')).toBe(`#mi-${iconName}`);
        });

        it('puts no role on the host: there is exactly one live region, the body', () => {
            const { el, body, liveRegions } = setup();
            expect(el().hasAttribute('role')).toBe(false);
            expect(el().hasAttribute('aria-live')).toBe(false);
            expect(liveRegions().length).toBe(1);
            expect(liveRegions()[0]).toBe(body());
        });
    });

    describe('the non-live variant, [announce]="false"', () => {
        it.each<LibInlineMessageTone>(['error', 'success', 'info'])(
            'is not a live region for %s: no role, no aria-live, anywhere inside it',
            (tone) => {
                const { el, liveRegions, set } = setup();
                set((h) => {
                    h.tone.set(tone);
                    h.announce.set(false);
                });
                expect(el().hasAttribute('role')).toBe(false);
                expect(liveRegions().length).toBe(0);
            },
        );

        it('keeps the tone, the icon and the words: only the announcement goes', () => {
            const { el, icon, set } = setup();
            set((h) => h.announce.set(false));
            expect(el().getAttribute('data-tone')).toBe('error');
            expect(icon().querySelector('use')?.getAttribute('href')).toBe('#mi-error');
            expect(el().textContent).toContain('Could not save the account.');
        });
    });

    describe('icon', () => {
        it('shows the error icon for an error', () => {
            const { icon } = setup();
            expect(icon().querySelector('use')?.getAttribute('href')).toBe('#mi-error');
        });

        it('marks the tone icon decorative: the words carry the meaning', () => {
            const { icon } = setup();
            expect(icon().getAttribute('aria-hidden')).toBe('true');
            expect(icon().getAttribute('role')).toBeNull();
        });

        it('uses a custom icon when given one', () => {
            const { icon, set } = setup();
            set((h) => h.icon.set('category'));
            expect(icon().querySelector('use')?.getAttribute('href')).toBe('#mi-category');
        });
    });

    describe('dismiss', () => {
        it('renders no button unless dismissible', () => {
            const { dismiss } = setup();
            expect(dismiss()).toBeNull();
        });

        it('renders the button outside the live region, as a sibling of the body', () => {
            const { el, body, dismiss, liveRegions, set } = setup();
            set((h) => h.dismissible.set(true));
            const button = dismiss();
            expect(button).not.toBeNull();
            expect(button!.parentElement).toBe(el());
            expect(body().contains(button)).toBe(false);
            expect(button!.closest('[role="alert"], [role="status"], [aria-live]')).toBeNull();
            // The region's text is the message and nothing else.
            expect(liveRegions().length).toBe(1);
            expect(body().textContent.trim()).toBe('Could not save the account.');
            expect(body().querySelector('button, a, input, [tabindex]')).toBeNull();
        });

        it('is a named, keyboard-reachable button', () => {
            const { dismiss, set } = setup();
            set((h) => h.dismissible.set(true));
            const button = dismiss()!;
            expect(button.tagName).toBe('BUTTON');
            expect(button.getAttribute('type')).toBe('button');
            // No ngx-translate in this test bed: the key passes through as the name.
            expect(button.getAttribute('aria-label')).toBe('a11y.dismiss_alert');
            expect(button.querySelector('lib-icon')?.getAttribute('aria-hidden')).toBe('true');
        });

        it('emits dismissed on click and leaves hiding to the call site', () => {
            const { fixture, el, dismiss, set } = setup();
            set((h) => h.dismissible.set(true));
            dismiss()!.click();
            fixture.detectChanges();
            expect(fixture.componentInstance.dismissCount).toBe(1);
            expect(el()).not.toBeNull();
        });
    });
});

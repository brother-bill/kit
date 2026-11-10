import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { describe, it, expect } from 'vitest';
import { LibInlineMessageComponent, type LibInlineMessageTone } from './lib-inline-message.component';

@Component({
    standalone: true,
    imports: [LibInlineMessageComponent],
    template: `<lib-inline-message [tone]="tone()" [icon]="icon()" [announce]="announce()">{{ text() }}</lib-inline-message>`,
})
class HostComponent {
    tone = signal<LibInlineMessageTone>('error');
    icon = signal<string | undefined>(undefined);
    announce = signal(true);
    text = signal('Could not save the account.');
}

describe('LibInlineMessageComponent', () => {
    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const el = () => fixture.nativeElement.querySelector('lib-inline-message') as HTMLElement;
        const icon = () => el().querySelector('lib-icon') as HTMLElement;
        const set = (fn: (h: HostComponent) => void) => {
            fn(fixture.componentInstance);
            fixture.detectChanges();
        };
        return { el, icon, set };
    };

    it('is an assertive alert for an error, on the host so the whole message is the live region', () => {
        const { el } = setup();
        expect(el().getAttribute('role')).toBe('alert');
        expect(el().getAttribute('data-tone')).toBe('error');
        expect(el().textContent).toContain('Could not save the account.');
    });

    it.each<[LibInlineMessageTone, string]>([
        ['success', 'check_circle'],
        ['info', 'info'],
    ])('is a polite status for %s, with the %s icon', (tone, iconName) => {
        const { el, icon, set } = setup();
        set((h) => h.tone.set(tone));
        expect(el().getAttribute('role')).toBe('status');
        expect(icon().querySelector('use')?.getAttribute('href')).toBe(`#mi-${iconName}`);
    });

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

    it('drops the role when announce is false', () => {
        const { el, set } = setup();
        set((h) => h.announce.set(false));
        expect(el().hasAttribute('role')).toBe(false);
    });
});

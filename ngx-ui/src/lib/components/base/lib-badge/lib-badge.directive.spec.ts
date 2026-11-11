import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LibBadgeDirective } from './lib-badge.directive';

@Component({
    standalone: true,
    imports: [LibBadgeDirective],
    template: `
        <button
            type="button"
            [libBadge]="count()"
            [libBadgeHidden]="hidden()"
            [libBadgeDescription]="description()">Inbox</button>
    `,
})
class HostComponent {
    readonly count = signal<number | null>(3);
    readonly hidden = signal(false);
    readonly description = signal('3 unread');
}

/** Text a name-from-content computation sees: skips `aria-hidden` subtrees. */
function nameFromContent(node: Node): string {
    const text = (n: Node): string => {
        if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? '';
        if (n instanceof HTMLElement && n.getAttribute('aria-hidden') === 'true') return '';
        return Array.from(n.childNodes).map(text).join('');
    };
    return text(node).replace(/\s+/g, ' ').trim();
}

function setup() {
    TestBed.configureTestingModule({
        imports: [HostComponent],
        providers: [provideZonelessChangeDetection()],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    return {
        fixture,
        host: fixture.componentInstance,
        button,
        badge: () => button.querySelector<HTMLElement>('.lib-badge'),
        description: () => button.querySelector<HTMLElement>('.lib-sr-only'),
    };
}

describe('LibBadgeDirective — accessible description (audit LIB-29)', () => {
    it('hides the bare count and appends the description as visually-hidden text', () => {
        const { badge, description, button } = setup();
        expect(badge()!.textContent).toBe('3');
        expect(badge()!.getAttribute('aria-hidden')).toBe('true');
        // No aria-label on the role-less span: assistive tech ignores it.
        expect(badge()!.hasAttribute('aria-label')).toBe(false);
        expect(description()!.textContent!.trim()).toBe('3 unread');
        expect(description()!.hasAttribute('aria-hidden')).toBe(false);
        // The button's name from content (aria-hidden subtrees skipped) carries it.
        expect(nameFromContent(button)).toBe('Inbox 3 unread');
    });

    it('drops the description when it is cleared, leaving the badge hidden from AT', () => {
        const { fixture, host, badge, description } = setup();
        host.description.set('');
        fixture.detectChanges();
        expect(description()).toBeNull();
        expect(badge()!.getAttribute('aria-hidden')).toBe('true');
        expect(badge()!.hasAttribute('aria-label')).toBe(false);
    });

    it('updates the description in place', () => {
        const { fixture, host, description, button } = setup();
        host.count.set(4);
        host.description.set('4 unread');
        fixture.detectChanges();
        expect(button.querySelectorAll('.lib-sr-only').length).toBe(1);
        expect(description()!.textContent!.trim()).toBe('4 unread');
    });

    it('removes badge and description together when the badge hides or empties', () => {
        const { fixture, host, badge, description } = setup();
        host.hidden.set(true);
        fixture.detectChanges();
        expect(badge()).toBeNull();
        expect(description()).toBeNull();

        host.hidden.set(false);
        host.count.set(null);
        fixture.detectChanges();
        expect(badge()).toBeNull();
        expect(description()).toBeNull();

        host.count.set(2);
        fixture.detectChanges();
        expect(badge()!.textContent).toBe('2');
        expect(description()).not.toBeNull();
    });
});

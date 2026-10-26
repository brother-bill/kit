import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LibGameButtonDirective } from './lib-game-button.directive';

@Component({
    standalone: true,
    imports: [LibGameButtonDirective],
    template: `
        <button libGameBtn class="default">Go</button>
        <button libGameBtn variant="card" class="card" [attr.aria-pressed]="picked()">Red</button>
        <button libGameBtn variant="secondary" type="submit" class="submit">Send</button>
        <a libGameBtn variant="ghost" href="/" class="link">Home</a>
    `,
})
class HostComponent {
    readonly picked = signal(false);
}

describe('LibGameButtonDirective', () => {
    it('applies the class, the variant, a safe type, and leaves aria-pressed to the template', () => {
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const el = (cls: string) => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`.${cls}`)!;

        expect(el('default').classList).toContain('lib-game-btn');
        expect(el('default').dataset['variant']).toBe('primary');
        expect(el('default').getAttribute('type')).toBe('button');
        expect(el('card').dataset['variant']).toBe('card');
        expect(el('submit').getAttribute('type')).toBe('submit');
        expect(el('link').hasAttribute('type')).toBe(false);

        // The selected state is the template's `aria-pressed`, which the
        // directive must never overwrite.
        expect(el('card').getAttribute('aria-pressed')).toBe('false');
        fixture.componentInstance.picked.set(true);
        fixture.detectChanges();
        expect(el('card').getAttribute('aria-pressed')).toBe('true');
    });
});

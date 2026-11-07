import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { pressActivationKey } from '../../../a11y/lib-key-activation';
import { LIB_GAME_CHOICE } from './lib-game-choice.directive';

@Component({
    standalone: true,
    imports: [LIB_GAME_CHOICE],
    template: `
        <label libGameChoice class="motion-row">
            <input type="checkbox" libGameCheckbox class="motion" [checked]="motion()" (change)="motion.set(!motion())" />
            Reduce motion
        </label>
        <label libGameChoice>
            <input type="checkbox" libGameCheckbox class="locked" disabled />
            Locked
        </label>
        <div role="radiogroup" aria-label="Speed">
            @for (speed of speeds; track speed) {
                <label libGameChoice>
                    <input type="radio" libGameRadio name="speed" [class]="speed" [value]="speed"
                        [checked]="speed === picked()" (change)="picked.set(speed)" />
                    {{ speed }}
                </label>
            }
        </div>
        <input type="checkbox" libGameCheckbox class="bare" aria-label="Bare" />
    `,
})
class HostComponent {
    readonly motion = signal(false);
    readonly speeds = ['slow', 'fast'] as const;
    readonly picked = signal<'slow' | 'fast'>('slow');
}

function setup() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const el = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    return { fixture, host: fixture.componentInstance, el };
}

describe('libGameChoice, libGameCheckbox, libGameRadio', () => {
    it('keeps the native inputs, labelled by their rows, and adds the game classes', () => {
        const { el } = setup();
        const motion = el<HTMLInputElement>('.motion');
        expect(motion.type).toBe('checkbox');
        expect(motion.classList).toContain('lib-game-checkbox');
        expect(el('.slow').classList).toContain('lib-game-radio');
        expect(el('.motion-row').classList).toContain('lib-game-choice');
        expect(motion.labels?.[0]).toBe(el('.motion-row'));
        expect(motion.labels?.[0].textContent.trim()).toBe('Reduce motion');
    });

    it('marks an input inside a row, so the row draws the focus ring, and leaves a bare one its own', () => {
        const { el } = setup();
        expect(el('.motion').classList).toContain('lib-game-choice__input');
        expect(el('.fast').classList).toContain('lib-game-choice__input');
        expect(el('.bare').classList).not.toContain('lib-game-choice__input');
    });

    it('toggles a checkbox with a tap on its row (the label), with Space, and with Enter', () => {
        const { fixture, host, el } = setup();
        const motion = el<HTMLInputElement>('.motion');

        el('.motion-row').click();
        fixture.detectChanges();
        expect(host.motion()).toBe(true);

        pressActivationKey(motion, ' ');
        fixture.detectChanges();
        expect(host.motion()).toBe(false);

        // Enter: the browser does nothing for a checkbox, so the directive does.
        motion.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        fixture.detectChanges();
        expect(host.motion()).toBe(true);
        expect(motion.checked).toBe(true);
    });

    it('ignores an auto-repeated, modified, already-handled or disabled Enter', () => {
        const { fixture, host, el } = setup();
        const motion = el<HTMLInputElement>('.motion');
        const enter = (init: KeyboardEventInit) =>
            motion.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init }));

        enter({ repeat: true });
        enter({ ctrlKey: true });
        const taken = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        taken.preventDefault();
        motion.dispatchEvent(taken);
        fixture.detectChanges();
        expect(host.motion()).toBe(false);

        const locked = el<HTMLInputElement>('.locked');
        locked.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        expect(locked.checked).toBe(false);
    });

    it('checks a radio with Enter, once, and leaves a checked one checked', () => {
        const { fixture, host, el } = setup();
        const fast = el<HTMLInputElement>('.fast');
        const slow = el<HTMLInputElement>('.slow');

        const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
        fast.dispatchEvent(enter);
        fixture.detectChanges();
        expect(enter.defaultPrevented).toBe(true);
        expect(host.picked()).toBe('fast');
        expect(fast.checked).toBe(true);
        expect(slow.checked).toBe(false);

        fast.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        fixture.detectChanges();
        expect(fast.checked).toBe(true);
        expect(host.picked()).toBe('fast');
    });

    it('checks a radio with Space and with a tap on its row', () => {
        const { fixture, host, el } = setup();
        pressActivationKey(el('.fast'), ' ');
        fixture.detectChanges();
        expect(host.picked()).toBe('fast');

        el<HTMLInputElement>('.slow').labels![0].click();
        fixture.detectChanges();
        expect(host.picked()).toBe('slow');
    });
});

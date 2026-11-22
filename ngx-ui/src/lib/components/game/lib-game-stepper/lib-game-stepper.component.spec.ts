import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { pressActivationKey } from '../../../a11y/lib-key-activation';
import { type LibGameStepperValueText, LibGameStepperComponent } from './lib-game-stepper.component';

@Component({
    standalone: true,
    imports: [LibGameStepperComponent],
    template: `
        <div (keydown)="bubbled.push($event.key)">
            <lib-game-stepper
                [(value)]="value"
                [min]="min()"
                [max]="max()"
                [step]="step()"
                [bigStep]="bigStep()"
                [valueText]="valueText()"
                [editable]="editable()"
                [spinbuttonAttrs]="attrs()"
                label="How many" />
        </div>
    `,
})
class HostComponent {
    readonly value = signal(5);
    readonly min = signal(1);
    readonly max = signal<number | null>(20);
    readonly step = signal(1);
    readonly bigStep = signal(10);
    readonly valueText = signal<LibGameStepperValueText | null>(null);
    readonly editable = signal(false);
    readonly attrs = signal<Record<string, string | boolean | null>>({});
    readonly bubbled: string[] = [];
}

function setup(configure: (host: HostComponent) => void = () => undefined) {
    const fixture: ComponentFixture<HostComponent> = TestBed.createComponent(HostComponent);
    configure(fixture.componentInstance);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const spin = () => root.querySelector<HTMLElement>('[role="spinbutton"]')!;
    const minus = () => root.querySelector<HTMLButtonElement>('.lib-game-stepper__step--decrease')!;
    const plus = () => root.querySelector<HTMLButtonElement>('.lib-game-stepper__step--increase')!;
    const note = () => root.querySelector<HTMLElement>('.lib-game-stepper__note');
    const key = (k: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
        spin().dispatchEvent(event);
        fixture.detectChanges();
        return event;
    };
    const type = (text: string) => {
        const field = spin() as HTMLInputElement;
        field.value = text;
        field.dispatchEvent(new Event('input', { bubbles: true }));
        fixture.detectChanges();
    };
    const refresh = () => fixture.detectChanges();
    return { fixture, host: fixture.componentInstance, root, spin, minus, plus, note, key, type, refresh };
}

describe('LibGameStepperComponent', () => {
    it('renders a minus and a plus game button around a named spinbutton', () => {
        const { spin, minus, plus, root } = setup(h => h.valueText.set('{value} of {max}'));
        expect(minus().classList).toContain('lib-game-btn');
        expect(plus().classList).toContain('lib-game-btn');
        expect(minus().getAttribute('type')).toBe('button');
        expect(minus().getAttribute('aria-label')).toBe('Decrease');
        expect(plus().getAttribute('aria-label')).toBe('Increase');
        expect(minus().getAttribute('aria-controls')).toBe(spin().id);

        expect(spin().tagName).toBe('SPAN');
        expect(spin().getAttribute('tabindex')).toBe('0');
        expect(spin().getAttribute('aria-label')).toBe('How many');
        expect(spin().getAttribute('aria-valuenow')).toBe('5');
        expect(spin().getAttribute('aria-valuemin')).toBe('1');
        expect(spin().getAttribute('aria-valuemax')).toBe('20');
        expect(spin().getAttribute('aria-valuetext')).toBe('5 of 20');
        expect(spin().textContent.trim()).toBe('5');

        const group = root.querySelector('lib-game-stepper')!;
        expect(group.getAttribute('role')).toBe('group');
        expect(group.getAttribute('aria-label')).toBe('How many');
    });

    it('builds aria-valuetext from a function', () => {
        const { spin, key } = setup(h => h.valueText.set((n, { max }) => `${n} picked, up to ${max}`));
        expect(spin().getAttribute('aria-valuetext')).toBe('5 picked, up to 20');
        key('ArrowUp');
        expect(spin().getAttribute('aria-valuetext')).toBe('6 picked, up to 20');
    });

    it('steps on Up/Down by step and PageUp/PageDown by bigStep, consuming the keys', () => {
        const { host, key, spin } = setup(h => h.step.set(2));
        const up = key('ArrowUp');
        expect(host.value()).toBe(7);
        expect(up.defaultPrevented).toBe(true);
        key('ArrowDown');
        expect(host.value()).toBe(5);
        key('PageUp');
        expect(host.value()).toBe(15);
        key('PageDown');
        expect(host.value()).toBe(5);
        expect(spin().getAttribute('aria-valuenow')).toBe('5');
        expect(host.bubbled).toEqual([]);
    });

    it('goes to the ends on Home/End', () => {
        const { host, key } = setup();
        key('End');
        expect(host.value()).toBe(20);
        key('Home');
        expect(host.value()).toBe(1);
    });

    it('never steps past the bounds', () => {
        const { host, key } = setup(h => h.value.set(18));
        key('PageUp');
        expect(host.value()).toBe(20);
        key('ArrowUp');
        expect(host.value()).toBe(20);
        key('PageDown');
        key('PageDown');
        key('PageDown');
        expect(host.value()).toBe(1);
        key('ArrowDown');
        expect(host.value()).toBe(1);
    });

    it('has no upper bound without a max, and leaves End alone then', () => {
        const { host, key, spin } = setup(h => h.max.set(null));
        expect(spin().hasAttribute('aria-valuemax')).toBe(false);
        key('PageUp');
        expect(host.value()).toBe(15);
        const end = key('End');
        expect(host.value()).toBe(15);
        expect(end.defaultPrevented).toBe(false);
    });

    it('lets Left/Right, Enter and modified keys bubble to the host', () => {
        const { host, key } = setup();
        key('ArrowLeft');
        key('ArrowRight');
        key('Enter');
        const ctrlUp = key('ArrowUp', { ctrlKey: true });
        expect(ctrlUp.defaultPrevented).toBe(false);
        expect(host.value()).toBe(5);
        expect(host.bubbled).toEqual(['ArrowLeft', 'ArrowRight', 'Enter', 'ArrowUp']);
    });

    it('says aria-disabled at an end instead of disabled, and does nothing there', () => {
        const { host, minus, plus, refresh } = setup(h => h.value.set(1));
        expect(minus().disabled).toBe(false);
        expect(minus().getAttribute('aria-disabled')).toBe('true');
        expect(plus().hasAttribute('aria-disabled')).toBe(false);

        minus().focus();
        minus().click();
        refresh();
        expect(host.value()).toBe(1);
        // Still focused: an aria-disabled button never drops focus.
        expect(document.activeElement).toBe(minus());

        host.value.set(20);
        refresh();
        expect(plus().getAttribute('aria-disabled')).toBe('true');
        expect(plus().disabled).toBe(false);
        expect(minus().hasAttribute('aria-disabled')).toBe(false);
        plus().click();
        refresh();
        expect(host.value()).toBe(20);
    });

    it('presses the minus and plus with Enter and Space, by the native button rule', () => {
        const { host, minus, plus, refresh } = setup();
        plus().focus();
        expect(pressActivationKey(plus(), 'Enter')).toBe(true);
        refresh();
        expect(host.value()).toBe(6);
        expect(pressActivationKey(plus(), ' ')).toBe(true);
        refresh();
        expect(host.value()).toBe(7);
        minus().focus();
        expect(pressActivationKey(minus(), ' ')).toBe(true);
        refresh();
        expect(host.value()).toBe(6);

        // At the end the press still lands (aria-disabled, not disabled)
        // and the stepper ignores it.
        host.value.set(20);
        refresh();
        plus().focus();
        expect(pressActivationKey(plus(), 'Enter')).toBe(true);
        refresh();
        expect(host.value()).toBe(20);
        expect(document.activeElement).toBe(plus());
    });

    it('puts the consumer’s attributes on the spinbutton, never over the ones it owns', () => {
        const { spin, host, refresh } = setup(h =>
            h.attrs.set({ 'data-pmd-arrow-owner': '', 'data-flag': true, role: 'textbox', 'aria-valuenow': '99' }),
        );
        expect(spin().getAttribute('data-pmd-arrow-owner')).toBe('');
        expect(spin().getAttribute('data-flag')).toBe('');
        expect(spin().getAttribute('role')).toBe('spinbutton');
        expect(spin().getAttribute('aria-valuenow')).toBe('5');

        host.attrs.set({ 'data-flag': null });
        refresh();
        expect(spin().hasAttribute('data-pmd-arrow-owner')).toBe(false);
        expect(spin().hasAttribute('data-flag')).toBe(false);

        // Carried over when the value element changes (editable on).
        host.attrs.set({ 'data-pmd-arrow-owner': '' });
        host.editable.set(true);
        refresh();
        expect(spin().tagName).toBe('INPUT');
        expect(spin().getAttribute('data-pmd-arrow-owner')).toBe('');
    });

    describe('editable', () => {
        const editable = (configure: (host: HostComponent) => void = () => undefined) =>
            setup(h => {
                h.editable.set(true);
                configure(h);
            });

        it('is a native numeric input with the spinbutton role, described by its note', () => {
            const { spin, note } = editable();
            const field = spin() as HTMLInputElement;
            expect(field.tagName).toBe('INPUT');
            expect(field.getAttribute('inputmode')).toBe('numeric');
            expect(field.getAttribute('role')).toBe('spinbutton');
            expect(field.value).toBe('5');
            expect(field.getAttribute('aria-describedby')).toBe(note()!.id);
            expect(note()!.getAttribute('role')).toBe('status');
            expect(note()!.textContent).toBe('');
        });

        it('takes typed digits on Enter, and lets Enter bubble', () => {
            const { host, type, key, note } = editable();
            type('12');
            expect(host.value()).toBe(5); // not until Enter or blur
            key('Enter');
            expect(host.value()).toBe(12);
            expect(note()!.textContent).toBe('');
            expect(host.bubbled).toEqual(['Enter']);
        });

        it('takes typed digits on blur', () => {
            const { host, type, spin, refresh } = editable();
            type(' 7 ');
            spin().dispatchEvent(new Event('blur'));
            refresh();
            expect(host.value()).toBe(7);
            expect((spin() as HTMLInputElement).value).toBe('7');
        });

        it('corrects an entry above the max on Enter and says so', () => {
            const { host, type, key, note, spin } = editable();
            type('250');
            key('Enter');
            expect(host.value()).toBe(20);
            expect((spin() as HTMLInputElement).value).toBe('20');
            expect(note()!.textContent).toBe('The highest is 20. Set to 20.');
        });

        it('corrects an entry below the min on blur and says so', () => {
            const { host, type, spin, note, refresh } = editable();
            type('0');
            spin().dispatchEvent(new Event('blur'));
            refresh();
            expect(host.value()).toBe(1);
            expect(note()!.textContent).toBe('The lowest is 1. Set to 1.');
        });

        it('keeps the value for a non-numeric entry and says so', () => {
            const { host, type, key, note, spin } = editable();
            for (const entry of ['abc', '', '3.5', '1e3']) {
                type(entry);
                key('Enter');
                expect(host.value()).toBe(5);
                expect((spin() as HTMLInputElement).value).toBe('5');
                expect(note()!.textContent).toBe('Not a number. Kept 5.');
            }
        });

        it('clears the note when the player types or steps again', () => {
            const { type, key, note } = editable();
            type('abc');
            key('Enter');
            expect(note()!.textContent).not.toBe('');
            type('4');
            expect(note()!.textContent).toBe('');
            type('99');
            key('Enter');
            expect(note()!.textContent).not.toBe('');
            key('ArrowDown');
            expect(note()!.textContent).toBe('');
        });

        it('steps from the typed entry, not the stale value', () => {
            const { host, type, key } = editable();
            type('9');
            key('ArrowUp');
            expect(host.value()).toBe(10);
        });

        it('takes its correction words from correctionText', () => {
            const fixture = TestBed.createComponent(LibGameStepperComponent);
            fixture.componentRef.setInput('editable', true);
            fixture.componentRef.setInput('max', 3);
            fixture.componentRef.setInput('correctionText', (c: { reason: string; value: number }) => `${c.reason}:${c.value}`);
            fixture.detectChanges();
            const root = fixture.nativeElement as HTMLElement;
            const field = root.querySelector('input')!;
            field.value = '8';
            field.dispatchEvent(new Event('input'));
            field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
            fixture.detectChanges();
            expect(root.querySelector('.lib-game-stepper__note')!.textContent).toBe('above:3');
        });
    });
});

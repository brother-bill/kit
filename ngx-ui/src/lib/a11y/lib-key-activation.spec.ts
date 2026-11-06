import { describe, expect, it } from 'vitest';
import { LibKeyActivation, isActivationKey, pressActivationKey } from './lib-key-activation';

const down = (key: string, init: Partial<KeyboardEvent> = {}) =>
    ({ key, repeat: false, ctrlKey: false, altKey: false, metaKey: false, ...init }) as KeyboardEvent;

describe('LibKeyActivation — the button pattern rule', () => {
    it('activates Enter on keydown and Space on its keyup', () => {
        const rule = new LibKeyActivation();
        expect(rule.keydown(down('Enter'))).toBe(true);
        expect(rule.keydown(down(' '))).toBe(false);
        expect(rule.keyup(down(' '))).toBe(true);
    });

    it('never activates on auto-repeat', () => {
        const rule = new LibKeyActivation();
        expect(rule.keydown(down('Enter', { repeat: true }))).toBe(false);
        // A Space held from before this control saw it is no press at all
        expect(rule.keydown(down(' ', { repeat: true }))).toBe(false);
        expect(rule.keyup(down(' '))).toBe(false);
    });

    it('presses a held Space once, on the keyup after its first keydown', () => {
        const rule = new LibKeyActivation();
        rule.keydown(down(' '));
        rule.keydown(down(' ', { repeat: true }));
        rule.keydown(down(' ', { repeat: true }));
        expect(rule.keyup(down(' '))).toBe(true);
        expect(rule.keyup(down(' '))).toBe(false);
    });

    it('drops a Space whose keydown happened elsewhere, or that focus left', () => {
        const rule = new LibKeyActivation();
        expect(rule.keyup(down(' '))).toBe(false);
        rule.keydown(down(' '));
        rule.cancel();
        expect(rule.keyup(down(' '))).toBe(false);
    });

    it('leaves a shortcut alone', () => {
        const rule = new LibKeyActivation();
        expect(rule.keydown(down('Enter', { ctrlKey: true }))).toBe(false);
        expect(rule.keydown(down(' ', { metaKey: true }))).toBe(false);
        expect(rule.keyup(down(' '))).toBe(false);
        expect(isActivationKey(down(' ', { altKey: true }))).toBe(false);
        expect(isActivationKey(down('a'))).toBe(false);
    });
});

describe('pressActivationKey — the browser model specs press with', () => {
    function button(): { el: HTMLButtonElement; clicks: () => number } {
        const el = document.createElement('button');
        let n = 0;
        el.addEventListener('click', () => n++);
        document.body.appendChild(el);
        return { el, clicks: () => n };
    }

    it('clicks a button on Enter and on Space', () => {
        const { el, clicks } = button();
        expect(pressActivationKey(el, 'Enter')).toBe(true);
        expect(pressActivationKey(el, ' ')).toBe(true);
        expect(clicks()).toBe(2);
        el.remove();
    });

    it('does not click when an ancestor cancels the keydown, which is the reported bug', () => {
        const { el, clicks } = button();
        const cancel = (e: KeyboardEvent) => e.key === ' ' && e.preventDefault();
        document.addEventListener('keydown', cancel);
        expect(pressActivationKey(el, ' ')).toBe(false);
        expect(pressActivationKey(el, 'Enter')).toBe(true);
        document.removeEventListener('keydown', cancel);
        expect(clicks()).toBe(1);
        el.remove();
    });

    it('does not click when the keyup is cancelled', () => {
        const { el, clicks } = button();
        const cancel = (e: KeyboardEvent) => e.preventDefault();
        document.addEventListener('keyup', cancel);
        expect(pressActivationKey(el, ' ')).toBe(false);
        document.removeEventListener('keyup', cancel);
        expect(clicks()).toBe(0);
        el.remove();
    });

    it('follows the element: a link answers Enter only, a checkbox Space only, a disabled button neither', () => {
        const link = document.createElement('a');
        link.href = '#';
        link.addEventListener('click', e => e.preventDefault());
        const box = document.createElement('input');
        box.type = 'checkbox';
        const off = document.createElement('button');
        off.disabled = true;
        document.body.append(link, box, off);
        expect(pressActivationKey(link, 'Enter')).toBe(true);
        expect(pressActivationKey(link, ' ')).toBe(false);
        expect(pressActivationKey(box, 'Enter')).toBe(false);
        expect(pressActivationKey(box, ' ')).toBe(true);
        expect(box.checked).toBe(true);
        expect(pressActivationKey(off, ' ')).toBe(false);
        link.remove();
        box.remove();
        off.remove();
    });
});

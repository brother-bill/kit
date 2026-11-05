import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { afterEach, describe, expect, it } from 'vitest';
import { LibInfoTipComponent } from './lib-info-tip.component';

@Component({
    standalone: true,
    imports: [LibInfoTipComponent],
    template: `
        <button type="button" class="before">Before</button>
        <lib-info-tip label="About the Cabin">
            <p>A 6 by 5 room with a back wall.</p>
        </lib-info-tip>
        <button type="button" class="after">After</button>
    `,
})
class HostComponent {}

const pane = () => document.querySelector('.lib-info-tip-overlay');

describe('LibInfoTipComponent', () => {
    afterEach(() => {
        document.querySelectorAll('.cdk-overlay-container').forEach(el => (el.innerHTML = ''));
    });

    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        const trigger = root.querySelector('.lib-info-tip__trigger') as HTMLButtonElement;
        const after = root.querySelector('.after') as HTMLButtonElement;
        const flush = () => fixture.detectChanges();
        return { fixture, trigger, after, flush };
    };

    it('is a named button, not a bare "i"', () => {
        const { trigger } = setup();
        expect(trigger.tagName).toBe('BUTTON');
        expect(trigger.getAttribute('type')).toBe('button');
        expect(trigger.getAttribute('aria-label')).toBe('About the Cabin');
        expect(trigger.querySelector('[aria-hidden="true"]')?.textContent).toBe('i');
    });

    it('describes the button with the explanation while CLOSED', () => {
        const { trigger } = setup();
        const id = trigger.getAttribute('aria-describedby');
        expect(id).toBeTruthy();
        const panel = document.getElementById(id ?? '');
        expect(panel?.textContent.trim()).toBe('A 6 by 5 room with a back wall.');
        expect(panel?.getAttribute('role')).toBe('tooltip');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(pane()).toBeNull();
    });

    it('shows on focus and hides on blur', () => {
        const { trigger, after, flush } = setup();
        trigger.focus();
        flush();
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(pane()?.textContent).toContain('A 6 by 5 room');
        after.focus();
        flush();
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(pane()).toBeNull();
    });

    it('keeps the description reachable after the bubble opened and closed', () => {
        const { trigger, after, flush } = setup();
        trigger.focus();
        flush();
        after.focus();
        flush();
        const panel = document.getElementById(trigger.getAttribute('aria-describedby') ?? '');
        expect(panel?.textContent).toContain('A 6 by 5 room');
    });

    it('pins on click (a tap or the pad confirm) and closes on a second click', () => {
        const { trigger, flush, fixture } = setup();
        const tip = fixture.debugElement.children
            .map(c => c.componentInstance)
            .find((c): c is LibInfoTipComponent => c instanceof LibInfoTipComponent);
        trigger.click();
        flush();
        expect(tip?.isOpen()).toBe(true);
        expect(tip?.pinned()).toBe(true);
        expect(pane()).not.toBeNull();
        trigger.click();
        flush();
        expect(tip?.isOpen()).toBe(false);
        expect(pane()).toBeNull();
    });

    it('pins a bubble that focus already opened instead of closing it', () => {
        const { trigger, flush } = setup();
        // A mouse press focuses first, then clicks.
        trigger.focus();
        trigger.click();
        flush();
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
    });

    it('closes on Escape and leaves focus on the button', () => {
        const { trigger, flush } = setup();
        trigger.focus();
        trigger.click();
        flush();
        expect(pane()).not.toBeNull();
        const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        trigger.dispatchEvent(escape);
        flush();
        expect(pane()).toBeNull();
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(trigger);
        // Consumed, so a dialog beneath does not also close.
        expect(escape.defaultPrevented).toBe(true);
    });

    it('closes when the pointer goes down outside it', () => {
        const { trigger, after, flush } = setup();
        trigger.click();
        flush();
        expect(pane()).not.toBeNull();
        after.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
        flush();
        expect(pane()).toBeNull();
    });

    it('ignores a touch "hover" so a tap does not open and close it at once', () => {
        const { trigger, flush } = setup();
        trigger.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
        flush();
        expect(pane()).toBeNull();
        trigger.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        flush();
        expect(pane()).not.toBeNull();
    });
});

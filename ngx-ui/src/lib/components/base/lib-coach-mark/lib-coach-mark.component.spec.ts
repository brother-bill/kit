import { Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { LiveAnnouncer } from '@angular/cdk/a11y';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LibCoachMarkComponent, type LibCoachMarkCloseReason } from './lib-coach-mark.component';

@Component({
    standalone: true,
    imports: [LibCoachMarkComponent],
    template: `
        <button #target type="button" class="target">Add an account</button>
        <button type="button" class="elsewhere">Elsewhere</button>
        <lib-coach-mark
            [target]="target"
            [(open)]="open"
            label="Start here: add an account."
            [nextLabel]="nextLabel()"
            [autoFocus]="autoFocus()"
            [spotlight]="spotlight()"
            (closed)="reasons.push($event)">
            Your budget fills in from it.
        </lib-coach-mark>
    `,
})
class HostComponent {
    readonly open = signal(false);
    readonly nextLabel = signal('Got it');
    readonly autoFocus = signal(true);
    readonly spotlight = signal(false);
    readonly reasons: LibCoachMarkCloseReason[] = [];
}

const announce = vi.fn(() => Promise.resolve());

function setUp(init?: (host: HostComponent) => void): ComponentFixture<HostComponent> {
    TestBed.configureTestingModule({
        imports: [HostComponent],
        providers: [{ provide: LiveAnnouncer, useValue: { announce } }],
    });
    const fixture = TestBed.createComponent(HostComponent);
    init?.(fixture.componentInstance);
    fixture.detectChanges();
    return fixture;
}

async function openMark(fixture: ComponentFixture<HostComponent>): Promise<void> {
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
}

const panel = () => document.querySelector<HTMLElement>('.lib-coach-mark__panel--open');
const ring = () => document.querySelector<HTMLElement>('.lib-coach-mark-ring-pane .lib-coach-mark__ring');
const target = () => document.querySelector<HTMLButtonElement>('.target')!;
const button = (cls: string) => panel()!.querySelector<HTMLButtonElement>(cls)!;

function key(el: Element, init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
    el.dispatchEvent(event);
    return event;
}

describe('LibCoachMarkComponent', () => {
    afterEach(() => {
        TestBed.resetTestingModule();
        announce.mockClear();
    });

    it('shows nothing until open', () => {
        setUp();
        expect(panel()).toBeNull();
        expect(ring()).toBeNull();
    });

    it('lifts the ring and a labelled, non-modal dialog into overlays on open', async () => {
        const fixture = setUp();
        await openMark(fixture);

        const dialog = panel()!;
        expect(dialog.closest('.lib-coach-mark-overlay')).not.toBeNull();
        expect(dialog.getAttribute('role')).toBe('dialog');
        expect(dialog.hasAttribute('aria-modal')).toBe(false);
        const label = document.getElementById(dialog.getAttribute('aria-labelledby')!);
        expect(label?.textContent.trim()).toBe('Start here: add an account.');
        const body = document.getElementById(dialog.getAttribute('aria-describedby')!);
        expect(body?.textContent.trim()).toBe('Your budget fills in from it.');

        expect(ring()).not.toBeNull();
        expect(ring()!.getAttribute('aria-hidden')).toBe('true');
    });

    it('moves focus to the primary action and does not also announce', async () => {
        const fixture = setUp();
        await openMark(fixture);
        expect(document.activeElement).toBe(button('.lib-coach-mark__next'));
        expect(announce).not.toHaveBeenCalled();
    });

    it('focuses Skip when there is no primary action', async () => {
        const fixture = setUp(h => h.nextLabel.set(''));
        await openMark(fixture);
        expect(panel()!.querySelector('.lib-coach-mark__next')).toBeNull();
        expect(document.activeElement).toBe(button('.lib-coach-mark__skip'));
    });

    it('without autoFocus, leaves focus alone and announces the label politely', async () => {
        const fixture = setUp(h => h.autoFocus.set(false));
        target().focus();
        await openMark(fixture);
        expect(document.activeElement).toBe(target());
        expect(announce).toHaveBeenCalledWith('Start here: add an account.', 'polite');
    });

    it.each([
        ['next', '.lib-coach-mark__next'],
        ['skip', '.lib-coach-mark__skip'],
    ] as const)('closes with %s, returns focus to the target and resets open', async (reason, cls) => {
        const fixture = setUp();
        await openMark(fixture);
        button(cls).focus();

        button(cls).click();
        fixture.detectChanges();

        expect(fixture.componentInstance.reasons).toEqual([reason]);
        expect(fixture.componentInstance.open()).toBe(false);
        expect(panel()).toBeNull();
        expect(ring()).toBeNull();
        expect(document.activeElement).toBe(target());
    });

    it('closes on Escape inside the callout, consumes it, and returns focus to the target', async () => {
        const fixture = setUp();
        await openMark(fixture);

        const event = key(document.activeElement!, { key: 'Escape' });

        expect(event.defaultPrevented).toBe(true);
        expect(fixture.componentInstance.reasons).toEqual(['escape']);
        expect(document.activeElement).toBe(target());
    });

    it('closes on Escape from elsewhere on the page without moving focus', async () => {
        const fixture = setUp(h => h.autoFocus.set(false));
        await openMark(fixture);
        const elsewhere = document.querySelector<HTMLButtonElement>('.elsewhere')!;
        elsewhere.focus();

        key(elsewhere, { key: 'Escape', keyCode: 27 } as KeyboardEventInit);

        expect(fixture.componentInstance.reasons).toEqual(['escape']);
        expect(document.activeElement).toBe(elsewhere);
    });

    it('closes with "target" when the target is clicked, never stranding focus in the callout', async () => {
        const fixture = setUp();
        await openMark(fixture);
        expect(panel()!.contains(document.activeElement)).toBe(true);

        // A non-focusing click (script, or a non-focusable target) while
        // focus is still on the callout's button.
        target().click();

        expect(fixture.componentInstance.reasons).toEqual(['target']);
        expect(fixture.componentInstance.open()).toBe(false);
        expect(document.activeElement).toBe(target());
    });

    it('leaves focus alone on a target click when it was outside the callout', async () => {
        const fixture = setUp(h => h.autoFocus.set(false));
        await openMark(fixture);
        const elsewhere = document.querySelector<HTMLButtonElement>('.elsewhere')!;
        elsewhere.focus();

        target().click();

        expect(fixture.componentInstance.reasons).toEqual(['target']);
        expect(document.activeElement).toBe(elsewhere);
    });

    it('stays open on a click elsewhere', async () => {
        const fixture = setUp();
        await openMark(fixture);
        document.querySelector<HTMLButtonElement>('.elsewhere')!.click();
        expect(panel()).not.toBeNull();
        expect(fixture.componentInstance.reasons).toEqual([]);
    });

    it('sends Tab off either edge to the target and stays open', async () => {
        const fixture = setUp();
        await openMark(fixture);

        const last = key(button('.lib-coach-mark__next'), { key: 'Tab' });
        expect(last.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(target());

        button('.lib-coach-mark__skip').focus();
        const first = key(button('.lib-coach-mark__skip'), { key: 'Tab', shiftKey: true });
        expect(first.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(target());

        expect(panel()).not.toBeNull();
    });

    it('leaves Tab between its own buttons native', async () => {
        const fixture = setUp();
        await openMark(fixture);
        button('.lib-coach-mark__skip').focus();
        const event = key(button('.lib-coach-mark__skip'), { key: 'Tab' });
        expect(event.defaultPrevented).toBe(false);
    });

    it('hides without emitting when the consumer sets open to false', async () => {
        const fixture = setUp();
        await openMark(fixture);

        fixture.componentInstance.open.set(false);
        fixture.detectChanges();

        expect(panel()).toBeNull();
        expect(ring()).toBeNull();
        expect(fixture.componentInstance.reasons).toEqual([]);
    });

    it('stops listening to the target once closed', async () => {
        const fixture = setUp();
        await openMark(fixture);
        button('.lib-coach-mark__skip').click();
        fixture.detectChanges();

        target().click();

        expect(fixture.componentInstance.reasons).toEqual(['skip']);
    });

    it('marks the ring as a spotlight when asked', async () => {
        const fixture = setUp(h => h.spotlight.set(true));
        await openMark(fixture);
        expect(ring()!.classList).toContain('lib-coach-mark__ring--spotlight');
    });
});

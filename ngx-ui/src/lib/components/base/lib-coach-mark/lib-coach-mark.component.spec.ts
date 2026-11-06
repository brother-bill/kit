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
            [stepLabel]="stepLabel()"
            [closeLabel]="closeLabel()"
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
    readonly stepLabel = signal('');
    readonly closeLabel = signal('');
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
        vi.restoreAllMocks();
    });

    it('shows nothing until open', () => {
        setUp();
        expect(panel()).toBeNull();
        expect(ring()).toBeNull();
    });

    it('lifts the ring and a labeled, non-modal dialog into overlays on open', async () => {
        const fixture = setUp();
        await openMark(fixture);

        const dialog = panel()!;
        expect(dialog.closest('.lib-coach-mark-overlay')).not.toBeNull();
        expect(dialog.getAttribute('role')).toBe('dialog');
        expect(dialog.getAttribute('aria-modal')).toBe('false');
        const label = document.getElementById(dialog.getAttribute('aria-labelledby')!);
        expect(label?.textContent.trim()).toBe('Start here: add an account.');
        const body = document.getElementById(dialog.getAttribute('aria-describedby')!);
        expect(body?.textContent.trim()).toBe('Your budget fills in from it.');

        expect(ring()).not.toBeNull();
        expect(ring()!.getAttribute('aria-hidden')).toBe('true');
        expect(dialog.querySelector('.lib-coach-mark__arrow')!.getAttribute('aria-hidden')).toBe('true');
    });

    it('has no step label unless stepLabel is set; then it is shown and describes the dialog after the body', async () => {
        const fixture = setUp();
        await openMark(fixture);
        expect(panel()!.querySelector('.lib-coach-mark__step')).toBeNull();
        expect(panel()!.getAttribute('aria-describedby')!.split(' ')).toHaveLength(1);
        fixture.componentInstance.open.set(false);
        fixture.detectChanges();

        fixture.componentInstance.stepLabel.set('1 of 3');
        await openMark(fixture);
        const step = panel()!.querySelector<HTMLElement>('.lib-coach-mark__step')!;
        expect(step.textContent.trim()).toBe('1 of 3');
        const described = panel()!
            .getAttribute('aria-describedby')!
            .split(' ')
            .map(id => document.getElementById(id)?.textContent.trim());
        expect(described).toEqual(['Your budget fills in from it.', '1 of 3']);
    });

    it('without autoFocus, announces the step label after the body', async () => {
        const fixture = setUp(h => {
            h.autoFocus.set(false);
            h.stepLabel.set('2 of 3');
        });
        await openMark(fixture);
        expect(announce).toHaveBeenCalledWith(
            'Start here: add an account. Your budget fills in from it. 2 of 3',
            'polite',
        );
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

    it('without autoFocus, leaves focus alone and announces the label and body politely, once', async () => {
        const fixture = setUp(h => h.autoFocus.set(false));
        target().focus();
        await openMark(fixture);
        expect(document.activeElement).toBe(target());
        expect(announce).toHaveBeenCalledTimes(1);
        expect(announce).toHaveBeenCalledWith(
            'Start here: add an account. Your budget fills in from it.',
            'polite',
        );
    });

    it('has no close button unless closeLabel is set; then it is named by it and closes with "close"', async () => {
        const fixture = setUp();
        await openMark(fixture);
        expect(panel()!.querySelector('.lib-coach-mark__close')).toBeNull();
        fixture.componentInstance.open.set(false);
        fixture.detectChanges();

        fixture.componentInstance.closeLabel.set('Close tip');
        await openMark(fixture);
        const close = button('.lib-coach-mark__close');
        expect(close.getAttribute('aria-label')).toBe('Close tip');
        close.focus();

        close.click();
        fixture.detectChanges();

        expect(fixture.componentInstance.reasons).toEqual(['close']);
        expect(fixture.componentInstance.open()).toBe(false);
        expect(document.activeElement).toBe(target());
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

    it('comes right after the target in tab order, and stays open', async () => {
        const fixture = setUp(h => h.autoFocus.set(false));
        await openMark(fixture);

        // Tab on the target enters the callout, though it is portaled away.
        target().focus();
        const enter = key(target(), { key: 'Tab' });
        expect(enter.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(button('.lib-coach-mark__skip'));

        // Past the last button: on to what follows the target, not back to it.
        button('.lib-coach-mark__next').focus();
        const last = key(button('.lib-coach-mark__next'), { key: 'Tab' });
        expect(last.defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(document.querySelector('.elsewhere'));

        // Shift+Tab on the target is the page's own.
        target().focus();
        expect(key(target(), { key: 'Tab', shiftKey: true }).defaultPrevented).toBe(false);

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
        target().focus();
        const tab = key(target(), { key: 'Tab' });

        expect(fixture.componentInstance.reasons).toEqual(['skip']);
        expect(tab.defaultPrevented).toBe(false);
    });

    it('marks the ring as a spotlight when asked', async () => {
        const fixture = setUp(h => h.spotlight.set(true));
        await openMark(fixture);
        expect(ring()!.classList).toContain('lib-coach-mark__ring--spotlight');
    });
});

/**
 * jsdom lays nothing out, so CDK sees zero-sized boxes and a 0×0 viewport
 * (it measures the root's client size). Give them real ones: a 100px target
 * in a 1024×768 viewport with a callout too tall to fit above or below it,
 * so CDK has to place it beside.
 */
function layOutBeside(): void {
    const root = document.documentElement;
    vi.spyOn(root, 'clientWidth', 'get').mockReturnValue(1024);
    vi.spyOn(root, 'clientHeight', 'get').mockReturnValue(768);
    const box = (left: number, top: number, width: number, height: number) =>
        ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;
    const original = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
    ) {
        if (this.classList.contains('target')) return box(100, 300, 100, 100);
        if (this.classList.contains('cdk-overlay-pane')) return box(0, 0, 200, 600);
        if (this.classList.contains('lib-coach-mark__panel')) return box(214, 50, 200, 600);
        return original.call(this);
    });
}

describe('LibCoachMarkComponent — placement', () => {
    afterEach(() => {
        TestBed.resetTestingModule();
        vi.restoreAllMocks();
    });

    const pane = () => panel()!.closest<HTMLElement>('.cdk-overlay-pane')!;

    it('points the arrow up from below the target by default', async () => {
        const fixture = setUp();
        await openMark(fixture);
        expect(panel()!.dataset['arrow']).toBe('top');
    });

    it('falls back beside the target, after it in reading order, arrow aimed at its center', async () => {
        layOutBeside();
        const fixture = setUp();
        await openMark(fixture);

        // At the target's right edge, then the gap (CDK offsets by transform).
        expect(pane().style.left).toBe('200px');
        expect(pane().style.transform).toBe('translateX(14px)');
        expect(panel()!.dataset['arrow']).toBe('left');
        // Target center y 350, callout top 50.
        expect(panel()!.style.getPropertyValue('--lib-coach-mark-arrow-at')).toBe('300px');
    });

    it('right-to-left, mirrors the side positions and their gap, and the callout with them', async () => {
        layOutBeside();
        const fixture = setUp();
        (fixture.nativeElement as HTMLElement).setAttribute('dir', 'rtl');
        await openMark(fixture);

        // After the target is its left now, where there is no room (100px
        // for a 200px callout); before it is its right, 14px clear of it —
        // not 14px into it, which is where an unmirrored offsetX puts it.
        expect(pane().style.left).toBe('200px');
        expect(pane().style.transform).toBe('translateX(14px)');
        expect(panel()!.dataset['arrow']).toBe('left');
        expect(panel()!.closest('[dir]')!.getAttribute('dir')).toBe('rtl');
    });

    it("carries the target's lang into the portaled callout", async () => {
        const fixture = setUp();
        (fixture.nativeElement as HTMLElement).setAttribute('lang', 'he');
        await openMark(fixture);
        expect(panel()!.getAttribute('lang')).toBe('he');
    });
});

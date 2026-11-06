import { Component, type ElementRef, viewChild } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FocusTrapFactory } from '@angular/cdk/a11y';
import { createLibOverlay, type LibOverlayConfig, type LibOverlayController } from './lib-overlay-controller';

/*
 * `closeOnOutsidePointer: 'pointerdown'` — the owner wanted panels to close
 * when the button goes down (or the finger touches), not after it lifts,
 * which is when CDK's `outsidePointerEvents()` fires. The default stays
 * click-based.
 */

let config: LibOverlayConfig = {};

@Component({
    standalone: true,
    template: `
        <button #trigger type="button">Open</button>
        <button #elsewhere type="button">Elsewhere</button>
        <div #panel><button type="button">Inside</button></div>
    `,
})
class HostComponent {
    readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
    readonly elsewhere = viewChild.required<ElementRef<HTMLButtonElement>>('elsewhere');
    readonly panel = viewChild.required<ElementRef<HTMLDivElement>>('panel');
    readonly overlay: LibOverlayController = createLibOverlay(config);
    readonly nested: LibOverlayController = createLibOverlay({ ...config, initialFocus: 'none' });
}

function setUp(overrides: LibOverlayConfig): ComponentFixture<HostComponent> {
    config = { trapFocus: false, initialFocus: 'none', ...overrides };
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const host = fixture.componentInstance;
    host.overlay.open({
        trigger: host.trigger().nativeElement,
        element: host.panel().nativeElement,
    });
    return fixture;
}

/** jsdom has no PointerEvent constructor; the listener only reads the target. */
function pointerDown(target: Element): Event {
    const event = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, composed: true });
    target.dispatchEvent(event);
    return event;
}

describe('LibOverlayController — closeOnOutsidePointer', () => {
    afterEach(() => {
        TestBed.resetTestingModule();
        vi.restoreAllMocks();
    });

    describe("'pointerdown'", () => {
        it('closes on pointerdown outside, without restoring focus or canceling the click', () => {
            const onClosed = vi.fn();
            const fixture = setUp({ closeOnOutsidePointer: 'pointerdown', onClosed });
            const host = fixture.componentInstance;
            const focus = vi.spyOn(host.trigger().nativeElement, 'focus');

            const event = pointerDown(host.elsewhere().nativeElement);

            expect(host.overlay.isOpen()).toBe(false);
            expect(onClosed).toHaveBeenCalledOnce();
            expect(focus).not.toHaveBeenCalled();
            expect(event.defaultPrevented).toBe(false);
        });

        it('stays open on pointerdown inside the pane', () => {
            const fixture = setUp({ closeOnOutsidePointer: 'pointerdown' });
            const host = fixture.componentInstance;

            pointerDown(host.panel().nativeElement.querySelector('button')!);

            expect(host.overlay.isOpen()).toBe(true);
        });

        it('stays open on pointerdown on the trigger', () => {
            const fixture = setUp({ closeOnOutsidePointer: 'pointerdown' });
            const host = fixture.componentInstance;

            pointerDown(host.trigger().nativeElement);

            expect(host.overlay.isOpen()).toBe(true);
        });

        it('stays open on pointerdown inside an overlay stacked above it', () => {
            const fixture = setUp({ closeOnOutsidePointer: 'pointerdown' });
            const host = fixture.componentInstance;
            const child = document.createElement('div');
            child.innerHTML = '<button type="button">Option</button>';
            document.body.append(child);
            host.nested.open({ trigger: host.panel().nativeElement, element: child });

            pointerDown(child.querySelector('button')!);

            expect(host.overlay.isOpen()).toBe(true);
            host.nested.close();
            child.remove();
        });

        it('removes its document listener when the overlay closes', () => {
            const remove = vi.spyOn(document, 'removeEventListener');
            const fixture = setUp({ closeOnOutsidePointer: 'pointerdown' });

            fixture.componentInstance.overlay.close();

            expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function), { capture: true });
        });

        it('removes its document listener when the host is destroyed', () => {
            const remove = vi.spyOn(document, 'removeEventListener');
            const fixture = setUp({ closeOnOutsidePointer: 'pointerdown' });

            fixture.destroy();

            expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function), { capture: true });
        });
    });

    describe('default (click)', () => {
        it('does not close on pointerdown alone', () => {
            const fixture = setUp({});
            const host = fixture.componentInstance;

            pointerDown(host.elsewhere().nativeElement);

            expect(host.overlay.isOpen()).toBe(true);
        });

        it('closes on the click that follows', () => {
            const fixture = setUp({});
            const host = fixture.componentInstance;
            const elsewhere = host.elsewhere().nativeElement;

            pointerDown(elsewhere);
            elsewhere.click();

            expect(host.overlay.isOpen()).toBe(false);
        });
    });
});

/**
 * jsdom has no layout or native Tab navigation. Supply geometry to CDK's
 * visibility check, and assert only dispatch, prevention and explicit focus.
 */
function tab(target: HTMLElement, shiftKey = false): KeyboardEvent {
    const event = new KeyboardEvent('keydown', {
        key: 'Tab', shiftKey, bubbles: true, cancelable: true,
    });
    target.dispatchEvent(event);
    return event;
}

function trappedPanel(markup: string, overrides: LibOverlayConfig = {}) {
    const fixture = setUp({ trapFocus: true, ...overrides });
    const host = fixture.componentInstance;
    const panel = host.panel().nativeElement;
    panel.innerHTML = markup;
    return { fixture, host, panel, pane: panel.parentElement! };
}

describe('LibOverlayController — keyboard containment', () => {
    beforeEach(() => {
        // CDK still owns disabled/tabindex checks; jsdom supplies no geometry.
        vi.spyOn(HTMLElement.prototype, 'getClientRects').mockImplementation(function (this: HTMLElement) {
            return (this.closest('[hidden], [style*="display: none"]') ? [] : [{}]) as unknown as DOMRectList;
        });
    });

    afterEach(() => {
        TestBed.resetTestingModule();
        vi.restoreAllMocks();
    });

    it('wraps both edges, leaves interior Tab native and attaches no anchors', () => {
        const { host, panel } = trappedPanel('<input><button>Tree</button><button>Footer</button>');
        const [first, middle, last] = Array.from(panel.children) as HTMLElement[];
        last.focus();
        expect(tab(last).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(first);
        expect(tab(first, true).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(last);
        middle.focus();
        expect(tab(middle).defaultPrevented).toBe(false);
        expect(tab(middle, true).defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(middle);
        expect(host.overlay.isOpen()).toBe(true);
        expect(document.querySelector('.cdk-focus-trap-anchor')).toBeNull();
    });

    it('wraps a single control to itself in either direction', () => {
        const { panel } = trappedPanel('<button>Only</button>');
        const button = panel.querySelector('button')!;
        button.focus();
        for (const reverse of [false, true]) {
            expect(tab(button, reverse).defaultPrevented).toBe(true);
            expect(document.activeElement).toBe(button);
        }
    });

    it('keeps initialFocus none until Tab needs a pane fallback, with no sequential stop', () => {
        const { host, panel, pane } = trappedPanel('<div tabindex="-1">Empty</div>');
        expect(pane.hasAttribute('tabindex')).toBe(false);
        expect(document.activeElement).not.toBe(pane);
        const empty = panel.firstElementChild as HTMLElement;
        empty.focus();
        expect(tab(empty).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(pane);
        expect(pane.tabIndex).toBe(-1);
        expect(tab(pane, true).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(pane);
        expect(host.overlay.hasTabbable()).toBe(false);
        expect(document.querySelector('.cdk-focus-trap-anchor')).toBeNull();
    });

    it('redirects negative-tabindex descendants to the requested boundary', () => {
        const { panel } = trappedPanel('<button>First</button><div tabindex="-1">Item</div><button>Last</button>');
        const [first, item, last] = Array.from(panel.children) as HTMLElement[];
        item.focus();
        expect(tab(item).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(first);
        item.focus();
        expect(tab(item, true).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(last);
    });

    it('recomputes boundaries after disabled/hidden controls, filtering and roving changes', () => {
        const { host, panel } = trappedPanel('<input><button tabindex="0">Active</button><button tabindex="-1">Next</button><button>Footer</button>');
        const [search, active, next, footer] = Array.from(panel.children) as HTMLElement[];
        active.tabIndex = -1;
        next.tabIndex = 0;
        (footer as HTMLButtonElement).disabled = true;
        next.focus();
        expect(tab(next).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(search);
        expect(tab(search, true).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(next);
        next.hidden = true;
        expect(host.overlay.hasTabbable()).toBe(true);
        search.focus();
        expect(tab(search).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(search);
        search.remove();
        panel.tabIndex = -1;
        panel.focus();
        expect(tab(panel).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(panel.parentElement);
        expect(host.overlay.hasTabbable()).toBe(false);
    });

    it('uses replacement step controls and newly projected footer controls', () => {
        const { panel } = trappedPanel('<button>Old step</button>');
        panel.innerHTML = '<input><button>New item</button><button>New footer</button>';
        const [first, , footer] = Array.from(panel.children) as HTMLElement[];
        footer.focus();
        expect(tab(footer).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(first);
        expect(tab(first, true).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(footer);
    });

    it('does not steal focus or consume Tab originating outside the pane', () => {
        const { host } = trappedPanel('<button>Inside</button>');
        const elsewhere = host.elsewhere().nativeElement;
        elsewhere.focus();
        expect(tab(elsewhere).defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(elsewhere);
        expect(host.overlay.isOpen()).toBe(true);
    });

    it('preserves consumer-prevented Tab events', () => {
        const { panel } = trappedPanel('<button>First</button><button>Last</button>');
        const last = panel.lastElementChild as HTMLElement;
        last.addEventListener('keydown', event => event.preventDefault());
        last.focus();
        tab(last);
        expect(document.activeElement).toBe(last);
    });

    it('contains and closes only the nested topmost overlay, then resumes the parent', () => {
        const { host, panel } = trappedPanel('<button>Parent</button><div><button>Child first</button><button>Child last</button></div>');
        const parent = panel.firstElementChild as HTMLElement;
        const child = panel.lastElementChild as HTMLElement;
        host.nested.open({ trigger: parent, element: child });
        const first = child.firstElementChild as HTMLElement;
        const last = child.lastElementChild as HTMLElement;
        last.focus();
        expect(tab(last).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(first);
        first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        expect(host.nested.isOpen()).toBe(false);
        expect(host.overlay.isOpen()).toBe(true);
        expect(document.activeElement).toBe(parent);
        const parentLast = child.lastElementChild as HTMLElement;
        parentLast.focus();
        expect(tab(parentLast).defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(parent);
        parent.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
        expect(host.overlay.isOpen()).toBe(false);
        expect(document.activeElement).toBe(host.trigger().nativeElement);
    });

    it('destroys deferred traps, restores focus and creates a fresh trap on reopen', () => {
        const create = vi.spyOn(FocusTrapFactory.prototype, 'create');
        const { fixture, host, panel, pane } = trappedPanel('<button>Inside</button>');
        const trap = create.mock.results[0].value;
        const destroy = vi.spyOn(trap, 'destroy');
        expect(create).toHaveBeenCalledWith(pane, true);
        expect(trap.hasAttached()).toBe(false);
        host.overlay.close();
        expect(destroy).toHaveBeenCalledOnce();
        expect(document.activeElement).toBe(host.trigger().nativeElement);
        host.overlay.open({ trigger: host.trigger().nativeElement, element: panel });
        const button = panel.querySelector('button')!;
        button.focus();
        expect(tab(button).defaultPrevented).toBe(true);
        expect(create).toHaveBeenCalledTimes(2);
        const reopenedDestroy = vi.spyOn(create.mock.results[1].value, 'destroy');
        fixture.destroy();
        expect(reopenedDestroy).toHaveBeenCalledOnce();
        expect(host.overlay.isOpen()).toBe(false);
        expect(document.querySelector('.cdk-focus-trap-anchor')).toBeNull();
    });

    it('cancels pending positioning and custom initial focus on close and destruction', () => {
        const frames: FrameRequestCallback[] = [];
        vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(callback => frames.push(callback));
        const cancel = vi.spyOn(globalThis, 'cancelAnimationFrame');
        const initialFocus = vi.fn(() => null);
        const { fixture, host, panel } = trappedPanel('<button>Inside</button>', { initialFocus });
        const pendingOnClose = [frames.length - 1, frames.length];
        host.overlay.close();
        pendingOnClose.forEach(id => expect(cancel).toHaveBeenCalledWith(id));
        frames.forEach(frame => frame(0));
        expect(initialFocus).not.toHaveBeenCalled();
        host.overlay.open({ trigger: host.trigger().nativeElement, element: panel });
        const pendingOnDestroy = [frames.length - 1, frames.length];
        fixture.destroy();
        pendingOnDestroy.forEach(id => expect(cancel).toHaveBeenCalledWith(id));
        frames.forEach(frame => frame(0));
        expect(initialFocus).not.toHaveBeenCalled();
    });

    it('preserves custom deferred initial focus', async () => {
        const { host, panel } = trappedPanel('<button>First</button><button tabindex="-1">Custom</button>', {
            initialFocus: () => host.panel().nativeElement.lastElementChild as HTMLElement,
        });
        await vi.waitFor(() => expect(document.activeElement).toBe(panel.lastElementChild));
    });

    it('falls back to CDK initial-focus markers when the custom target is null', async () => {
        const marked = trappedPanel('<button>First</button><button cdkFocusInitial>Marked</button>', {
            initialFocus: () => null,
        });
        await vi.waitFor(() => expect(document.activeElement).toBe(marked.panel.lastElementChild));
        expect(document.querySelector('.cdk-focus-trap-anchor')).toBeNull();
    });

    it('consumes Escape without closing when configured and preserves disabled restoration', () => {
        const { host, panel } = trappedPanel('<button>Inside</button>', { closeOnEscape: false, restoreFocus: false });
        const button = panel.querySelector('button')!;
        button.focus();
        const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
        button.dispatchEvent(escape);
        expect(escape.defaultPrevented).toBe(true);
        expect(host.overlay.isOpen()).toBe(true);
        const focus = vi.spyOn(host.trigger().nativeElement, 'focus');
        host.overlay.close();
        expect(focus).not.toHaveBeenCalled();
    });

    it('preserves the destination focus on outside-pointer dismissal in trapped mode', () => {
        const { host } = trappedPanel('<button>Inside</button>', { closeOnOutsidePointer: 'pointerdown' });
        const elsewhere = host.elsewhere().nativeElement;
        elsewhere.focus();
        pointerDown(elsewhere);
        expect(host.overlay.isOpen()).toBe(false);
        expect(document.activeElement).toBe(elsewhere);
    });

    it('leaves untrapped Tab native and keeps sequential edges closing to page controls', () => {
        const { host, panel } = trappedPanel('<button>First</button><button>Last</button>', {
            trapFocus: false, sequentialFocusEdges: true,
        });
        const first = panel.firstElementChild as HTMLElement;
        const last = panel.lastElementChild as HTMLElement;
        first.focus();
        expect(tab(first).defaultPrevented).toBe(false);
        last.focus();
        expect(tab(last).defaultPrevented).toBe(true);
        expect(host.overlay.isOpen()).toBe(false);
        expect(document.activeElement).toBe(host.elsewhere().nativeElement);
        host.overlay.open({ trigger: host.trigger().nativeElement, element: panel });
        first.focus();
        expect(tab(first, true).defaultPrevented).toBe(true);
        expect(host.overlay.isOpen()).toBe(false);
        expect(document.activeElement).toBe(host.trigger().nativeElement);
    });

    it('leaves both boundaries native when trapping and sequential edges are disabled', () => {
        const { host, panel } = trappedPanel('<button>Only</button>', { trapFocus: false });
        const button = panel.querySelector('button')!;
        button.focus();
        expect(tab(button).defaultPrevented).toBe(false);
        expect(tab(button, true).defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(button);
        expect(host.overlay.isOpen()).toBe(true);
        expect(document.querySelector('.cdk-focus-trap-anchor')).toBeNull();
    });
});

describe('LibOverlayController — direction, positions, onPositionChange', () => {
    afterEach(() => TestBed.resetTestingModule());

    it('opens with the direction and positions passed, and reports the position used', () => {
        const below = { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' } as const;
        const onPositionChange = vi.fn();
        config = { trapFocus: false, initialFocus: 'none', onPositionChange };
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const host = fixture.componentInstance;

        host.overlay.open({
            trigger: host.trigger().nativeElement,
            element: host.panel().nativeElement,
            direction: 'rtl',
            positions: [below],
        });
        host.overlay.updatePosition();

        expect(host.panel().nativeElement.closest('[dir]')?.getAttribute('dir')).toBe('rtl');
        expect(onPositionChange).toHaveBeenCalledWith(below);
    });
});

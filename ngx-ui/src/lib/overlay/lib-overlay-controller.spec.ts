import { Component, type ElementRef, viewChild } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
    readonly nested: LibOverlayController = createLibOverlay({ trapFocus: false });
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
        it('closes on pointerdown outside, without restoring focus or cancelling the click', () => {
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

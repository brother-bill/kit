import { TestBed } from '@angular/core/testing';
import { ApplicationRef, Component, signal } from '@angular/core';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { LibToolTipDirective, type LibTooltipPosition } from './lib-tooltip.directive';

@Component({
    standalone: true,
    imports: [LibToolTipDirective],
    template: `
        <button
            type="button"
            [libTooltip]="message()"
            [libTooltipDisabled]="disabled()"
            [libTooltipPosition]="position()"
            [libTooltipHideDelay]="hideDelay()">
            Trigger
        </button>
        <input aria-label="Elsewhere" />
    `,
})
class HostComponent {
    message = signal('Delete item');
    disabled = signal(false);
    position = signal<LibTooltipPosition>('below');
    hideDelay = signal(100);
}

/** Stands in for a dialog (or any overlay) open beneath the tooltip. */
@Component({ standalone: true, template: 'Underlying overlay' })
class UnderlyingOverlayComponent {}

@Component({
    standalone: true,
    imports: [LibToolTipDirective],
    template: `<button type="button" libTooltip="Later" [libTooltipShowDelay]="500">Trigger</button>`,
})
class DelayedHostComponent {}

@Component({
    standalone: true,
    imports: [LibToolTipDirective],
    template: `<button type="button" libTooltip="Plain">Trigger</button>`,
})
class PlainHostComponent {}

@Component({
    standalone: true,
    imports: [LibToolTipDirective],
    template: `<button type="button" libTooltip="Over a game" libTooltipPassEscape>Trigger</button>`,
})
class PassingHostComponent {}

const bubble = () => document.querySelector('lib-tooltip-content') as HTMLElement | null;

/** The CDK overlay pane holding the bubble (the element the pointer lands on). */
const pane = () => bubble()?.closest('.cdk-overlay-pane') as HTMLElement | null;

const pressEscape = (target: EventTarget) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

const overlayText = () =>
    (document.querySelector('lib-tooltip-content') as HTMLElement | null)?.textContent.trim() ??
    null;

describe('LibToolTipDirective', () => {
    afterEach(() => {
        vi.useRealTimers();
        // Clean up any overlay panes leaked into the document between tests.
        document.querySelectorAll('.cdk-overlay-container').forEach(el => (el.innerHTML = ''));
    });

    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        return { fixture, button };
    };

    it('exposes the message to screen readers via aria-describedby', () => {
        const { button } = setup();
        expect(button.hasAttribute('aria-describedby')).toBe(true);
    });

    it('does not describe the host when disabled', () => {
        const { fixture, button } = setup();
        fixture.componentInstance.disabled.set(true);
        fixture.detectChanges();
        expect(button.hasAttribute('aria-describedby')).toBe(false);
    });

    it('attaches the tooltip bubble on mouseenter and removes it after the default 100 ms hide delay', () => {
        vi.useFakeTimers();
        // No [libTooltipHideDelay] binding: exercise the directive's own default.
        TestBed.configureTestingModule({ imports: [PlainHostComponent] });
        const fixture = TestBed.createComponent(PlainHostComponent);
        fixture.detectChanges();
        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;

        button.dispatchEvent(new MouseEvent('mouseenter'));
        expect(bubble()).not.toBeNull();

        button.dispatchEvent(new MouseEvent('mouseleave'));
        vi.advanceTimersByTime(99);
        expect(bubble()).not.toBeNull();
        vi.advanceTimersByTime(1);
        expect(bubble()).toBeNull();
    });

    it('hides at once on mouseleave when the hide delay is 0', () => {
        const { fixture, button } = setup();
        fixture.componentInstance.hideDelay.set(0);
        fixture.detectChanges();
        button.dispatchEvent(new MouseEvent('mouseenter'));
        button.dispatchEvent(new MouseEvent('mouseleave'));
        expect(bubble()).toBeNull();
    });

    describe('WCAG 1.4.13: hoverable', () => {
        it('lets the bubble receive pointer events', () => {
            const { button } = setup();
            button.dispatchEvent(new MouseEvent('mouseenter'));
            expect(getComputedStyle(bubble()!).pointerEvents).not.toBe('none');
        });

        it('stays open while the pointer moves from the trigger onto the bubble', () => {
            vi.useFakeTimers();
            const { button } = setup();
            button.dispatchEvent(new MouseEvent('mouseenter'));
            button.dispatchEvent(new MouseEvent('mouseleave'));
            pane()!.dispatchEvent(new Event('pointerenter'));

            vi.advanceTimersByTime(1000);
            expect(bubble()).not.toBeNull();
        });

        it('hides after the delay once the pointer leaves the bubble', () => {
            vi.useFakeTimers();
            const { button } = setup();
            button.dispatchEvent(new MouseEvent('mouseenter'));
            button.dispatchEvent(new MouseEvent('mouseleave'));
            pane()!.dispatchEvent(new Event('pointerenter'));
            pane()!.dispatchEvent(new Event('pointerleave'));

            vi.advanceTimersByTime(99);
            expect(bubble()).not.toBeNull();
            vi.advanceTimersByTime(1);
            expect(bubble()).toBeNull();
        });

        it('stays open when the pointer returns from the bubble to the trigger', () => {
            vi.useFakeTimers();
            const { button } = setup();
            button.dispatchEvent(new MouseEvent('mouseenter'));
            button.dispatchEvent(new MouseEvent('mouseleave'));
            pane()!.dispatchEvent(new Event('pointerenter'));
            pane()!.dispatchEvent(new Event('pointerleave'));
            button.dispatchEvent(new MouseEvent('mouseenter'));

            vi.advanceTimersByTime(1000);
            expect(bubble()).not.toBeNull();
        });

        it('hides at once on blur, without waiting for the hide delay', () => {
            const { button } = setup();
            button.dispatchEvent(new FocusEvent('focus'));
            expect(bubble()).not.toBeNull();
            button.dispatchEvent(new FocusEvent('blur'));
            expect(bubble()).toBeNull();
        });
    });

    describe('WCAG 1.4.13: dismissable', () => {
        it('hides on Escape pressed on the focused trigger', () => {
            const { button } = setup();
            button.dispatchEvent(new FocusEvent('focus'));
            expect(bubble()).not.toBeNull();
            pressEscape(button);
            expect(bubble()).toBeNull();
        });

        it('hides a hover-opened bubble on Escape while focus is elsewhere', () => {
            const { fixture, button } = setup();
            const elsewhere = fixture.nativeElement.querySelector('input') as HTMLInputElement;
            elsewhere.focus();
            button.dispatchEvent(new MouseEvent('mouseenter'));
            expect(bubble()).not.toBeNull();

            pressEscape(elsewhere);
            expect(bubble()).toBeNull();
        });

        it('hides on Escape at once, even while the pointer rests on the bubble', () => {
            const { button } = setup();
            button.dispatchEvent(new MouseEvent('mouseenter'));
            pane()!.dispatchEvent(new Event('pointerenter'));
            pressEscape(document.body);
            expect(bubble()).toBeNull();
        });

        it('ignores Escape with a modifier key', () => {
            const { button } = setup();
            button.dispatchEvent(new MouseEvent('mouseenter'));
            document.body.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape', shiftKey: true, bubbles: true }),
            );
            expect(bubble()).not.toBeNull();
        });

        it('closes only the tooltip, not an overlay open beneath it', () => {
            const { button } = setup();
            const underlying = TestBed.inject(Overlay).create();
            underlying.attach(new ComponentPortal(UnderlyingOverlayComponent));
            const underlyingKeys: string[] = [];
            underlying.keydownEvents().subscribe(event => underlyingKeys.push(event.key));

            button.dispatchEvent(new MouseEvent('mouseenter'));
            pressEscape(document.body);
            expect(bubble()).toBeNull();
            expect(underlyingKeys).toEqual([]);

            // With the tooltip gone, the next Escape belongs to the overlay beneath.
            pressEscape(document.body);
            expect(underlyingKeys).toEqual(['Escape']);
            underlying.dispose();
        });

        it('cancels a show still waiting on its delay', () => {
            vi.useFakeTimers();
            TestBed.configureTestingModule({ imports: [DelayedHostComponent] });
            const fixture = TestBed.createComponent(DelayedHostComponent);
            fixture.detectChanges();
            const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;

            button.dispatchEvent(new FocusEvent('focus'));
            pressEscape(button);
            vi.advanceTimersByTime(1000);
            expect(bubble()).toBeNull();
        });
    });

    it('does not attach a bubble when disabled', () => {
        const { fixture, button } = setup();
        fixture.componentInstance.disabled.set(true);
        fixture.detectChanges();
        button.dispatchEvent(new MouseEvent('mouseenter'));
        expect(document.querySelector('lib-tooltip-content')).toBeNull();
    });

    it('renders the current message text in the bubble', () => {
        const { button } = setup();
        button.dispatchEvent(new MouseEvent('mouseenter'));
        // The bubble is an OnPush component attached to the ApplicationRef via the
        // CDK overlay portal; tick() flushes its change detection so text() renders.
        TestBed.inject(ApplicationRef).tick();
        expect(overlayText()).toBe('Delete item');
    });

    it('goes away on a press and stays away until the pointer comes back', () => {
        const { fixture, button } = setup();
        button.dispatchEvent(new Event('mouseenter'));
        fixture.detectChanges();
        expect(overlayText()).toBe('Delete item');
        button.dispatchEvent(new Event('pointerdown'));
        button.dispatchEvent(new Event('focus'));
        expect(bubble()).toBeNull();
        button.dispatchEvent(new Event('mouseleave'));
        button.dispatchEvent(new Event('mouseenter'));
        fixture.detectChanges();
        expect(overlayText()).toBe('Delete item');
    });

    it('does not open from a tap, whose hover and focus follow the press', () => {
        const { button } = setup();
        for (const type of ['pointerdown', 'mouseenter', 'focus']) button.dispatchEvent(new Event(type));
        expect(bubble()).toBeNull();
    });

    it('opens from a press on a control that refuses it, to say why', () => {
        const { fixture, button } = setup();
        button.setAttribute('aria-disabled', 'true');
        for (const type of ['pointerdown', 'focus']) button.dispatchEvent(new Event(type));
        fixture.detectChanges();
        expect(overlayText()).toBe('Delete item');
    });

    it('lets Escape through to the page when asked, and still goes away', () => {
        TestBed.configureTestingModule({ imports: [PassingHostComponent] });
        const fixture = TestBed.createComponent(PassingHostComponent);
        fixture.detectChanges();
        const heard = vi.fn();
        document.addEventListener('keydown', heard);
        const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
        button.dispatchEvent(new Event('mouseenter'));
        expect(bubble()).not.toBeNull();
        pressEscape(document.body);
        document.removeEventListener('keydown', heard);
        expect(bubble()).toBeNull();
        expect(heard).toHaveBeenCalledOnce();
    });
});

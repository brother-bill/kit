import { TestBed } from '@angular/core/testing';
import { ApplicationRef, Component, signal } from '@angular/core';
import { describe, it, expect, afterEach } from 'vitest';
import { LibToolTipDirective, type LibTooltipPosition } from './lib-tooltip.directive';

@Component({
    standalone: true,
    imports: [LibToolTipDirective],
    template: `
        <button
            type="button"
            [libTooltip]="message()"
            [libTooltipDisabled]="disabled()"
            [libTooltipPosition]="position()">
            Trigger
        </button>
    `,
})
class HostComponent {
    message = signal('Delete item');
    disabled = signal(false);
    position = signal<LibTooltipPosition>('below');
}

const overlayText = () =>
    (document.querySelector('lib-tooltip-content') as HTMLElement | null)?.textContent?.trim() ??
    null;

describe('LibToolTipDirective', () => {
    afterEach(() => {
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

    it('attaches the tooltip bubble on mouseenter and removes it on mouseleave', () => {
        const { button } = setup();
        button.dispatchEvent(new MouseEvent('mouseenter'));
        expect(document.querySelector('lib-tooltip-content')).not.toBeNull();

        button.dispatchEvent(new MouseEvent('mouseleave'));
        expect(document.querySelector('lib-tooltip-content')).toBeNull();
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
});

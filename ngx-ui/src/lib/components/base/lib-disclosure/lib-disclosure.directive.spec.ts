import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { LibDisclosureDirective } from './lib-disclosure.directive';

@Component({
    standalone: true,
    imports: [LibDisclosureDirective],
    template: `
        <details libDisclosure>
            <summary>What is a lease?</summary>
            <p class="body">A hold on a capability.</p>
        </details>
    `,
})
class HostComponent {}

/**
 * jsdom exercises the JS fallback path by construction: `CSS.supports`
 * rejects `selector(::details-content)`, and `Element.animate` does not exist,
 * so LibMotionService.animate returns null and the directive lands each toggle
 * in its final state immediately. The animated cases stub `animate` on the
 * element to control finish timing by hand.
 */
describe('LibDisclosureDirective', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    const setup = () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const details = fixture.nativeElement.querySelector('details') as HTMLDetailsElement;
        const summary = fixture.nativeElement.querySelector('summary') as HTMLElement;
        const click = (target: Element) =>
            target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        return { fixture, details, summary, click };
    };

    it('applies the lib-disclosure class to the host', () => {
        const { details } = setup();
        expect(details.classList.contains('lib-disclosure')).toBe(true);
    });

    it('toggles open on summary activation (fallback path, no WAAPI)', () => {
        const { details, summary, click } = setup();
        expect(details.open).toBe(false);

        click(summary);
        expect(details.open).toBe(true);

        click(summary);
        expect(details.open).toBe(false);
    });

    it.each([false, true])(
        'leaves keyboard default actions to the browser (CSS animation: %s)',
        cssAnimated => {
            vi.stubGlobal('CSS', { supports: () => cssAnimated });
            const { details, summary } = setup();
            summary.focus();

            for (const key of ['Enter', ' ']) {
                for (const type of ['keydown', 'keyup']) {
                    const event = new KeyboardEvent(type, { key, bubbles: true, cancelable: true });
                    summary.dispatchEvent(event);
                    expect(event.defaultPrevented).toBe(false);
                }
            }

            // Untrusted key events have no native summary default action.
            // Trusted Enter/Space activation is covered by KeyboardOperation
            // through the Storybook browser runner, not simulated clicks here.
            expect(details.open).toBe(false);
            expect(document.activeElement).toBe(summary);
        },
    );

    it('ignores clicks that are not on this element’s own summary', () => {
        const { fixture, details, click } = setup();
        const body = fixture.nativeElement.querySelector('.body') as HTMLElement;

        click(body);
        expect(details.open).toBe(false);
    });

    it('keeps `open` (summary reachable, content rendered) until the close animation finishes', () => {
        const { details, summary, click } = setup();

        interface FakeAnimation {
            onfinish: (() => void) | null;
            cancel: () => void;
        }
        const animations: FakeAnimation[] = [];
        (details as unknown as { animate: () => FakeAnimation }).animate = () => {
            const animation: FakeAnimation = { onfinish: null, cancel: vi.fn() };
            animations.push(animation);
            return animation;
        };

        click(summary); // open
        expect(details.open).toBe(true);
        animations[0].onfinish?.();

        click(summary); // begin closing
        expect(details.open).toBe(true);
        expect(details.style.overflow).toBe('clip');

        animations[1].onfinish?.();
        expect(details.open).toBe(false);
        expect(details.style.overflow).toBe('');
    });

    it('re-toggling mid-close cancels the animation and re-expands', () => {
        const { details, summary, click } = setup();

        interface FakeAnimation {
            onfinish: (() => void) | null;
            cancel: ReturnType<typeof vi.fn>;
        }
        const animations: FakeAnimation[] = [];
        (details as unknown as { animate: () => FakeAnimation }).animate = () => {
            const animation: FakeAnimation = { onfinish: null, cancel: vi.fn() };
            animations.push(animation);
            return animation;
        };

        click(summary); // open
        animations[0].onfinish?.();

        click(summary); // begin closing — open stays true while it runs
        click(summary); // reverse: expand again

        expect(animations[1].cancel).toHaveBeenCalled();
        animations[2].onfinish?.();
        expect(details.open).toBe(true);
    });

    it('leaves activation entirely to the browser when CSS can animate ::details-content', () => {
        // This jsdom has no global CSS object; provide one that claims support.
        vi.stubGlobal('CSS', { supports: () => true });
        const { summary } = setup();

        const event = new MouseEvent('click', { bubbles: true, cancelable: true });
        summary.dispatchEvent(event);

        // Not preventDefault-ed: the native toggle (and the CSS transition
        // riding on it) owns the interaction.
        expect(event.defaultPrevented).toBe(false);
    });
});

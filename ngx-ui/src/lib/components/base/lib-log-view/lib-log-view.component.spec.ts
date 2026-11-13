import { TestBed } from '@angular/core/testing';
import { Component, signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { CdkVirtualScrollViewport } from '@angular/cdk/scrolling';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { LibLogViewComponent, type LibLogLine } from './lib-log-view.component';

@Component({
    standalone: true,
    imports: [LibLogViewComponent],
    template: `<lib-log-view
        [lines]="lines()"
        [label]="label()"
        [lineNumbers]="lineNumbers()"
        [minLines]="minLines()" />`,
})
class HostComponent {
    lines = signal<LibLogLine[]>([
        { id: 1, text: 'pnpm exec eslint .' },
        { id: 2, text: 'warning: unused import', tone: 'error' },
        { id: 3, text: '[runner] lease acquired', tone: 'muted' },
        { id: 4, text: 'done in 3.2s', tone: 'accent' },
    ]);
    label = signal('Job #244 log');
    lineNumbers = signal(false);
    minLines = signal(0);
}

describe('LibLogViewComponent', () => {
    let writeText: ReturnType<typeof vi.fn>;

    beforeEach(() => {
        writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
            value: { writeText },
            configurable: true,
        });
    });

    const setup = async () => {
        TestBed.configureTestingModule({ imports: [HostComponent] });
        const fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        const element = fixture.nativeElement as HTMLElement;
        // jsdom has no layout, so the viewport measures itself at 0px and the
        // virtual-for renders nothing. Pretend it is 400px tall and re-run the
        // range calculation so rows actually reach the DOM. The re-render is
        // scheduled, hence the settle before querying.
        const viewport = fixture.debugElement.query(By.directive(CdkVirtualScrollViewport))
            .componentInstance as CdkVirtualScrollViewport;
        vi.spyOn(viewport, 'getViewportSize').mockReturnValue(400);
        viewport.checkViewportSize();
        // Two settle rounds: the range lands first, the virtual-for renders next.
        for (let i = 0; i < 2; i++) {
            await fixture.whenStable();
            fixture.detectChanges();
        }
        return {
            fixture,
            host: fixture.componentInstance,
            component: fixture.debugElement.query(By.directive(LibLogViewComponent))
                .componentInstance as LibLogViewComponent,
            viewport,
            viewportEl: () => element.querySelector('cdk-virtual-scroll-viewport') as HTMLElement,
            renderedLines: () =>
                [...element.querySelectorAll('.lib-log-view__line')] as HTMLElement[],
            resumeButton: () => element.querySelector('.lib-log-view__resume') as HTMLElement | null,
            copyButton: () =>
                [...element.querySelectorAll('.lib-log-view__bar button')].at(-1) as HTMLElement,
            fields: () =>
                [...element.querySelectorAll('.lib-log-view__field')] as HTMLInputElement[],
            status: () => element.querySelector('.lib-log-view__status') as HTMLElement,
        };
    };

    /** Drive the scroll-position handler with a faked distance-from-bottom. */
    const scrollWithOffset = (
        viewport: CdkVirtualScrollViewport,
        viewportEl: HTMLElement,
        bottomOffset: number,
    ) => {
        vi.spyOn(viewport, 'measureScrollOffset').mockReturnValue(bottomOffset);
        viewportEl.dispatchEvent(new Event('scroll'));
    };

    it('names the region and mutes the implicit live-ness of role="log"', async () => {
        const { viewportEl } = await setup();
        const el = viewportEl();
        expect(el.getAttribute('role')).toBe('log');
        expect(el.getAttribute('aria-live')).toBe('off');
        expect(el.getAttribute('aria-label')).toBe('Job #244 log');
        // A scrollable region must be keyboard-reachable to be scrollable at all.
        expect(el.getAttribute('tabindex')).toBe('0');
    });

    it('splits an entry with embedded newlines into rows, so no row outgrows its slot', async () => {
        const { fixture, host } = await setup();
        host.lines.set([{ id: 1, text: 'first\nsecond\nthird' }, { id: 2, text: 'fourth' }]);
        fixture.detectChanges();
        const count = fixture.nativeElement.querySelector('.lib-log-view__count') as HTMLElement;
        expect(count.textContent).toContain('4 lines');
    });

    it('keeps line numbers out of the text layer entirely', async () => {
        const { fixture, host, renderedLines } = await setup();
        host.lineNumbers.set(true);
        fixture.detectChanges();
        const lines = renderedLines();
        expect(lines.length).toBeGreaterThan(0);
        // The number lives in a data attribute rendered via CSS content —
        // never in the DOM text, so selection and copy cannot pick it up.
        expect(lines[0].getAttribute('data-line')).toBe('1');
        expect(lines[0].textContent).toBe('pnpm exec eslint .');

        host.lineNumbers.set(false);
        fixture.detectChanges();
        expect(renderedLines()[0]?.hasAttribute('data-line')).toBe(false);
    });

    it('carries each tone as a data attribute, styled with more than color', async () => {
        const { renderedLines } = await setup();
        const tones = renderedLines().map(l => l.getAttribute('data-tone'));
        expect(tones.slice(0, 4)).toEqual(['default', 'error', 'muted', 'accent']);
    });

    it('copies the whole log as plain text when no range is set', async () => {
        const { copyButton } = await setup();
        copyButton().click();
        await Promise.resolve();
        expect(writeText).toHaveBeenCalledWith(
            'pnpm exec eslint .\nwarning: unused import\n[runner] lease acquired\ndone in 3.2s',
        );
    });

    it('copies only the from/to slice, clamped and order-normalized', async () => {
        const { fixture, fields, copyButton } = await setup();
        const [from, to] = fields();
        // Reversed on purpose: 3 down to 2 must mean lines 2–3.
        from.value = '3';
        from.dispatchEvent(new Event('input'));
        to.value = '2';
        to.dispatchEvent(new Event('input'));
        fixture.detectChanges();

        expect(copyButton().textContent).toContain('Copy lines 2–3');
        copyButton().click();
        await Promise.resolve();
        expect(writeText).toHaveBeenCalledWith('warning: unused import\n[runner] lease acquired');
    });

    it('announces the copy through the status region, not the log', async () => {
        const { fixture, copyButton, status } = await setup();
        copyButton().click();
        await Promise.resolve();
        await new Promise(resolve => setTimeout(resolve));
        fixture.detectChanges();
        expect(status().getAttribute('role')).toBe('status');
        expect(status().textContent).toContain('Copied 4 lines.');
    });

    it('detaches when scrolled away from the tail and counts what arrives while paused', async () => {
        const { fixture, host, component, viewport, viewportEl, resumeButton } = await setup();
        expect(component.following()).toBe(true);
        expect(resumeButton()).toBeNull();

        scrollWithOffset(viewport, viewportEl(), 400);
        fixture.detectChanges();
        expect(component.following()).toBe(false);
        expect(resumeButton()).not.toBeNull();

        host.lines.update(lines => [
            ...lines,
            { id: 5, text: 'five' },
            { id: 6, text: 'six' },
        ]);
        fixture.detectChanges();
        expect(resumeButton()!.textContent).toContain('2 new');
    });

    it('reattaches when the user scrolls back to the bottom themselves', async () => {
        const { fixture, component, viewport, viewportEl, resumeButton } = await setup();
        scrollWithOffset(viewport, viewportEl(), 400);
        fixture.detectChanges();
        expect(component.following()).toBe(false);

        scrollWithOffset(viewport, viewportEl(), 0);
        fixture.detectChanges();
        expect(component.following()).toBe(true);
        expect(resumeButton()).toBeNull();
    });

    it('reattaches through the jump control', async () => {
        const { fixture, component, viewport, viewportEl, resumeButton } = await setup();
        scrollWithOffset(viewport, viewportEl(), 400);
        fixture.detectChanges();

        resumeButton()!.click();
        fixture.detectChanges();
        expect(component.following()).toBe(true);
        expect(resumeButton()).toBeNull();
    });

    it('fills the range from line clicks: click anchors, shift-click extends', async () => {
        const { fixture, renderedLines, fields, copyButton } = await setup();
        const lines = renderedLines();
        lines[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
        fixture.detectChanges();
        expect(fields()[0].value).toBe('2');
        expect(fields()[1].value).toBe('2');

        lines[3].dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }));
        fixture.detectChanges();
        expect(fields()[1].value).toBe('4');
        expect(copyButton().textContent).toContain('Copy lines 2–4');
        expect(
            renderedLines().filter(l => l.classList.contains('is-selected')),
        ).toHaveLength(3);
    });

    it('floors the view at minLines rows only when asked (layout itself is the stories\' to check)', async () => {
        const { fixture, host } = await setup();
        const view = (fixture.nativeElement as HTMLElement).querySelector('lib-log-view') as HTMLElement;
        // Unset: nothing changes for a view that may shrink to nothing.
        expect(view.classList.contains('lib-log-view--min-lines')).toBe(false);
        expect(view.style.getPropertyValue('--lib-log-view-min-lines')).toBe('');

        host.minLines.set(3);
        fixture.detectChanges();
        expect(view.classList.contains('lib-log-view--min-lines')).toBe(true);
        expect(view.style.getPropertyValue('--lib-log-view-min-lines')).toBe('3');

        host.minLines.set(0);
        fixture.detectChanges();
        expect(view.classList.contains('lib-log-view--min-lines')).toBe(false);
        expect(view.style.getPropertyValue('--lib-log-view-min-lines')).toBe('');
    });

    it('shows the empty label when there is nothing yet', async () => {
        const { fixture, host } = await setup();
        host.lines.set([]);
        fixture.detectChanges();
        const empty = fixture.nativeElement.querySelector('.lib-log-view__empty') as HTMLElement;
        expect(empty.textContent).toContain('No output yet.');
    });
});

import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';
import { LIB_GAME_SCROLL_STRIP_PAGE, LibGameScrollStripComponent } from './lib-game-scroll-strip.component';

@Component({
    standalone: true,
    imports: [LibGameScrollStripComponent, LibGameButtonDirective],
    template: `
        <lib-game-scroll-strip prevLabel="Back" nextLabel="On">
            <span class="venue">Venue</span>
            <span class="lib-game-scroll-strip__grow"></span>
            @for (b of buttons(); track b) {
                <button libGameBtn variant="secondary" [attr.data-b]="b">{{ b }}</button>
            }
        </lib-game-scroll-strip>
    `,
})
class HostComponent {
    readonly buttons = signal(['Kit', 'Log', 'How to play']);
}

/**
 * jsdom lays nothing out, so each test states the geometry: the strip's
 * width, the items' (the track's) width, and where the viewport is scrolled.
 */
interface Geometry {
    host: number;
    track: number;
    viewport: number;
    scrollLeft?: number;
}

describe('LibGameScrollStripComponent', () => {
    let fixture: ComponentFixture<HostComponent>;
    let root: HTMLElement;
    let strip: LibGameScrollStripComponent;

    const el = <T extends Element = HTMLElement>(selector: string) => root.querySelector(selector) as T;
    const prev = () => el<HTMLButtonElement>('[data-lib-scroll-strip-prev]');
    const next = () => el<HTMLButtonElement>('[data-lib-scroll-strip-next]');
    const viewport = () => el('.lib-game-scroll-strip__viewport');

    function layout(g: Geometry): void {
        const set = (node: HTMLElement, prop: string, value: number) =>
            Object.defineProperty(node, prop, { configurable: true, value });
        set(el('lib-game-scroll-strip'), 'clientWidth', g.host);
        set(el('.lib-game-scroll-strip__track'), 'offsetWidth', g.track);
        set(viewport(), 'clientWidth', g.viewport);
        set(viewport(), 'scrollWidth', Math.max(g.track, g.viewport));
        // jsdom's scrollLeft is a stub that stays 0: give it a value that holds.
        Object.defineProperty(viewport(), 'scrollLeft', { configurable: true, writable: true, value: g.scrollLeft ?? 0 });
        strip.measure();
        fixture.detectChanges();
    }

    beforeEach(() => {
        fixture = TestBed.createComponent(HostComponent);
        fixture.detectChanges();
        root = fixture.nativeElement as HTMLElement;
        strip = fixture.debugElement.children[0]!.componentInstance as LibGameScrollStripComponent;
    });

    afterEach(() => vi.restoreAllMocks());

    it('projects its items into one scrolling track', () => {
        const track = el('.lib-game-scroll-strip__track');
        expect(track.parentElement).toBe(viewport());
        expect(track.querySelectorAll('button').length).toBe(3);
        expect(track.querySelector('.venue')).not.toBeNull();
    });

    it('shows no arrows while everything fits', () => {
        layout({ host: 1000, track: 1000, viewport: 1000 });
        expect(strip.overflows()).toBe(false);
        expect(prev().hidden).toBe(true);
        expect(next().hidden).toBe(true);
        expect(el('lib-game-scroll-strip').classList).not.toContain('lib-game-scroll-strip--overflows');
    });

    it('shows both arrows when the items are wider, the one at the edge disabled', () => {
        layout({ host: 360, track: 900, viewport: 300 });
        expect(prev().hidden).toBe(false);
        expect(next().hidden).toBe(false);
        expect(prev().disabled).toBe(true);
        expect(next().disabled).toBe(false);

        layout({ host: 360, track: 900, viewport: 300, scrollLeft: 300 });
        expect(prev().disabled).toBe(false);
        expect(next().disabled).toBe(false);

        layout({ host: 360, track: 900, viewport: 300, scrollLeft: 600 });
        expect(prev().disabled).toBe(false);
        expect(next().disabled).toBe(true);
    });

    it('measures against its whole width, so arrows do not stay up once the items fit again', () => {
        // The items fit the strip, but not the viewport the arrows narrowed.
        layout({ host: 360, track: 340, viewport: 300 });
        expect(strip.overflows()).toBe(false);
        expect(next().hidden).toBe(true);
    });

    it('pages by most of the visible width, each way', () => {
        layout({ host: 360, track: 900, viewport: 300, scrollLeft: 300 });
        const scrollBy = vi.fn();
        (viewport() as HTMLElement & { scrollBy: unknown }).scrollBy = scrollBy;
        next().click();
        expect(scrollBy).toHaveBeenLastCalledWith(
            expect.objectContaining({ left: 300 * LIB_GAME_SCROLL_STRIP_PAGE }),
        );
        prev().click();
        expect(scrollBy).toHaveBeenLastCalledWith(
            expect.objectContaining({ left: -300 * LIB_GAME_SCROLL_STRIP_PAGE }),
        );
    });

    it('keeps the arrows out of the tab order and the accessibility tree, and never takes focus with them', () => {
        for (const arrow of [prev(), next()]) {
            expect(arrow.getAttribute('tabindex')).toBe('-1');
            expect(arrow.getAttribute('aria-hidden')).toBe('true');
            expect(arrow.classList).toContain('lib-game-btn');
            const down = new Event('pointerdown', { bubbles: true, cancelable: true });
            arrow.dispatchEvent(down);
            expect(down.defaultPrevented).toBe(true);
        }
        expect(prev().title).toBe('Back');
        expect(next().title).toBe('On');
    });

    it('scrolls a focused item that is out of view fully into the strip, and only the strip', () => {
        layout({ host: 360, track: 900, viewport: 300, scrollLeft: 0 });
        const v = viewport();
        const rect = (left: number, width: number) =>
            ({ left, right: left + width, width, top: 0, bottom: 10, height: 10, x: left, y: 0 }) as DOMRect;
        vi.spyOn(v, 'getBoundingClientRect').mockReturnValue(rect(30, 300));
        const howTo = el<HTMLButtonElement>('[data-b="How to play"]');
        // 250px past the viewport's start and 100 wide: its end is 50 out.
        vi.spyOn(howTo, 'getBoundingClientRect').mockReturnValue(rect(280, 100));
        howTo.focus({ preventScroll: true });
        expect(v.scrollLeft).toBe(50);
    });

    it('follows items that come and go', () => {
        layout({ host: 1000, track: 1000, viewport: 1000 });
        fixture.componentInstance.buttons.set(['Kit', 'Log', 'How to play', 'Resume', 'Items', 'Leave']);
        fixture.detectChanges();
        expect(el('.lib-game-scroll-strip__track').querySelectorAll('button').length).toBe(6);
        layout({ host: 1000, track: 1600, viewport: 940 });
        expect(next().hidden).toBe(false);
    });
});

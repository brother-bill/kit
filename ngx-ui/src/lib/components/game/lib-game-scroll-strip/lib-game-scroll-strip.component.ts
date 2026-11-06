import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    type ElementRef,
    ViewEncapsulation,
    afterNextRender,
    inject,
    input,
    signal,
    viewChild,
} from '@angular/core';
import { LibMotionService } from '../../../services/motion/lib-motion.service';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';

/** How much of the visible width one arrow press pages by. */
export const LIB_GAME_SCROLL_STRIP_PAGE = 0.8;

/**
 * A one-line strip of items (a HUD's header bar, a row of chips or tabs)
 * that never clips or overlaps what it holds: when the items are wider than
 * the box, the strip scrolls sideways and a small arrow button appears at
 * each end to page it. When everything fits, there are no arrows and the
 * strip lays out like a plain flex row, so a wide screen is unchanged.
 *
 * - **Items keep their size.** Every projected item is `flex: none`: a strip
 *   that runs out of room scrolls rather than squeezing a label to an
 *   ellipsis or wrapping it to a second line. An item that should take the
 *   free space when there is some (a spacer pushing the rest to the end)
 *   opts in with the `lib-game-scroll-strip__grow` class.
 * - **Keyboard and controller: focus is the scroll.** Tab, a d-pad walk or a
 *   script's `focus()` (even with `preventScroll`) on an item that is out of
 *   view scrolls the strip, and only the strip, until the item is fully in
 *   it. So the arrows are not tab stops: they are `tabindex="-1"` and
 *   hidden from assistive tech, a pointer's shortcut to what focus already
 *   reaches, and pressing one never moves focus (a mouse click on a button
 *   would otherwise focus it and paint the game ring on it).
 * - **Touch**: the strip is a native horizontal scroller, so a swipe works
 *   as well as the arrows.
 * - **The arrows** are `libGameBtn` ghost buttons. At the start or the end
 *   the arrow for that way is disabled rather than removed, so paging never
 *   reflows the strip. They page by {@link LIB_GAME_SCROLL_STRIP_PAGE} of
 *   the visible width, smoothly unless motion is reduced.
 * - **Right to left**: the arrows and the paging follow the inline
 *   direction (`scrollLeft` runs negative from the start edge in RTL).
 *
 * Layout and look are custom properties, set on the host by the consumer:
 *
 *   --lib-game-scroll-strip-gap          (between items; default 0.5em)
 *   --lib-game-scroll-strip-arrow-width  (default 1.75em)
 *   --lib-game-scroll-strip-arrow-gap    (between an arrow and the items;
 *                                         default 0.25em)
 *   --lib-game-scroll-strip-padding      (inside the scroller, so a focus
 *                                         ring at either end is not cut;
 *                                         default 0)
 *
 * The host is a flex row that fills its container's height; give it the
 * height (or put it in a box that has one). Its width is the container's,
 * never its items' (the scroller is `contain: inline-size`), so put it where
 * a width is given (a flex item that grows, a block, a grid cell), not in a
 * shrink-to-fit box, where it would have no room at all.
 *
 * @example
 * ```html
 * <header class="topbar">
 *   <lib-game-scroll-strip prevLabel="Scroll back" nextLabel="Scroll on">
 *     <span>Bout 3 of 6</span>
 *     <span class="lib-game-scroll-strip__grow"></span>
 *     <button libGameBtn variant="secondary">Kit (K)</button>
 *     <button libGameBtn variant="secondary">Log (L)</button>
 *   </lib-game-scroll-strip>
 * </header>
 * ```
 */
@Component({
    selector: 'lib-game-scroll-strip',
    standalone: true,
    exportAs: 'libGameScrollStrip',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibGameButtonDirective],
    template: `
        <button
            type="button"
            libGameBtn
            variant="ghost"
            class="lib-game-scroll-strip__arrow lib-game-scroll-strip__arrow--prev"
            tabindex="-1"
            aria-hidden="true"
            data-lib-scroll-strip-prev
            [hidden]="!overflows()"
            [disabled]="!moreBefore()"
            [title]="prevLabel()"
            (pointerdown)="$event.preventDefault()"
            (click)="page(-1)">
            <svg viewBox="0 0 8 12" focusable="false"><path d="M6 1 1 6l5 5" /></svg>
        </button>
        <div
            #viewport
            class="lib-game-scroll-strip__viewport"
            (scroll)="measure()"
            (focusin)="reveal($event)">
            <div #track class="lib-game-scroll-strip__track">
                <ng-content />
            </div>
        </div>
        <button
            type="button"
            libGameBtn
            variant="ghost"
            class="lib-game-scroll-strip__arrow lib-game-scroll-strip__arrow--next"
            tabindex="-1"
            aria-hidden="true"
            data-lib-scroll-strip-next
            [hidden]="!overflows()"
            [disabled]="!moreAfter()"
            [title]="nextLabel()"
            (pointerdown)="$event.preventDefault()"
            (click)="page(1)">
            <svg viewBox="0 0 8 12" focusable="false"><path d="M2 1l5 5-5 5" /></svg>
        </button>
    `,
    styles: `
        .lib-game-scroll-strip {
            display: flex;
            align-items: stretch;
            min-width: 0;
            gap: var(--lib-game-scroll-strip-arrow-gap, 0.25em);
        }
        .lib-game-scroll-strip__viewport {
            flex: 1 1 auto;
            min-width: 0;
            display: flex;
            overflow-x: auto;
            overflow-y: hidden;
            overscroll-behavior-x: contain;
            /* Its width is its container's, never its items': without this a
               strip in an auto-sized box (a grid track, a flex row without
               min-width: 0) grows to fit them instead of scrolling. */
            contain: inline-size;
            scrollbar-width: none;
            /* What focus scrolling and the reveal leave clear at each end. */
            scroll-padding-inline: var(--lib-game-scroll-strip-padding, 0);
        }
        .lib-game-scroll-strip__viewport::-webkit-scrollbar {
            display: none;
        }
        .lib-game-scroll-strip__track {
            display: flex;
            align-items: center;
            flex: none;
            box-sizing: border-box;
            /* At least the box, so a grow item fills it when the items fit;
               exactly the items when they do not, which is what overflows. */
            min-width: 100%;
            padding-inline: var(--lib-game-scroll-strip-padding, 0);
            gap: var(--lib-game-scroll-strip-gap, 0.5em);
        }
        .lib-game-scroll-strip__track > * {
            flex: none;
        }
        .lib-game-scroll-strip__track > .lib-game-scroll-strip__grow {
            flex: 1 0 0;
        }
        .lib-game-btn.lib-game-scroll-strip__arrow {
            flex: none;
            align-self: center;
            width: var(--lib-game-scroll-strip-arrow-width, 1.75em);
            min-width: 0;
            height: 100%;
            min-height: 0;
            padding: 0;
            justify-content: center;
        }
        .lib-game-scroll-strip__arrow[hidden] {
            display: none;
        }
        .lib-game-scroll-strip__arrow svg {
            width: 0.6em;
            height: 0.9em;
            fill: none;
            stroke: currentColor;
            stroke-width: 2;
            stroke-linecap: square;
            pointer-events: none;
        }
        .lib-game-scroll-strip__arrow:disabled {
            opacity: 0.35;
        }
    `,
    host: {
        class: 'lib-game-scroll-strip',
        '[class.lib-game-scroll-strip--overflows]': 'overflows()',
    },
})
export class LibGameScrollStripComponent {
    private readonly motion = inject(LibMotionService);

    /** The back arrow's tooltip (it is hidden from assistive tech: focus already scrolls the strip). */
    readonly prevLabel = input('Scroll back');
    /** The forward arrow's tooltip. */
    readonly nextLabel = input('Scroll on');

    private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
    private readonly track = viewChild.required<ElementRef<HTMLElement>>('track');

    /** The items are wider than the strip, so it scrolls and shows its arrows. */
    readonly overflows = signal(false);
    /** There is something out of view before the start of what shows. */
    readonly moreBefore = signal(false);
    /** …and after its end. */
    readonly moreAfter = signal(false);

    constructor() {
        afterNextRender(() => this.measure());
        if (typeof ResizeObserver === 'undefined') return;
        // The box (a rotated phone, a resized window) and the items (one
        // appears, a label changes) can each start or end the overflow
        // without a scroll.
        const observer = new ResizeObserver(() => this.measure());
        afterNextRender(() => {
            observer.observe(this.viewport().nativeElement);
            observer.observe(this.track().nativeElement);
        });
        inject(DestroyRef).onDestroy(() => observer.disconnect());
    }

    /** Re-read the overflow and the scroll position. */
    measure(): void {
        const viewport = this.viewport().nativeElement;
        const track = this.track().nativeElement;
        // Against the strip's whole width, arrows included, not the
        // viewport's: the arrows take room when they show, and measuring
        // the narrowed viewport would keep them up after the items shrank
        // back to fitting.
        const host = viewport.parentElement ?? viewport;
        const overflows = track.offsetWidth > host.clientWidth + 1;
        this.overflows.set(overflows);
        // |scrollLeft|: it runs negative from the start edge in RTL.
        const scrolled = Math.abs(viewport.scrollLeft);
        const room = viewport.scrollWidth - viewport.clientWidth;
        this.moreBefore.set(overflows && scrolled > 1);
        this.moreAfter.set(overflows && scrolled < room - 1);
    }

    /** Page the strip one way: -1 back towards the start, 1 on towards the end. */
    page(direction: -1 | 1): void {
        const viewport = this.viewport().nativeElement;
        const rtl = getComputedStyle(viewport).direction === 'rtl';
        viewport.scrollBy({
            left: direction * (rtl ? -1 : 1) * viewport.clientWidth * LIB_GAME_SCROLL_STRIP_PAGE,
            behavior: this.motion.enabled() ? 'smooth' : 'auto',
        });
    }

    /**
     * Bring the item focus just moved to fully into view, scrolling only the
     * strip. The browser's own focus scroll usually has already, but not
     * after `focus({ preventScroll: true })`, and it would also scroll every
     * scrolling ancestor (a whole HUD sideways) to get there.
     */
    reveal(event: FocusEvent): void {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        const viewport = this.viewport().nativeElement;
        if (viewport.scrollWidth <= viewport.clientWidth) return;
        // Layout px, not client rects: a transformed ancestor (a HUD drawn
        // at a design scale) scales rects but not scrollLeft.
        const ratio = viewport.getBoundingClientRect().width / viewport.clientWidth || 1;
        const pad = parseFloat(getComputedStyle(viewport).scrollPaddingInlineStart) || 0;
        const box = viewport.getBoundingClientRect();
        const at = target.getBoundingClientRect();
        const start = (at.left - box.left) / ratio;
        const end = (at.right - box.left) / ratio;
        let delta = 0;
        if (start < pad) delta = start - pad;
        else if (end > viewport.clientWidth - pad) delta = end - (viewport.clientWidth - pad);
        if (Math.abs(delta) > 0.5) viewport.scrollLeft += delta;
        this.measure();
    }
}

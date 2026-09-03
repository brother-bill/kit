import { Directive, ElementRef, inject, DestroyRef } from '@angular/core';
import { LibMotionService } from '../../../services/motion/lib-motion.service';

/**
 * Animation and consistent chrome for a native `<details>`/`<summary>`,
 * without wrapping it.
 *
 * The native element already carries the semantics — keyboard operation,
 * screen-reader announcement, find-in-page auto-expansion and the open/close
 * state itself — so this directive adds only what should be consistent
 * everywhere: the summary chrome (marker, focus ring, hit area) and a motion
 * spec for opening and closing. No extra DOM is introduced.
 *
 * ```html
 * <details libDisclosure>
 *   <summary>What is a lease?</summary>
 *   <p>...</p>
 * </details>
 * ```
 *
 * How it animates:
 * - Where the browser supports `::details-content` and
 *   `interpolate-size: allow-keywords` (Chromium), the open/close transition is
 *   pure CSS in the directive stylesheet, driven by the `--ui-motion-*` tokens.
 *   The directive does nothing on click, so every native path (find-in-page,
 *   programmatic `open`) animates too.
 * - Elsewhere the directive intercepts summary activation and runs the same
 *   motion spec through {@link LibMotionService.animate}, which resolves the
 *   tokens against this element — so a reduced-motion subtree
 *   (`data-ui-motion="reduced"`) collapses to 1ms without any media query here.
 *
 * Closing keeps `open` set until the animation finishes, so the content is
 * never cut off mid-animation and the summary stays reachable throughout.
 *
 * Chrome lives in `lib-disclosure.directive.scss`, emitted globally by
 * `styles/_components.scss` → `components()` (directives cannot use styleUrl).
 */
@Directive({
    selector: 'details[libDisclosure]',
    standalone: true,
    host: {
        class: 'lib-disclosure',
        '(click)': 'onClick($event)',
    },
})
export class LibDisclosureDirective {
    private readonly motion = inject(LibMotionService);
    private readonly details = inject<ElementRef<HTMLDetailsElement>>(ElementRef).nativeElement;

    /**
     * `true` when the stylesheet's `::details-content` transition can carry the
     * whole animation, making the JS fallback unnecessary.
     */
    private readonly cssAnimated =
        typeof CSS !== 'undefined' &&
        typeof CSS.supports === 'function' &&
        CSS.supports('selector(::details-content)') &&
        CSS.supports('interpolate-size', 'allow-keywords');

    /** In-flight fallback animation, if any — cancelled by a re-toggle. */
    private animation: Animation | null = null;

    /** Direction of the in-flight animation; meaningless while `animation` is null. */
    private expanding = false;

    constructor() {
        inject(DestroyRef).onDestroy(() => {
            this.animation?.cancel();
            this.details.style.removeProperty('overflow');
        });
    }

    protected onClick(event: MouseEvent): void {
        if (this.cssAnimated) return;

        // Keyboard activation (Enter/Space on the summary) arrives here too, as
        // the synthesized click. Only this element's own summary counts — not a
        // nested disclosure's.
        const summary = (event.target as Element | null)?.closest('summary');
        if (!summary || summary.parentElement !== this.details) return;

        event.preventDefault();

        // While an animation runs, `open` stays true in both directions, so the
        // in-flight direction — not the attribute — is what a toggle reverses.
        const shouldExpand = this.animation ? !this.expanding : !this.details.open;
        if (shouldExpand) {
            this.expand();
        } else {
            this.collapse(summary);
        }
    }

    private expand(): void {
        const startHeight = this.details.offsetHeight;
        this.animation?.cancel();
        this.details.open = true;
        const endHeight = this.details.offsetHeight;

        this.expanding = true;
        this.animate(startHeight, endHeight, 'enter', () => {
            // Already open; nothing to flip.
        });
    }

    private collapse(summary: Element): void {
        const startHeight = this.details.offsetHeight;
        this.animation?.cancel();

        // Closed height = the summary's bottom edge relative to this element's
        // top. `open` stays true until the animation ends, so the content is
        // still rendered (and the summary focusable) the whole way down.
        const endHeight =
            summary.getBoundingClientRect().bottom - this.details.getBoundingClientRect().top;

        this.expanding = false;
        this.animate(startHeight, endHeight, 'exit', () => {
            this.details.open = false;
        });
    }

    private animate(
        startHeight: number,
        endHeight: number,
        easing: 'enter' | 'exit',
        onDone: () => void,
    ): void {
        this.details.style.overflow = 'clip';
        const animation = this.motion.animate(
            this.details,
            [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
            { duration: 'base', easing },
        );

        if (!animation) {
            // No Web Animations API (SSR, jsdom): land in the final state.
            onDone();
            this.details.style.removeProperty('overflow');
            return;
        }

        this.animation = animation;
        animation.onfinish = () => {
            this.animation = null;
            onDone();
            this.details.style.removeProperty('overflow');
        };
    }
}

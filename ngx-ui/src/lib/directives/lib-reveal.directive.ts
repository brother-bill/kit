import {
    DestroyRef,
    Directive,
    ElementRef,
    afterNextRender,
    effect,
    inject,
    input,
    numberAttribute,
    signal,
} from '@angular/core';
import { LibMotionService } from '../services/motion/lib-motion.service';

/**
 * Rise into view on first sight.
 *
 * ```html
 * <section libReveal>…</section>
 * <div libReveal="120">…</div>   <!-- delay in ms, to stagger siblings -->
 * ```
 *
 * The element renders VISIBLE — in prerendered HTML, and on the server there
 * is no observer — and is only hidden, in the browser, if it is still below
 * the fold when the page hydrates. It then fades and rises the first time it
 * scrolls into view, once, and stays. Anything already on screen at hydration
 * is left alone, so nothing a visitor is looking at blinks.
 *
 * Motion off (OS, the app's `LibMotionService.disabled`, or the
 * `reducedMotion` store) means no hiding at all; switched off while an
 * element is still waiting below the fold, that element is shown at once
 * rather than left invisible until it is scrolled to.
 *
 * A directive cannot ship CSS, so the look lives in `lib-reveal.directive.scss`
 * and is emitted by `components()`, which every look includes.
 */
@Directive({
    selector: '[libReveal]',
    standalone: true,
    host: {
        class: 'lib-reveal',
        '[class.lib-reveal--in]': 'shown()',
        '[style.--lib-reveal-delay.ms]': 'libReveal()',
    },
})
export class LibRevealDirective {
    /** Delay before the reveal plays, in milliseconds. */
    readonly libReveal = input(0, { transform: numberAttribute });

    /** Whether the element is in its final, visible state. */
    readonly shown = signal(true);

    constructor() {
        const el: HTMLElement = inject(ElementRef).nativeElement;
        const motion = inject(LibMotionService);
        const destroyRef = inject(DestroyRef);

        let observer: IntersectionObserver | undefined;
        const reveal = () => {
            this.shown.set(true);
            observer?.disconnect();
            observer = undefined;
        };
        destroyRef.onDestroy(() => observer?.disconnect());

        afterNextRender(() => {
            if (!motion.enabled() || typeof IntersectionObserver === 'undefined') return;
            const view = el.ownerDocument.defaultView;
            if (!view || el.getBoundingClientRect().top < view.innerHeight * 0.85) return;
            this.shown.set(false);
            observer = new IntersectionObserver(
                entries => {
                    if (entries.some(e => e.isIntersecting)) reveal();
                },
                { rootMargin: '0px 0px -12% 0px' },
            );
            observer.observe(el);
        });

        // Motion switched off mid-visit: nothing may stay hidden behind an
        // entrance that will no longer play.
        effect(() => {
            if (!motion.enabled() && !this.shown()) reveal();
        });
    }
}

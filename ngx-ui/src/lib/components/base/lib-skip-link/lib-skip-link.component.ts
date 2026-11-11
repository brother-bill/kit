import { ChangeDetectionStrategy, Component, inject, input, isDevMode } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';
import { LibMotionService } from '../../../services/motion/lib-motion.service';
import type { LibSkipLinkTarget } from './lib-skip-link.types';

/**
 * Accessible "skip to content" navigation (WCAG 2.4.1 Bypass Blocks).
 *
 * Renders a list of skip-links that are visually hidden until focused, at
 * which point the first link becomes visible at the top-left of the viewport.
 * Activating a link moves focus to the target element's `id`, adding
 * `tabindex="-1"` on the fly if the element isn't natively focusable.
 *
 * Focus-management rules follow the Oblique framework's pattern:
 * - If the target is the main content landmark, focus resolves to its inner
 *   `<h1>` when present (better starting point for screen readers).
 * - `focus({ preventScroll: true })` avoids double-scroll; an explicit
 *   `scrollIntoView` is called first, smooth only while motion is on
 *   (`LibMotionService.enabled()`: the OS setting and the app's switch), and
 *   an instant jump otherwise.
 *
 * Place this component as the **first focusable element** in your app shell
 * so that Tab from page load reaches it immediately.
 *
 * @example
 * ```html
 * <lib-skip-link
 *   [links]="[
 *     { targetId: 'main-content', label: 'a11y.skip_to_main' },
 *     { targetId: 'main-navigation', label: 'a11y.skip_to_nav' }
 *   ]"
 *   navLabel="a11y.skip_links_region"
 * />
 * <main id="main-content">...</main>
 * ```
 */
@Component({
    selector: 'lib-skip-link',
    standalone: true,
    imports: [LibTranslatePipe],
    template: `
        <nav class="lib-skip-link__nav" [attr.aria-label]="navLabel() | translate">
            <ul class="lib-skip-link__list">
                @for (link of links(); track link.targetId) {
                <li>
                    <a
                        class="lib-skip-link__link"
                        [href]="'#' + link.targetId"
                        (click)="onClick($event, link.targetId)">
                        {{ link.label | translate }}
                    </a>
                </li>
                }
            </ul>
        </nav>
    `,
    styleUrl: './lib-skip-link.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LibSkipLinkComponent {
    private readonly doc = inject(DOCUMENT);
    private readonly motion = inject(LibMotionService);

    readonly links = input.required<LibSkipLinkTarget[]>();
    readonly navLabel = input<string>('a11y.skip_links_region');

    onClick(event: Event, targetId: string): void {
        event.preventDefault();
        this.focusElement(targetId);
    }

    private focusElement(targetId: string): void {
        const element = this.doc.getElementById(targetId);
        if (!element) {
            if (isDevMode()) {
                console.error(
                    `[lib-skip-link] Element with id="${targetId}" not found. Skip-link target missing.`,
                );
            }
            return;
        }

        const target =
            element.tagName.toLowerCase() === 'main'
                ? element.querySelector<HTMLHeadingElement>('h1') ?? element
                : element;

        target.scrollIntoView({
            behavior: this.motion.enabled() ? 'smooth' : 'auto',
            block: 'start',
        });
        target.focus({ preventScroll: true });

        if (this.doc.activeElement !== target) {
            target.setAttribute('tabindex', '-1');
            target.focus({ preventScroll: true });
            if (isDevMode() && this.doc.activeElement !== target) {
                console.warn(`[lib-skip-link] Element id="${targetId}" could not receive focus.`);
            }
        }
    }
}

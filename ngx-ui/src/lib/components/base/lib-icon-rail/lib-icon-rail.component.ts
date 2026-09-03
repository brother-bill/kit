import type { ElementRef } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    NgZone,
    ViewEncapsulation,
    afterNextRender,
    inject,
    input,
    signal,
    viewChild,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibMotionService } from '../../../services/motion/lib-motion.service';

/**
 * Horizontal scroll-snap rail with prev/next buttons — the scrolling chrome
 * for icon carousels. Never swipe/scroll-only: the buttons give pointer and
 * keyboard parity (WCAG 2.1.1 / 2.5.7), appearing only when content
 * overflows and disabling at the edges.
 *
 * The rail is presentation-only: project the item row into it and own the
 * items' keyboard semantics at the call site (e.g. Angular Aria `ngToolbar`
 * for a single-tab-stop roving model — Aria directives must live in the
 * same template as their children, so the rail cannot apply them for you).
 *
 * @example
 * ```html
 * <lib-icon-rail [prevLabel]="'…' | translate" [nextLabel]="'…' | translate">
 *     <div ngToolbar [attr.aria-label]="…">
 *         @for (item of items(); track item.id) {
 *             <button ngToolbarWidget [value]="item.id" …>…</button>
 *         }
 *     </div>
 * </lib-icon-rail>
 * ```
 */
@Component({
    selector: 'lib-icon-rail',
    standalone: true,
    exportAs: 'libIconRail',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibIconComponent],
    template: `
        @if (overflowing()) {
            <button
                type="button"
                class="lib-icon-rail__nav lib-icon-rail__nav--prev"
                [disabled]="atStart()"
                [attr.aria-label]="prevLabel()"
                (click)="scrollByPage(-1)">
                <lib-icon name="chevron_left" />
            </button>
        }
        <div #viewport class="lib-icon-rail__viewport" (scroll)="syncEdges()">
            <ng-content />
        </div>
        @if (overflowing()) {
            <button
                type="button"
                class="lib-icon-rail__nav lib-icon-rail__nav--next"
                [disabled]="atEnd()"
                [attr.aria-label]="nextLabel()"
                (click)="scrollByPage(1)">
                <lib-icon name="chevron_right" />
            </button>
        }
    `,
    styleUrl: './lib-icon-rail.component.scss',
    host: { class: 'lib-icon-rail' },
})
export class LibIconRailComponent {
    /** Accessible labels for the nav buttons. */
    readonly prevLabel = input('Scroll backward');
    readonly nextLabel = input('Scroll forward');

    private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
    private readonly zone = inject(NgZone);
    private readonly motion = inject(LibMotionService);

    protected readonly overflowing = signal(false);
    protected readonly atStart = signal(true);
    protected readonly atEnd = signal(false);

    constructor() {
        afterNextRender(() => {
            this.syncEdges();
            // Re-measure when the rail or its content resizes.
            const observer = new ResizeObserver(() =>
                this.zone.run(() => this.syncEdges()),
            );
            const el = this.viewport().nativeElement;
            observer.observe(el);
            if (el.firstElementChild) observer.observe(el.firstElementChild);
        });
    }

    protected scrollByPage(direction: 1 | -1): void {
        const el = this.viewport().nativeElement;
        el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: this.scrollBehavior() });
    }

    protected syncEdges(): void {
        const el = this.viewport().nativeElement;
        const max = el.scrollWidth - el.clientWidth;
        this.overflowing.set(max > 1);
        this.atStart.set(el.scrollLeft <= 1);
        this.atEnd.set(el.scrollLeft >= max - 1);
    }

    /** Scroll a child element into view (e.g. the roving-focus target). */
    scrollIntoView(child: HTMLElement): void {
        child.scrollIntoView({
            block: 'nearest',
            inline: 'nearest',
            behavior: this.scrollBehavior(),
        });
    }

    // An explicit `behavior: 'smooth'` overrides CSS `scroll-behavior`, so a
    // stylesheet cannot switch these scrolls off — the motion system has to be
    // consulted here in JS.
    private scrollBehavior(): ScrollBehavior {
        return this.motion.enabled() ? 'smooth' : 'auto';
    }
}

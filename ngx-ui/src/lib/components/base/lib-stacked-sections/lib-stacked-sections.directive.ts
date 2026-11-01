import { _IdGenerator } from '@angular/cdk/a11y';
import {
    afterEveryRender,
    booleanAttribute,
    computed,
    contentChild,
    DestroyRef,
    Directive,
    ElementRef,
    inject,
    input,
    Renderer2,
    signal,
} from '@angular/core';

/**
 * Container for scrollable sections stacked vertically: a flex column that
 * never grows past the box it sits in (`min-height: 0`, `overflow: hidden`),
 * so its sections shrink instead of pushing the page or the dialog.
 *
 * ```html
 * <div libStackedSections style="block-size: 24rem">
 *   <div libStackedSection label="Open posts">...</div>
 *   <div libStackedSection label="Archived posts">...</div>
 * </div>
 * ```
 *
 * The container must be height-bounded by its own layout (a dialog body, a
 * `block-size`, a `max-block-size`, or a flex item with `min-height: 0`);
 * the directive bounds nothing itself. Placed on `lib-dialog-content`, it
 * wins over the dialog chrome's `display: block; overflow: auto` by
 * specificity (`.lib-dialog__content.lib-stacked-sections`), never with
 * `!important`.
 *
 * Styles live in `lib-stacked-sections.directive.scss`, emitted globally by
 * `styles/_components.scss` → `components()` (directives cannot use styleUrl).
 */
@Directive({
    selector: '[libStackedSections]',
    standalone: true,
    exportAs: 'libStackedSections',
    host: { class: 'lib-stacked-sections' },
})
export class LibStackedSectionsDirective {}

/**
 * Optional header of a `[libStackedSection]`: pinned above the rows while
 * they scroll (`position: sticky`), and the section's accessible name by id
 * when the section sets neither `label` nor `labelledBy`.
 *
 * An element with its own `id` keeps it; otherwise the directive assigns one.
 */
@Directive({
    selector: '[libStackedSectionHeader]',
    standalone: true,
    host: { class: 'lib-stacked-section__header' },
})
export class LibStackedSectionHeaderDirective {
    readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    constructor() {
        if (!this.element.id) {
            inject(Renderer2).setAttribute(
                this.element,
                'id',
                inject(_IdGenerator).getId('lib-stacked-section-header-'),
            );
        }
    }

    /** The live `id`, so a consumer-bound id is honored too. */
    get id(): string {
        return this.element.id;
    }
}

/**
 * One scrollable section of a `[libStackedSections]` stack.
 *
 * - **Floor**: `min-height` is `--lib-section-min-rows` (default 1) times the
 *   height of the first row, plus the pinned header's height, so a section
 *   always keeps room for at least one of its rows; the rest of the stack's
 *   shortfall becomes scrolling (`overflow-y: auto`). The first row is the
 *   first element child that is not the header, or the first match of
 *   `rowSelector`. Its height is measured with ResizeObserver and written to
 *   `--lib-section-measured-row-height`; when nothing is measurable (an
 *   empty section) the consumer's `--lib-section-row-height` is the fallback.
 * - **Name**: `role="region"` with a required accessible name — `label`
 *   (`aria-label`), `labelledBy` (`aria-labelledby`), or a
 *   `[libStackedSectionHeader]` child by its id, in that order of precedence.
 * - **Keyboard**: `tabindex="0"` only while the rows overflow, so a section
 *   that fits is not a tab stop (WCAG 2.1.1, 2.4.3). Scrolling keys are the
 *   browser's own; the directive handles no key. The focus ring is a 2px
 *   inset `--ui-primary` outline on `:focus-visible` (WCAG 2.4.7).
 * - **Overscroll**: chains to the page by default (a board column scrolled to
 *   its end keeps scrolling the page); `containOverscroll` opts into
 *   `overscroll-behavior: contain`.
 *
 * ```html
 * <section libStackedSection rowSelector=".post" style="--lib-section-min-rows: 2">
 *   <h3 libStackedSectionHeader>Open posts</h3>
 *   @for (post of posts(); track post.id) {
 *     <article class="post">...</article>
 *   }
 * </section>
 * ```
 */
@Directive({
    selector: '[libStackedSection]',
    standalone: true,
    exportAs: 'libStackedSection',
    host: {
        class: 'lib-stacked-section',
        role: 'region',
        '[attr.aria-label]': 'label() || null',
        '[attr.aria-labelledby]': 'ariaLabelledBy()',
        '[attr.tabindex]': 'overflowing() ? 0 : null',
        '[class.lib-stacked-section--contain]': 'containOverscroll()',
        '[style.--lib-section-measured-row-height]': 'rowHeightPx()',
        '[style.--lib-section-header-height]': 'headerHeightPx()',
    },
})
export class LibStackedSectionDirective {
    /** Accessible name of the region (`aria-label`). */
    readonly label = input<string>();

    /** Id of the element naming the region (`aria-labelledby`); wins over a header child. */
    readonly labelledBy = input<string>();

    /**
     * CSS selector for the rows, resolved inside the section; the first match
     * outside the header is measured. Unset: the first element child that is
     * not the header.
     */
    readonly rowSelector = input<string>();

    /** `overscroll-behavior: contain`: a section scrolled to its end stops there instead of scrolling the page. */
    readonly containOverscroll = input(false, { transform: booleanAttribute });

    /** `true` while the rows overflow the section, i.e. while it scrolls and is a tab stop. */
    readonly overflowing = signal(false);

    /** Measured border-box height of the first row in CSS pixels, `null` when nothing is measurable. */
    readonly rowHeight = signal<number | null>(null);

    /** Measured border-box height of the pinned header in CSS pixels, `null` without a header. */
    readonly headerHeight = signal<number | null>(null);

    protected readonly header = contentChild(LibStackedSectionHeaderDirective);

    protected readonly ariaLabelledBy = computed(
        () => this.labelledBy() ?? (this.label() ? null : (this.header()?.id ?? null)),
    );

    protected readonly rowHeightPx = computed(() => px(this.rowHeight()));
    protected readonly headerHeightPx = computed(() => px(this.headerHeight()));

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly observer: ResizeObserver | null =
        typeof ResizeObserver === 'undefined'
            ? null
            : new ResizeObserver(entries => this.onResize(entries));

    private observedRow: Element | null = null;
    private observedHeader: Element | null = null;
    private warnedUnnamed = false;

    constructor() {
        this.observer?.observe(this.host);
        inject(DestroyRef).onDestroy(() => this.observer?.disconnect());

        // After every render: the first row may be a new element (a list
        // re-rendered), the header may have arrived, and the content height
        // may have changed without the section's own box changing size —
        // none of which ResizeObserver on the host alone would report.
        afterEveryRender(() => this.sync());
    }

    private sync(): void {
        const header = this.header()?.element ?? null;
        const row = this.resolveRow(header);

        if (header !== this.observedHeader) {
            if (this.observedHeader) this.observer?.unobserve(this.observedHeader);
            this.observedHeader = header;
            if (header) {
                this.observer?.observe(header);
            } else {
                this.headerHeight.set(null);
            }
        }

        if (row !== this.observedRow) {
            if (this.observedRow) this.observer?.unobserve(this.observedRow);
            this.observedRow = row;
            if (row) {
                this.observer?.observe(row);
            } else {
                this.rowHeight.set(null);
            }
        }

        if (ngDevMode && !this.warnedUnnamed && !this.label() && !this.ariaLabelledBy()) {
            this.warnedUnnamed = true;
            console.error(
                '[libStackedSection] a region needs an accessible name: set `label`, ' +
                    '`labelledBy`, or give the section a `[libStackedSectionHeader]` child.',
                this.host,
            );
        }

        this.syncOverflow();
    }

    private resolveRow(header: Element | null): Element | null {
        const selector = this.rowSelector();
        if (!selector) {
            for (const child of Array.from(this.host.children)) {
                if (child !== header) return child;
            }
            return null;
        }
        for (const match of Array.from(this.host.querySelectorAll(selector))) {
            if (match !== header && !header?.contains(match)) return match;
        }
        return null;
    }

    private onResize(entries: readonly ResizeObserverEntry[]): void {
        for (const entry of entries) {
            if (entry.target === this.observedRow) {
                this.rowHeight.set(blockSize(entry));
            } else if (entry.target === this.observedHeader) {
                this.headerHeight.set(blockSize(entry));
            }
        }
        // A measurement is applied by the next render (a signal, not a
        // synchronous style write), so nothing here resizes an element while
        // ResizeObserver is still delivering this frame's notifications.
        this.syncOverflow();
    }

    private syncOverflow(): void {
        // A 1px tolerance: `scrollHeight` is an integer, and a fractional
        // content height rounds up to a scroll of nothing.
        this.overflowing.set(this.host.scrollHeight - this.host.clientHeight > 1);
    }
}

function px(value: number | null): string | null {
    return value === null ? null : `${value}px`;
}

function blockSize(entry: ResizeObserverEntry): number | null {
    const box = entry.borderBoxSize[0] as ResizeObserverSize | undefined;
    const size = box ? box.blockSize : entry.contentRect.height;
    return size > 0 ? size : null;
}

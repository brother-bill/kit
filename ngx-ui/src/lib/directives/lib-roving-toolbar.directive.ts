import { Directive, ElementRef, afterNextRender, inject, DestroyRef } from '@angular/core';
import { Directionality } from '@angular/cdk/bidi';

/**
 * Marks an element as an item of a {@link LibRovingToolbarDirective}. Items
 * may sit at any depth below the toolbar host (section wrappers are fine) —
 * traversal always follows document order.
 */
@Directive({
    selector: '[libRovingToolbarItem]',
    standalone: true,
})
export class LibRovingToolbarItemDirective {}

/**
 * Owned roving-tabindex toolbar (ArrowLeft/Right + Home/End, wrapping,
 * RTL-aware). Exists because Angular Aria's `ngToolbar` keeps its active
 * item in internal pattern state and does NOT resync it when a widget is
 * focused from outside its own navigation (its `focusin` handler only sets
 * a has-been-focused flag). Anything that moves real focus — a hover-card
 * pinning focus into its panel and restoring it on close, programmatic
 * `.focus()`, overlay focus restoration — desyncs that state, after which
 * arrow keys navigate relative to a phantom position.
 *
 * This directive cannot desync by construction:
 * - items are re-queried from the live DOM on every event (so `@for`
 *   re-renders never leave stale references), and
 * - the roving position IS the currently-focused item — `focusin` on any
 *   item re-anchors traversal there, no matter how focus arrived.
 *
 * No selection semantics: activation stays native (buttons fire click on
 * Enter/Space), so popups/pins keep working untouched.
 */
@Directive({
    selector: '[libRovingToolbar]',
    standalone: true,
    host: {
        role: 'toolbar',
        '(keydown)': 'onKeydown($event)',
        '(focusin)': 'onFocusin($event)',
    },
})
export class LibRovingToolbarDirective {
    private readonly host: HTMLElement = inject(ElementRef).nativeElement;
    private readonly dir = inject(Directionality, { optional: true });

    constructor() {
        afterNextRender(() => this.applyTabindexes(this.items()[0] ?? null));

        // @for re-renders replace item elements; keep exactly one tab stop.
        const observer = new MutationObserver(() => {
            const items = this.items();
            const current = items.find(item => item.tabIndex === 0);
            this.applyTabindexes(current ?? (items.length > 0 ? items[0] : null));
        });
        observer.observe(this.host, { childList: true, subtree: true });
        inject(DestroyRef).onDestroy(() => observer.disconnect());
    }

    /** Live, document-ordered, interactable items. */
    private items(): HTMLElement[] {
        return Array.from(
            this.host.querySelectorAll<HTMLElement>('[libRovingToolbarItem]'),
        ).filter(
            el =>
                !el.hasAttribute('disabled') &&
                el.getAttribute('aria-disabled') !== 'true' &&
                // `offsetParent` would be the classic visibility probe, but it
                // is null under jsdom and for fixed-position items; the hidden
                // attribute covers the @if/[hidden] cases we actually have.
                el.closest('[hidden]') === null,
        );
    }

    protected onFocusin(event: FocusEvent): void {
        const item = this.itemOf(event.target);
        if (item) this.applyTabindexes(item);
    }

    protected onKeydown(event: KeyboardEvent): void {
        const items = this.items();
        if (items.length === 0) return;

        const from = this.itemOf(event.target);
        const index = from ? items.indexOf(from) : 0;
        const forward = this.dir?.value === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
        const backward = this.dir?.value === 'rtl' ? 'ArrowRight' : 'ArrowLeft';

        let target: HTMLElement | undefined;
        switch (event.key) {
            case forward:
                target = items[(index + 1) % items.length];
                break;
            case backward:
                target = items[(index - 1 + items.length) % items.length];
                break;
            case 'Home':
                target = items[0];
                break;
            case 'End':
                target = items[items.length - 1];
                break;
            default:
                return;
        }

        event.preventDefault();
        this.applyTabindexes(target);
        target.focus();
    }

    private itemOf(target: EventTarget | null): HTMLElement | null {
        return target instanceof Element
            ? (target.closest<HTMLElement>('[libRovingToolbarItem]') ?? null)
            : null;
    }

    private applyTabindexes(active: HTMLElement | null): void {
        for (const item of this.items()) {
            item.tabIndex = item === active ? 0 : -1;
        }
    }
}

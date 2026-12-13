import {
    ChangeDetectionStrategy,
    Component,
    type ElementRef,
    effect,
    input,
    output,
    ViewEncapsulation,
    viewChild,
    untracked,
} from '@angular/core';
import { Menu, MenuItem, MenuTrigger } from '@angular/aria/menu';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';
import { createLibOverlay } from '../../../overlay/lib-overlay-controller';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import type { LibMenuItem, LibMenuClickEvent } from './lib-menu.types';

/**
 * A menu component that uses Angular Aria for accessibility and keyboard navigation.
 *
 * The menu is rendered inline; while visible it is lifted into a CDK overlay
 * (LibOverlayController) to escape clipping containers (like CDK virtual
 * scroll viewports with overflow:hidden or transforms) and to stack above
 * dialogs. Angular Aria's `visible` signal remains the source of truth for
 * open/close; the overlay mirrors it.
 *
 * Usage:
 * ```html
 * <button ngMenuTrigger [menu]="actionMenu.menu">
 *     <lib-icon name="more_vert" />
 * </button>
 * <lib-menu
 *     #actionMenu
 *     [items]="menuItems"
 *     (itemClick)="onMenuAction($event)" />
 * ```
 *
 * An element marked `libMenuHeader` is projected at the top of the panel, above
 * the items. It is text, not a menu item: arrow keys skip it. Point
 * `ariaDescribedBy` at it when a screen reader should hear it on opening
 * (lib-account-menu's "Signed in as" header does).
 */
@Component({
    selector: 'lib-menu',
    standalone: true,
    exportAs: 'libMenu',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Menu, MenuItem, LibIconComponent, LibTranslatePipe],
    templateUrl: './lib-menu.component.html',
    styleUrl: './lib-menu.component.scss',
})
export class LibMenuComponent {
    // ViewChild references
    private readonly menuRef = viewChild.required<Menu<LibMenuItem>>('menu');
    private readonly menuElementRef = viewChild.required<ElementRef<HTMLElement>>('menuElement');

    // Inputs
    readonly items = input.required<LibMenuItem[]>();

    /** Accessible name of the menu panel (`aria-label` on `role="menu"`). */
    readonly ariaLabel = input<string | null>(null);

    /**
     * Id(s) of the element(s) describing the menu (`aria-describedby`), e.g. a
     * projected `[libMenuHeader]`, so a screen reader hears it on opening.
     */
    readonly ariaDescribedBy = input<string | null>(null);

    // Outputs
    readonly itemClick = output<LibMenuClickEvent>();

    /**
     * Shared floating-panel behavior. Aria owns open/close and focus
     * restore, so the controller does not restore focus itself; whenever the
     * overlay closes for its own reasons (Escape, outside pointer) it tells
     * Aria to close too.
     */
    private readonly overlay = createLibOverlay({
        panelClass: 'lib-menu-overlay',
        restoreFocus: false,
        // Aria's roving target: the first item, or the last when ArrowUp
        // opened the menu. Named directly rather than found as the pane's
        // first tabbable, which needs layout to judge visibility.
        initialFocus: () =>
            this.menuElementRef().nativeElement.querySelector<HTMLElement>(
                '.lib-menu-item[tabindex="0"]',
            ),
        onClosed: () => {
            // The element is back inline: hide it again and sync Aria.
            this.menuElementRef().nativeElement.classList.remove('lib-menu-portaled');
            this.menuRef().close();
        },
    });

    /**
     * The same menu opened WITHOUT a trigger button — a context menu, via
     * {@link openAt}. A second controller because the contract differs:
     * there is no Aria trigger to restore focus, so this one restores it to
     * the anchor itself (Escape, Tab, choosing an item); an outside click still
     * leaves focus where the user put it. Aria's standalone-menu mode (a
     * `ngMenu` with no parent is always "visible") supplies the roving focus,
     * arrow keys, Home/End and typeahead.
     */
    private readonly contextOverlay = createLibOverlay({
        panelClass: 'lib-menu-overlay',
        // A menu is left with Tab, not trapped in: see onContextKeydown.
        trapFocus: false,
        initialFocus: () =>
            this.menuElementRef().nativeElement.querySelector<HTMLElement>(
                '.lib-menu-item[tabindex="0"], .lib-menu-item:not([aria-disabled="true"])',
            ),
        onClosed: () => {
            this.menuElementRef().nativeElement.classList.remove('lib-menu-portaled');
        },
    });

    /**
     * Set once this instance has been opened with {@link openAt}. Aria then
     * reports every selection a second time through `itemSelected` (after the
     * click / Enter handlers below have already acted and closed the menu),
     * and a context menu item usually opens a dialog — twice would be two.
     */
    private usedAsContextMenu = false;

    /** Whether the context menu opened by {@link openAt} is showing. */
    readonly contextMenuOpen = this.contextOverlay.isOpen;

    // Expose the Menu directive reference for ngMenuTrigger binding
    get menu(): Menu<LibMenuItem> {
        return this.menuRef();
    }

    constructor() {
        // Mirror the Aria menu's visible signal into the overlay.
        effect(() => {
            const menuDirective = this.menuRef();
            const isVisible = menuDirective.visible();
            const hasParent = !!menuDirective.parent();

            // Only consider visible if there's a parent (trigger) set
            // Without a parent, Angular Aria returns visible=true by default
            const shouldBeVisible = isVisible && hasParent;
            const isOpen = untracked(() => this.overlay.isOpen());

            if (shouldBeVisible && !isOpen) {
                // Let Angular Aria finish its open sequence first.
                requestAnimationFrame(() => this.liftIntoOverlay());
            } else if (!shouldBeVisible && isOpen) {
                this.overlay.close({ restoreFocus: false });
            }
        });
    }

    private liftIntoOverlay(): void {
        const menuDirective = this.menuRef();
        if (!menuDirective.visible() || this.overlay.isOpen()) return;

        const menuEl = this.menuElementRef().nativeElement;
        const triggerEl = menuDirective.parent()?.element ?? null;

        // Moving a focused element drops focus to <body>, which Aria's
        // focus-out handling would read as "close". Park focus on the
        // trigger for the move; the controller then focuses the first menu
        // item (the roving tabindex target) once the overlay is up.
        if (menuEl.contains(document.activeElement) && triggerEl) {
            triggerEl.focus();
        }
        this.overlay.open({ trigger: triggerEl, element: menuEl });
        menuEl.classList.add('lib-menu-portaled');
    }

    /**
     * Open as a context menu: no trigger button, anchored to `anchor` — or to
     * `point` (viewport coordinates) when the pointer asked, so it opens where
     * the right-click was. Focus moves to the first item; Escape, Tab and
     * choosing an item close it and put focus back on `anchor`.
     *
     * One instance should be used either this way or through
     * `ngMenuTrigger`, not both.
     */
    openAt(anchor: HTMLElement, point?: { x: number; y: number } | null): void {
        this.usedAsContextMenu = true;
        // A second request while open (right-click on another day) re-anchors
        // rather than stacking; focus is about to move into the new one.
        if (this.contextOverlay.isOpen()) this.contextOverlay.close({ restoreFocus: false });
        const menuEl = this.menuElementRef().nativeElement;
        this.contextOverlay.open({ trigger: anchor, origin: point ?? anchor, element: menuEl });
        menuEl.classList.add('lib-menu-portaled');
    }

    /** Close a context menu opened by {@link openAt}, returning focus to its anchor. */
    closeContextMenu(options?: { restoreFocus?: boolean }): void {
        this.contextOverlay.close(options);
    }

    /**
     * Escape and Tab close a context menu and land back on the anchor, the
     * way a native menu does — it has no place in the page's tab order.
     *
     * Bound on the items (focus is always on one — roving tabindex), and
     * Escape is handled HERE, not by the overlay's own Escape handling:
     * Aria's menu keyboard manager on the menu element stops the event's
     * propagation, so it never reaches the overlay's body-level dispatcher.
     * The event stops at the item for the same reason as a selection does
     * (see selectFromContextMenu): Aria's Escape would re-focus the item.
     */
    protected onContextKeydown(event: KeyboardEvent): void {
        if (!this.contextOverlay.isOpen()) return;
        if (event.key !== 'Tab' && event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        this.contextOverlay.close();
    }

    /**
     * Handle menu item selection.
     * Called by Angular Aria's (itemSelected) event.
     */
    onItemSelect(item: LibMenuItem): void {
        // A context menu has already acted on this selection (click/keydown).
        if (this.usedAsContextMenu) return;
        // Selection is now handled by onItemClick to work with portaling
        // This is kept for non-portaled scenarios or keyboard selection
        if (!item.disabled) {
            this.itemClick.emit({
                item,
                data: item.data,
            });
        }
    }

    /**
     * Handle direct click on menu item.
     * This fires immediately on click, before click-outside detection can close the menu.
     * Essential for portaled menus where the menu element is moved to document.body.
     */
    onItemClick(event: MouseEvent, item: LibMenuItem): void {
        if (this.contextOverlay.isOpen()) {
            this.selectFromContextMenu(event, item);
            return;
        }
        if (this.menuRef().parent()) {
            this.selectFromTriggeredMenu(event, item);
            return;
        }
        if (!item.disabled) {
            this.itemClick.emit({
                item,
                data: item.data,
            });
        }
    }

    /**
     * Handle keyboard selection (Enter/Space) on menu item.
     * Angular Aria's onSelect may not fire correctly when menu is portaled,
     * so we handle it directly to ensure consistent behavior with click.
     */
    onItemKeydown(event: Event, item: LibMenuItem): void {
        if (this.contextOverlay.isOpen()) {
            event.preventDefault();
            this.selectFromContextMenu(event, item);
            return;
        }
        if (this.menuRef().parent()) {
            event.preventDefault();
            this.selectFromTriggeredMenu(event, item);
            return;
        }
        if (!item.disabled) {
            this.itemClick.emit({
                item,
                data: item.data,
            });
            // Close the menu by programmatically triggering close
            this.menuRef().close();
        }
    }

    /**
     * Close FIRST, then emit: closing puts focus back on the anchor, so a
     * dialog the consumer opens in response records the anchor as the place
     * to return focus to — not a menu item that no longer exists.
     *
     * The event stops at the item: Aria's own click/Enter handling on the
     * menu would otherwise run next and move focus back onto the item it
     * just "selected", out from under the anchor.
     */
    private selectFromContextMenu(event: Event, item: LibMenuItem): void {
        event.stopPropagation();
        if (item.disabled) return;
        this.contextOverlay.close();
        this.itemClick.emit({ item, data: item.data });
    }

    /**
     * The same contract for a menu opened by its `ngMenuTrigger`: close,
     * put focus back on the trigger, THEN emit, once.
     *
     * The event stops at the item. Left to bubble, Aria's menu handled it
     * too and reported the choice a second time through `itemSelected` (a
     * click emitted `itemClick` twice), and Enter / Space closed the menu
     * without refocusing, dropping focus to `<body>` (WCAG 2.4.3).
     */
    private selectFromTriggeredMenu(event: Event, item: LibMenuItem): void {
        event.stopPropagation();
        if (item.disabled) return;
        const trigger = this.menuRef().parent()?.element as HTMLElement | undefined;
        // Focus out first: closing lifts the panel out of the overlay, and a
        // focused item going with it would leave focus nowhere.
        trigger?.focus();
        this.menuRef().close();
        this.itemClick.emit({ item, data: item.data });
    }
}

/**
 * Re-export MenuTrigger from Angular Aria for convenience.
 * Usage: import { LibMenuTrigger } from '@singularity/ngx-ui';
 */
export { MenuTrigger as LibMenuTrigger };

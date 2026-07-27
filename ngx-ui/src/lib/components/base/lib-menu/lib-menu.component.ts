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
        onClosed: () => {
            // The element is back inline: hide it again and sync Aria.
            this.menuElementRef().nativeElement.classList.remove('lib-menu-portaled');
            this.menuRef().close();
        },
    });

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
     * Handle menu item selection.
     * Called by Angular Aria's (itemSelected) event.
     */
    onItemSelect(item: LibMenuItem): void {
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
        if (!item.disabled) {
            this.itemClick.emit({
                item,
                data: item.data,
            });
        }
        // Don't stop propagation - let Angular Aria handle menu closing
    }

    /**
     * Handle keyboard selection (Enter/Space) on menu item.
     * Angular Aria's onSelect may not fire correctly when menu is portaled,
     * so we handle it directly to ensure consistent behavior with click.
     */
    onItemKeydown(event: Event, item: LibMenuItem): void {
        if (!item.disabled) {
            this.itemClick.emit({
                item,
                data: item.data,
            });
            // Close the menu by programmatically triggering close
            this.menuRef().close();
        }
    }

}

/**
 * Re-export MenuTrigger from Angular Aria for convenience.
 * Usage: import { LibMenuTrigger } from '@singularity/ngx-ui';
 */
export { MenuTrigger as LibMenuTrigger };

import {
    ChangeDetectionStrategy,
    Component,
    type ElementRef,
    effect,
    inject,
    input,
    output,
    signal,
    ViewEncapsulation,
    viewChild,
    type OnDestroy,
    NgZone,
    untracked,
    computed,
} from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { Menu, MenuItem, MenuTrigger } from '@angular/aria/menu';
import { MatIconModule } from '@angular/material/icon';
import { TranslateModule } from '@ngx-translate/core';
import type { LibMenuItem, LibMenuClickEvent } from './lib-menu.types';

/**
 * A menu component that uses Angular Aria for accessibility and keyboard navigation.
 *
 * The menu is rendered inline but moved to document.body when visible to escape
 * clipping containers (like CDK virtual scroll viewports with overflow:hidden or transforms).
 *
 * Uses the Menu directive's visible signal to detect when to portal the menu.
 *
 * Usage:
 * ```html
 * <button ngMenuTrigger [menu]="actionMenu.menu">
 *     <mat-icon>more_vert</mat-icon>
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
    imports: [Menu, MenuItem, MatIconModule, TranslateModule, A11yModule],
    templateUrl: './lib-menu.component.html',
    styleUrl: './lib-menu.component.scss',
})
export class LibMenuComponent implements OnDestroy {
    private readonly ngZone = inject(NgZone);

    // ViewChild references
    private readonly menuRef = viewChild.required<Menu<LibMenuItem>>('menu');
    private readonly menuElementRef = viewChild.required<ElementRef<HTMLElement>>('menuElement');

    // Inputs
    readonly items = input.required<LibMenuItem[]>();

    // Outputs
    readonly itemClick = output<LibMenuClickEvent>();

    // Internal state for DOM portal
    private originalParent: HTMLElement | null = null;
    private originalNextSibling: Node | null = null;
    private isPortaled = signal(false);
    private repositionCleanup: (() => void) | null = null;

    /** Whether the focus trap should be enabled (menu is visible and portaled) */
    readonly focusTrapEnabled = computed(() => {
        const menuDirective = this.menuRef();
        const isVisible = menuDirective.visible();
        const hasParent = !!menuDirective.parent();
        return isVisible && hasParent && this.isPortaled();
    });

    // Expose the Menu directive reference for ngMenuTrigger binding
    get menu(): Menu<LibMenuItem> {
        return this.menuRef();
    }

    constructor() {
        // Watch the menu's visible signal and portal accordingly
        effect(() => {
            const menuDirective = this.menuRef();
            const isVisible = menuDirective.visible();
            const hasParent = !!menuDirective.parent();

            // Use untracked to avoid re-running the effect when isPortaled changes
            const currentlyPortaled = untracked(() => this.isPortaled());

            // Only consider visible if there's a parent (trigger) set
            // Without a parent, Angular Aria returns visible=true by default
            const shouldBeVisible = isVisible && hasParent;

            if (shouldBeVisible && !currentlyPortaled) {
                this.portalToBody();
            } else if (!shouldBeVisible && currentlyPortaled) {
                this.returnFromPortal();
            }
        });
    }

    ngOnDestroy(): void {
        this.repositionCleanup?.();
        // Ensure we return the element if still portaled
        if (this.isPortaled()) {
            this.returnFromPortal();
        }
    }

    /**
     * Handle menu item selection.
     * Called by Angular Aria's (onSelect) event.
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

    /**
     * Move the menu element to document.body to escape clipping containers.
     */
    private portalToBody(): void {
        this.ngZone.runOutsideAngular(() => {
            // Use requestAnimationFrame to ensure Angular Aria has finished setup
            requestAnimationFrame(() => {
                const menuEl = this.menuElementRef().nativeElement;
                const menuDirective = this.menuRef();

                // menuEl is always defined when viewChild has resolved

                // Get the trigger element from the menu's parent (Angular Aria sets this)
                // Menu.parent is a WritableSignal<MenuTrigger | MenuItem | undefined>
                // MenuTrigger.element is the HTMLElement
                const parent = menuDirective.parent();
                let triggerEl = parent?.element;

                // Fallback: use activeElement if it's a menu trigger
                // (the button was just clicked, so it should have focus)
                const activeElement = document.activeElement as HTMLElement | null;
                if (!triggerEl && activeElement) {
                    // Check for ngMenuTrigger attribute or aria-haspopup="menu"
                    if (
                        activeElement.hasAttribute('ngmenutrigger') ||
                        activeElement.getAttribute('aria-haspopup') === 'menu'
                    ) {
                        triggerEl = activeElement;
                    }
                }

                // Second fallback: look for sibling trigger button
                // (lib-menu is typically placed right after the trigger in the template)
                if (!triggerEl) {
                    const hostEl = menuEl.parentElement;
                    if (hostEl) {
                        // Find button with aria-haspopup="menu" in the same container
                        const siblingTrigger = hostEl.querySelector(
                            'button[aria-haspopup="menu"]',
                        ) as HTMLElement | null;
                        if (siblingTrigger) {
                            triggerEl = siblingTrigger;
                        }
                    }
                }

                // Store whether we need to refocus after moving
                const needsRefocus = menuEl.contains(activeElement);

                // Focus the trigger first to prevent focusout from closing the menu
                if (needsRefocus && triggerEl) {
                    triggerEl.focus();
                }

                // Store original position for returning
                this.originalParent = menuEl.parentElement;
                this.originalNextSibling = menuEl.nextSibling;

                // Move to body
                document.body.appendChild(menuEl);
                menuEl.classList.add('lib-menu-portaled');
                this.isPortaled.set(true);

                // Calculate position relative to trigger
                this.updatePosition(triggerEl);

                // Let Angular Aria handle focus naturally - user presses arrow/enter to enter menu

                // Set up resize/scroll listener for repositioning
                this.repositionCleanup = this.setupRepositionListeners(triggerEl);
            });
        });
    }

    /**
     * Return the menu element to its original position in the DOM.
     */
    private returnFromPortal(): void {
        if (!this.originalParent) return;

        const menuEl = this.menuElementRef().nativeElement;

        // Return to original position
        if (
            this.originalNextSibling &&
            this.originalNextSibling.parentNode === this.originalParent
        ) {
            this.originalParent.insertBefore(menuEl, this.originalNextSibling);
        } else {
            this.originalParent.appendChild(menuEl);
        }

        this.originalParent = null;
        this.originalNextSibling = null;
        this.isPortaled.set(false);

        // Clean up listeners
        this.repositionCleanup?.();
        this.repositionCleanup = null;

        // Remove portaled class and reset inline styles
        menuEl.classList.remove('lib-menu-portaled');
        menuEl.style.position = '';
        menuEl.style.top = '';
        menuEl.style.left = '';
        menuEl.style.right = '';
        menuEl.style.zIndex = '';
    }

    /**
     * Update the menu position based on the trigger element.
     */
    private updatePosition(triggerEl?: HTMLElement): void {
        const menuEl = this.menuElementRef().nativeElement;

        if (!triggerEl) {
            return;
        }

        const triggerRect = triggerEl.getBoundingClientRect();
        const menuRect = menuEl.getBoundingClientRect();
        const viewportWidth = window.innerWidth;
        const viewportHeight = window.innerHeight;

        // Default: position below and aligned to start of trigger
        let top = triggerRect.bottom;
        let left = triggerRect.left;

        // Flip vertically if not enough space below
        if (top + menuRect.height > viewportHeight - 8) {
            top = triggerRect.top - menuRect.height;
        }

        // Flip horizontally if not enough space on right
        if (left + menuRect.width > viewportWidth - 8) {
            left = triggerRect.right - menuRect.width;
        }

        // Ensure minimum margins from viewport edges
        top = Math.max(8, Math.min(top, viewportHeight - menuRect.height - 8));
        left = Math.max(8, Math.min(left, viewportWidth - menuRect.width - 8));

        // Apply styles
        menuEl.style.position = 'fixed';
        menuEl.style.top = `${top}px`;
        menuEl.style.left = `${left}px`;
        menuEl.style.zIndex = '1000';
    }

    /**
     * Set up listeners for repositioning on scroll/resize.
     */
    private setupRepositionListeners(triggerEl?: HTMLElement): () => void {
        const onReposition = () => {
            if (this.isPortaled()) {
                this.updatePosition(triggerEl);
            }
        };

        window.addEventListener('scroll', onReposition, true);
        window.addEventListener('resize', onReposition);

        return () => {
            window.removeEventListener('scroll', onReposition, true);
            window.removeEventListener('resize', onReposition);
        };
    }
}

/**
 * Re-export MenuTrigger from Angular Aria for convenience.
 * Usage: import { LibMenuTrigger } from '@singularity/ngx-ui';
 */
export { MenuTrigger as LibMenuTrigger };

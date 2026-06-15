import {
    ChangeDetectionStrategy,
    Component,
    type ElementRef,
    effect,
    input,
    output,
    signal,
    ViewEncapsulation,
    viewChild,
    type OnDestroy,
    untracked,
    computed,
} from '@angular/core';
import { A11yModule } from '@angular/cdk/a11y';
import { Menu, MenuItem, MenuTrigger } from '@angular/aria/menu';
import { TranslateModule } from '@ngx-translate/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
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
    imports: [Menu, MenuItem, LibIconComponent, TranslateModule, A11yModule],
    templateUrl: './lib-menu.component.html',
    styleUrl: './lib-menu.component.scss',
})
export class LibMenuComponent implements OnDestroy {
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

    /**
     * Move the menu element to document.body to escape clipping containers.
     */
    private portalToBody(): void {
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

            // Move out of any clipping/stacking ancestor. We prefer the CDK
            // overlay container (shared stacking with dialogs); fall back to body.
            const portalTarget =
                document.querySelector<HTMLElement>('.cdk-overlay-container') ?? document.body;
            portalTarget.appendChild(menuEl);
            menuEl.style.pointerEvents = 'auto';
            menuEl.classList.add('lib-menu-portaled');

            // CDK dialogs render in the browser TOP LAYER (`popover="manual"`),
            // which paints above ALL z-indexed content — so no z-index can lift
            // the menu above an open dialog. The only reliable fix is to put the
            // menu in the top layer too: later-shown popovers stack above earlier
            // ones, so a menu opened over a dialog lands above it. Feature-detected;
            // when unsupported, the z-index set in updatePosition() is the fallback.
            const el = menuEl as HTMLElement & {
                showPopover?: () => void;
            };
            if (typeof el.showPopover === 'function') {
                menuEl.setAttribute('popover', 'manual');
                try {
                    el.showPopover();
                } catch {
                    /* already showing / detached — ignore */
                }
            }
            this.isPortaled.set(true);

            // Calculate position relative to trigger
            this.updatePosition(triggerEl);

            // Let Angular Aria handle focus naturally - user presses arrow/enter to enter menu

            // Set up resize/scroll listener for repositioning
            this.repositionCleanup = this.setupRepositionListeners(triggerEl);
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

        // Leave the top layer before returning to the normal DOM.
        const el = menuEl as HTMLElement & { hidePopover?: () => void };
        if (menuEl.hasAttribute('popover')) {
            try {
                el.hidePopover?.();
            } catch {
                /* not showing — ignore */
            }
            menuEl.removeAttribute('popover');
        }

        // Remove portaled class and reset inline styles
        menuEl.classList.remove('lib-menu-portaled');
        menuEl.style.position = '';
        menuEl.style.top = '';
        menuEl.style.left = '';
        menuEl.style.right = '';
        menuEl.style.bottom = '';
        menuEl.style.margin = '';
        menuEl.style.zIndex = '';
        menuEl.style.pointerEvents = '';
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

        // Apply styles. `margin`/`right`/`bottom` reset the UA popover centering
        // (`:popover-open { inset: 0; margin: auto }`) so top/left positioning wins.
        menuEl.style.position = 'fixed';
        menuEl.style.top = `${top}px`;
        menuEl.style.left = `${left}px`;
        menuEl.style.right = 'auto';
        menuEl.style.bottom = 'auto';
        menuEl.style.margin = '0';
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

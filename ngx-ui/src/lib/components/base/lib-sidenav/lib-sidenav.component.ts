import type { TemplateRef } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    DOCUMENT,
    ElementRef,
    ViewEncapsulation,
    afterRenderEffect,
    booleanAttribute,
    computed,
    inject,
    input,
    isDevMode,
    linkedSignal,
    numberAttribute,
    output,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';

import { injectOptionalTranslate } from '../../../providers/optional-translate';

import { LibResizableDirective } from '../lib-resizable/lib-resizable.directive';
import { LibSidenavNavComponent } from '../lib-sidenav-nav/lib-sidenav-nav.component';
import type {
    LibSidenavNavSection,
    LibSidenavNavClickEvent,
    LibSidenavNavTrackByFn,
    LibSidenavNavItemTrailingContext,
    LibSidenavNavSectionTrailingContext,
} from '../lib-sidenav-nav/lib-sidenav-nav.types';

/**
 * Rail width bounds, in rem. The rail is as wide as its longest label needs
 * (see `measureRail`), never narrower than the floor and never wider than the
 * ceiling. A label that needs more than the ceiling is a copy problem — give
 * the item a shorter `railLabel` — not a reason for the rail to grow further.
 */
const RAIL_MIN_REM = 6.5;
const RAIL_MAX_REM = 9;
/**
 * Horizontal chrome around a rail label, in rem: the nav wrapper's 0.5rem
 * inset and the item's 0.25rem padding on each side (lib-sidenav.component.
 * scss), plus 0.25rem of air per side so a label never touches the edge of
 * its hover/active pill.
 */
const RAIL_CHROME_REM = 2;
/** The labels the rail shows: item labels and collapsible-section titles. */
const RAIL_LABEL_SELECTOR = '.lib-sidenav-nav-item-label, .lib-sidenav-nav-expansion-label';
const RAIL_WIDTH_VAR = '--lib-sidenav-rail-width';
/** What can take focus in the overlay drawer: open focus lands on the first, Tab wraps at the ends. */
const FOCUSABLE_SELECTOR =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
    'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * App-shell sidenav. `side` mode docks the drawer as an in-flow flex column
 * (so content reflows automatically, no margin recompute); `over` mode floats
 * it as an absolutely-positioned overlay with an optional backdrop. `--ui-*`
 * themed. Public API: mode/opened/position/rail/resizable/sections +
 * open/close/toggle + outputs.
 */
@Component({
    selector: 'lib-sidenav',
    standalone: true,
    exportAs: 'libSidenav',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibSidenavNavComponent, LibResizableDirective, NgTemplateOutlet],
    template: `
        <div class="lib-sidenav-layout">
            <!-- Toolbar slot (above the drawer/content row) -->
            <div class="lib-sidenav-toolbar">
                <ng-content select="[lib-sidenav-toolbar]" />
            </div>

            <div
                class="lib-sidenav-container"
                [class.is-over]="mode() === 'over'"
                [class.is-side]="mode() !== 'over'">
                @if (mode() === 'over' && isOpen() && showBackdrop()) {
                <div class="lib-sidenav-backdrop" (click)="onBackdropClick()"></div>
                }

                <!-- Closed, the drawer is off-screen (over) or zero-width (side)
                     but still in the DOM: inert keeps Tab and assistive
                     technology out of links nobody can see (WCAG 2.4.7).
                     Open over the page, it is a modal dialog: the content
                     under the backdrop goes inert and Tab wraps inside the
                     drawer, so focus never leaves what is on top (2.4.3,
                     2.4.11) and Escape always reaches it. -->
                <aside
                    class="lib-sidenav"
                    [class.lib-sidenav--rail]="rail()"
                    [class.is-open]="isOpen()"
                    [attr.inert]="isOpen() ? null : ''"
                    [attr.role]="isModal() ? 'dialog' : null"
                    [attr.aria-modal]="isModal() ? 'true' : null"
                    [attr.aria-label]="isModal() ? dialogLabel() : null"
                    (keydown.escape)="onEscape()"
                    (keydown.tab)="onTab($event)"
                    (keydown.shift.tab)="onTab($event)"
                    [class.is-end]="position() === 'end'"
                    libResizable
                    cssVar="--lib-sidenav-width"
                    side="right"
                    [minWidth]="resizeMinWidth()"
                    [maxWidth]="resizeMaxWidth()"
                    [storageKey]="resizeStorageKey()"
                    [disabled]="!resizable() || mode() !== 'side' || rail()"
                    (click)="onDrawerClick($event)">
                    <div class="lib-sidenav-content-wrapper">
                        <div class="lib-sidenav-header">
                            <ng-content select="[lib-sidenav-header]" />
                        </div>

                        @if (sections().length > 0) {
                        <div class="lib-sidenav-nav-wrapper">
                            <lib-sidenav-nav
                                [sections]="sections()"
                                [navLabel]="navLabel()"
                                [trackBy]="navTrackBy()"
                                [itemTrailingTemplate]="navItemTrailingTemplate()"
                                [sectionTrailingTemplate]="navSectionTrailingTemplate()"
                                (itemClick)="navItemClick.emit($event)" />
                        </div>
                        }

                        <div class="lib-sidenav-footer">
                            <ng-content select="[lib-sidenav-footer]" />
                        </div>
                    </div>
                </aside>

                <!-- One projection, rendered in whichever box contentLandmark picks. -->
                <ng-template #content><ng-content /></ng-template>
                @if (contentLandmark()) {
                <main class="lib-sidenav-main-content" [attr.inert]="isModal() ? '' : null">
                    <ng-container [ngTemplateOutlet]="content" />
                </main>
                } @else {
                <div class="lib-sidenav-main-content" [attr.inert]="isModal() ? '' : null">
                    <ng-container [ngTemplateOutlet]="content" />
                </div>
                }
            </div>
        </div>
    `,
    styleUrl: './lib-sidenav.component.scss',
})
export class LibSidenavComponent {
    // ===== Inputs =====
    sections = input<LibSidenavNavSection[]>([]);

    // Forwarded verbatim to the inner lib-sidenav-nav (which this component
    // instantiates, so consumers can't bind it directly).
    navTrackBy = input<LibSidenavNavTrackByFn>();
    /** Accessible name of the nav's route lists (translation key); the lib's own "Navigation" when unset. */
    navLabel = input<string | null | undefined>(null);
    navItemTrailingTemplate = input<TemplateRef<LibSidenavNavItemTrailingContext> | null>(null);
    navSectionTrailingTemplate = input<TemplateRef<LibSidenavNavSectionTrailingContext> | null>(
        null,
    );

    /** Backdrop in `over` mode. Null = auto (shown in over mode). */
    hasBackdrop = input<boolean | null>(null);

    mode = input<'over' | 'push' | 'side'>('over');
    opened = input(false, { transform: booleanAttribute });
    position = input<'start' | 'end'>('start');
    disableClose = input(false, { transform: booleanAttribute });

    /**
     * In `over` mode, move focus into the drawer when it opens (its first
     * focusable element) and back to whatever had it when it closes. The
     * drawer usually comes before its trigger in the DOM, so without this Tab
     * from the hamburger would walk on into the page behind the backdrop.
     * `false` (or `'false'`) leaves focus alone. No effect in `side` mode.
     */
    autoFocus = input<boolean | string>(true);

    // Accepted for API compatibility (no-ops in the CSS implementation).
    fixedInViewport = input(false, { transform: booleanAttribute });
    fixedTopGap = input(0, { transform: numberAttribute });
    fixedBottomGap = input(0, { transform: numberAttribute });

    // Resize (desktop / side mode only)
    resizable = input(false, { transform: booleanAttribute });
    resizeMinWidth = input(220, { transform: numberAttribute });
    resizeMaxWidth = input(480, { transform: numberAttribute });
    resizeStorageKey = input<string>('');

    /**
     * Narrow rail variant (desktop): each item is its icon above a one-line
     * label. The rail's width is measured from the rendered labels and set as
     * `--lib-sidenav-rail-width` on the host, so every locale fits unwrapped.
     */
    rail = input(false, { transform: booleanAttribute });

    /**
     * Render the content region as the page's `<main>` landmark. True for an
     * app shell, where the sidenav IS the page. Set it false when the sidenav
     * sits inside a page that already has a `<main>` (an app header over one
     * section with its own nav): a second `<main>` nested in the first gives
     * assistive technology two "main" landmarks and no way to tell which.
     */
    contentLandmark = input(true, { transform: booleanAttribute });

    // ===== Outputs =====
    openedChange = output<boolean>();
    openedStart = output<void>();
    closedStart = output<void>();
    navItemClick = output<LibSidenavNavClickEvent>();
    railSectionClick = output<void>();

    /** Local open state, seeded from `[opened]`; mutated by open/close/toggle. */
    protected readonly isOpen = linkedSignal(() => this.opened());

    /**
     * Open in `over` mode: the drawer covers the content behind a backdrop,
     * so it is a modal dialog and that content is inert until it closes.
     */
    protected readonly isModal = computed(() => this.mode() === 'over' && this.isOpen());

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly document = inject(DOCUMENT);
    private readonly translate = injectOptionalTranslate();
    /** Bumped on translation changes, so `dialogLabel()` re-evaluates under OnPush. */
    private readonly langTick = signal(0);
    /** Labels already reported as over the ceiling, so each warns once. */
    private readonly overlongLabels = new Set<string>();
    /** Open state at the last render; null before the first. */
    private wasOpen: boolean | null = null;
    /** What had focus when the overlay drawer opened, to hand it back on close. */
    private returnFocusTo: HTMLElement | null = null;

    constructor() {
        if (this.translate) {
            const tick = () => this.langTick.update(v => v + 1);
            this.translate.onTranslationChange.pipe(takeUntilDestroyed()).subscribe(tick);
            this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe(tick);
            this.translate.onDefaultLangChange.pipe(takeUntilDestroyed()).subscribe(tick);
        }

        // Size the rail to its labels whenever it is shown or its sections
        // change, then keep watching the labels: a locale switch or a root
        // font-size change resizes them (they are laid out at max-content in
        // rail mode) without any input changing.
        afterRenderEffect(onCleanup => {
            if (!this.rail()) return;
            this.sections();
            this.measureRail();
            if (typeof ResizeObserver === 'undefined') return;
            const observer = new ResizeObserver(() => this.measureRail());
            for (const label of this.railLabels()) observer.observe(label);
            onCleanup(() => observer.disconnect());
        });

        // Overlay focus: into the drawer on open, back to the trigger on close.
        // After render, so the drawer is no longer inert when it is focused.
        afterRenderEffect(() => {
            const open = this.isOpen();
            const over = this.mode() === 'over';
            untracked(() => {
                const changed = this.wasOpen !== null && this.wasOpen !== open;
                this.wasOpen = open;
                if (!changed || !over || !this.autoFocusEnabled()) return;
                if (open) this.focusDrawer();
                else this.restoreFocus();
            });
        });
    }

    /**
     * The modal drawer's accessible name: the nav's label, as the inner
     * lib-sidenav-nav names its route list (`navLabel`, translated, else the
     * lib's own `a11y.sidenav_navigation_label`, "Navigation" without it).
     */
    protected dialogLabel(): string {
        this.langTick();
        const navLabel = this.navLabel();
        if (navLabel) return this.translate ? this.translate.instant(navLabel) : navLabel;
        const key = 'a11y.sidenav_navigation_label';
        const translated = this.translate?.instant(key);
        return translated && translated !== key ? translated : 'Navigation';
    }

    /**
     * Tab wraps inside the modal drawer: from its last focusable element to
     * its first, and Shift+Tab the other way. Without it, Tab leaves the
     * drawer for the toolbar or whatever follows the sidenav on the page.
     */
    protected onTab(event: Event): void {
        if (!this.isModal()) return;
        const drawer = this.drawer();
        if (!drawer) return;
        const focusable = this.focusables(drawer);
        if (focusable.length === 0) {
            event.preventDefault();
            return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = this.document.activeElement;
        const backward = (event as KeyboardEvent).shiftKey;
        if (backward && (active === first || active === drawer)) {
            event.preventDefault();
            last.focus();
        } else if (!backward && active === last) {
            event.preventDefault();
            first.focus();
        }
    }

    /** The drawer's focusable elements in DOM order, skipping hidden ones. */
    private focusables(drawer: HTMLElement): HTMLElement[] {
        return Array.from(drawer.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
            el => !el.closest('[inert]') && this.isShown(el, drawer),
        );
    }

    /**
     * Not `display: none` (itself or an ancestor up to the drawer) and not
     * `visibility: hidden`, as Tab sees it: `lib-sidenav-rail-hide` content
     * and the hidden half of a `railLabel` pair are skipped. Computed style
     * where `checkVisibility` is missing (Safari before 17.4).
     */
    private isShown(el: HTMLElement, drawer: HTMLElement): boolean {
        if (typeof el.checkVisibility === 'function') {
            return el.checkVisibility({ visibilityProperty: true });
        }
        const view = this.document.defaultView;
        if (!view) return true;
        if (view.getComputedStyle(el).visibility === 'hidden') return false;
        for (let node: HTMLElement | null = el; node && node !== drawer; node = node.parentElement) {
            if (view.getComputedStyle(node).display === 'none') return false;
        }
        return true;
    }

    private autoFocusEnabled(): boolean {
        const value = this.autoFocus();
        return value !== false && value !== 'false';
    }

    private drawer(): HTMLElement | null {
        return this.host.nativeElement.querySelector<HTMLElement>('aside.lib-sidenav');
    }

    private focusDrawer(): void {
        const drawer = this.drawer();
        const active = this.document.activeElement as HTMLElement | null;
        if (!drawer || (active && drawer.contains(active))) return;
        this.returnFocusTo = active && active !== this.document.body ? active : null;
        this.focusables(drawer)[0]?.focus({ preventScroll: true });
    }

    /**
     * Only when focus was in the drawer (now inert, so it fell to the body) or
     * already on the body: a close from a click elsewhere keeps that focus.
     */
    private restoreFocus(): void {
        const target = this.returnFocusTo;
        this.returnFocusTo = null;
        const active = this.document.activeElement;
        const lost = !active || active === this.document.body || !!this.drawer()?.contains(active);
        if (target?.isConnected && lost) target.focus({ preventScroll: true });
    }

    /**
     * Set `--lib-sidenav-rail-width` to the longest visible rail label plus
     * the rail's chrome, clamped to [RAIL_MIN_REM, RAIL_MAX_REM]. Labels hidden
     * with `display: none` (collapsed section items, the non-rail form of a
     * `railLabel` pair) measure 0 and drop out on their own.
     */
    private measureRail(): void {
        let longest = 0;
        let longestText = '';
        for (const label of this.railLabels()) {
            if (label.scrollWidth > longest) {
                longest = label.scrollWidth;
                longestText = label.textContent.trim();
            }
        }

        const style = this.host.nativeElement.style;
        if (longest === 0) {
            style.removeProperty(RAIL_WIDTH_VAR);
            return;
        }

        const rootPx = parseFloat(getComputedStyle(this.document.documentElement).fontSize) || 16;
        // A reserved scrollbar gutter (classic scrollbars) narrows the column.
        const wrapper = this.host.nativeElement.querySelector<HTMLElement>(
            '.lib-sidenav-nav-wrapper',
        );
        const gutter = wrapper ? wrapper.offsetWidth - wrapper.clientWidth : 0;
        const needed = (longest + gutter) / rootPx + RAIL_CHROME_REM;

        if (needed > RAIL_MAX_REM && isDevMode() && !this.overlongLabels.has(longestText)) {
            this.overlongLabels.add(longestText);
            console.warn(
                `[lib-sidenav] Rail label "${longestText}" needs ${needed.toFixed(2)}rem, ` +
                    `over the ${RAIL_MAX_REM}rem rail ceiling. Shorten it or give the item a ` +
                    `railLabel; the rail clips it rather than wrapping.`,
            );
        }

        const width = Math.ceil(Math.min(RAIL_MAX_REM, Math.max(RAIL_MIN_REM, needed)) * 100) / 100;
        const value = `${width}rem`;
        if (style.getPropertyValue(RAIL_WIDTH_VAR) !== value) {
            style.setProperty(RAIL_WIDTH_VAR, value);
        }
    }

    private railLabels(): HTMLElement[] {
        return Array.from(
            this.host.nativeElement.querySelectorAll<HTMLElement>(RAIL_LABEL_SELECTOR),
        );
    }

    protected showBackdrop(): boolean {
        return this.hasBackdrop() ?? this.mode() === 'over';
    }

    open(): void {
        this.setOpen(true);
    }
    close(): void {
        this.setOpen(false);
    }
    toggle(): void {
        this.setOpen(!this.isOpen());
    }

    private setOpen(value: boolean): void {
        if (this.isOpen() === value) return;
        (value ? this.openedStart : this.closedStart).emit();
        this.isOpen.set(value);
        this.openedChange.emit(value);
    }

    /** Escape closes the overlay drawer, as the backdrop click does. */
    protected onEscape(): void {
        if (this.mode() === 'over' && this.isOpen() && !this.disableClose()) {
            this.close();
        }
    }

    protected onBackdropClick(): void {
        if (!this.disableClose()) {
            this.close();
        }
    }

    /** In rail mode, a click on a section header asks the consumer to un-rail. */
    protected onDrawerClick(event: MouseEvent): void {
        if (!this.rail()) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('.lib-expansion-panel__header')) {
            this.railSectionClick.emit();
        }
    }
}

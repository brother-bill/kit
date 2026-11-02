import type { TemplateRef } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    DOCUMENT,
    ElementRef,
    ViewEncapsulation,
    afterRenderEffect,
    booleanAttribute,
    inject,
    input,
    isDevMode,
    linkedSignal,
    numberAttribute,
    output,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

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

                <aside
                    class="lib-sidenav"
                    [class.lib-sidenav--rail]="rail()"
                    [class.is-open]="isOpen()"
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
                <main class="lib-sidenav-main-content">
                    <ng-container [ngTemplateOutlet]="content" />
                </main>
                } @else {
                <div class="lib-sidenav-main-content">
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

    // Accepted for API compatibility (no-ops in the CSS implementation).
    autoFocus = input<boolean | string>(true);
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

    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly document = inject(DOCUMENT);
    /** Labels already reported as over the ceiling, so each warns once. */
    private readonly overlongLabels = new Set<string>();

    constructor() {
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

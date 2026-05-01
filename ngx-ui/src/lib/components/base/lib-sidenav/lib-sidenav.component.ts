import {
    ChangeDetectionStrategy,
    Component,
    effect,
    input,
    output,
    ViewEncapsulation,
    viewChild,
} from '@angular/core';

import { MatSidenav, MatSidenavContainer, MatSidenavModule } from '@angular/material/sidenav';
import { LibResizableDirective } from '../lib-resizable/lib-resizable.directive';
import { LibSidenavNavComponent } from '../lib-sidenav-nav/lib-sidenav-nav.component';
import type {
    LibSidenavNavSection,
    LibSidenavNavClickEvent,
} from '../lib-sidenav-nav/lib-sidenav-nav.types';

@Component({
    selector: 'lib-sidenav',
    standalone: true,
    exportAs: 'libSidenav',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatSidenavModule, LibSidenavNavComponent, LibResizableDirective],
    template: `
        <div class="lib-sidenav-layout">
            <!-- Toolbar slot (above sidenav container) -->
            <div class="lib-sidenav-toolbar">
                <ng-content select="[lib-sidenav-toolbar]" />
            </div>

            <mat-sidenav-container class="lib-sidenav-container" [hasBackdrop]="hasBackdrop()">
                <mat-sidenav
                    #innerSidenav
                    class="lib-sidenav"
                    [class.lib-sidenav--rail]="rail()"
                    libResizable
                    cssVar="--lib-sidenav-width"
                    side="right"
                    [minWidth]="resizeMinWidth()"
                    [maxWidth]="resizeMaxWidth()"
                    [storageKey]="resizeStorageKey()"
                    [disabled]="!resizable() || mode() !== 'side' || rail()"
                    [mode]="mode()"
                    [opened]="opened()"
                    [position]="position()"
                    [disableClose]="disableClose()"
                    [autoFocus]="autoFocus()"
                    [fixedInViewport]="fixedInViewport()"
                    [fixedTopGap]="fixedTopGap()"
                    [fixedBottomGap]="fixedBottomGap()"
                    (openedChange)="openedChange.emit($event)"
                    (openedStart)="openedStart.emit()"
                    (closedStart)="closedStart.emit()"
                    (widthChange)="onResizableWidthChange()"
                    (click)="onDrawerClick($event)">
                    <div class="lib-sidenav-content-wrapper">
                        <!-- Header slot for custom content (e.g., user profile) -->
                        <div class="lib-sidenav-header">
                            <ng-content select="[lib-sidenav-header]" />
                        </div>

                        <!-- Navigation sections from config -->
                        @if (sections().length > 0) {
                        <div class="lib-sidenav-nav-wrapper">
                            <lib-sidenav-nav
                                [sections]="sections()"
                                (itemClick)="navItemClick.emit($event)" />
                        </div>
                        }

                        <!-- Footer slot for custom content (e.g., theme toggle) -->
                        <div class="lib-sidenav-footer">
                            <ng-content select="[lib-sidenav-footer]" />
                        </div>
                    </div>
                </mat-sidenav>

                <mat-sidenav-content class="lib-sidenav-main-content">
                    <ng-content />
                </mat-sidenav-content>
            </mat-sidenav-container>
        </div>
    `,
    styles: [
        `
            /* Main layout container for Google Drive-style framing */
            .lib-sidenav-layout {
                display: flex;
                flex-direction: column;
                height: 100vh;
                width: 100%;
                background-color: var(--mat-sys-surface-container-low);
            }

            /* Toolbar at top - same background as sidenav */
            .lib-sidenav-toolbar {
                flex-shrink: 0;
                background-color: var(--mat-sys-surface-container-low);
            }

            .lib-sidenav-container {
                flex: 1;
                min-height: 0;
                background-color: var(--mat-sys-surface-container-low);
            }

            /*
             * Material 21 ships .mat-drawer with position: relative, which
             * keeps it in normal block flow. In every mode this is wrong for
             * a docked-or-overlaying app shell:
             *  - side mode: drawer-and-content stack vertically instead of
             *    side-by-side (Material expects a flex container — we never
             *    provided one).
             *  - over mode: when closed, the drawer becomes visibility:hidden
             *    but its block-level box still reserves a drawer-wide column
             *    in flow, leaving an empty band where the sidenav used to be.
             *
             * Absolute-positioning the drawer scoped to .lib-sidenav-container
             * removes it from flow in BOTH modes. Material then drives layout
             * via the content margins it already computes:
             *  - side mode  → _contentMargins.left = drawerWidth (makes space)
             *  - over mode  → _contentMargins.left = 0 (content fills width)
             *  - push mode  → also drawerWidth, with the drawer transformed
             */
            .mat-drawer-container.lib-sidenav-container .mat-drawer {
                position: absolute;
                top: 0;
                bottom: 0;
            }

            .mat-drawer-container.lib-sidenav-container .mat-drawer:not(.mat-drawer-end) {
                left: 0;
            }

            .mat-drawer-container.lib-sidenav-container .mat-drawer.mat-drawer-end {
                right: 0;
            }

            .lib-sidenav {
                background-color: var(--mat-sys-surface-container-low);
                border-right: none;
            }

            /*
             * Width rules need specificity (0,3,0) to beat the theme rule
             * (html.look-material .mat-sidenav width override) in
             * _components.scss (specificity 0,2,1). We chain on the same
             * .mat-drawer-container.lib-sidenav-container parent the position
             * rules below already use, then add the .mat-drawer descendant.
             *
             * libResizable writes the user-resized width to --lib-sidenav-width
             * (via cssVar input). The default 280px applies when nothing is
             * persisted. Rail mode below bumps to (0,4,0) and overrides.
             */
            .mat-drawer-container.lib-sidenav-container .mat-drawer.lib-sidenav {
                width: var(--lib-sidenav-width, 280px);
            }

            /*
             * Rail variant — narrow icon-with-label-stack sidenav. 88px is
             * wide enough to fit single-word labels at the label-small font
             * size (Transactions, Household, Billing) on one line; longer
             * two-word labels (Manage Connections) wrap gracefully via
             * white-space: normal below. Override via the
             * --lib-sidenav-rail-width CSS variable in your theme.
             */
            .mat-drawer-container.lib-sidenav-container .mat-drawer.lib-sidenav.lib-sidenav--rail {
                width: var(--lib-sidenav-rail-width, 88px);
            }

            /*
             * Rail mode hides only the elements that genuinely don't fit:
             * balances (numeric, can be 5+ chars), the per-account ellipsis
             * action button, and the chevron indicator. Labels stay visible
             * — they're stacked under the icon below. Consumer-projected
             * content can still opt out via the .lib-sidenav-rail-hide class.
             *
             * The resize handle is also hidden here. libResizable's disabled
             * input only short-circuits creation (in afterNextRender) and isn't
             * reactive — once the handle is in the DOM, toggling disabled
             * leaves it. In rail mode the handle's 1px ::before line sat at the
             * rail's right edge and visually crowded the centered icon column.
             */
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav-item-balance,
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav-section-balance,
            .lib-sidenav.lib-sidenav--rail .mat-mdc-list-item-meta,
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav-secondary-action,
            .lib-sidenav.lib-sidenav--rail .mat-expansion-indicator,
            .lib-sidenav.lib-sidenav--rail .lib-resize-handle,
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-rail-hide {
                display: none;
            }

            /*
             * scrollbar-gutter: stable on the default wrapper reserves ~15px
             * on the inline-end (right) side whether the scrollbar is showing
             * or not. In a 280px sidenav that's invisible; in an 88px rail it
             * makes the content area asymmetric (the right gutter shifts the
             * usable area left), so a centered icon column lands left of the
             * rail's true center. Switching to auto removes the always-on
             * gutter; symmetric 8px horizontal padding then insets the buttons
             * and expansion headers from the rail edges so they don't sit
             * flush against the sidenav border.
             */
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav-wrapper {
                padding-left: 8px;
                padding-right: 8px;
                scrollbar-gutter: auto;
            }
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav .mat-mdc-list-item {
                flex-direction: column;
                justify-content: center;
                align-items: center;
                height: auto;
                min-height: 64px;
                padding: 6px 4px;
                gap: 4px;
            }
            .lib-sidenav.lib-sidenav--rail
                .lib-sidenav-nav
                .mat-mdc-list-item
                mat-icon[matListItemIcon] {
                margin: 0 !important;
            }
            /* The MDC content slot is the text wrapper. Make it grow only
             * to its intrinsic content (no flex stretch) and center text. */
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav .mdc-list-item__content {
                flex: 0 0 auto;
                text-align: center;
                width: 100%;
                padding: 0;
            }
            /* Smaller label font in rail — using Material's label-small token
             * for consistency with the rest of the design system. Allow text
             * to wrap so two-word labels (e.g. "Add Account") don't truncate. */
            .lib-sidenav.lib-sidenav--rail .mat-mdc-list-item-title,
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav-item-label {
                font-size: var(--mat-sys-label-small-size, 11px);
                line-height: var(--mat-sys-label-small-line-height, 1.2);
                letter-spacing: var(--mat-sys-label-small-tracking, 0.5px);
                font-weight: var(--mat-sys-label-small-weight, 500);
                white-space: normal;
                text-overflow: clip;
                text-align: center;
            }

            /* Same stack treatment for expansion-panel section headers. */
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav-expansion-header {
                padding: 6px 4px !important;
                height: auto !important;
                min-height: 64px !important;
            }
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav-expansion-title {
                /*
                 * Material's .mat-expansion-panel-header-title rule
                 * (specificity 0,1,0) sets margin-right 16px as a default
                 * gutter to the chevron. The chevron is hidden in rail
                 * mode, but the margin remains, shifting the entire title
                 * 16px left of true center — visibly misaligned with the
                 * top-level list-item icons. Our (0,3,0) rule below
                 * beats Material's specificity and zeroes the margin so
                 * the column is dead-centered. Same one-shot fix replaces
                 * the centerline mismatch the user observed.
                 */
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 4px;
                width: 100%;
                margin-right: 0;
            }
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav-expansion-title mat-icon {
                margin: 0;
            }
            .lib-sidenav.lib-sidenav--rail .lib-sidenav-nav-expansion-title > span {
                font-size: var(--mat-sys-label-small-size, 11px);
                line-height: var(--mat-sys-label-small-line-height, 1.2);
                letter-spacing: var(--mat-sys-label-small-tracking, 0.5px);
                font-weight: var(--mat-sys-label-small-weight, 500);
                text-align: center;
            }

            /*
             * Hide expansion-panel bodies in rail mode — clicking the section
             * header un-rails (see railSectionClick output) so the user gets
             * the full content via the auto-expand handoff.
             */
            .lib-sidenav.lib-sidenav--rail .mat-expansion-panel-content-wrapper {
                display: none;
            }

            /*
             * box-sizing: border-box keeps the wrapper's outer width pinned to
             * its allotted flex space when padding is applied below — without
             * it, default content-box adds padding-left to width and pushes the
             * box past Material's .mat-drawer-inner-container, which surfaces
             * as a fixed horizontal scrollbar regardless of resize.
             */
            .lib-sidenav-content-wrapper {
                display: flex;
                flex-direction: column;
                height: 100%;
                overflow: hidden;
                box-sizing: border-box;
                min-width: 0;
            }

            .lib-sidenav-header {
                flex-shrink: 0;
            }

            .lib-sidenav-nav-wrapper {
                flex: 1;
                overflow-y: auto;
                overflow-x: hidden;
                scrollbar-gutter: stable;
                /* 8px padding here + 8px icon margin = 16px from edge, matching scrollbar gutter */
                padding-left: 8px;
                box-sizing: border-box;
                min-width: 0;
            }

            .lib-sidenav-footer {
                flex-shrink: 0;
                min-width: 0;
            }

            /* Main content area - lighter background, rounded corners applied by child */
            .lib-sidenav-main-content.mat-drawer-content {
                display: flex;
                flex-direction: column;
                height: 100%;
                background-color: transparent;
            }

            /* Allow direct children to fill available space */
            .lib-sidenav-main-content > * {
                flex: 1;
                min-height: 0;
            }
        `,
    ],
})
export class LibSidenavComponent {
    private readonly innerSidenavRef = viewChild.required(MatSidenav);
    private readonly innerContainerRef = viewChild.required(MatSidenavContainer);
    private contentMarginsRafId: number | null = null;

    constructor() {
        // Material's MatSidenavContainer recomputes content margins only on
        // mode change, drawer open/close, or container ResizeObserver fires.
        // Toggling the rail class changes the drawer's CSS width without any
        // of those — content stays pinned at the pre-rail margin until the
        // next legitimate trigger. Force a recompute when rail() flips so
        // mat-sidenav-content's margin-left tracks the new drawer width.
        // requestAnimationFrame defers the call until after Angular has
        // applied the class change AND the browser has performed layout, so
        // Material measures the new (rail or full) width.
        effect(() => {
            this.rail();
            requestAnimationFrame(() => {
                this.innerContainerRef().updateContentMargins();
            });
        });
    }

    // Navigation sections (config-based)
    sections = input<LibSidenavNavSection[]>([]);

    // Container inputs
    hasBackdrop = input<boolean | null>(null);

    // Sidenav inputs
    mode = input<'over' | 'push' | 'side'>('over');
    opened = input<boolean>(false);
    position = input<'start' | 'end'>('start');
    disableClose = input<boolean>(false);
    autoFocus = input<boolean | string>(true);
    fixedInViewport = input<boolean>(false);
    fixedTopGap = input<number>(0);
    fixedBottomGap = input<number>(0);

    // ===== Resize support (desktop / `mode='side'` only) =====
    /**
     * When true, exposes a draggable handle on the sidenav's trailing edge so the user
     * can resize the navigation column. Auto-disabled in `over`/`push` modes (where
     * the sidenav floats over content) and on touch devices via the directive's CSS.
     */
    resizable = input<boolean>(false);
    resizeMinWidth = input<number>(220);
    resizeMaxWidth = input<number>(480);
    /** localStorage key for persisted width. Pass `''` to disable persistence. */
    resizeStorageKey = input<string>('');

    /**
     * When true, the sidenav renders in "rail" mode — a narrow icon-only
     * variant. Width is controlled by the `--lib-sidenav-rail-width` CSS
     * variable (default 72px); labels, balances, and expansion-panel chrome
     * are hidden. The resize handle is suppressed (toggle out of rail to
     * resize). Designed for desktop-only — on compact viewports prefer
     * toggling `[opened]` to show/hide the full overlay drawer.
     *
     * Consumer-projected content (footer/header slots) can opt into hiding
     * by adding the `lib-sidenav-rail-hide` class to elements that should
     * disappear in rail mode.
     */
    rail = input<boolean>(false);

    // Outputs
    openedChange = output<boolean>();
    openedStart = output<void>();
    closedStart = output<void>();
    navItemClick = output<LibSidenavNavClickEvent>();

    /**
     * Fires when the user clicks an expansion-panel header while the sidenav
     * is in rail mode. Consumers can use this signal to exit rail mode so
     * the section the user just clicked actually shows its expanded content
     * — without this, the click would toggle Material's internal expanded
     * state but produce no visible change (the panel body is hidden by the
     * rail CSS). Material still fires its own expansion on the same click,
     * so by the time the rail un-collapses the section is already open.
     */
    railSectionClick = output<void>();

    // Expose the MatSidenav instance for programmatic control
    get matSidenav(): MatSidenav {
        return this.innerSidenavRef();
    }

    // Proxy common methods
    open() {
        return this.innerSidenavRef().open();
    }

    close() {
        return this.innerSidenavRef().close();
    }

    toggle() {
        return this.innerSidenavRef().toggle();
    }

    /**
     * Forwarded from `[libResizable] (widthChange)`. Material's
     * `MatSidenavContainer` only recomputes content margins on mode change,
     * open/close, or container resize — it doesn't observe the drawer's own
     * width. When the user drags the resize handle we ask the container to
     * re-run that computation so `mat-sidenav-content`'s `margin-left` tracks
     * the new drawer width and stops overlapping.
     *
     * `widthChange` fires on every pointermove (60+ Hz during a drag). Each
     * `updateContentMargins()` call reads + writes layout, so we batch with
     * rAF to coalesce to one update per frame. The drag still feels live
     * because rAF runs at the display's refresh rate.
     */
    /**
     * Click handler on the drawer host. Used to detect clicks on
     * expansion-panel headers while in rail mode and emit `railSectionClick`
     * so consumers can un-rail. We don't preventDefault — Material's own
     * expansion-toggle handler still runs, which means the section is in
     * its expanded state by the time the consumer un-rails.
     */
    protected onDrawerClick(event: MouseEvent): void {
        if (!this.rail()) return;
        const target = event.target as HTMLElement | null;
        if (target?.closest('.mat-expansion-panel-header')) {
            this.railSectionClick.emit();
        }
    }

    protected onResizableWidthChange(): void {
        if (this.contentMarginsRafId !== null) return;
        this.contentMarginsRafId = requestAnimationFrame(() => {
            this.contentMarginsRafId = null;
            this.innerContainerRef().updateContentMargins();
        });
    }
}

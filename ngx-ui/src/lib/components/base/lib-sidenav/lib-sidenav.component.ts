import {
    ChangeDetectionStrategy,
    Component,
    input,
    output,
    ViewEncapsulation,
    viewChild,
} from '@angular/core';

import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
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
                    libResizable
                    side="right"
                    [minWidth]="resizeMinWidth()"
                    [maxWidth]="resizeMaxWidth()"
                    [storageKey]="resizeStorageKey()"
                    [disabled]="!resizable() || mode() !== 'side'"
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
                    (closedStart)="closedStart.emit()">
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
                /*
                 * Width comes from a CSS variable so the [libResizable] directive can
                 * mutate it via inline style. Material's MatSidenav respects whatever
                 * width is on the host element.
                 */
                width: var(--lib-sidenav-width, 280px);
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

    // Outputs
    openedChange = output<boolean>();
    openedStart = output<void>();
    closedStart = output<void>();
    navItemClick = output<LibSidenavNavClickEvent>();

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
}

import {
    ChangeDetectionStrategy,
    Component,
    input,
    output,
    ViewEncapsulation,
    ViewChild,
} from '@angular/core';

import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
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
    imports: [MatSidenavModule, LibSidenavNavComponent],
    template: `
        <mat-sidenav-container class="lib-sidenav-container" [hasBackdrop]="hasBackdrop()">
            <mat-sidenav
                #innerSidenav
                class="lib-sidenav"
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
                    @if (sections() && sections()!.length > 0) {
                    <div class="lib-sidenav-nav-wrapper">
                        <lib-sidenav-nav
                            [sections]="sections()!"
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
    `,
    styles: [
        `
            .lib-sidenav-container {
                height: 100vh;
                width: 100%;
            }

            .lib-sidenav {
                /*width: 256px;*/
                border-right: 1px solid rgba(0, 0, 0, 0.12);
            }

            .lib-sidenav-content-wrapper {
                display: flex;
                flex-direction: column;
                height: 100%;
                overflow: hidden;
            }

            .lib-sidenav-header {
                flex-shrink: 0;
            }

            .lib-sidenav-nav-wrapper {
                flex: 1;
                overflow-y: auto;
                overflow-x: hidden;
                scrollbar-gutter: stable;
            }

            .lib-sidenav-footer {
                flex-shrink: 0;
            }

            /* Override Material's display: block to enable flex layout */
            .lib-sidenav-main-content.mat-drawer-content {
                display: flex;
                flex-direction: column;
                height: 100%;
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
    @ViewChild('innerSidenav', { read: MatSidenav, static: false })
    private innerSidenavRef!: MatSidenav;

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

    // Outputs
    openedChange = output<boolean>();
    openedStart = output<void>();
    closedStart = output<void>();
    navItemClick = output<LibSidenavNavClickEvent>();

    // Expose the MatSidenav instance for programmatic control
    get matSidenav(): MatSidenav {
        return this.innerSidenavRef;
    }

    // Proxy common methods
    open() {
        return this.innerSidenavRef.open();
    }

    close() {
        return this.innerSidenavRef.close();
    }

    toggle() {
        return this.innerSidenavRef.toggle();
    }
}

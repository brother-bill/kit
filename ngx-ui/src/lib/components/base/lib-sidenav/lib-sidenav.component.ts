import type { TemplateRef } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    booleanAttribute,
    input,
    linkedSignal,
    numberAttribute,
    output,
} from '@angular/core';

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
    imports: [LibSidenavNavComponent, LibResizableDirective],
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

                <main class="lib-sidenav-main-content">
                    <ng-content />
                </main>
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

    /** Narrow icon+label rail variant (desktop). */
    rail = input(false, { transform: booleanAttribute });

    // ===== Outputs =====
    openedChange = output<boolean>();
    openedStart = output<void>();
    closedStart = output<void>();
    navItemClick = output<LibSidenavNavClickEvent>();
    railSectionClick = output<void>();

    /** Local open state, seeded from `[opened]`; mutated by open/close/toggle. */
    protected readonly isOpen = linkedSignal(() => this.opened());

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

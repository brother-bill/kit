import {
    ChangeDetectionStrategy,
    Component,
    input,
    output,
    ViewEncapsulation,
} from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatDividerModule } from '@angular/material/divider';
import { MatExpansionModule } from '@angular/material/expansion';
import { TranslateModule } from '@ngx-translate/core';
import type {
    LibSidenavNavSection,
    LibSidenavNavItem,
    LibSidenavNavClickEvent,
} from './lib-sidenav-nav.types';

@Component({
    selector: 'lib-sidenav-nav',
    standalone: true,
    exportAs: 'libSidenavNav',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        RouterModule,
        MatIconModule,
        MatListModule,
        MatDividerModule,
        MatExpansionModule,
        TranslateModule,
        CurrencyPipe,
    ],
    template: `
        <div class="lib-sidenav-nav">
            @for (section of sections(); track $index) { @if (section.isCollapsible) {
            <!-- Collapsible section (account types) -->
            <mat-expansion-panel class="lib-sidenav-nav-expansion">
                <mat-expansion-panel-header class="lib-sidenav-nav-expansion-header">
                    <mat-panel-title class="lib-sidenav-nav-expansion-title">
                        @if (section.icon) {
                        <mat-icon>{{ section.icon }}</mat-icon>
                        } @if (section.title) {
                        <span>{{ section.title | translate }}</span>
                        } @if (section.totalBalance !== undefined) {
                        <span
                            class="lib-sidenav-nav-section-balance"
                            [class.balance-positive]="section.totalBalance >= 0"
                            [class.balance-negative]="section.totalBalance < 0"
                            [attr.aria-label]="
                                'a11y.total_balance'
                                    | translate
                                        : {
                                              amount:
                                                  (section.totalBalance
                                                  | currency : 'USD' : 'symbol' : '1.0-0')
                                          }
                            ">
                            {{ section.totalBalance | currency : 'USD' : 'symbol' : '1.0-0' }}
                        </span>
                        }
                    </mat-panel-title>
                </mat-expansion-panel-header>

                <!-- Items within collapsible section - use mat-action-list for buttons -->
                <mat-action-list class="lib-sidenav-nav-section-items" role="list">
                    @for (item of section.items; track getItemTrackId(item, $index)) { @if
                    (item.isSubheader) {
                    <!-- Institution divider -->
                    @if ($index > 0) {
                    <mat-divider />
                    } } @else {
                    <!-- Clickable account item -->
                    <div
                        class="lib-sidenav-nav-item-container"
                        [class.has-secondary-action]="item.secondaryActionIcon">
                        <button
                            mat-list-item
                            type="button"
                            [class]="item.class"
                            [disabled]="item.disabled"
                            (click)="onItemClick(item)">
                            @if (item.icon) {
                            <mat-icon matListItemIcon>{{ item.icon }}</mat-icon>
                            }
                            <span matListItemTitle class="lib-sidenav-nav-item-label">{{
                                item.label
                            }}</span>
                            @if (item.subLabel) {
                            <span matListItemLine class="lib-sidenav-nav-item-sublabel">{{
                                item.subLabel | translate : item.subLabelParams ?? {}
                            }}</span>
                            } @if (hasBalance(item.data)) {
                            <span
                                matListItemMeta
                                class="lib-sidenav-nav-item-balance"
                                [class.balance-positive]="getBalance(item.data) >= 0"
                                [class.balance-negative]="getBalance(item.data) < 0">
                                {{ getBalance(item.data) | currency : 'USD' : 'symbol' : '1.0-0' }}
                            </span>
                            }
                        </button>
                        @if (item.secondaryActionIcon) {
                        <button
                            type="button"
                            class="lib-sidenav-nav-secondary-action"
                            [attr.aria-label]="
                                'a11y.more_options_for' | translate : { label: item.label }
                            "
                            (click)="onSecondaryActionClick($event, item)">
                            <mat-icon>{{ item.secondaryActionIcon }}</mat-icon>
                        </button>
                        }
                    </div>
                    } }
                </mat-action-list>
            </mat-expansion-panel>
            } @else {
            <!-- Non-collapsible section -->
            @if (section.title) {
            <h3 mat-subheader class="lib-sidenav-nav-section-title">
                {{ section.title | translate }}
            </h3>
            }

            <!-- Only render lists if section has items -->
            @if (section.items.length > 0) {
            <!-- Check if section has navigation items (routes) or action items -->
            @if (hasRoutes(section)) {
            <!-- Use mat-nav-list for navigation -->
            <mat-nav-list [attr.aria-label]="'a11y.sidenav_navigation_label' | translate">
                @for (item of section.items; track getItemTrackId(item, $index)) {
                <a
                    mat-list-item
                    [routerLink]="item.route"
                    [routerLinkActive]="'active'"
                    [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
                    [class]="item.class"
                    [class.disabled]="item.disabled">
                    @if (item.icon) {
                    <mat-icon matListItemIcon>{{ item.icon }}</mat-icon>
                    }
                    <span matListItemTitle>{{ item.label | translate }}</span>
                </a>
                }
            </mat-nav-list>
            } @else {
            <!-- Use mat-action-list for buttons -->
            <mat-action-list role="list">
                @for (item of section.items; track getItemTrackId(item, $index)) {
                <button
                    mat-list-item
                    type="button"
                    [class]="item.class"
                    [disabled]="item.disabled"
                    (click)="onItemClick(item)">
                    @if (item.icon) {
                    <mat-icon matListItemIcon>{{ item.icon }}</mat-icon>
                    }
                    <span matListItemTitle>{{ item.label | translate }}</span>
                </button>
                }
            </mat-action-list>
            } } }

            <!-- Divider after each section except the last -->
            @if ($index < sections().length - 1) {
            <mat-divider />
            } }
        </div>
    `,
    styles: [
        `
            /*
             * The custom element <lib-sidenav-nav> has no default display, which
             * browsers render as inline. When laid out as a flex item with
             * display: inline, the box doesn't establish a block formatting
             * context and its block-level children can compute widths that
             * surface as horizontal overflow on ancestor scroll containers
             * (here: Material's .mat-drawer-inner-container). Forcing
             * display: block makes the host take its allotted flex width and
             * lets overflow: hidden on parents actually bound nested content.
             */
            lib-sidenav-nav {
                display: block;
            }

            .lib-sidenav-nav {
                padding: 0;

                /* Slight border-radius for hover/selection states */
                .mat-mdc-list-item {
                    padding-left: 0 !important;
                    padding-right: 0 !important;
                    border-radius: 8px !important;
                }
            }

            /* Section title styling */
            .lib-sidenav-nav-section-title {
                font-size: 0.875rem;
                font-weight: 500;
                text-transform: uppercase;
                opacity: 0.6;
                /* 8px left to align with icon start */
                padding: 0.75rem 0 0.5rem 8px !important;
                line-height: 1.5;
                margin: 0;
            }

            /* Expansion panel styling */
            .lib-sidenav-nav-expansion {
                box-shadow: none !important;
                background: transparent !important;
                margin: 0 !important;
                border-radius: 8px !important;
            }

            .lib-sidenav-nav-expansion-header {
                /* Right padding for chevron icon */
                padding: 0 8px 0 0 !important;
                height: 48px !important;
                min-height: 48px !important;
                border-radius: 8px !important;
            }

            /* Hover effect for expansion panel header */
            .lib-sidenav-nav-expansion-header:hover {
                background-color: rgba(0, 0, 0, 0.04);
            }

            .lib-sidenav-nav-expansion-title {
                display: flex;
                align-items: center;
                font-size: 1rem;
                font-weight: 500;
                width: 100%;
            }

            .lib-sidenav-nav-expansion-title mat-icon {
                /* Match list item icon styling: 8px from edge, 16px gap to text */
                font-size: 24px;
                width: 24px;
                height: 24px;
                margin-left: 8px;
                margin-right: 16px;
                flex-shrink: 0;
            }

            /* Section balance styling */
            .lib-sidenav-nav-section-balance {
                margin-left: auto;
                font-size: 1rem;
                font-weight: 600;
                padding-left: 0.5rem;
            }

            .lib-sidenav-nav-section-balance.balance-positive {
                color: var(--mat-sys-success);
            }

            .lib-sidenav-nav-section-balance.balance-negative {
                color: var(--mat-sys-error);
            }

            /* Items within expansion panel */
            .lib-sidenav-nav-section-items {
                padding: 0 !important;
                background: transparent;
            }

            /* Subheader styling within expansion panels */
            .lib-sidenav-nav-subheader {
                font-size: 0.75rem;
                font-weight: 500;
                text-transform: uppercase;
                opacity: 0.7;
                padding: 0.5rem 1rem 0.25rem 1rem !important;
                line-height: 1.5;
            }

            /* Cursor pointer for interactive elements */
            .lib-sidenav-nav a[mat-list-item],
            .lib-sidenav-nav button[mat-list-item] {
                cursor: pointer;
            }

            /* Hover effects for list items */
            .lib-sidenav-nav a[mat-list-item]:hover:not(.disabled),
            .lib-sidenav-nav button[mat-list-item]:hover:not(:disabled) {
                background-color: rgba(0, 0, 0, 0.04);
            }

            /* Active state for navigation links */
            .lib-sidenav-nav a[mat-list-item].active {
                background-color: color-mix(in srgb, var(--mat-sys-primary) 12%, transparent);
                color: var(--mat-sys-primary);
            }

            .lib-sidenav-nav a[mat-list-item].active mat-icon {
                color: var(--mat-sys-primary);
            }

            /* Consistent icon styling for all nav list items */
            .lib-sidenav-nav .mat-mdc-list-item mat-icon[matListItemIcon] {
                font-size: 24px;
                width: 24px;
                height: 24px;
                /* 8px from button edge, 16px gap to text */
                margin-left: 8px !important;
                margin-right: 16px !important;
                flex-shrink: 0;
            }

            /* Dot icon styling for account items (inside expansion panels) */
            .lib-sidenav-nav-section-items .mat-mdc-list-item mat-icon[matListItemIcon] {
                font-size: 8px;
                width: 8px;
                height: 8px;
                /* Center the 8px dot in same visual space as 24px icon */
                /* 8px + 24px + 16px = 48px, so dot: 16px + 8px + 24px = 48px */
                margin-left: 16px !important;
                margin-right: 24px !important;
            }

            /* Item label styling */
            .lib-sidenav-nav-item-label {
                flex: 1;
                min-width: 0;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                text-align: left;
            }

            /* Balance styling */
            .lib-sidenav-nav-item-balance {
                font-size: 1rem;
                font-weight: 500;
                flex-shrink: 0;
                text-align: right;
            }

            /* Secondary line under the item label (e.g. "$1,209.77 available") */
            .lib-sidenav-nav-item-sublabel {
                font-size: 0.7rem;
                color: var(--mat-sys-on-surface-variant);
                font-variant-numeric: tabular-nums;
            }

            /* Use higher specificity to override Material's default text color */
            .lib-sidenav-nav button[mat-list-item] .lib-sidenav-nav-item-balance.balance-positive {
                color: var(--mat-sys-success) !important;
            }

            .lib-sidenav-nav button[mat-list-item] .lib-sidenav-nav-item-balance.balance-negative {
                color: var(--mat-sys-error) !important;
            }

            /* List item adjustments */
            .lib-sidenav-nav .mat-mdc-list-item {
                height: auto;
                min-height: 48px;
            }

            .lib-sidenav-nav mat-divider {
                margin: 0.5rem 0;
            }

            /* Expansion panel body */
            .lib-sidenav-nav-expansion .mat-expansion-panel-body {
                padding: 0 !important;
            }

            /* Dark mode hover effects */
            html.dark .lib-sidenav-nav-expansion-header:hover,
            html.dark .lib-sidenav-nav a[mat-list-item]:hover:not(.disabled),
            html.dark .lib-sidenav-nav button[mat-list-item]:hover:not(:disabled) {
                background-color: rgba(255, 255, 255, 0.08);
            }

            /* Secondary action container */
            .lib-sidenav-nav-item-container {
                position: relative;
                display: flex;
                align-items: center;
            }

            .lib-sidenav-nav-item-container button[mat-list-item] {
                flex: 1;
            }

            .lib-sidenav-nav-secondary-action {
                position: absolute;
                right: 8px;
                top: 50%;
                transform: translateY(-50%);
                width: 32px;
                height: 32px;
                border: none;
                background: transparent;
                border-radius: 50%;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                opacity: 0;
                transition: opacity 0.15s ease;
            }

            .lib-sidenav-nav-secondary-action mat-icon {
                font-size: 18px;
                width: 18px;
                height: 18px;
                color: var(--mat-sys-on-surface-variant);
            }

            .lib-sidenav-nav-item-container:hover .lib-sidenav-nav-secondary-action,
            .lib-sidenav-nav-secondary-action:focus {
                opacity: 1;
            }

            .lib-sidenav-nav-secondary-action:hover {
                background-color: rgba(0, 0, 0, 0.08);
            }

            html.dark .lib-sidenav-nav-secondary-action:hover {
                background-color: rgba(255, 255, 255, 0.12);
            }

            /* Adjust balance position when secondary action exists */
            .lib-sidenav-nav-item-container.has-secondary-action .lib-sidenav-nav-item-balance {
                padding-right: 32px;
            }
        `,
    ],
})
export class LibSidenavNavComponent {
    // Navigation sections configuration
    sections = input.required<LibSidenavNavSection[]>();

    // Event emitted when a nav item is clicked
    itemClick = output<LibSidenavNavClickEvent>();

    onItemClick(item: LibSidenavNavItem): void {
        if (item.disabled) return;

        this.itemClick.emit({
            item,
            data: item.data,
        });
    }

    onSecondaryActionClick(event: MouseEvent, item: LibSidenavNavItem): void {
        event.stopPropagation();
        if (item.disabled) return;

        this.itemClick.emit({
            item,
            data: item.secondaryActionData ?? item.data,
            isSecondaryAction: true,
        });
    }

    // Helper to check if section has routes (for determining list type)
    hasRoutes(section: LibSidenavNavSection): boolean {
        return section.items.some(item => item.route !== undefined);
    }

    // Helper to get unique track ID for items
    getItemTrackId(item: LibSidenavNavItem, index: number): string {
        // Use accountNumericId from data if available (guaranteed unique database ID)
        if (
            item.data &&
            typeof item.data === 'object' &&
            'accountNumericId' in item.data &&
            typeof item.data.accountNumericId === 'number'
        ) {
            return `account-${item.data.accountNumericId}`;
        }
        // Use route if available (for navigation items)
        if (item.route) {
            return item.route;
        }
        // Fallback to label + index
        return `${item.label}-${index}`;
    }

    // Type guard for data with balance
    hasBalance(data: unknown): data is { balance: number } {
        return (
            data !== null &&
            typeof data === 'object' &&
            'balance' in data &&
            typeof (data as { balance: unknown }).balance === 'number'
        );
    }

    // Helper to get balance from data
    getBalance(data: unknown): number {
        return this.hasBalance(data) ? data.balance : 0;
    }
}

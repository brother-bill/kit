import {
    ChangeDetectionStrategy,
    Component,
    input,
    output,
    ViewEncapsulation,
} from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { RouterModule } from '@angular/router';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import {
    LibListComponent,
    LibListItemDirective,
    LibListItemIconDirective,
} from '../lib-list/lib-list.component';
import { LibDividerComponent } from '../lib-divider/lib-divider.component';
import {
    LibExpansionPanelComponent,
    LibExpansionPanelHeaderComponent,
    LibPanelTitleComponent,
} from '../lib-expansion-panel/lib-expansion-panel.component';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';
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
        LibIconComponent,
        LibListComponent,
        LibListItemDirective,
        LibListItemIconDirective,
        LibDividerComponent,
        LibExpansionPanelComponent,
        LibExpansionPanelHeaderComponent,
        LibPanelTitleComponent,
        LibTranslatePipe,
        CurrencyPipe,
    ],
    template: `
        <div class="lib-sidenav-nav">
            @for (section of sections(); track $index) { @if (section.isCollapsible) {
            <!-- Collapsible section (account types) -->
            <lib-expansion-panel class="lib-sidenav-nav-expansion">
                <lib-expansion-panel-header class="lib-sidenav-nav-expansion-header">
                    <lib-panel-title class="lib-sidenav-nav-expansion-title">
                        @if (section.icon) {
                        <lib-icon [name]="section.icon" />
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
                    </lib-panel-title>
                </lib-expansion-panel-header>

                <!-- Items within collapsible section -->
                <lib-list class="lib-sidenav-nav-section-items">
                    @for (item of section.items; track getItemTrackId(item, $index)) { @if
                    (item.isSubheader) {
                    <!-- Institution divider -->
                    @if ($index > 0) {
                    <lib-divider />
                    } } @else {
                    <!-- Clickable account item -->
                    <div
                        class="lib-sidenav-nav-item-container"
                        [class.has-secondary-action]="item.secondaryActionIcon">
                        <button
                            libListItem
                            type="button"
                            [class]="item.class"
                            [disabled]="item.disabled"
                            (click)="onItemClick(item)">
                            @if (item.icon) {
                            <lib-icon libListItemIcon [name]="item.icon" />
                            }
                            <span class="lib-sidenav-nav-item-text">
                                <span class="lib-sidenav-nav-item-label">{{ item.label }}</span>
                                @if (item.subLabel) {
                                <span class="lib-sidenav-nav-item-sublabel">{{
                                    item.subLabel | translate : item.subLabelParams ?? {}
                                }}</span>
                                }
                            </span>
                            @if (hasBalance(item.data)) {
                            <span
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
                            <lib-icon [name]="item.secondaryActionIcon" />
                        </button>
                        }
                    </div>
                    } }
                </lib-list>
            </lib-expansion-panel>
            } @else {
            <!-- Non-collapsible section -->
            @if (section.title) {
            <h3 class="lib-sidenav-nav-section-title">
                {{ section.title | translate }}
            </h3>
            }

            <!-- Only render lists if section has items -->
            @if (section.items.length > 0) {
            <!-- Check if section has navigation items (routes) or action items -->
            @if (hasRoutes(section)) {
            <!-- Navigation links -->
            <lib-list [attr.aria-label]="'a11y.sidenav_navigation_label' | translate">
                @for (item of section.items; track getItemTrackId(item, $index)) {
                <a
                    libListItem
                    [routerLink]="item.route"
                    [routerLinkActive]="'active'"
                    [routerLinkActiveOptions]="{ exact: item.exact ?? false }"
                    [class]="item.class"
                    [class.disabled]="item.disabled">
                    @if (item.icon) {
                    <lib-icon libListItemIcon [name]="item.icon" />
                    }
                    <span class="lib-sidenav-nav-item-label">{{ item.label | translate }}</span>
                </a>
                }
            </lib-list>
            } @else {
            <!-- Action buttons -->
            <lib-list>
                @for (item of section.items; track getItemTrackId(item, $index)) {
                <button
                    libListItem
                    type="button"
                    [class]="item.class"
                    [disabled]="item.disabled"
                    (click)="onItemClick(item)">
                    @if (item.icon) {
                    <lib-icon libListItemIcon [name]="item.icon" />
                    }
                    <span class="lib-sidenav-nav-item-label">{{ item.label | translate }}</span>
                </button>
                }
            </lib-list>
            } } }

            <!-- Divider after each section except the last -->
            @if ($index < sections().length - 1) {
            <lib-divider />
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
             * surface as horizontal overflow on ancestor scroll containers.
             * Forcing
             * display: block makes the host take its allotted flex width and
             * lets overflow: hidden on parents actually bound nested content.
             */
            lib-sidenav-nav {
                display: block;
            }

            .lib-sidenav-nav {
                padding: 0;

                /* Nav items manage their own icon insets, so zero the list's
                   horizontal padding via its themeable var (no !important;
                   keeps the default 8px radius). */
                .lib-list-item {
                    --lib-list-item-padding-inline: 0;
                }
            }

            /* Section title styling */
            .lib-sidenav-nav-section-title {
                font-size: 0.875rem;
                font-weight: 500;
                text-transform: uppercase;
                /* opacity 0.6 dropped contrast to 4.37:1 (below WCAG AA);
                   on-surface-variant gives the muted heading look at 8.5:1. */
                color: var(--ui-on-surface-variant);
                /* 8px left to align with icon start */
                padding: 0.75rem 0 0.5rem 8px;
                line-height: 1.5;
                margin: 0;
            }

            /* Expansion panel styling. Prefixed with .lib-sidenav-nav to outrank
               the panel component's own .lib-expansion-panel rule (equal
               specificity otherwise), removing the need for !important. */
            .lib-sidenav-nav .lib-sidenav-nav-expansion {
                box-shadow: none;
                background: transparent;
                margin: 0;
                border-radius: 8px;
            }

            /* Already more specific than .lib-expansion-panel__header. */
            .lib-sidenav-nav-expansion-header .lib-expansion-panel__header {
                /* 12px right padding centers the 24px chevron on the same
                   vertical axis as the item rows' 32px secondary-action
                   button (inset 8px): both centers land 24px from the edge.
                   With the chevron's 8px left margin, the section total then
                   ends 44px from the edge — the item balance column. */
                padding: 0 12px 0 0;
                height: 48px;
                min-height: 48px;
                border-radius: 8px;
            }

            /* Hover effect for expansion panel header */
            .lib-sidenav-nav-expansion-header .lib-expansion-panel__header:hover {
                background-color: rgba(0, 0, 0, 0.04);
            }

            .lib-sidenav-nav-expansion-title {
                display: flex;
                align-items: center;
                font-size: 1rem;
                font-weight: 500;
                width: 100%;
            }

            .lib-sidenav-nav-expansion-title lib-icon {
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
                color: var(--ui-success);
            }

            .lib-sidenav-nav-section-balance.balance-negative {
                color: var(--ui-error);
            }

            /* Items within expansion panel. Prefixed to outrank the .lib-list
               host padding (equal specificity otherwise) without !important. */
            .lib-sidenav-nav .lib-sidenav-nav-section-items {
                padding: 0;
                background: transparent;
            }

            /* Subheader styling within expansion panels */
            .lib-sidenav-nav-subheader {
                font-size: 0.75rem;
                font-weight: 500;
                text-transform: uppercase;
                opacity: 0.7;
                padding: 0.5rem 1rem 0.25rem 1rem;
                line-height: 1.5;
            }

            /* Cursor pointer for interactive elements */
            .lib-sidenav-nav a[libListItem],
            .lib-sidenav-nav button[libListItem] {
                cursor: pointer;
            }

            /* Hover effects for list items */
            .lib-sidenav-nav a[libListItem]:hover:not(.disabled),
            .lib-sidenav-nav button[libListItem]:hover:not(:disabled) {
                background-color: rgba(0, 0, 0, 0.04);
            }

            /* Active state for navigation links */
            .lib-sidenav-nav a[libListItem].active {
                background-color: color-mix(in srgb, var(--ui-primary) 12%, transparent);
                color: var(--ui-primary);
            }

            .lib-sidenav-nav a[libListItem].active lib-icon {
                color: var(--ui-primary);
            }

            /* Consistent icon styling for all nav list items */
            .lib-sidenav-nav .lib-list-item lib-icon[libListItemIcon] {
                font-size: 24px;
                width: 24px;
                height: 24px;
                /* 8px from button edge, 16px gap to text */
                margin-left: 8px;
                margin-right: 16px;
                flex-shrink: 0;
            }

            /* Dot icon styling for account items (inside expansion panels).
               Same specificity as the rule above but declared later, so the
               dot margins win for section-item icons via source order. */
            .lib-sidenav-nav-section-items .lib-list-item lib-icon[libListItemIcon] {
                font-size: 8px;
                width: 8px;
                height: 8px;
                /* Center the 8px dot in same visual space as 24px icon */
                /* 8px + 24px + 16px = 48px, so dot: 16px + 8px + 24px = 48px */
                margin-left: 16px;
                margin-right: 24px;
            }

            /* Stacked text column (label + sublabel) */
            .lib-sidenav-nav-item-text {
                display: flex;
                flex-direction: column;
                flex: 1;
                min-width: 0;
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
                color: var(--ui-on-surface-variant);
                font-variant-numeric: tabular-nums;
            }

            /* Use higher specificity for balance color overrides */
            .lib-sidenav-nav button[libListItem] .lib-sidenav-nav-item-balance.balance-positive {
                color: var(--ui-success);
            }

            .lib-sidenav-nav button[libListItem] .lib-sidenav-nav-item-balance.balance-negative {
                color: var(--ui-error);
            }

            /* List item adjustments */
            .lib-sidenav-nav .lib-list-item {
                height: auto;
                min-height: 48px;
            }

            .lib-sidenav-nav lib-divider {
                margin: 0.5rem 0;
            }

            /* Expansion panel body (already more specific than
               .lib-expansion-panel__body). */
            .lib-sidenav-nav-expansion .lib-expansion-panel__body {
                padding: 0;
            }

            /* Dark mode hover effects */
            html.dark .lib-sidenav-nav-expansion-header .lib-expansion-panel__header:hover,
            html.dark .lib-sidenav-nav a[libListItem]:hover:not(.disabled),
            html.dark .lib-sidenav-nav button[libListItem]:hover:not(:disabled) {
                background-color: rgba(255, 255, 255, 0.08);
            }

            /* Secondary action container */
            .lib-sidenav-nav-item-container {
                position: relative;
                display: flex;
                align-items: center;
            }

            .lib-sidenav-nav-item-container button[libListItem] {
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

            .lib-sidenav-nav-secondary-action lib-icon {
                font-size: 18px;
                width: 18px;
                height: 18px;
                color: var(--ui-on-surface-variant);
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

            /* One shared right column for ALL account rows — with or without a
               secondary action — so the balances stay vertically aligned:
               8px action inset + 32px action button + 4px gap = 44px. Rows
               without an action reserve the same footprint on purpose; the
               section header lines its total up on the same 44px edge (see
               the header padding + chevron rules above). */
            .lib-sidenav-nav-item-container button[libListItem] {
                padding-right: 44px;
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

import type { TemplateRef } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    input,
    output,
    signal,
    ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import type { IsActiveMatchOptions } from '@angular/router';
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
import { injectOptionalTranslate } from '../../../providers/optional-translate';
import type {
    LibSidenavNavSection,
    LibSidenavNavItem,
    LibSidenavNavClickEvent,
    LibSidenavNavTrackByFn,
    LibSidenavNavItemTrailingContext,
    LibSidenavNavSectionTrailingContext,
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
        NgTemplateOutlet,
    ],
    template: `
        <div class="lib-sidenav-nav">
            @for (section of sections(); track $index) { @if (section.isCollapsible) {
            <!-- Collapsible section -->
            <lib-expansion-panel class="lib-sidenav-nav-expansion">
                <lib-expansion-panel-header class="lib-sidenav-nav-expansion-header">
                    <lib-panel-title class="lib-sidenav-nav-expansion-title">
                        @if (section.icon) {
                        <lib-icon [name]="section.icon" />
                        } @if (section.title) {
                        <span
                            class="lib-sidenav-nav-expansion-label"
                            [class.lib-sidenav-nav-label--has-rail]="!!section.railTitle"
                            >{{ section.title | translate }}</span
                        >
                        } @if (section.title && section.railTitle) {
                        <span class="lib-sidenav-nav-expansion-label lib-sidenav-nav-label--rail">{{
                            section.railTitle | translate
                        }}</span>
                        } @if (sectionTrailingTemplate(); as sectionTrailing) {
                        <span class="lib-sidenav-nav-section-trailing">
                            <ng-container
                                [ngTemplateOutlet]="sectionTrailing"
                                [ngTemplateOutletContext]="{ $implicit: section }" />
                        </span>
                        }
                    </lib-panel-title>
                </lib-expansion-panel-header>

                <!-- Items within collapsible section -->
                <lib-list class="lib-sidenav-nav-section-items">
                    @for (item of section.items; track getItemTrackId(item, $index)) { @if
                    (item.isSubheader) {
                    <!-- Subheader divider -->
                    @if ($index > 0) {
                    <div role="listitem">
                        <lib-divider />
                    </div>
                    } } @else {
                    <!-- The row owns list semantics; styled controls retain native roles. -->
                    <div
                        role="listitem"
                        class="lib-sidenav-nav-item-container"
                        [class.has-secondary-action]="item.secondaryActionIcon">
                        <button
                            libListItem
                            [attr.role]="null"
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
                            @if (itemTrailingTemplate(); as itemTrailing) {
                            <span class="lib-sidenav-nav-item-trailing">
                                <ng-container
                                    [ngTemplateOutlet]="itemTrailing"
                                    [ngTemplateOutletContext]="{ $implicit: item }" />
                            </span>
                            }
                        </button>
                        @if (item.secondaryActionIcon) {
                        <button
                            type="button"
                            class="lib-sidenav-nav-secondary-action"
                            [attr.aria-label]="moreOptionsLabel(item)"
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
            <lib-list [attr.aria-label]="navListLabel()">
                @for (item of section.items; track getItemTrackId(item, $index)) {
                <div role="listitem">
                    <a
                        libListItem
                        [attr.role]="null"
                        [routerLink]="item.route"
                        [routerLinkActive]="'active'"
                        [routerLinkActiveOptions]="activeOptions(item)"
                        ariaCurrentWhenActive="page"
                        [class]="item.class"
                        [class.disabled]="item.disabled">
                        @if (item.icon) {
                        <lib-icon libListItemIcon [name]="item.icon" />
                        }
                        <span
                            class="lib-sidenav-nav-item-label"
                            [class.lib-sidenav-nav-label--has-rail]="!!item.railLabel"
                            >{{ item.label | translate }}</span
                        >
                        @if (item.railLabel) {
                        <span class="lib-sidenav-nav-item-label lib-sidenav-nav-label--rail">{{
                            item.railLabel | translate
                        }}</span>
                        } @if (itemTrailingTemplate(); as itemTrailing) {
                        <span class="lib-sidenav-nav-item-trailing">
                            <ng-container
                                [ngTemplateOutlet]="itemTrailing"
                                [ngTemplateOutletContext]="{ $implicit: item }" />
                        </span>
                        }
                    </a>
                </div>
                }
            </lib-list>
            } @else {
            <!-- Action buttons -->
            <lib-list>
                @for (item of section.items; track getItemTrackId(item, $index)) {
                <div role="listitem">
                    <button
                        libListItem
                        [attr.role]="null"
                        type="button"
                        [class]="item.class"
                        [disabled]="item.disabled"
                        (click)="onItemClick(item)">
                        @if (item.icon) {
                        <lib-icon libListItemIcon [name]="item.icon" />
                        }
                        <span
                            class="lib-sidenav-nav-item-label"
                            [class.lib-sidenav-nav-label--has-rail]="!!item.railLabel"
                            >{{ item.label | translate }}</span
                        >
                        @if (item.railLabel) {
                        <span class="lib-sidenav-nav-item-label lib-sidenav-nav-label--rail">{{
                            item.railLabel | translate
                        }}</span>
                        }
                    </button>
                </div>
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

            /* Section title styling — a quiet group label: label-large size
               (the readable floor for informational text), muted colour, wide
               tracking. Quiet comes from colour and tracking, never from
               dropping below the floor. */
            .lib-sidenav-nav-section-title {
                font-size: var(--ui-label-large-size);
                font-weight: var(--ui-label-large-weight);
                text-transform: uppercase;
                letter-spacing: 0.06em;
                /* opacity 0.6 dropped contrast to 4.37:1 (below WCAG AA);
                   on-surface-variant gives the muted heading look at 8.5:1. */
                color: var(--ui-on-surface-variant);
                /* 0.5rem left to align with icon start */
                padding: 0.75rem 0 0.5rem 0.5rem;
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
                /* 0.75rem right padding centers the 1.5rem chevron on the same
                   vertical axis as the item rows' 2rem secondary-action
                   button (inset 0.5rem): both centers land 1.5rem from the
                   edge. With the chevron's left margin, the section's trailing
                   content then ends 2.75rem from the edge — the item rows'
                   trailing column. All rem so the geometry scales as one. */
                padding: 0 0.75rem 0 0;
                height: 3rem;
                min-height: 3rem;
                border-radius: 8px;
            }

            /* Hover effect for expansion panel header. color-mix on the
               on-surface role adapts to light and dark from one declaration. */
            .lib-sidenav-nav-expansion-header .lib-expansion-panel__header:hover {
                background-color: color-mix(in srgb, var(--ui-on-surface) 6%, transparent);
            }

            /* The panel's own ::before state layer (lib-expansion-panel.
               component.scss) would otherwise stack on top of the color-mix
               hover above, doubling the effect. Suppress its hover step only —
               :active still applies, since this header had no pressed-state
               feedback of its own before. */
            .lib-sidenav-nav-expansion-header .lib-expansion-panel__header:hover::before {
                opacity: 0;
            }

            .lib-sidenav-nav-expansion-title {
                display: flex;
                align-items: center;
                font-size: var(--ui-title-medium-size);
                font-weight: var(--ui-title-medium-weight);
                width: 100%;
            }

            .lib-sidenav-nav-expansion-title lib-icon {
                /* Match list item icon styling: 0.5rem from edge, 1rem gap to text */
                font-size: 1.5rem;
                width: 1.5rem;
                height: 1.5rem;
                margin-left: 0.5rem;
                margin-right: 1rem;
                flex-shrink: 0;
            }

            /* Trailing slot in a collapsible section header (consumer-supplied
               template, e.g. a total). The lib owns the layout; content and
               colors come from the template. */
            .lib-sidenav-nav-section-trailing {
                margin-left: auto;
                font-size: var(--ui-body-large-size);
                font-weight: 600;
                padding-left: 0.5rem;
            }

            /* Items within expansion panel. Prefixed to outrank the .lib-list
               host padding (equal specificity otherwise) without !important. */
            .lib-sidenav-nav .lib-sidenav-nav-section-items {
                padding: 0;
                background: transparent;
            }

            /* Subheader styling within expansion panels */
            .lib-sidenav-nav-subheader {
                font-size: var(--ui-label-large-size);
                font-weight: var(--ui-label-large-weight);
                text-transform: uppercase;
                letter-spacing: 0.06em;
                color: var(--ui-on-surface-variant);
                padding: 0.5rem 1rem 0.25rem 1rem;
                line-height: 1.5;
            }

            /* Cursor pointer for interactive elements */
            .lib-sidenav-nav a[libListItem],
            .lib-sidenav-nav button[libListItem] {
                cursor: pointer;
            }

            /* Hover effects for list items — one on-surface state layer that
               adapts to light and dark. */
            .lib-sidenav-nav a[libListItem]:hover:not(.disabled),
            .lib-sidenav-nav button[libListItem]:hover:not(:disabled) {
                background-color: color-mix(in srgb, var(--ui-on-surface) 6%, transparent);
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
                font-size: 1.5rem;
                width: 1.5rem;
                height: 1.5rem;
                /* 0.5rem from button edge, 1rem gap to text */
                margin-left: 0.5rem;
                margin-right: 1rem;
                flex-shrink: 0;
            }

            /* Dot icon styling for section items (inside expansion panels).
               Same specificity as the rule above but declared later, so the
               dot margins win for section-item icons via source order. */
            .lib-sidenav-nav-section-items .lib-list-item lib-icon[libListItemIcon] {
                font-size: 0.5rem;
                width: 0.5rem;
                height: 0.5rem;
                /* Center the 0.5rem dot in the same 3rem visual column as a
                   full-size icon: 0.5 + 1.5 + 1 = 1 + 0.5 + 1.5 = 3rem */
                margin-left: 1rem;
                margin-right: 1.5rem;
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

            /* The short rail form of a label (item.railLabel,
               section.railTitle) only shows while the enclosing lib-sidenav
               is a rail; lib-sidenav swaps the pair. */
            .lib-sidenav-nav-label--rail {
                display: none;
            }

            /* Trailing slot on an item row (consumer-supplied template). The
               lib owns the layout; content and colors come from the template. */
            .lib-sidenav-nav-item-trailing {
                font-size: var(--ui-body-large-size);
                font-weight: 500;
                flex-shrink: 0;
                text-align: right;
            }

            /* A link whose template drew nothing (a count of zero) keeps the
               row it had without the slot: no flex gap after the label. */
            a[libListItem] > .lib-sidenav-nav-item-trailing:empty {
                display: none;
            }

            /* Secondary line under the item label. label-large, not smaller:
               captions are informational text and hold the readable floor. */
            .lib-sidenav-nav-item-sublabel {
                font-size: var(--ui-label-large-size);
                line-height: var(--ui-label-large-line-height);
                color: var(--ui-on-surface-variant);
                font-variant-numeric: tabular-nums;
            }

            /* List item adjustments */
            .lib-sidenav-nav .lib-list-item {
                height: auto;
                min-height: 3rem;
            }

            .lib-sidenav-nav lib-divider {
                margin: 0.5rem 0;
            }

            /* Expansion panel body (already more specific than
               .lib-expansion-panel__body). */
            .lib-sidenav-nav-expansion .lib-expansion-panel__body {
                padding: 0;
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
                right: 0.5rem;
                top: 50%;
                transform: translateY(-50%);
                width: 2rem;
                height: 2rem;
                border: none;
                background: transparent;
                border-radius: 50%;
                cursor: pointer;
                display: flex;
                align-items: center;
                justify-content: center;
                opacity: 0;
                transition: opacity var(--ui-motion-duration-quick) var(--ui-motion-ease-standard);
            }

            .lib-sidenav-nav-secondary-action lib-icon {
                font-size: 1.125rem;
                width: 1.125rem;
                height: 1.125rem;
                color: var(--ui-on-surface-variant);
            }

            .lib-sidenav-nav-item-container:hover .lib-sidenav-nav-secondary-action,
            .lib-sidenav-nav-secondary-action:focus {
                opacity: 1;
            }

            .lib-sidenav-nav-secondary-action:hover {
                background-color: color-mix(in srgb, var(--ui-on-surface) 10%, transparent);
            }

            /* One shared right column for ALL item rows — with or without a
               secondary action — so trailing content stays vertically aligned:
               0.5rem action inset + 2rem action button + 0.25rem gap =
               2.75rem. Rows without an action reserve the same footprint on
               purpose; the section header lines its trailing slot up on the
               same 2.75rem edge (see the header padding + chevron rules
               above). */
            .lib-sidenav-nav-item-container button[libListItem] {
                padding-right: 2.75rem;
            }
        `,
    ],
})
export class LibSidenavNavComponent {
    // Navigation sections configuration
    sections = input.required<LibSidenavNavSection[]>();

    // Consumer-supplied identity for item tracking. Without it, items fall
    // back to route, then label + index.
    trackBy = input<LibSidenavNavTrackByFn>();

    // Template rendered at the trailing edge of each collapsible-section item
    // row and each route link, with the item as implicit context (e.g. an
    // amount, a status or a count). Inside a link it is part of the link's
    // accessible name, so a count says what it counts (an sr-only phrase).
    itemTrailingTemplate = input<TemplateRef<LibSidenavNavItemTrailingContext> | null>(null);

    // Template rendered at the trailing edge of a collapsible section's
    // header, with the section as implicit context.
    sectionTrailingTemplate = input<TemplateRef<LibSidenavNavSectionTrailingContext> | null>(null);

    /**
     * Accessible name of each route list (translation key, like `label`).
     * Defaults to `a11y.sidenav_navigation_label`, "Navigation" in an app
     * without ngx-translate or without that key.
     */
    navLabel = input<string | null | undefined>(null);

    // Event emitted when a nav item is clicked
    itemClick = output<LibSidenavNavClickEvent>();

    private readonly translate = injectOptionalTranslate();
    /**
     * Bumped whenever translations change so template bindings that call
     * a11yLabel() re-evaluate under zoneless/OnPush change detection (reading
     * the signal registers the template dependency). The `translate` pipe
     * does the same for itself; these labels bypass it to carry a fallback.
     */
    private readonly langTick = signal(0);

    constructor() {
        if (this.translate) {
            const tick = () => this.langTick.update(v => v + 1);
            this.translate.onTranslationChange.pipe(takeUntilDestroyed()).subscribe(tick);
            this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe(tick);
            this.translate.onDefaultLangChange.pipe(takeUntilDestroyed()).subscribe(tick);
        }
    }

    /**
     * The lib's own a11y strings. Translated when the host app configured
     * ngx-translate and has the key; the built-in English otherwise, so an
     * app without i18n (client-time) never renders a raw key as an accessible
     * name. ngx-translate returns the key itself for a missing one.
     */
    protected a11yLabel(key: string, fallback: string, params?: Record<string, unknown>): string {
        this.langTick();
        if (!this.translate) return fallback;
        const translated = this.translate.instant(key, params);
        return translated === key ? fallback : translated;
    }

    /** Accessible name of a route list: the consumer's `navLabel`, else the lib's own. */
    navListLabel(): string {
        const navLabel = this.navLabel();
        if (navLabel) {
            this.langTick();
            return this.translate ? this.translate.instant(navLabel) : navLabel;
        }
        return this.a11yLabel('a11y.sidenav_navigation_label', 'Navigation');
    }

    moreOptionsLabel(item: LibSidenavNavItem): string {
        return this.a11yLabel('a11y.more_options_for', `More options for ${item.label}`, {
            label: item.label,
        });
    }

    /** `routerLinkActiveOptions` for a route item: `activeMatch` wins, then `exact`. */
    activeOptions(item: LibSidenavNavItem): IsActiveMatchOptions | { exact: boolean } {
        return item.activeMatch ?? { exact: item.exact ?? false };
    }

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
    getItemTrackId(item: LibSidenavNavItem, index: number): string | number {
        // Consumer-supplied identity wins (e.g. a database id carried in data)
        const trackBy = this.trackBy();
        if (trackBy) {
            return trackBy(item, index);
        }
        // Use route if available (for navigation items)
        if (item.route) {
            return item.route;
        }
        // Fallback to label + index
        return `${item.label}-${index}`;
    }
}

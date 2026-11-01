import type { IsActiveMatchOptions } from '@angular/router';

export interface LibSidenavNavSection {
    /** Section title */
    title?: string;

    /**
     * Shorter title shown instead of `title` on a collapsible section's
     * header while the sidenav is a rail (translation key). See
     * `LibSidenavNavItem.railLabel`.
     */
    railTitle?: string;

    /** Optional icon for the section */
    icon?: string;

    /** Whether this section is collapsible (wrapped in expansion panel) */
    isCollapsible?: boolean;

    /** Navigation items in this section */
    items: LibSidenavNavItem[];

    /** CSS class for the section */
    class?: string;

    /**
     * Custom data for the section. The lib never reads it; it is available
     * to consumer-supplied templates (see `sectionTrailingTemplate`).
     */
    data?: unknown;
}

export interface LibSidenavNavItem {
    /** Label for the nav item */
    label: string;

    /**
     * Shorter label shown instead of `label` while the sidenav is a rail
     * (translation key, like `label`). The rail never wraps or truncates a
     * label and grows to fit the longest one up to a ceiling, so an item
     * whose full label would overrun it carries a short form here. Only one
     * of the two is rendered at a time, so the accessible name is always the
     * visible text. Applies to items in non-collapsible sections.
     */
    railLabel?: string;

    /**
     * Optional secondary line shown beneath the label. Treated as a
     * translation key and run through the translate pipe (mirrors `label`).
     * Pair with `subLabelParams` for interpolated values.
     */
    subLabel?: string;

    /** Interpolation params for `subLabel` (e.g. `{ amount: '…' }`). */
    subLabelParams?: Record<string, unknown>;

    /** Router link path */
    route?: string;

    /** Optional icon name */
    icon?: string;

    /** Whether the item is disabled */
    disabled?: boolean;

    /** Nested child items */
    children?: LibSidenavNavItem[];

    /** Custom data to pass to click event */
    data?: unknown;

    /** CSS class to apply to the item */
    class?: string;

    /**
     * Whether to use exact route matching (`routerLinkActiveOptions`
     * `{ exact: true }`: the whole URL, query string and fragment included).
     * Ignored when `activeMatch` is set.
     */
    exact?: boolean;

    /**
     * Full control over when the item counts as active, passed to
     * `routerLinkActiveOptions` as is. Use it when `exact` is too strict, e.g.
     * `{ paths: 'exact', queryParams: 'ignored', fragment: 'ignored',
     * matrixParams: 'ignored' }` keeps a two-level admin nav's leaf item
     * active while the page is filtered. Takes precedence over `exact`.
     */
    activeMatch?: IsActiveMatchOptions;

    /** Whether this item is a non-clickable subheader */
    isSubheader?: boolean;

    /** Secondary action icon (shown on hover) */
    secondaryActionIcon?: string;

    /** Data for secondary action */
    secondaryActionData?: unknown;
}

export interface LibSidenavNavClickEvent<T = unknown> {
    /** The nav item that was clicked */
    item: LibSidenavNavItem;

    /** Custom data from the nav item */
    data?: T;

    /** Whether this is a secondary action click */
    isSecondaryAction?: boolean;
}

/**
 * Consumer-supplied identity for `@for` tracking of nav items. Return a
 * stable key per item; when absent the lib falls back to `route`, then
 * `label`+index.
 */
export type LibSidenavNavTrackByFn = (item: LibSidenavNavItem, index: number) => string | number;

/** Context of the template rendered at the trailing edge of an item row. */
export interface LibSidenavNavItemTrailingContext {
    $implicit: LibSidenavNavItem;
}

/** Context of the template rendered at the trailing edge of a collapsible section's header. */
export interface LibSidenavNavSectionTrailingContext {
    $implicit: LibSidenavNavSection;
}

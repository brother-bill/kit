export interface LibSidenavNavSection {
    /** Section title */
    title?: string;

    /** Optional icon for the section */
    icon?: string;

    /** Whether this section is collapsible (wrapped in expansion panel) */
    isCollapsible?: boolean;

    /** Navigation items in this section */
    items: LibSidenavNavItem[];

    /** CSS class for the section */
    class?: string;

    /** Optional total balance to display */
    totalBalance?: number;
}

export interface LibSidenavNavItem {
    /** Label for the nav item */
    label: string;

    /** Router link path */
    route?: string;

    /** Optional icon name (Material icon) */
    icon?: string;

    /** Whether the item is disabled */
    disabled?: boolean;

    /** Nested child items */
    children?: LibSidenavNavItem[];

    /** Custom data to pass to click event */
    data?: unknown;

    /** CSS class to apply to the item */
    class?: string;

    /** Whether to use exact route matching */
    exact?: boolean;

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

export interface LibMenuItem {
    /** Label text for the menu item */
    label: string;

    /** Optional icon name (Material icon) */
    icon?: string;

    /** Whether the item is disabled */
    disabled?: boolean;

    /** Custom data to be passed in the click event */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    data?: any;

    /** Nested submenu items */
    submenu?: LibMenuItem[];

    /** CSS class to apply to the menu item */
    class?: string;

    /** Render a non-interactive separator instead of an item (other fields ignored). */
    separator?: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface LibMenuClickEvent<T = any> {
    /** The menu item that was clicked */
    item: LibMenuItem;

    /** Custom data from the menu item */
    data?: T;
}

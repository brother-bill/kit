/**
 * Unified pill filter option type
 * Supports both flat and hierarchical structures
 */
export interface PillFilterOption {
    /** Unique value for this option */
    value: string;

    /** Display label */
    label: string;

    /** Optional description (used in search) */
    description?: string;

    /** Optional icon (Material icon name) */
    icon?: string;

    /** Whether this option is disabled */
    disabled?: boolean;

    /** For hierarchical options: is this a parent/category? */
    isPrimary?: boolean;

    /** For hierarchical options: child options */
    children?: PillFilterOption[];

    /** For hierarchical children: reference to parent value */
    parent?: string;
}

/**
 * Event emitted when filter selection changes
 */
export interface PillFilterChangeEvent {
    /** Currently selected values */
    value: string[];

    /** The option that was toggled (if applicable) */
    toggledOption?: PillFilterOption;
}

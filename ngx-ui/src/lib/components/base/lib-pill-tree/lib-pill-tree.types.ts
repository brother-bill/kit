/**
 * Tree node structure for hierarchical pill-tree options.
 * Consumed by `LibPillTreePanelComponent` and the trigger directive.
 */
export interface PillTreeNode {
    value: string;
    label: string;
    icon?: string;
    disabled?: boolean;
    expanded?: boolean;
    children?: PillTreeNode[];
}

/**
 * Emitted when the pill-tree selection changes.
 */
export interface PillTreeChangeEvent {
    value: string[];
    toggledOption?: PillTreeNode;
}

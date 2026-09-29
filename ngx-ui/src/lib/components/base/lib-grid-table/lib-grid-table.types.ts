import type { TemplateRef } from '@angular/core';

/**
 * Selection mode for the grid table
 */
export type SelectionMode = 'none' | 'single' | 'multi';

/**
 * How a click (or Enter/Space) on a row is interpreted.
 *
 * - `immediate` — the click selects the row *and* reaches the cell underneath,
 *   so a date cell opens its picker on the same click that selects the row.
 *   This is the default and the behaviour every existing consumer has.
 * - `two-stage` — the first click on an unselected row does nothing but select
 *   it (deselecting every other row); the cell under the pointer never sees
 *   that click. Once the row is selected, clicks on its cells do what the cell
 *   says. The row checkbox is exempt at every stage: it always toggles just
 *   that row. Interactive controls inside a row are also kept out of the tab
 *   order until the row is selected, so Tab does not walk every control in
 *   every row.
 */
export type RowActivationMode = 'immediate' | 'two-stage';

/**
 * Sort direction for columns
 */
export type ColumnSortDirection = 'asc' | 'desc' | null;

/**
 * Column definition for the grid table
 */
export interface GridTableColumnDef<T = unknown> {
    /** Unique identifier for the column */
    id: string;

    /** Header text displayed in the column header */
    header: string;

    /** Whether the column is sortable */
    sortable?: boolean;

    /** Whether the column has filtering capabilities */
    filterable?: boolean;

    /** Custom template for the filter overlay */
    filterTemplate?: TemplateRef<GridTableFilterContext>;

    /** Whether cells in this column are editable */
    editable?: boolean;

    /** Custom template for rendering cells */
    cellTemplate?: TemplateRef<GridTableCellContext<T>>;

    /** Custom template for rendering the header */
    headerTemplate?: TemplateRef<GridTableHeaderContext>;

    /** Fixed width for the column (e.g., '56px', '100px') */
    width?: string;

    /** Minimum width for the column */
    minWidth?: string;

    /** Maximum width for the column */
    maxWidth?: string;

    /** Sticky positioning for the column */
    sticky?: 'start' | 'end' | false;

    /** CSS class(es) applied to cells in this column */
    cellClass?: string | ((row: T) => string);

    /** CSS class(es) applied to the header cell */
    headerClass?: string;

    /** ARIA label for the column (for accessibility) */
    ariaLabel?: string;

    /** Whether the column is hidden */
    hidden?: boolean;

    /** Accessor function to get cell value from row data */
    valueAccessor?: (row: T) => unknown;

    /**
     * Make the whole header cell a button that opens a popup (a filter
     * panel, a menu…). The grid renders a real `<button>` filling the `th`
     * with `aria-haspopup` / `aria-expanded`, and emits `headerAction` on
     * click, Enter and Space; opening the popup is the host's job. It takes
     * the header's primary action, so it replaces click-to-sort — leave it
     * off a column that sorts. A `headerTemplate`, if set, is rendered
     * inside the button and must not contain interactive content.
     */
    headerAction?: GridTableHeaderAction;
}

/** The kind of popup a header action opens (`aria-haspopup`). */
export type GridTableHeaderPopup = 'dialog' | 'listbox' | 'tree' | 'menu';

/** Options for a header cell that opens a popup — see `GridTableColumnDef.headerAction`. */
export interface GridTableHeaderAction {
    /** Rendered as `aria-haspopup` on the header button. */
    hasPopup: GridTableHeaderPopup;

    /**
     * Accessible name for the header button. Defaults to the visible header
     * text; pass one when the popup needs describing ("Category, filter").
     */
    ariaLabel?: string;
}

/**
 * Event emitted when a header action is activated (click, Enter or Space).
 */
export interface GridTableHeaderActionEvent<T = unknown> {
    /** The column whose header was activated */
    column: GridTableColumnDef<T>;

    /**
     * The header button. Anchor the popup to it and return focus to it on
     * close — e.g. `pillTreePanel.openPopup({ trigger: event.anchor })`.
     */
    anchor: HTMLElement;
}

/**
 * Context provided to cell templates
 */
export interface GridTableCellContext<T> {
    /** The row data (same as row property) */
    $implicit: T;

    /** The row data */
    row: T;

    /** Index of the row in the data source */
    rowIndex: number;

    /** Column definition for this cell */
    column: GridTableColumnDef<T>;

    /** Whether the cell is currently in edit mode */
    isEditing: boolean;

    /** Whether the cell currently has focus */
    hasFocus: boolean;

    /** Whether the row is selected */
    isSelected: boolean;

    /** Function to start editing this cell */
    startEdit: () => void;

    /** Function to cancel editing and revert changes */
    cancelEdit: () => void;

    /** Function to save the edit with a new value */
    saveEdit: (value: unknown) => void;
}

/**
 * Context provided to header templates
 */
export interface GridTableHeaderContext {
    /** Column definition */
    column: GridTableColumnDef;

    /** Current sort direction for this column */
    sortDirection: ColumnSortDirection;

    /** Whether a filter is active on this column */
    isFiltered: boolean;
}

/**
 * Context provided to filter templates
 */
export interface GridTableFilterContext {
    /** Column definition */
    column: GridTableColumnDef;

    /** Function to close the filter overlay */
    close: () => void;

    /** Function to apply filter and close */
    apply: (filterValue: unknown) => void;
}

/**
 * Event emitted when selection changes
 */
export interface GridTableSelectionChange<T> {
    /** Array of selected row data */
    selected: T[];

    /** Set of selected row keys */
    selectedKeys: Set<string | number>;

    /** The row that triggered the change (if applicable) */
    source?: T;

    /** The action that caused the selection change */
    action: 'select' | 'deselect' | 'toggle' | 'range' | 'all' | 'none';
}

/**
 * Event emitted when sort changes
 */
export interface GridTableSortChange {
    /** Column ID being sorted */
    active: string;

    /** Sort direction */
    direction: ColumnSortDirection;
}

/**
 * Event emitted when a cell is edited
 */
export interface GridTableEditEvent<T> {
    /** The row data */
    row: T;

    /** Key of the row */
    rowKey: string | number;

    /** Column ID that was edited */
    columnId: string;

    /** New value after edit */
    value: unknown;

    /** Previous value before edit */
    previousValue: unknown;
}

/**
 * Definition for a bulk action
 */
export interface GridTableBulkAction<T = unknown> {
    /** Unique identifier for the action */
    id: string;

    /** Display label for the action */
    label: string;

    /** Optional icon name */
    icon?: string;

    /** Whether the action is disabled (can be a function) */
    disabled?: boolean | ((selected: T[]) => boolean);

    /** Function to execute when action is triggered */
    action: (selected: T[]) => void;
}

/**
 * State for tracking which cell is being edited
 */
export interface GridTableEditState {
    /** Key of the row being edited */
    rowKey: string | number | null;

    /** Column ID being edited */
    columnId: string | null;

    /** Whether edit mode is active */
    isActive: boolean;

    /** Original value before editing */
    originalValue?: unknown;
}

/**
 * State for tracking focus position in the grid
 */
export interface GridTableFocusState {
    /** Key of the focused row */
    rowKey: string | number | null;

    /** Index of the focused column */
    columnIndex: number;
}

/**
 * Event emitted when focus changes within the grid
 */
export interface GridTableFocusChange {
    /** Previous focus state */
    from: GridTableFocusState | null;

    /** New focus state */
    to: GridTableFocusState;

    /** Key that triggered the navigation */
    key?: string;
}

/**
 * Configuration options for the grid table
 */
export interface GridTableConfig {
    /** Default selection mode */
    selectionMode: SelectionMode;

    /** Whether range selection is enabled */
    enableRangeSelection: boolean;

    /** Whether headers are sticky */
    stickyHeader: boolean;

    /** Message shown when data is empty */
    emptyMessage: string;

    /** Focus mode for keyboard navigation */
    focusMode: 'roving' | 'activedescendant';

    /** Row wrap behavior for keyboard navigation */
    rowWrap: 'wrap' | 'nowrap' | 'continuous';

    /** Column wrap behavior for keyboard navigation */
    colWrap: 'wrap' | 'nowrap' | 'continuous';
}

/**
 * Default configuration values
 */
export const DEFAULT_GRID_TABLE_CONFIG: GridTableConfig = {
    selectionMode: 'none',
    enableRangeSelection: true,
    stickyHeader: false,
    emptyMessage: 'No data',
    focusMode: 'roving',
    rowWrap: 'nowrap',
    colWrap: 'wrap',
};

/**
 * Context provided to full-width row templates.
 * These rows span all columns and render a single cell.
 */
export interface GridTableFullWidthRowContext<T> {
    /** The row data (same as row property) */
    $implicit: T;

    /** The row data */
    row: T;

    /** Index of the row in the data source */
    rowIndex: number;

    /** Total number of columns the row spans */
    colSpan: number;
}

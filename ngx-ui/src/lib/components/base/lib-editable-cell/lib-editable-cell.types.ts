/**
 * Types for editable cell components
 */

/**
 * The type of editable cell
 */
export type EditableCellType = 'currency' | 'date' | 'text' | 'object';

/**
 * State of the editable cell
 */
export interface EditableCellState {
    /** Whether the cell is currently in edit mode */
    isEditing: boolean;
    /** Whether a save operation is in progress */
    isSaving: boolean;
    /** The current edited value */
    editedValue: unknown;
    /** Whether the value has been changed from the original */
    isDirty: boolean;
}

/**
 * Event emitted when a cell edit is saved
 */
export interface CellEditSaveEvent<T = unknown> {
    /** The new value to save */
    value: T;
    /** The original value before editing */
    originalValue: T;
    /** Whether this is resetting/clearing an override */
    isReset?: boolean;
}

/**
 * Event emitted when a cell edit is cancelled
 */
export interface CellEditCancelEvent {
    /** The value that was being edited (if any) */
    editedValue?: unknown;
    /** Whether the edit was dirty (had unsaved changes) */
    wasDirty: boolean;
}

/**
 * Configuration for the editable cell panel
 */
export interface EditableCellPanelConfig {
    /** Label for the save/ok button */
    saveButtonLabel?: string;
    /** Label for the cancel/undo button */
    cancelButtonLabel?: string;
    /** Whether to show the undo button (only when override exists) */
    showUndo?: boolean;
    /** Whether to disable auto-close on save */
    disableAutoClose?: boolean;
}

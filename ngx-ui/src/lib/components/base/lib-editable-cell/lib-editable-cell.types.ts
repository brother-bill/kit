/**
 * Types for editable cell components
 */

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

/**
 * Single-select pill option. Consumed by `LibPillSelectPanelComponent`,
 * the trigger directive, and tt-budget callers building option arrays.
 */
export interface PillSelectOption {
    value: string;
    label: string;
    icon?: string;
    disabled?: boolean;
}

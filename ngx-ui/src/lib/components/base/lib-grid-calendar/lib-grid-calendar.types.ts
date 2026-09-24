/**
 * Data for a single calendar day cell.
 */
export interface CalendarDayCell {
    /** The date object for this cell */
    date: Date;
    /** Day of month (1-31) */
    day: number;
    /** Month index (0-11) */
    month: number;
    /** Full year */
    year: number;
    /** Whether this is today */
    isToday: boolean;
    /** Whether this day is currently selected */
    isSelected: boolean;
    /** Whether this is an empty placeholder cell (padding for week alignment) */
    isEmpty: boolean;
    /** Whether this day is from the previous month (shown as disabled) */
    isPreviousMonth: boolean;
    /** Whether this day is from the next month (shown as disabled) */
    isNextMonth: boolean;
    /** Accessible label for screen readers */
    ariaLabel: string;
    /** Unique key for tracking (YYYY-MM-DD format) */
    dateKey: string;
}

/**
 * Aggregated data to display in a day cell.
 * This is provided by the consumer for each day.
 */
export interface CalendarDayData {
    /** Sum of positive amounts (money going out) */
    outflow: number;
    /** Sum of negative amounts (money coming in) */
    inflow: number;
    /** Total transaction count for the day */
    count: number;
    /**
     * How many of `count` are PROJECTED rather than settled — a recurring
     * stream's predicted occurrence, not a transaction that happened. Cells
     * mark these distinctly (see `--calendar-projected-color` and the
     * `.day-projected-mark` glyph); colour is never the only channel.
     */
    projectedCount?: number;
    /** The part of `inflow` that is projected rather than settled. */
    projectedInflow?: number;
    /** The part of `outflow` that is projected rather than settled. */
    projectedOutflow?: number;
}

/**
 * Represents a rendered month block in the virtual scroll.
 */
export interface CalendarMonthBlock {
    /** First day of the month */
    date: Date;
    /** Month index (0-11) */
    month: number;
    /** Full year */
    year: number;
    /** Unique key for tracking (YYYY-MM format) */
    monthKey: string;
    /** Formatted label for display (e.g., "January 2024") */
    label: string;
    /** Short label (e.g., "Jan 2024") */
    shortLabel: string;
    /** Array of week rows, each containing day cells */
    weeks: CalendarDayCell[][];
    /** Whether this month is a buffer month (disabled, non-interactive) */
    isBuffer?: boolean;
}

/**
 * Event emitted when a day cell is activated (clicked/Enter/Space).
 */
export interface CalendarDayActivateEvent {
    /** The date that was activated */
    date: Date;
    /** The date key (YYYY-MM-DD format) */
    dateKey: string;
    /** The original DOM event if available */
    event?: Event;
    /** The element that was activated (for popover positioning) */
    element: HTMLElement;
}

/**
 * Event emitted when a day cell asks for its context menu: a right-click,
 * Shift+F10, or the ContextMenu key on the focused day.
 *
 * The calendar only reports the request — what the menu offers is the
 * consumer's business. It has already cancelled the browser's own menu.
 */
export interface CalendarDayContextMenuEvent {
    /** The date the menu is for */
    date: Date;
    /** The date key (YYYY-MM-DD format) */
    dateKey: string;
    /** The day button — anchor the menu to it, and return focus to it on close */
    element: HTMLElement;
    /**
     * Where the pointer was, in viewport coordinates, for a right-click.
     * Null when the keyboard asked: a keyboard menu belongs at the cell.
     */
    point: { x: number; y: number } | null;
    /** The original DOM event */
    event: MouseEvent | KeyboardEvent;
}

/**
 * Event emitted when the visible month range changes.
 */
export interface CalendarVisibleRangeEvent {
    /** First visible month */
    startMonth: Date;
    /** Last visible month */
    endMonth: Date;
}

/**
 * Configuration for the calendar header display.
 */
export interface CalendarHeaderConfig {
    /** Show year label above month name */
    showYear: boolean;
    /** Show navigation buttons (prev/next month) */
    showNavigation: boolean;
    /** Show "today" button to jump to current date */
    showTodayButton: boolean;
}

/**
 * Weekday header information.
 */
export interface CalendarWeekday {
    /** Full name (e.g., "Sunday") */
    long: string;
    /** Short name (e.g., "Sun") */
    short: string;
    /** Narrow name (e.g., "S") */
    narrow: string;
}

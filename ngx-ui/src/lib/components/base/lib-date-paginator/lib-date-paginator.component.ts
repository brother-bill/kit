import { CdkConnectedOverlay, CdkOverlayOrigin } from '@angular/cdk/overlay';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    type ElementRef,
    inject,
    input,
    LOCALE_ID,
    model,
    signal,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibCalendarComponent } from '../lib-calendar/lib-calendar.component';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';
import type {
    DateRangePresetType,
    DateRangeValue,
} from '../lib-date-range-select/lib-date-range-select-panel.component';

/**
 * Display mode for the date paginator
 */
export type DatePaginatorDisplayMode =
    | 'month' // Single month: "Dec 2025"
    | 'week' // One whole week: "Sep 21 – Sep 27, 2026"
    | 'preset' // Preset label: "Last 30 days"
    | 'range' // Custom range: "Dec 1 - Dec 15, 2025"
    | 'allTime'; // No filter: "All Time"

/**
 * Date paginator component with YNAB-style navigation.
 *
 * Features:
 * - Left/right arrows to navigate between months — or between weeks, when the
 *   value is one whole week (seven days starting on `weekStartsOn`)
 * - Clickable month/year label that opens a calendar panel; in week mode the
 *   panel shows days, and picking one selects the week containing it
 * - Syncs with DateRangeValue for integration with date pill filter
 * - Supports presets (Last 30 days, etc.) and custom ranges
 *
 * Usage:
 * ```html
 * <lib-date-paginator
 *   [(value)]="dateFilterValue"
 *   (valueChange)="onDateFilterChange($event)" />
 * ```
 */
@Component({
    selector: 'lib-date-paginator',
    standalone: true,
    imports: [
        CdkConnectedOverlay,
        CdkOverlayOrigin,
        LibIconComponent,
        LibCalendarComponent,
        LibTranslatePipe,
    ],
    template: `
        <div class="lib-date-paginator">
            <!-- Previous month/week button -->
            <button
                type="button"
                class="paginator-nav-btn"
                [disabled]="!canNavigateArrows()"
                [attr.aria-label]="
                    (displayMode() === 'week' ? 'a11y.previous_week' : 'a11y.previous_month')
                        | translate
                "
                (click)="previous()">
                <lib-icon name="chevron_left" />
            </button>

            <!-- Month/Year selector button -->
            <button
                #trigger="cdkOverlayOrigin"
                cdkOverlayOrigin
                type="button"
                class="paginator-label-btn"
                [class.is-open]="isOpen()"
                [attr.aria-expanded]="isOpen()"
                aria-haspopup="dialog"
                [attr.aria-label]="(selectLabelKey() | translate) + ', ' + displayLabel()"
                (click)="togglePanel()"
                (keydown)="onTriggerKeydown($event)">
                <span class="label-text">{{ displayLabel() }}</span>
                <lib-icon class="dropdown-icon" name="expand_more" />
            </button>

            <!-- Next month/week button -->
            <button
                type="button"
                class="paginator-nav-btn"
                [disabled]="!canNavigateArrows()"
                [attr.aria-label]="
                    (displayMode() === 'week' ? 'a11y.next_week' : 'a11y.next_month') | translate
                "
                (click)="next()">
                <lib-icon name="chevron_right" />
            </button>
        </div>

        <!-- Calendar overlay panel -->
        <ng-template
            cdkConnectedOverlay
            [cdkConnectedOverlayOrigin]="trigger"
            [cdkConnectedOverlayOpen]="isOpen()"
            [cdkConnectedOverlayHasBackdrop]="true"
            [cdkConnectedOverlayBackdropClass]="'cdk-overlay-transparent-backdrop'"
            [cdkConnectedOverlayPositions]="overlayPositions"
            [cdkConnectedOverlayPush]="true"
            (backdropClick)="closePanel()"
            (detach)="onPanelDetach()">
            <div
                #panelElement
                class="date-paginator-panel"
                role="dialog"
                [attr.aria-label]="selectLabelKey() | translate"
                (keydown)="onPanelKeydown($event)">
                @if (displayMode() === 'week') {
                    <!-- Week mode: pick any day, get the week it falls in.
                         The current week is drawn as a range. -->
                    <lib-calendar
                        [startAt]="calendarStartDate()"
                        [rangeStart]="value()?.start ?? null"
                        [rangeEnd]="value()?.end ?? null"
                        startView="month"
                        (selectedChange)="onDaySelected($event)" />
                } @else {
                    <lib-calendar
                        [startAt]="calendarStartDate()"
                        [selected]="calendarSelectedDate()"
                        startView="year"
                        (monthSelected)="onMonthSelected($event)"
                        (yearSelected)="onYearSelected($event)" />
                }
            </div>
        </ng-template>
    `,
    styles: [
        `
            .lib-date-paginator {
                display: inline-flex;
                align-items: center;
                gap: 0;
            }

            .paginator-nav-btn {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 36px;
                height: 36px;
                padding: 0;
                border: none;
                border-radius: 50%;
                background: transparent;
                color: var(--ui-on-surface);
                cursor: pointer;
                transition: background-color 0.15s ease, color 0.15s ease;

                &:hover:not(:disabled) {
                    background-color: var(--ui-surface-container-high);
                }

                &:focus-visible {
                    outline: 2px solid var(--ui-primary);
                    outline-offset: 2px;
                }

                &:disabled {
                    opacity: 0.38;
                    cursor: default;
                }

                lib-icon {
                    font-size: 28px;
                    width: 28px;
                    height: 28px;
                }
            }

            .paginator-label-btn {
                display: flex;
                align-items: center;
                gap: 0.125rem;
                min-width: 100px;
                height: 40px;
                padding: 0 0.5rem;
                border: none;
                border-radius: 8px;
                background: transparent;
                color: var(--ui-on-surface);
                font-size: 1.375rem;
                font-weight: 600;
                cursor: pointer;
                transition: background-color 0.15s ease;

                &:hover {
                    background-color: var(--ui-surface-container-high);
                }

                &:focus-visible {
                    outline: 2px solid var(--ui-primary);
                    outline-offset: 2px;
                }

                &.is-open {
                    background-color: var(--ui-surface-container);

                    .dropdown-icon {
                        transform: rotate(180deg);
                    }
                }

                .label-text {
                    white-space: nowrap;
                }

                .dropdown-icon {
                    font-size: 20px;
                    width: 20px;
                    height: 20px;
                    margin-left: -0.125rem;
                    transition: transform 0.15s ease;
                    color: var(--ui-on-surface-variant);
                }
            }

            .date-paginator-panel {
                background-color: var(--ui-surface-container);
                border-radius: 12px;
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
                overflow: hidden;

                lib-calendar {
                    width: 296px;
                }
            }
        `,
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'lib-date-paginator-host',
    },
})
export class LibDatePaginatorComponent {
    /** App locale drives month-name and date formatting */
    private readonly locale = inject(LOCALE_ID);

    /** Current date range value (syncs with date pill filter) */
    value = model<DateRangeValue | null>(null);

    /**
     * First day of a week page (0 = Sunday … 6 = Saturday). A seven-day value
     * starting on this day reads — and pages — as a week. Monday by default.
     */
    weekStartsOn = input<number>(1);

    /**
     * Label shown when there is no date filter. Consumers with i18n pass their
     * own translated text; the default keeps apps without i18n readable.
     */
    allTimeLabel = input<string>('All Time');

    // Note: valueChange is automatically created by the `value = model<...>()` declaration.
    // Do NOT declare a separate `valueChange = output<...>()` — it would shadow the model's
    // built-in output, breaking two-way `[(value)]` binding for consumers.

    /** Reference to the panel element */
    panelElement = viewChild<ElementRef<HTMLElement>>('panelElement');

    /** Destroy ref for cleanup */
    private destroyRef = inject(DestroyRef);

    /** Whether the calendar panel is open */
    isOpen = signal(false);

    /** Cleanup function for event listeners */
    private cleanupListeners: (() => void) | null = null;

    /** Overlay position configuration */
    readonly overlayPositions = [
        {
            originX: 'center' as const,
            originY: 'bottom' as const,
            overlayX: 'center' as const,
            overlayY: 'top' as const,
            offsetY: 4,
        },
        {
            originX: 'center' as const,
            originY: 'top' as const,
            overlayX: 'center' as const,
            overlayY: 'bottom' as const,
            offsetY: -4,
        },
        {
            originX: 'start' as const,
            originY: 'bottom' as const,
            overlayX: 'start' as const,
            overlayY: 'top' as const,
            offsetY: 4,
        },
        {
            originX: 'end' as const,
            originY: 'bottom' as const,
            overlayX: 'end' as const,
            overlayY: 'top' as const,
            offsetY: 4,
        },
    ];

    /** Current display mode based on value */
    displayMode = computed<DatePaginatorDisplayMode>(() => {
        const val = this.value();

        if (!val || (!val.preset && !val.start && !val.end)) {
            return 'allTime';
        }

        // Check if it's a full month selection
        if (val.start && val.end) {
            const isFullMonth = this.isFullMonthRange(val.start, val.end);
            if (isFullMonth) {
                return 'month';
            }
        }

        // One whole week, starting on the configured first day
        if (val.start && val.end && this.isWeekRange(val.start, val.end)) {
            return 'week';
        }

        // Check for presets that aren't month-based
        if (val.preset) {
            const monthPresets: DateRangePresetType[] = ['thisMonth', 'lastMonth'];
            if (monthPresets.includes(val.preset)) {
                return 'month';
            }
            return 'preset';
        }

        // Custom date range
        return 'range';
    });

    /** Whether arrow navigation buttons are enabled (month and week modes) */
    canNavigateArrows = computed(() => {
        const mode = this.displayMode();
        return mode === 'month' || mode === 'week';
    });

    /** i18n key naming what the trigger and panel select. */
    selectLabelKey = computed(() =>
        this.displayMode() === 'week' ? 'a11y.select_week' : 'a11y.select_month',
    );

    /** Calendar panel is always expandable */
    canOpenPanel = computed(() => true);

    /** Display label for the paginator */
    displayLabel = computed(() => {
        const val = this.value();
        const mode = this.displayMode();

        switch (mode) {
            case 'allTime':
                return this.allTimeLabel();

            case 'week':
                return val?.start && val.end ? this.formatWeekRange(val.start, val.end) : '';

            case 'month': {
                // Show abbreviated month + year
                if (val?.start) {
                    return this.formatMonthYear(val.start);
                }
                return 'Select Month';
            }

            case 'preset': {
                // Show preset label
                return this.getPresetLabel(val?.preset ?? null);
            }

            case 'range': {
                // Show date range
                if (val?.start && val.end) {
                    return this.formatDateRange(val.start, val.end);
                }
                return 'Custom Range';
            }

            default:
                return 'Select Date';
        }
    });

    /** Start date for calendar view */
    calendarStartDate = computed(() => {
        const val = this.value();
        if (val?.start) {
            return val.start;
        }
        return new Date();
    });

    /** Selected date for calendar (first of month) */
    calendarSelectedDate = computed(() => {
        const val = this.value();
        if (val?.start) {
            return val.start;
        }
        return null;
    });

    constructor() {
        // Setup/cleanup event listeners when panel opens/closes
        afterRenderEffect(() => {
            if (this.isOpen()) {
                this.setupEventHandlers();
            } else {
                this.cleanupEventHandlers();
            }
        });

        // Cleanup on destroy
        this.destroyRef.onDestroy(() => {
            this.cleanupEventHandlers();
        });
    }

    /** Step back one page: a week in week mode, otherwise a month. */
    previous(): void {
        if (this.displayMode() === 'week') this.shiftWeek(-1);
        else this.previousMonth();
    }

    /** Step forward one page: a week in week mode, otherwise a month. */
    next(): void {
        if (this.displayMode() === 'week') this.shiftWeek(1);
        else this.nextMonth();
    }

    /** Navigate to previous month */
    previousMonth(): void {
        const val = this.value();
        if (!val?.start) return;

        const prevMonth = new Date(val.start);
        prevMonth.setMonth(prevMonth.getMonth() - 1);

        this.selectMonth(prevMonth);
    }

    /** Navigate to next month */
    nextMonth(): void {
        const val = this.value();
        if (!val?.start) return;

        const nextMonth = new Date(val.start);
        nextMonth.setMonth(nextMonth.getMonth() + 1);

        this.selectMonth(nextMonth);
    }

    /** Toggle calendar panel - always allowed */
    togglePanel(): void {
        this.isOpen.update(v => !v);
    }

    /** Close the panel */
    closePanel(returnFocus = true): void {
        this.isOpen.set(false);
        if (returnFocus) {
            // Return focus will be handled by CDK overlay
        }
    }

    /** Handle trigger keydown */
    onTriggerKeydown(event: KeyboardEvent): void {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            this.togglePanel();
        } else if (event.key === 'ArrowDown' && !this.isOpen()) {
            event.preventDefault();
            this.isOpen.set(true);
        }
    }

    /** Handle panel keydown */
    onPanelKeydown(event: KeyboardEvent): void {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.closePanel();
        }
    }

    /** Handle panel detach */
    onPanelDetach(): void {
        this.cleanupEventHandlers();
    }

    /** Handle month selection from calendar */
    onMonthSelected(date: Date): void {
        this.selectMonth(date);
        this.closePanel();
    }

    /** Handle a day picked in week mode: select the week containing it. */
    onDaySelected(date: Date): void {
        this.selectWeek(date);
        this.closePanel();
    }

    /** Handle year selection (navigate to year view showing months) */
    onYearSelected(_date: Date): void {
        // When year is selected, calendar switches to month view for that year
        // We don't close the panel - wait for month selection
        // The calendar handles this automatically
    }

    /** Select a month and emit the value */
    private selectMonth(date: Date): void {
        const year = date.getFullYear();
        const month = date.getMonth();

        const start = new Date(year, month, 1);
        const end = new Date(year, month + 1, 0); // Last day of month

        // Determine if this is "this month" or "last month" preset
        const today = new Date();
        const currentYear = today.getFullYear();
        const currentMonth = today.getMonth();

        let preset: DateRangePresetType | null = null;
        if (year === currentYear && month === currentMonth) {
            preset = 'thisMonth';
        } else if (
            (year === currentYear && month === currentMonth - 1) ||
            (year === currentYear - 1 && currentMonth === 0 && month === 11)
        ) {
            preset = 'lastMonth';
        }

        const newValue: DateRangeValue = { preset, start, end };
        this.value.set(newValue);
        // valueChange is automatically emitted by the model signal
    }

    /** Move the current week page by `weeks` whole weeks. */
    private shiftWeek(weeks: number): void {
        const val = this.value();
        if (!val?.start) return;
        const anchor = new Date(val.start);
        anchor.setDate(anchor.getDate() + weeks * 7);
        this.selectWeek(anchor);
    }

    /** Select the week containing `date` and emit the value. */
    private selectWeek(date: Date): void {
        const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        start.setDate(start.getDate() - ((start.getDay() - this.weekStartsOn() + 7) % 7));
        const end = new Date(start);
        end.setDate(end.getDate() + 6);
        this.value.set({ preset: null, start, end });
    }

    /** Whether the range is exactly one week starting on `weekStartsOn`. */
    private isWeekRange(start: Date, end: Date): boolean {
        if (start.getDay() !== this.weekStartsOn()) return false;
        const lastDay = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
        return (
            end.getFullYear() === lastDay.getFullYear() &&
            end.getMonth() === lastDay.getMonth() &&
            end.getDate() === lastDay.getDate()
        );
    }

    /** Week label with both ends named: "Sep 21 – Sep 27, 2026". */
    private formatWeekRange(start: Date, end: Date): string {
        const day: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
        if (start.getFullYear() === end.getFullYear()) {
            return `${start.toLocaleDateString(this.locale, day)} – ${end.toLocaleDateString(
                this.locale,
                day,
            )}, ${end.getFullYear()}`;
        }
        const withYear: Intl.DateTimeFormatOptions = { ...day, year: 'numeric' };
        return `${start.toLocaleDateString(this.locale, withYear)} – ${end.toLocaleDateString(
            this.locale,
            withYear,
        )}`;
    }

    /** Check if a date range represents a full month */
    private isFullMonthRange(start: Date, end: Date): boolean {
        // Check if start is first day of month
        if (start.getDate() !== 1) return false;

        // Check if end is last day of same month
        const lastDayOfMonth = new Date(start.getFullYear(), start.getMonth() + 1, 0);
        return (
            end.getDate() === lastDayOfMonth.getDate() &&
            end.getMonth() === start.getMonth() &&
            end.getFullYear() === start.getFullYear()
        );
    }

    /** Format month and year for display */
    private formatMonthYear(date: Date): string {
        return date.toLocaleDateString(this.locale, {
            month: 'short',
            year: 'numeric',
        });
    }

    /** Format date range for display */
    private formatDateRange(start: Date, end: Date): string {
        const sameYear = start.getFullYear() === end.getFullYear();
        const sameMonth = sameYear && start.getMonth() === end.getMonth();

        if (sameMonth) {
            // Same month: "Dec 1 - 15, 2025"
            return `${start.toLocaleDateString(this.locale, {
                month: 'short',
                day: 'numeric',
            })} - ${end.getDate()}, ${end.getFullYear()}`;
        } else if (sameYear) {
            // Same year: "Nov 15 - Dec 15, 2025"
            return `${start.toLocaleDateString(this.locale, {
                month: 'short',
                day: 'numeric',
            })} - ${end.toLocaleDateString(this.locale, {
                month: 'short',
                day: 'numeric',
            })}, ${end.getFullYear()}`;
        } else {
            // Different years
            return `${start.toLocaleDateString(this.locale, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
            })} - ${end.toLocaleDateString(this.locale, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
            })}`;
        }
    }

    /** Get label for a preset */
    private getPresetLabel(preset: DateRangePresetType | null): string {
        if (!preset) return 'Custom';

        const labels: Record<DateRangePresetType, string> = {
            thisMonth: 'This Month',
            lastMonth: 'Last Month',
            last30days: 'Last 30 Days',
            last3months: 'Last 3 Months',
            last6months: 'Last 6 Months',
            thisYear: 'This Year',
            lastYear: 'Last Year',
        };

        return labels[preset];
    }

    /** Setup event handlers for outside click and keyboard */
    private setupEventHandlers(): void {
        const keyHandler = (event: KeyboardEvent) => {
            if (event.key === 'Tab') {
                // Close panel when tabbing out
                setTimeout(() => {
                    const panel = this.panelElement()?.nativeElement;
                    if (panel && !panel.contains(document.activeElement)) {
                        this.closePanel(false);
                    }
                }, 0);
            }
        };

        document.addEventListener('keydown', keyHandler, true);

        this.cleanupListeners = () => {
            document.removeEventListener('keydown', keyHandler, true);
        };
    }

    /** Cleanup event handlers */
    private cleanupEventHandlers(): void {
        this.cleanupListeners?.();
        this.cleanupListeners = null;
    }
}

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
    output,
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
 * Who opens the date panel when the label is activated: the paginator's own
 * month/week calendar (`'builtin'`), or the consumer (`'external'`), which
 * receives `labelActivate` and opens a panel of its own anchored to the label.
 */
export type DatePaginatorPanelMode = 'builtin' | 'external';

/**
 * Moves a range one step back (-1) or forward (+1); null leaves it as is.
 * Lets a consumer that owns its period's stepping rules (tt-budget's
 * `PeriodStore.stepBy`) keep the arrows in line with them.
 */
export type DatePaginatorStepper = (
    value: DateRangeValue,
    direction: 1 | -1,
) => DateRangeValue | null;

/** How far the arrows move the value. */
type PaginatorStep =
    | { unit: 'week' }
    | { unit: 'months'; count: number }
    | { unit: 'days'; count: number };

/**
 * Date paginator component with YNAB-style navigation.
 *
 * Features:
 * - Left/right arrows step the value by its own length: a month by a month, a
 *   whole week (seven days starting on `weekStartsOn`) by a week, whole
 *   calendar months by that many months, and any other range — a preset
 *   such as "Last 30 days", a custom range — by its day count
 * - Clickable month/year label that opens a calendar panel; in week mode the
 *   panel shows days, and picking one selects the week containing it
 * - Or, with `panel="external"`, a label that hands itself to the consumer
 *   (`labelActivate`) so it can open its own date panel there
 * - Syncs with DateRangeValue for integration with date pill filter
 * - Supports presets (Last 30 days, etc.) and custom ranges
 *
 * Usage:
 * ```html
 * <lib-date-paginator
 *   [(value)]="dateFilterValue"
 *   (valueChange)="onDateFilterChange($event)" />
 *
 * <!-- The label opens the consumer's range panel instead -->
 * <lib-date-paginator
 *   panel="external"
 *   [panelExpanded]="datePanel.activeTrigger() === labelEl"
 *   (labelActivate)="labelEl = $event; datePanel.open({ trigger: $event })"
 *   [(value)]="dateFilterValue" />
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
            <!-- Previous page button -->
            <button
                type="button"
                class="paginator-nav-btn"
                [disabled]="!canNavigateArrows()"
                [attr.aria-label]="'a11y.previous_' + stepLabel() | translate"
                (click)="previous()">
                <lib-icon name="chevron_left" />
            </button>

            <!-- Month/Year selector button (or, in external mode, the
                 consumer's panel trigger) -->
            <button
                #trigger="cdkOverlayOrigin"
                #labelButton
                cdkOverlayOrigin
                type="button"
                class="paginator-label-btn"
                [class.is-open]="expanded()"
                [attr.aria-expanded]="expanded()"
                aria-haspopup="dialog"
                [attr.aria-label]="(selectLabelKey() | translate) + ', ' + displayLabel()"
                (click)="togglePanel()"
                (keydown)="onTriggerKeydown($event)">
                <span class="label-text">{{ displayLabel() }}</span>
                <lib-icon class="dropdown-icon" name="expand_more" />
            </button>

            <!-- Next page button -->
            <button
                type="button"
                class="paginator-nav-btn"
                [disabled]="!canNavigateArrows()"
                [attr.aria-label]="'a11y.next_' + stepLabel() | translate"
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
    // Control boxes and glyphs are `max(<px>, <px/16 rem>)` (styles/_tokens.scss):
    // the rem term grows them with `--lib-ui-scale` and the user's default font,
    // the px floor keeps today's size at scale 1 in a look whose root is a
    // fraction of the default (material's 87.5%, retro's 60%) and holds the
    // WCAG 2.2 SC 2.5.8 targets. The calendar width in the panel is written the
    // same way so the panel keeps pace with the calendar's own boxes. Focus
    // outlines, the panel shadow and the corner radii stay px.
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
                width: max(36px, 2.25rem);
                height: max(36px, 2.25rem);
                padding: 0;
                border: none;
                border-radius: 50%;
                background: transparent;
                color: var(--ui-on-surface);
                cursor: pointer;
                transition: background-color var(--ui-motion-state), color var(--ui-motion-state);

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
                    font-size: max(28px, 1.75rem);
                    width: max(28px, 1.75rem);
                    height: max(28px, 1.75rem);
                }
            }

            .paginator-label-btn {
                display: flex;
                align-items: center;
                gap: 0.125rem;
                min-width: max(100px, 6.25rem);
                height: max(40px, 2.5rem);
                padding: 0 0.5rem;
                border: none;
                border-radius: 8px;
                background: transparent;
                color: var(--ui-on-surface);
                font-size: 1.375rem;
                font-weight: 600;
                cursor: pointer;
                transition: background-color var(--ui-motion-state);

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
                    font-size: max(20px, 1.25rem);
                    width: max(20px, 1.25rem);
                    height: max(20px, 1.25rem);
                    margin-left: -0.125rem;
                    transition: transform var(--ui-motion-move);
                    color: var(--ui-on-surface-variant);
                }
            }

            .date-paginator-panel {
                background-color: var(--ui-surface-container);
                border-radius: 12px;
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
                overflow: hidden;

                lib-calendar {
                    width: max(296px, 18.5rem);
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

    /**
     * Which panel the label opens. `'builtin'` (default): the paginator's own
     * month/week calendar. `'external'`: none — activating the label emits
     * `labelActivate` with the label element, for the consumer to open its
     * own dialog anchored to it, and `panelExpanded` drives `aria-expanded`.
     */
    panel = input<DatePaginatorPanelMode>('builtin');

    /**
     * External mode only: whether the consumer's panel is open from this
     * label. Drives the label's `aria-expanded` and its open styling.
     */
    panelExpanded = input<boolean>(false);

    /**
     * Replaces the arrows' own stepping (see {@link DatePaginatorStepper}).
     * Unset, the arrows step by the value's length.
     */
    stepper = input<DatePaginatorStepper | null>(null);

    /**
     * External mode only: the label was activated (click, Enter, Space, or
     * ArrowDown while collapsed). Carries the label element — anchor the
     * panel to it and restore focus to it on close.
     */
    readonly labelActivate = output<HTMLElement>();

    // Note: valueChange is automatically created by the `value = model<...>()` declaration.
    // Do NOT declare a separate `valueChange = output<...>()` — it would shadow the model's
    // built-in output, breaking two-way `[(value)]` binding for consumers.

    /** Reference to the panel element */
    panelElement = viewChild<ElementRef<HTMLElement>>('panelElement');

    /** The label button, handed to the consumer in external mode */
    private readonly labelButton = viewChild.required<ElementRef<HTMLButtonElement>>('labelButton');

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

    /**
     * How far the arrows move the value: a week page by a week, a month by a
     * month, whole calendar months by that many months ("Last 3 months" goes
     * back a quarter, not 92 days), any other range by its day count. Null —
     * arrows disabled — for All Time or a range missing an end.
     */
    private readonly stepSize = computed<PaginatorStep | null>(() => {
        const val = this.value();
        switch (this.displayMode()) {
            case 'allTime':
                return null;
            case 'week':
                return { unit: 'week' };
            case 'month':
                return val?.start ? { unit: 'months', count: 1 } : null;
        }
        if (!val?.start || !val.end) return null;
        const months = wholeMonthsIn(val.start, val.end);
        if (months !== null) return { unit: 'months', count: months };
        return { unit: 'days', count: daysIn(val.start, val.end) };
    });

    /** Whether arrow navigation buttons are enabled (any range with both ends) */
    canNavigateArrows = computed(() => this.stepSize() !== null);

    /** What one arrow step is, for the arrows' names (`a11y.previous_<step>`). */
    stepLabel = computed<'week' | 'month' | 'period'>(() => {
        const step = this.stepSize();
        if (step?.unit === 'week') return 'week';
        if (step?.unit === 'months' && step.count === 1) return 'month';
        // All Time (disabled arrows) keeps the month names it always had.
        return step ? 'period' : 'month';
    });

    /** i18n key naming what the trigger and panel select. */
    selectLabelKey = computed(() => {
        if (this.panel() === 'external') return 'a11y.select_period';
        return this.displayMode() === 'week' ? 'a11y.select_week' : 'a11y.select_month';
    });

    /** Whether the label's panel — built-in or the consumer's — is open. */
    expanded = computed(() =>
        this.panel() === 'external' ? this.panelExpanded() : this.isOpen(),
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

    /** Step back one page — by the value's own length (see `stepSize`). */
    previous(): void {
        this.step(-1);
    }

    /** Step forward one page — by the value's own length (see `stepSize`). */
    next(): void {
        this.step(1);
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

    /**
     * Activate the label: toggle the built-in calendar panel, or in external
     * mode hand the label to the consumer instead.
     */
    togglePanel(): void {
        if (this.panel() === 'external') {
            this.labelActivate.emit(this.labelButton().nativeElement);
            return;
        }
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
        } else if (event.key === 'ArrowDown' && !this.expanded()) {
            event.preventDefault();
            if (this.panel() === 'external') this.togglePanel();
            else this.isOpen.set(true);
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

    /** Move the value one step in `direction`, by `stepSize` or the consumer's `stepper`. */
    private step(direction: 1 | -1): void {
        const val = this.value();
        const size = this.stepSize();
        if (!val || !size) return;

        const stepper = this.stepper();
        if (stepper) {
            const stepped = stepper(val, direction);
            if (stepped) this.value.set(stepped);
            return;
        }

        switch (size.unit) {
            case 'week':
                this.shiftWeek(direction);
                return;
            case 'months': {
                if (size.count === 1) {
                    if (direction < 0) this.previousMonth();
                    else this.nextMonth();
                    return;
                }
                const start = new Date(
                    val.start!.getFullYear(),
                    val.start!.getMonth() + size.count * direction,
                    1,
                );
                const end = new Date(start.getFullYear(), start.getMonth() + size.count, 0);
                this.value.set({ preset: null, start, end });
                return;
            }
            case 'days': {
                const start = addDays(val.start!, size.count * direction);
                const end = addDays(val.end!, size.count * direction);
                // A step that lands on a whole month reads as that month.
                const preset = this.isFullMonthRange(start, end)
                    ? this.monthPresetOf(start.getFullYear(), start.getMonth())
                    : null;
                this.value.set({ preset, start, end });
                return;
            }
        }
    }

    /** Select a month and emit the value */
    private selectMonth(date: Date): void {
        const year = date.getFullYear();
        const month = date.getMonth();

        const start = new Date(year, month, 1);
        const end = new Date(year, month + 1, 0); // Last day of month

        const newValue: DateRangeValue = { preset: this.monthPresetOf(year, month), start, end };
        this.value.set(newValue);
        // valueChange is automatically emitted by the model signal
    }

    /** "This month" or "last month", when the month is one of them. */
    private monthPresetOf(year: number, month: number): DateRangePresetType | null {
        const today = new Date();
        const currentYear = today.getFullYear();
        const currentMonth = today.getMonth();

        if (year === currentYear && month === currentMonth) {
            return 'thisMonth';
        }
        if (
            (year === currentYear && month === currentMonth - 1) ||
            (year === currentYear - 1 && currentMonth === 0 && month === 11)
        ) {
            return 'lastMonth';
        }
        return null;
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

/** `date` moved by `days` calendar days, at midnight. */
function addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * Days in the range, both ends included. Rounded, so a daylight-saving change
 * inside the range does not lose or gain one.
 */
function daysIn(start: Date, end: Date): number {
    const from = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const to = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    return Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
}

/**
 * How many whole calendar months the range is — the 1st of one month to the
 * last day of the same or a later one — or null when it is not that shape.
 */
function wholeMonthsIn(start: Date, end: Date): number | null {
    if (start.getDate() !== 1) return null;
    if (addDays(end, 1).getDate() !== 1) return null;
    const months =
        (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1;
    return months >= 1 ? months : null;
}

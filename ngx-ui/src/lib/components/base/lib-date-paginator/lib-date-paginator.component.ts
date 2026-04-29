import { CdkConnectedOverlay, CdkOverlayOrigin } from '@angular/cdk/overlay';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    type ElementRef,
    inject,
    model,
    signal,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { provideNativeDateAdapter } from '@angular/material/core';
import { type MatCalendar, MatDatepickerModule } from '@angular/material/datepicker';
import { TranslateModule } from '@ngx-translate/core';
import type {
    DateRangePresetType,
    DateRangeValue,
} from '../lib-date-range-select/lib-date-range-select-panel.component';

/**
 * Display mode for the date paginator
 */
export type DatePaginatorDisplayMode =
    | 'month' // Single month: "Dec 2025"
    | 'preset' // Preset label: "Last 30 days"
    | 'range' // Custom range: "Dec 1 - Dec 15, 2025"
    | 'allTime'; // No filter: "All Time"

/**
 * Date paginator component with YNAB-style navigation.
 *
 * Features:
 * - Left/right arrows to navigate between months
 * - Clickable month/year label that opens a calendar panel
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
        MatButtonModule,
        MatIconModule,
        MatDatepickerModule,
        TranslateModule,
    ],
    providers: [provideNativeDateAdapter()],
    template: `
        <div class="lib-date-paginator">
            <!-- Previous month button -->
            <button
                type="button"
                class="paginator-nav-btn"
                [disabled]="!canNavigateArrows()"
                [attr.aria-label]="'a11y.previous_month' | translate"
                (click)="previousMonth()">
                <mat-icon>chevron_left</mat-icon>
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
                [attr.aria-label]="'a11y.select_month' | translate"
                (click)="togglePanel()"
                (keydown)="onTriggerKeydown($event)">
                <span class="label-text">{{ displayLabel() }}</span>
                <mat-icon class="dropdown-icon">expand_more</mat-icon>
            </button>

            <!-- Next month button -->
            <button
                type="button"
                class="paginator-nav-btn"
                [disabled]="!canNavigateArrows()"
                [attr.aria-label]="'a11y.next_month' | translate"
                (click)="nextMonth()">
                <mat-icon>chevron_right</mat-icon>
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
                [attr.aria-label]="'a11y.select_month' | translate"
                (keydown)="onPanelKeydown($event)">
                <mat-calendar
                    #calendar
                    [startAt]="calendarStartDate()"
                    [selected]="calendarSelectedDate()"
                    startView="year"
                    (monthSelected)="onMonthSelected($event)"
                    (yearSelected)="onYearSelected($event)" />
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
                color: var(--mat-sys-on-surface);
                cursor: pointer;
                transition: background-color 0.15s ease, color 0.15s ease;

                &:hover:not(:disabled) {
                    background-color: var(--mat-sys-surface-container-high);
                }

                &:focus-visible {
                    outline: 2px solid var(--mat-sys-primary);
                    outline-offset: 2px;
                }

                &:disabled {
                    opacity: 0.38;
                    cursor: default;
                }

                mat-icon {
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
                color: var(--mat-sys-on-surface);
                font-size: 1.375rem;
                font-weight: 600;
                cursor: pointer;
                transition: background-color 0.15s ease;

                &:hover {
                    background-color: var(--mat-sys-surface-container-high);
                }

                &:focus-visible {
                    outline: 2px solid var(--mat-sys-primary);
                    outline-offset: 2px;
                }

                &.is-open {
                    background-color: var(--mat-sys-surface-container);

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
                    color: var(--mat-sys-on-surface-variant);
                }
            }

            .date-paginator-panel {
                background-color: var(--mat-sys-surface-container);
                border-radius: 12px;
                box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
                overflow: hidden;

                mat-calendar {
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
    /** Current date range value (syncs with date pill filter) */
    value = model<DateRangeValue | null>(null);

    // Note: valueChange is automatically created by the `value = model<...>()` declaration.
    // Do NOT declare a separate `valueChange = output<...>()` — it would shadow the model's
    // built-in output, breaking two-way `[(value)]` binding for consumers.

    /** Reference to the panel element */
    panelElement = viewChild<ElementRef<HTMLElement>>('panelElement');

    /** Reference to the calendar */
    calendar = viewChild<MatCalendar<Date>>('calendar');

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

    /** Whether arrow navigation buttons are enabled (month mode only) */
    canNavigateArrows = computed(() => {
        const mode = this.displayMode();
        // Can navigate with arrows in month mode only
        return mode === 'month';
    });

    /** Calendar panel is always expandable */
    canOpenPanel = computed(() => true);

    /** Display label for the paginator */
    displayLabel = computed(() => {
        const val = this.value();
        const mode = this.displayMode();

        switch (mode) {
            case 'allTime':
                return 'All Time';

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
        return date.toLocaleDateString('en-US', {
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
            return `${start.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
            })} - ${end.getDate()}, ${end.getFullYear()}`;
        } else if (sameYear) {
            // Same year: "Nov 15 - Dec 15, 2025"
            return `${start.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
            })} - ${end.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
            })}, ${end.getFullYear()}`;
        } else {
            // Different years
            return `${start.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
            })} - ${end.toLocaleDateString('en-US', {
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

import { Listbox, Option } from '@angular/aria/listbox';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    type ElementRef,
    inject,
    input,
    LOCALE_ID,
    model,
    signal,
    viewChild,
    viewChildren,
    ViewEncapsulation,
} from '@angular/core';
import { createLibOverlay } from '../../../overlay/lib-overlay-controller';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibCalendarComponent } from '../lib-calendar/lib-calendar.component';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';

/** Simple start/end range tuple. */
interface CalendarRange {
    start: Date | null;
    end: Date | null;
}

/** Preset type for quick date selection */
export type DateRangePresetType =
    | 'thisMonth'
    | 'lastMonth'
    | 'last30days'
    | 'last3months'
    | 'last6months'
    | 'thisYear'
    | 'lastYear';

/** Date range value with optional preset */
export interface DateRangeValue {
    preset?: DateRangePresetType | null;
    start: Date | null;
    end: Date | null;
}

/** Preset option for quick date selection */
export interface DateRangePreset {
    value: string;
    label: string;
    icon?: string;
}

/**
 * Headless date range select panel component.
 *
 * This component renders a popup with preset date options and a custom date range picker.
 * The trigger button should be provided externally and connected via the triggerElement input.
 *
 * Usage:
 * ```html
 * <button #trigger (click)="panel.toggle()" (keydown.enter)="panel.open()">
 *   {{ panel.displayValue() }}
 * </button>
 * <lib-date-range-select-panel #panel [label]="'my.label.key' | translate" [triggerElement]="trigger" />
 * ```
 */
@Component({
    selector: 'lib-date-range-select-panel',
    standalone: true,
    imports: [Listbox, Option, LibIconComponent, LibCalendarComponent, LibTranslatePipe],
    host: {
        class: 'lib-date-range-select-panel-host',
    },
    templateUrl: './lib-date-range-select-panel.component.html',
    styleUrls: ['./lib-date-range-select-panel.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibDateRangeSelectPanelComponent {
    /** App locale drives month-name and date formatting */
    private readonly locale = inject(LOCALE_ID);

    /** Current date range value */
    value = model<DateRangeValue | null>(null);

    /** Icon displayed on the trigger when nothing selected */
    icon = input<string>('event');

    /**
     * Label shown when no selection.
     *
     * Deliberately NOT `input.required`. The documented usage — and the only
     * usage there is — renders the trigger's `{{ panel.displayValue() }}`
     * ABOVE the `<lib-date-range-select-panel>` element, because the panel
     * takes the trigger's own element via `[triggerElement]`. The two forward-
     * reference each other, so one of them has to come second, and the trigger
     * has to be the one that exists first.
     *
     * That ordering means `displayValue()` is read during the same change-
     * detection pass, before this input's binding has been applied — and a
     * required input read before it is set throws NG0950. tt-budget's
     * transactions view logged that error on every load while binding `[label]`
     * perfectly correctly; the binding was fine, the read was just earlier.
     *
     * An empty default resolves in the same pass, so nothing flashes.
     */
    label = input<string>('');

    /** Whether the component is disabled */
    disabled = input<boolean>(false);

    /** External trigger element for overlay positioning */
    triggerElement = input<HTMLElement>();

    /**
     * Reference "now" for preset labels and ranges; `null` means the real
     * clock. Exists so stories and tests can pin the date — "This month
     * (September)" baked wall-clock text into VRT baselines, which made the
     * screenshot rot monthly. Apps should leave it unset.
     */
    referenceDate = input<Date | null>(null);

    // Note: valueChange is automatically created by the `value = model<...>()` declaration.
    // Do NOT declare a separate `valueChange = output<...>()` — it would shadow the model's
    // built-in output, breaking two-way `[(value)]` binding for consumers.

    /** Reference to preset options */
    optionRefs = viewChildren<Option<string>>(Option);

    /** The popup element lifted into the overlay while open */
    private readonly popupEl = viewChild.required<ElementRef<HTMLElement>>('popup');

    /** Whether the popup is open */
    isOpen = signal(false);

    /** Currently selected preset value */
    selectedPreset = signal<string[]>([]);

    /** Current calendar selection range for inline calendar */
    calendarRange = signal<CalendarRange>({ start: null, end: null });

    /** Whether we're selecting the start or end date */
    protected readonly selectingEnd = signal(false);

    /**
     * Shared floating-panel behavior. Outside-click dismissal happens at
     * pointerdown against the overlay pane, so the calendar re-rendering the
     * clicked day button mid-selection can no longer read as an
     * "outside" click (the old contains()-based check closed the panel while
     * picking a custom range).
     */
    private readonly overlay = createLibOverlay({
        panelClass: 'lib-date-range-select-overlay',
        initialFocus: () => {
            const refs = this.optionRefs();
            const active = refs.find(opt => opt.active()) ?? (refs.length > 0 ? refs[0] : undefined);
            return active?.element;
        },
        onClosed: () => this.isOpen.set(false),
    });

    /** Generate preset options with dynamic labels based on current date */
    readonly presetOptions = computed<DateRangePreset[]>(() => {
        const today = this.referenceDate() ?? new Date();
        const currentYear = today.getFullYear();
        const lastYear = currentYear - 1;
        const currentMonth = today.toLocaleString(this.locale, { month: 'long' });
        const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1).toLocaleString(
            this.locale,
            { month: 'long' },
        );

        return [
            { value: 'thisMonth', label: `This month (${currentMonth})` },
            { value: 'lastMonth', label: `Last month (${lastMonth})` },
            { value: 'last30days', label: 'Last 30 days' },
            { value: 'last3months', label: 'Last 3 months' },
            { value: 'last6months', label: 'Last 6 months' },
            { value: 'thisYear', label: `This year (${currentYear})` },
            { value: 'lastYear', label: `Last year (${lastYear})` },
        ];
    });

    /** Computed display value */
    displayValue = computed(() => {
        const val = this.value();
        if (!val) return this.label();

        // If preset is selected, show its label
        if (val.preset) {
            const option = this.presetOptions().find(o => o.value === val.preset);
            return option?.label ?? this.label();
        }

        // If custom dates are set, show date range
        if (val.start || val.end) {
            if (val.start && val.end) {
                return `${this.formatDate(val.start)} - ${this.formatDate(val.end)}`;
            } else if (val.start) {
                return `From ${this.formatDate(val.start)}`;
            } else if (val.end) {
                return `Until ${this.formatDate(val.end)}`;
            }
        }

        return this.label();
    });

    /** Whether there is a selection */
    hasSelection = computed(() => {
        const val = this.value();
        return val !== null && (val.preset !== null || val.start !== null || val.end !== null);
    });

    constructor() {
        // Sync value to calendar range and preset
        afterRenderEffect(() => {
            const val = this.value();
            if (val) {
                this.selectedPreset.set(val.preset ? [val.preset] : []);
                this.calendarRange.set({ start: val.start, end: val.end });
            } else {
                this.selectedPreset.set([]);
                this.calendarRange.set({ start: null, end: null });
            }
        });

    }

    /** Handle preset selection change from listbox */
    protected onPresetChange(): void {
        const presets = this.selectedPreset();
        if (presets.length === 0) return;

        const preset = presets[0] as DateRangeValue['preset'];
        const { start, end } = this.getDateRangeFromPreset(preset!);

        // Update calendar range to show the dates
        this.calendarRange.set({ start: start, end: end });

        // Emit the value
        const newValue: DateRangeValue = { preset, start, end };
        this.value.set(newValue);
        // valueChange is automatically emitted by the model signal

        // Close after preset selection
        this.close();
    }

    /** Handle calendar date selection for range picking */
    protected onCalendarDateSelected(date: Date | null): void {
        if (!date) return;

        const currentRange = this.calendarRange();

        if (!this.selectingEnd() || !currentRange.start) {
            // First click or no start date - set start date
            this.calendarRange.set({ start: date, end: null });
            this.selectingEnd.set(true);
        } else {
            // Second click - set end date (swap if needed)
            const start = currentRange.start;
            let newStart: Date;
            let newEnd: Date;

            if (date < start) {
                // Selected date is before start, swap them
                newStart = date;
                newEnd = start;
            } else {
                newStart = start;
                newEnd = date;
            }

            this.calendarRange.set({ start: newStart, end: newEnd });
            this.selectingEnd.set(false);

            // Clear preset when manually selecting dates
            this.selectedPreset.set([]);

            // Emit the value
            const newValue: DateRangeValue = {
                preset: null,
                start: newStart,
                end: newEnd,
            };
            this.value.set(newValue);
            // valueChange is automatically emitted by the model signal

            // Close after completing range selection
            this.close();
        }
    }

    /** Toggle the popup open/closed */
    toggle(): void {
        if (this.disabled()) return;
        if (this.isOpen()) {
            this.close();
        } else {
            this.open();
        }
    }

    /** Open the popup */
    open(): void {
        if (this.disabled() || this.isOpen()) return;
        this.isOpen.set(true);
        this.overlay.open({
            trigger: this.triggerElement() ?? null,
            element: this.popupEl().nativeElement,
        });
    }

    /** Close the popup and optionally return focus to trigger */
    close(returnFocus = true): void {
        this.overlay.close({ restoreFocus: returnFocus });
    }

    /** Clear selection */
    clear(): void {
        this.value.set(null);
        this.selectedPreset.set([]);
        this.calendarRange.set({ start: null, end: null });
        this.selectingEnd.set(false);
        // valueChange is automatically emitted by the model signal
    }

    /** Clear and close */
    clearAndClose(event?: Event): void {
        event?.stopPropagation();
        event?.preventDefault();
        this.clear();
        this.close();
    }

    /** Get date range from preset value */
    private getDateRangeFromPreset(preset: NonNullable<DateRangeValue['preset']>): {
        start: Date;
        end: Date;
    } {
        const today = new Date(this.referenceDate() ?? Date.now());
        today.setHours(0, 0, 0, 0);

        switch (preset) {
            case 'thisMonth': {
                const year = today.getFullYear();
                const month = today.getMonth();
                return {
                    start: new Date(year, month, 1),
                    end: new Date(year, month + 1, 0), // Last day of current month
                };
            }
            case 'lastMonth': {
                const year = today.getFullYear();
                const month = today.getMonth();
                return {
                    start: new Date(year, month - 1, 1),
                    end: new Date(year, month, 0), // Last day of previous month
                };
            }
            case 'last30days': {
                const start = new Date(today);
                start.setDate(today.getDate() - 29);
                return { start, end: new Date(today) };
            }
            case 'last3months': {
                const start = new Date(today);
                start.setMonth(today.getMonth() - 3);
                return { start, end: new Date(today) };
            }
            case 'last6months': {
                const start = new Date(today);
                start.setMonth(today.getMonth() - 6);
                return { start, end: new Date(today) };
            }
            case 'thisYear': {
                const year = today.getFullYear();
                return {
                    start: new Date(year, 0, 1),
                    end: new Date(year, 11, 31),
                };
            }
            case 'lastYear': {
                const lastYear = today.getFullYear() - 1;
                return {
                    start: new Date(lastYear, 0, 1),
                    end: new Date(lastYear, 11, 31),
                };
            }
            default:
                // Fallback for unknown presets
                return { start: new Date(today), end: new Date(today) };
        }
    }

    /** Format date for display */
    private formatDate(date: Date): string {
        return new Intl.DateTimeFormat(this.locale, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        }).format(date);
    }

    /**
     * Escape, Tab containment, outside clicks, and focus restore are handled
     * by the shared overlay controller. Left/Right from the preset listbox
     * still closes and hands the key back to the trigger's roving grid row.
     */
    protected onPanelKeydown(event: KeyboardEvent): void {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        const target = event.target as HTMLElement;
        if (target.closest('[ngListbox]') === null) return; // calendar handles its own arrows

        event.preventDefault();
        event.stopPropagation();
        const trigger = this.triggerElement();
        this.close();
        trigger?.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: event.key,
                code: event.code,
                bubbles: true,
                cancelable: true,
            }),
        );
    }
}

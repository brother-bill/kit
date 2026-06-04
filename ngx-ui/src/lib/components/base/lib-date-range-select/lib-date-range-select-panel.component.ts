import { Listbox, Option } from '@angular/aria/listbox';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    input,
    model,
    signal,
    viewChildren,
    ViewEncapsulation,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibCalendarComponent } from '../lib-calendar/lib-calendar.component';
import { TranslateModule } from '@ngx-translate/core';

/** Simple start/end range tuple (replaces Material's `DateRange<Date>`). */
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
 * <lib-date-range-select-panel #panel [triggerElement]="trigger" />
 * ```
 */
@Component({
    selector: 'lib-date-range-select-panel',
    standalone: true,
    imports: [Listbox, Option, LibIconComponent, LibCalendarComponent, TranslateModule],
    host: {
        class: 'lib-date-range-select-panel-host',
        '[style.position]': '"absolute"',
        '[style.top]': '"100%"',
        '[style.left]': '"0"',
        '[style.zIndex]': '"1000"',
        '[style.width]': '"0"',
        '[style.height]': '"0"',
        '[style.overflow]': '"visible"',
    },
    templateUrl: './lib-date-range-select-panel.component.html',
    styleUrls: ['./lib-date-range-select-panel.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
})
export class LibDateRangeSelectPanelComponent {
    /** Current date range value */
    value = model<DateRangeValue | null>(null);

    /** Icon displayed on the trigger when nothing selected */
    icon = input<string>('event');

    /** Label shown when no selection */
    label = input<string>('Date');

    /** Whether the component is disabled */
    disabled = input<boolean>(false);

    /** External trigger element for overlay positioning */
    triggerElement = input<HTMLElement>();

    // Note: valueChange is automatically created by the `value = model<...>()` declaration.
    // Do NOT declare a separate `valueChange = output<...>()` — it would shadow the model's
    // built-in output, breaking two-way `[(value)]` binding for consumers.

    /** Reference to preset options */
    optionRefs = viewChildren<Option<string>>(Option);

    /** Element ref for outside click detection */
    private elementRef = inject(ElementRef);

    /** Destroy ref for cleanup */
    private destroyRef = inject(DestroyRef);

    /** Whether the popup is open */
    isOpen = signal(false);

    /** Currently selected preset value */
    selectedPreset = signal<string[]>([]);

    /** Current calendar selection range for inline calendar */
    calendarRange = signal<CalendarRange>({ start: null, end: null });

    /** Whether we're selecting the start or end date */
    protected selectingEnd = false;

    /** Cleanup function for document listeners */
    private cleanupListeners: (() => void) | null = null;

    /** Generate preset options with dynamic labels based on current date */
    readonly presetOptions = computed<DateRangePreset[]>(() => {
        const today = new Date();
        const currentYear = today.getFullYear();
        const lastYear = currentYear - 1;
        const currentMonth = today.toLocaleString('en-US', { month: 'long' });
        const lastMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1).toLocaleString(
            'en-US',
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

        // Focus management when popup opens/closes
        afterRenderEffect(() => {
            const open = this.isOpen();
            if (open) {
                setTimeout(() => {
                    // Focus the first preset option or the listbox
                    const optionRefs = this.optionRefs();
                    if (optionRefs.length === 0) return;
                    const activeOption = optionRefs.find(opt => opt.active()) ?? optionRefs[0];
                    activeOption.element.focus({ preventScroll: true });
                }, 50);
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

        if (!this.selectingEnd || !currentRange.start) {
            // First click or no start date - set start date
            this.calendarRange.set({ start: date, end: null });
            this.selectingEnd = true;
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
            this.selectingEnd = false;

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
        this.isOpen.update(v => !v);
    }

    /** Open the popup */
    open(): void {
        if (this.disabled()) return;
        this.isOpen.set(true);
    }

    /** Close the popup and optionally return focus to trigger */
    close(returnFocus = true): void {
        this.isOpen.set(false);
        if (returnFocus) {
            setTimeout(() => this.triggerElement()?.focus(), 0);
        }
    }

    /** Clear selection */
    clear(): void {
        this.value.set(null);
        this.selectedPreset.set([]);
        this.calendarRange.set({ start: null, end: null });
        this.selectingEnd = false;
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
        const today = new Date();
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
        return new Intl.DateTimeFormat('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        }).format(date);
    }

    /** Setup keyboard, click, and focusout handlers */
    private setupEventHandlers(): void {
        const keyHandler = (event: KeyboardEvent) => {
            if (!this.isOpen()) return;

            const target = event.target as HTMLElement;
            const hostEl = this.elementRef.nativeElement;

            // Only handle if target is inside this component
            if (!hostEl.contains(target)) return;

            if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                this.close();
                return;
            }

            // Shift+Tab from listbox (first element) closes and lets browser handle navigation
            const isInListbox = target.closest('[ngListbox]') !== null;
            if (event.key === 'Tab' && event.shiftKey && isInListbox) {
                this.close(false);
                return;
            }

            // Left/Right from listbox: close popup and navigate to adjacent grid pill
            if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && isInListbox) {
                event.preventDefault();
                event.stopPropagation();
                this.isOpen.set(false);

                // Re-dispatch on trigger so grid handles navigation
                const trigger = this.triggerElement();
                if (trigger) {
                    trigger.focus();
                    trigger.dispatchEvent(
                        new KeyboardEvent('keydown', {
                            key: event.key,
                            code: event.code,
                            bubbles: true,
                            cancelable: true,
                        }),
                    );
                }
                return;
            }
        };

        // Runs after Angular Aria listbox handles arrow navigation
        const arrowKeyHandler = (event: KeyboardEvent) => {
            if (!this.isOpen()) return;

            const target = event.target as HTMLElement;
            const hostEl = this.elementRef.nativeElement;
            if (!hostEl.contains(target)) return;

            // Prevent grid from also handling vertical navigation in listbox
            const isInListbox = target.closest('[ngListbox]') !== null;
            if (isInListbox && ['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
                event.stopPropagation();
            }
        };

        const clickHandler = (event: MouseEvent) => {
            const target = event.target as HTMLElement;
            const hostEl = this.elementRef.nativeElement;
            const triggerEl = this.triggerElement();

            if (!hostEl.contains(target) && !triggerEl?.contains(target)) {
                this.close();
            }
        };

        const focusoutHandler = (event: FocusEvent) => {
            if (!this.isOpen()) return;

            const relatedTarget = event.relatedTarget as HTMLElement | null;
            const hostEl = this.elementRef.nativeElement;
            const triggerEl = this.triggerElement();

            // Close if focus moves outside panel and trigger
            if (
                !relatedTarget ||
                (!hostEl.contains(relatedTarget) && !triggerEl?.contains(relatedTarget))
            ) {
                setTimeout(() => {
                    if (
                        !hostEl.contains(document.activeElement) &&
                        !triggerEl?.contains(document.activeElement)
                    ) {
                        this.close(false);
                    }
                }, 0);
            }
        };

        document.addEventListener('keydown', keyHandler, true);
        document.addEventListener('keydown', arrowKeyHandler, false);
        document.addEventListener('click', clickHandler, true);
        this.elementRef.nativeElement.addEventListener('focusout', focusoutHandler);

        this.cleanupListeners = () => {
            document.removeEventListener('keydown', keyHandler, true);
            document.removeEventListener('keydown', arrowKeyHandler, false);
            document.removeEventListener('click', clickHandler, true);
            this.elementRef.nativeElement.removeEventListener('focusout', focusoutHandler);
        };
    }

    /** Cleanup event handlers */
    private cleanupEventHandlers(): void {
        this.cleanupListeners?.();
        this.cleanupListeners = null;
    }
}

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
    output,
    signal,
    viewChild,
    viewChildren,
    ViewEncapsulation,
} from '@angular/core';
import { createLibOverlay } from '../../../overlay/lib-overlay-controller';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibCalendarComponent } from '../lib-calendar/lib-calendar.component';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';

let nextPanelId = 0;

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
    /**
     * The range the preset selects. Required on presets passed through the
     * panel's `presets` input (the built-in list resolves its own); its
     * `preset` tag, if any, is what the emitted value carries.
     */
    range?: DateRangeValue;
}

/** Options for {@link LibDateRangeSelectPanelComponent.open}. */
export interface DateRangeSelectOpenOptions {
    /**
     * The element to anchor the popup to and to return focus to when it
     * closes. Defaults to the `triggerElement` input.
     */
    trigger?: HTMLElement | null;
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
 *
 * The same panel can also be opened at any other element — a date
 * paginator's label, say — with `panel.open({ trigger: element })`: it
 * anchors there and restores focus there on close. `activeTrigger()` says
 * which element it is open from.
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

    /**
     * The preset list, replacing the built-in one (This month … Last year).
     * Pass a consumer's own presets — tt-budget's shared period presets, say —
     * each with its `range` resolved, so the panel lists and selects exactly
     * those instead of keeping a second copy. A value whose start and end
     * match a preset's range shows that preset as selected, and names itself
     * with its label.
     */
    presets = input<readonly DateRangePreset[] | null>(null);

    /**
     * A preset was picked from the list; carries its `value`. Emitted after
     * `value` changes to its range, for consumers that record which preset
     * was chosen rather than reading it back off the range.
     */
    readonly presetSelect = output<string>();

    /**
     * The longest custom range, in days, both ends included; null for no
     * limit. While the end is being picked the calendar stops this far
     * either side of the first day, and the limit is said under it (see
     * `rangeLimitHint`), so a range past it cannot be made here at all.
     */
    maxRangeDays = input<number | null>(null);

    /**
     * The custom range section's heading. Consumers with i18n pass their own
     * translated text; the default keeps apps without i18n readable.
     */
    customRangeLabel = input<string>('Custom range');

    /** The hint while the first day of a custom range is awaited. */
    pickStartHint = input<string>('Pick the first day.');

    /**
     * The hint once the first day is picked. `{start}` is replaced with that
     * day, formatted for the locale — with ngx-translate, pass
     * `key | translate: { start: '{start}' }`.
     */
    pickEndHint = input<string>('From {start}, now pick the last day.');

    /**
     * The sentence stating `maxRangeDays` under the calendar; `{days}` is
     * replaced with it. Shown only when there is a limit.
     */
    rangeLimitHint = input<string>('A custom range can be up to {days} days.');

    // Note: valueChange is automatically created by the `value = model<...>()` declaration.
    // Do NOT declare a separate `valueChange = output<...>()` — it would shadow the model's
    // built-in output, breaking two-way `[(value)]` binding for consumers.

    /** Reference to preset options */
    optionRefs = viewChildren<Option<string>>(Option);

    /** The popup element lifted into the overlay while open */
    private readonly popupEl = viewChild.required<ElementRef<HTMLElement>>('popup');

    /** Whether the popup is open */
    isOpen = signal(false);

    /** The element the open popup is anchored to; null while closed. */
    private readonly openedFrom = signal<HTMLElement | null>(null);

    /**
     * The element the popup is open from (the `trigger` passed to `open()`,
     * else `triggerElement`); null while closed. Lets each of several
     * triggers report `aria-expanded` only for its own opening.
     */
    readonly activeTrigger = this.openedFrom.asReadonly();

    /** Currently selected preset value */
    selectedPreset = signal<string[]>([]);

    /** Current calendar selection range for inline calendar */
    calendarRange = signal<CalendarRange>({ start: null, end: null });

    /** Whether we're selecting the start or end date */
    protected readonly selectingEnd = signal(false);

    /** Ids tying the custom range group to its heading and its limit. */
    protected readonly customHeadingId = `lib-date-range-custom-${nextPanelId}`;
    protected readonly customLimitId = `lib-date-range-limit-${nextPanelId++}`;

    /** The first day picked, while the last is awaited; drives the hint and the bounds. */
    private readonly pendingStart = computed(() =>
        this.selectingEnd() ? this.calendarRange().start : null,
    );

    /** What the custom range section asks for next. */
    protected readonly customHint = computed(() => {
        const start = this.pendingStart();
        return start
            ? this.pickEndHint().replace('{start}', this.formatDate(start))
            : this.pickStartHint();
    });

    /** The limit sentence, or '' with no `maxRangeDays`. */
    protected readonly limitHint = computed(() => {
        const days = this.maxRangeDays();
        return days ? this.rangeLimitHint().replace('{days}', String(days)) : '';
    });

    /** While the end is picked under a limit, the calendar stops at it either side. */
    protected readonly calendarMin = computed(() => this.boundFromPending(-1));
    protected readonly calendarMax = computed(() => this.boundFromPending(1));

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
        onClosed: () => {
            this.isOpen.set(false);
            this.openedFrom.set(null);
            // A half-picked custom range is dropped: reopening starts over
            // from the value, not from a stray first day.
            this.selectingEnd.set(false);
            const val = this.value();
            this.calendarRange.set({ start: val?.start ?? null, end: val?.end ?? null });
        },
    });

    /**
     * The listed presets: the `presets` input when given, otherwise the
     * built-in ones with labels based on the current date.
     */
    readonly presetOptions = computed<readonly DateRangePreset[]>(() => {
        const custom = this.presets();
        if (custom) return custom;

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

    /**
     * The listed preset the value is: with a `presets` input, the one whose
     * range it matches to the day; with the built-in list, its `preset` tag.
     */
    readonly activePreset = computed<string | null>(() => {
        const val = this.value();
        if (!val) return null;
        const custom = this.presets();
        if (!custom) return val.preset ?? null;
        return (
            custom.find(
                p =>
                    !!p.range &&
                    sameDay(p.range.start, val.start) &&
                    sameDay(p.range.end, val.end),
            )?.value ?? null
        );
    });

    /** Computed display value */
    displayValue = computed(() => {
        const val = this.value();
        if (!val) return this.label();

        // If preset is selected, show its label
        const active = this.activePreset();
        if (active) {
            const option = this.presetOptions().find(o => o.value === active);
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
            const active = this.activePreset();
            if (val) {
                this.selectedPreset.set(active ? [active] : []);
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
        if (presets.length === 0) {
            // The listbox deselects the selected option when it is picked
            // again: that is "this one again", so keep it and close.
            const active = this.activePreset();
            if (active) {
                this.selectedPreset.set([active]);
                this.close();
            }
            return;
        }

        const id = presets[0];
        let newValue: DateRangeValue;
        if (this.presets()) {
            const range = this.presetOptions().find(o => o.value === id)?.range;
            if (!range) return;
            newValue = { preset: range.preset ?? null, start: range.start, end: range.end };
        } else {
            const preset = id as NonNullable<DateRangeValue['preset']>;
            const { start, end } = this.getDateRangeFromPreset(preset);
            newValue = { preset, start, end };
        }

        // Update calendar range to show the dates
        this.calendarRange.set({ start: newValue.start, end: newValue.end });

        // Emit the value
        this.value.set(newValue);
        // valueChange is automatically emitted by the model signal
        this.presetSelect.emit(id);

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

    /**
     * Open the popup, anchored to `options.trigger` — any element, such as a
     * date paginator's label — or else to the `triggerElement` input. Focus
     * returns to that same element when the popup closes.
     */
    open(options?: DateRangeSelectOpenOptions): void {
        if (this.disabled() || this.isOpen()) return;
        const trigger = options?.trigger ?? this.triggerElement() ?? null;
        this.openedFrom.set(trigger);
        this.isOpen.set(true);
        this.overlay.open({ trigger, element: this.popupEl().nativeElement });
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

    /**
     * `maxRangeDays - 1` days before (-1) or after (+1) the pending first
     * day; null when nothing is pending or there is no limit.
     */
    private boundFromPending(direction: 1 | -1): Date | null {
        const start = this.pendingStart();
        const days = this.maxRangeDays();
        if (!start || !days) return null;
        const bound = new Date(start);
        bound.setDate(bound.getDate() + direction * (days - 1));
        return bound;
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
        // Only a pill trigger in a roving row (a toolbar, a grid row) takes
        // the key; opened from anywhere else (a paginator label, a pill on
        // its own), the vertical list keeps it.
        const trigger = this.triggerElement();
        if (!trigger || this.openedFrom() !== trigger) return;
        if (!trigger.closest('[role="toolbar"], [role="row"]')) return;

        event.preventDefault();
        event.stopPropagation();
        this.close();
        trigger.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: event.key,
                code: event.code,
                bubbles: true,
                cancelable: true,
            }),
        );
    }
}

/** Whether two dates are the same calendar day (both present). */
function sameDay(a: Date | null | undefined, b: Date | null | undefined): boolean {
    return (
        !!a &&
        !!b &&
        a.getFullYear() === b.getFullYear() &&
        a.getMonth() === b.getMonth() &&
        a.getDate() === b.getDate()
    );
}

import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    Injector,
    ViewEncapsulation,
    computed,
    inject,
    input,
    linkedSignal,
    output,
    signal,
} from '@angular/core';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import {
    addDays,
    addMonths,
    addYears,
    clampDate,
    daysInMonth,
    isAfter,
    isBefore,
    isSameDay,
    isSameMonth,
    startOfDay,
} from './date-utils';

export type LibCalendarView = 'month' | 'year' | 'multi-year';

interface DayCell {
    date: Date;
    label: number;
    inMonth: boolean;
    selected: boolean;
    today: boolean;
    disabled: boolean;
    active: boolean;
    inRange: boolean;
    rangeStart: boolean;
    rangeEnd: boolean;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const YEARS_PER_PAGE = 24;

/**
 * Framework-neutral calendar — day / month / year views, full keyboard support
 * and an ARIA `grid`. Uses native `Date`; no DateAdapter required.
 */
@Component({
    selector: 'lib-calendar',
    standalone: true,
    exportAs: 'libCalendar',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibIconComponent],
    template: `
        <div class="lib-calendar__header">
            <button
                type="button"
                class="lib-calendar__period"
                [attr.aria-label]="'Change view'"
                (click)="cyclePeriodView()">
                {{ periodLabel() }}
                <lib-icon name="arrow_drop_down" />
            </button>
            <span class="lib-calendar__spacer"></span>
            <button
                type="button"
                class="lib-calendar__nav"
                aria-label="Previous"
                (click)="navigate(-1)">
                <lib-icon name="chevron_left" />
            </button>
            <button
                type="button"
                class="lib-calendar__nav"
                aria-label="Next"
                (click)="navigate(1)">
                <lib-icon name="chevron_right" />
            </button>
        </div>

        @switch (view()) {
            @case ('month') {
                <div
                    class="lib-calendar__grid lib-calendar__grid--days"
                    role="grid"
                    (keydown)="onKeydown($event)">
                    <div class="lib-calendar__weekdays" role="row">
                        @for (w of weekdays; track w) {
                            <span class="lib-calendar__weekday" role="columnheader">{{ w }}</span>
                        }
                    </div>
                    @for (week of monthGrid(); track $index) {
                        <div class="lib-calendar__week" role="row">
                            @for (cell of week; track cell.date.getTime()) {
                                <button
                                    type="button"
                                    role="gridcell"
                                    class="lib-calendar__cell"
                                    [class.is-other-month]="!cell.inMonth"
                                    [class.is-selected]="cell.selected"
                                    [class.is-today]="cell.today"
                                    [class.is-active]="cell.active"
                                    [class.in-range]="cell.inRange"
                                    [class.is-range-start]="cell.rangeStart"
                                    [class.is-range-end]="cell.rangeEnd"
                                    [disabled]="cell.disabled"
                                    [attr.tabindex]="cell.active ? 0 : -1"
                                    [attr.aria-selected]="cell.selected"
                                    [attr.aria-current]="cell.today ? 'date' : null"
                                    [attr.aria-label]="cell.date.toDateString()"
                                    (click)="selectDay(cell.date)">
                                    {{ cell.label }}
                                </button>
                            }
                        </div>
                    }
                </div>
            }
            @case ('year') {
                <div class="lib-calendar__grid lib-calendar__grid--cells" role="grid">
                    <div role="row" style="display: contents;">
                        @for (m of months(); track m.index) {
                            <button
                                type="button"
                                role="gridcell"
                                class="lib-calendar__period-cell"
                                [class.is-selected]="m.selected"
                                [disabled]="m.disabled"
                                (click)="selectMonth(m.index)">
                                {{ m.label }}
                            </button>
                        }
                    </div>
                </div>
            }
            @case ('multi-year') {
                <div class="lib-calendar__grid lib-calendar__grid--cells" role="grid">
                    <div role="row" style="display: contents;">
                        @for (y of years(); track y.year) {
                            <button
                                type="button"
                                role="gridcell"
                                class="lib-calendar__period-cell"
                                [class.is-selected]="y.selected"
                                [disabled]="y.disabled"
                                (click)="selectYear(y.year)">
                                {{ y.year }}
                            </button>
                        }
                    </div>
                </div>
            }
        }
    `,
    styleUrl: './lib-calendar.component.scss',
    host: { class: 'lib-calendar' },
})
export class LibCalendarComponent {
    /** Date the calendar opens at (defaults to selected, else today). */
    readonly startAt = input<Date | null>(null);
    /** Currently selected date. */
    readonly selected = input<Date | null>(null);
    /** Range mode: start of the selected range (highlighted + range fill). */
    readonly rangeStart = input<Date | null>(null);
    /** Range mode: end of the selected range (highlighted + range fill). */
    readonly rangeEnd = input<Date | null>(null);
    /** Earliest selectable date. */
    readonly minDate = input<Date | null>(null);
    /** Latest selectable date. */
    readonly maxDate = input<Date | null>(null);
    /** Initial view. */
    readonly startView = input<LibCalendarView>('month');

    /** Emits when a day is picked (month view). */
    readonly selectedChange = output<Date>();
    /** Emits when a month is picked (year view). */
    readonly monthSelected = output<Date>();
    /** Emits when a year is picked (multi-year view). */
    readonly yearSelected = output<Date>();

    protected readonly weekdays = WEEKDAYS;

    // The focused/displayed date; re-derives if `startAt`/`selected` change, but
    // local navigation can override it until then.
    protected readonly active = linkedSignal<Date>(
        () => this.startAt() ?? this.selected() ?? new Date(),
    );
    protected readonly view = linkedSignal<LibCalendarView>(() => this.startView());

    protected readonly periodLabel = computed(() => {
        const a = this.active();
        switch (this.view()) {
            case 'month':
                return `${MONTHS[a.getMonth()]} ${a.getFullYear()}`;
            case 'year':
                return `${a.getFullYear()}`;
            case 'multi-year': {
                const start = this.multiYearStart();
                return `${start} – ${start + YEARS_PER_PAGE - 1}`;
            }
        }
    });

    protected readonly monthGrid = computed<DayCell[][]>(() => {
        const a = this.active();
        const sel = this.selected();
        const rs = this.rangeStart();
        const re = this.rangeEnd();
        const rsTime = rs ? startOfDay(rs).getTime() : null;
        const reTime = re ? startOfDay(re).getTime() : null;
        const today = new Date();
        const year = a.getFullYear();
        const month = a.getMonth();
        const first = new Date(year, month, 1);
        const gridStart = addDays(first, -first.getDay()); // back to Sunday
        const weeks: DayCell[][] = [];
        for (let w = 0; w < 6; w++) {
            const row: DayCell[] = [];
            for (let d = 0; d < 7; d++) {
                const date = addDays(gridStart, w * 7 + d);
                const t = startOfDay(date).getTime();
                const rangeStart = rsTime !== null && t === rsTime;
                const rangeEnd = reTime !== null && t === reTime;
                row.push({
                    date,
                    label: date.getDate(),
                    inMonth: date.getMonth() === month,
                    selected: isSameDay(date, sel),
                    today: isSameDay(date, today),
                    disabled: this.isDisabled(date),
                    active: isSameDay(date, a),
                    rangeStart,
                    rangeEnd,
                    inRange:
                        rsTime !== null &&
                        reTime !== null &&
                        t >= rsTime &&
                        t <= reTime,
                });
            }
            weeks.push(row);
        }
        return weeks;
    });

    protected readonly months = computed(() => {
        const a = this.active();
        const sel = this.selected();
        return MONTHS.map((label, index) => {
            const date = new Date(a.getFullYear(), index, 1);
            return {
                index,
                label,
                selected: isSameMonth(date, sel),
                disabled:
                    isBefore(new Date(a.getFullYear(), index, daysInMonth(a.getFullYear(), index)), this.minDate()) ||
                    isAfter(date, this.maxDate()),
            };
        });
    });

    protected readonly years = computed(() => {
        const start = this.multiYearStart();
        const sel = this.selected();
        return Array.from({ length: YEARS_PER_PAGE }, (_v, i) => {
            const year = start + i;
            return {
                year,
                selected: !!sel && sel.getFullYear() === year,
                disabled:
                    (this.minDate() ? year < this.minDate()!.getFullYear() : false) ||
                    (this.maxDate() ? year > this.maxDate()!.getFullYear() : false),
            };
        });
    });

    private multiYearStart(): number {
        const y = this.active().getFullYear();
        return y - (y % YEARS_PER_PAGE);
    }

    private isDisabled(date: Date): boolean {
        return isBefore(date, this.minDate()) || isAfter(date, this.maxDate());
    }

    protected cyclePeriodView(): void {
        this.view.set(
            this.view() === 'month' ? 'multi-year' : this.view() === 'multi-year' ? 'year' : 'month',
        );
    }

    protected navigate(dir: number): void {
        const a = this.active();
        switch (this.view()) {
            case 'month':
                this.active.set(addMonths(a, dir));
                break;
            case 'year':
                this.active.set(addYears(a, dir));
                break;
            case 'multi-year':
                this.active.set(addYears(a, dir * YEARS_PER_PAGE));
                break;
        }
    }

    private readonly injector = inject(Injector);

    protected selectDay(date: Date): void {
        if (this.isDisabled(date)) return;
        this.active.set(date);
        this.selectedChange.emit(date);
    }

    protected selectMonth(monthIndex: number): void {
        const date = new Date(this.active().getFullYear(), monthIndex, 1);
        this.active.set(date);
        this.monthSelected.emit(date);
        this.view.set('month');
    }

    protected selectYear(year: number): void {
        const date = new Date(year, this.active().getMonth(), 1);
        this.active.set(date);
        this.yearSelected.emit(date);
        this.view.set('year');
    }

    protected onKeydown(event: KeyboardEvent): void {
        if (this.view() !== 'month') return;
        const a = this.active();
        let next: Date | null = null;
        switch (event.key) {
            case 'ArrowLeft': next = addDays(a, -1); break;
            case 'ArrowRight': next = addDays(a, 1); break;
            case 'ArrowUp': next = addDays(a, -7); break;
            case 'ArrowDown': next = addDays(a, 7); break;
            case 'Home': next = new Date(a.getFullYear(), a.getMonth(), 1); break;
            case 'End': next = new Date(a.getFullYear(), a.getMonth(), daysInMonth(a.getFullYear(), a.getMonth())); break;
            case 'PageUp': next = addMonths(a, -1); break;
            case 'PageDown': next = addMonths(a, 1); break;
            case 'Enter':
            case ' ':
                event.preventDefault();
                this.selectDay(a);
                return;
            default:
                return;
        }
        event.preventDefault();
        // Capture the grid element now: `event.currentTarget` is nulled once
        // dispatch completes, so reading it inside a deferred callback
        // silently no-ops — which left focus behind on the old month's
        // (destroyed) button whenever navigation crossed a month boundary.
        const grid = event.currentTarget as HTMLElement;
        this.active.set(clampDate(startOfDay(next), this.minDate(), this.maxDate()));
        // Move focus to the newly active cell after the re-render. The grid
        // container survives month changes; only the day cells regenerate.
        afterNextRender(
            () => grid.querySelector<HTMLElement>('.lib-calendar__cell.is-active')?.focus(),
            { injector: this.injector },
        );
    }
}

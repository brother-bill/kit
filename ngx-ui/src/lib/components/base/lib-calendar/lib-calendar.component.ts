import {
    afterNextRender,
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    Injector,
    ViewEncapsulation,
    computed,
    inject,
    input,
    linkedSignal,
    output,
    untracked,
    viewChild,
    viewChildren,
} from '@angular/core';
import { Grid, GridCell, GridRow } from '@angular/aria/grid';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibTranslatePipe } from '../../../providers/lib-translate.pipe';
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
 * Framework-neutral calendar — day / month / year views. Uses native `Date`;
 * no DateAdapter required.
 *
 * Keyboard model: Angular Aria's grid primitives (`ngGrid`/`ngGridRow`/
 * `ngGridCell`) own in-grid navigation — roving tabindex, arrows,
 * Home/End (row), Ctrl+Home/End (grid) — for all three views. The calendar
 * adds the date-domain moves Aria's generic grid can't know about:
 * PageUp/PageDown month paging and arrow moves past the rendered 6-week
 * window, both of which re-anchor the grid and restore focus to the target
 * date after the re-render.
 */
@Component({
    selector: 'lib-calendar',
    standalone: true,
    exportAs: 'libCalendar',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [Grid, GridRow, GridCell, LibIconComponent, LibTranslatePipe],
    template: `
        <div class="lib-calendar__header">
            <button
                type="button"
                class="lib-calendar__period"
                [attr.aria-label]="periodLabel() + ', ' + ('a11y.change_calendar_view' | translate)"
                (click)="cyclePeriodView()">
                {{ periodLabel() }}
                <lib-icon name="arrow_drop_down" />
            </button>
            <span class="lib-calendar__spacer"></span>
            <button
                type="button"
                class="lib-calendar__nav"
                [attr.aria-label]="navKeys().previous | translate: navParams"
                (click)="navigate(-1)">
                <lib-icon name="chevron_left" />
            </button>
            <button
                type="button"
                class="lib-calendar__nav"
                [attr.aria-label]="navKeys().next | translate: navParams"
                (click)="navigate(1)">
                <lib-icon name="chevron_right" />
            </button>
        </div>

        @switch (view()) {
            @case ('month') {
                <div
                    class="lib-calendar__grid lib-calendar__grid--days"
                    ngGrid
                    enableSelection
                    selectionMode="explicit"
                    [softDisabled]="false"
                    rowWrap="nowrap"
                    colWrap="continuous"
                    (keydown)="onMonthKeydown($event)">
                    <div class="lib-calendar__weekdays" role="row">
                        @for (w of weekdays; track w) {
                            <span class="lib-calendar__weekday" role="columnheader">{{ w }}</span>
                        }
                    </div>
                    @for (week of monthGrid(); track $index) {
                        <div class="lib-calendar__week" ngGridRow>
                            @for (cell of week; track cell.date.getTime()) {
                                <button
                                    type="button"
                                    ngGridCell
                                    class="lib-calendar__cell"
                                    [selected]="cell.selected"
                                    [disabled]="cell.disabled"
                                    [class.is-other-month]="!cell.inMonth"
                                    [class.is-selected]="cell.selected"
                                    [class.is-today]="cell.today"
                                    [class.in-range]="cell.inRange"
                                    [class.is-range-start]="cell.rangeStart"
                                    [class.is-range-end]="cell.rangeEnd"
                                    [attr.data-time]="cell.date.getTime()"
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
                <div
                    class="lib-calendar__grid lib-calendar__grid--cells"
                    ngGrid
                    enableSelection
                    selectionMode="explicit"
                    [softDisabled]="false"
                    rowWrap="nowrap"
                    colWrap="continuous"
                    (keydown)="onPeriodKeydown($event)">
                    @for (row of monthRows(); track $index) {
                        <div class="lib-calendar__period-row" ngGridRow>
                            @for (m of row; track m.index) {
                                <button
                                    type="button"
                                    ngGridCell
                                    class="lib-calendar__period-cell"
                                    [selected]="m.selected"
                                    [disabled]="m.disabled"
                                    [class.is-selected]="m.selected"
                                    [attr.data-period]="m.index"
                                    (click)="selectMonth(m.index)">
                                    {{ m.label }}
                                </button>
                            }
                        </div>
                    }
                </div>
            }
            @case ('multi-year') {
                <div
                    class="lib-calendar__grid lib-calendar__grid--cells"
                    ngGrid
                    enableSelection
                    selectionMode="explicit"
                    [softDisabled]="false"
                    rowWrap="nowrap"
                    colWrap="continuous"
                    (keydown)="onPeriodKeydown($event)">
                    @for (row of yearRows(); track $index) {
                        <div class="lib-calendar__period-row" ngGridRow>
                            @for (y of row; track y.year) {
                                <button
                                    type="button"
                                    ngGridCell
                                    class="lib-calendar__period-cell"
                                    [selected]="y.selected"
                                    [disabled]="y.disabled"
                                    [class.is-selected]="y.selected"
                                    [attr.data-period]="y.year"
                                    (click)="selectYear(y.year)">
                                    {{ y.year }}
                                </button>
                            }
                        </div>
                    }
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

    private readonly injector = inject(Injector);
    private readonly hostEl: HTMLElement = inject(ElementRef).nativeElement;
    private readonly gridDir = viewChild(Grid);
    private readonly cellDirs = viewChildren(GridCell);

    // The anchor date the visible period derives from; re-derives if
    // `startAt`/`selected` change, but local navigation can override it.
    protected readonly active = linkedSignal<Date>(
        () => this.startAt() ?? this.selected() ?? new Date(),
    );
    protected readonly view = linkedSignal<LibCalendarView>(() => this.startView());

    constructor() {
        // Aria's grid mutates cell selection models on its own gestures
        // (pointerdown, Enter/Space toggle). Selection here is parent-driven
        // (`selected` input), so continuously mirror the data truth back into
        // the cell models — that keeps aria-selected faithful without having
        // to interpret Aria's toggle events (which also fire for the
        // *deselection* of the previous cell).
        afterRenderEffect(() => {
            const desired = this.desiredSelection();
            const cells = this.cellDirs();
            cells.forEach((cell, i) => {
                const want = desired[i] ?? false;
                if (cell.selected() !== want) cell.selected.set(want);
            });
        });

        // Until the grid is first focused, keep the anchor date's cell as the
        // roving-tabindex target (Aria's default is the selected cell, else
        // the first focusable cell — the top-left adjacent-month day).
        afterRenderEffect(() => {
            const grid = this.gridDir();
            if (!grid || this.view() !== 'month') return;
            const weeks = this.monthGrid();
            if (grid._pattern.hasBeenFocused()) return;
            if (weeks.flat().some(c => c.selected && !c.disabled)) return; // Aria handles this
            const t = startOfDay(this.active()).getTime();
            const el = this.hostEl.querySelector(`[data-time="${t}"]`);
            const cell = el ? grid._pattern.inputs.getCell(el) : undefined;
            if (cell) untracked(() => grid._pattern.gridBehavior.focusBehavior.focusCell(cell));
        });
    }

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

    /** Year/multi-year cells arranged in grid rows of four (Aria rows). */
    protected readonly monthRows = computed(() => chunk(this.months(), 4));
    protected readonly yearRows = computed(() => chunk(this.years(), 4));

    /** Row-major selection truth per rendered cell, mirrored into Aria. */
    private readonly desiredSelection = computed<boolean[]>(() => {
        switch (this.view()) {
            case 'month':
                return this.monthGrid().flat().map(c => c.selected);
            case 'year':
                return this.months().map(m => m.selected);
            case 'multi-year':
                return this.years().map(y => y.selected);
        }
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

    /**
     * The header arrows' names follow what one step moves: a month, a year,
     * or a page of years (`a11y.previous_month`, `…_year`, `…_years`).
     */
    protected readonly navKeys = computed(() => {
        switch (this.view()) {
            case 'month':
                return { previous: 'a11y.previous_month', next: 'a11y.next_month' };
            case 'year':
                return { previous: 'a11y.previous_year', next: 'a11y.next_year' };
            case 'multi-year':
                return { previous: 'a11y.previous_years', next: 'a11y.next_years' };
        }
    });

    protected readonly navParams = { count: YEARS_PER_PAGE };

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

    protected selectDay(date: Date): void {
        if (this.isDisabled(date)) return;
        this.active.set(date);
        this.selectedChange.emit(date);
    }

    protected selectMonth(monthIndex: number): void {
        if (this.months()[monthIndex]?.disabled) return;
        const date = new Date(this.active().getFullYear(), monthIndex, 1);
        this.active.set(date);
        this.monthSelected.emit(date);
        this.view.set('month');
    }

    protected selectYear(year: number): void {
        if (this.years().find(y => y.year === year)?.disabled) return;
        const date = new Date(year, this.active().getMonth(), 1);
        this.active.set(date);
        this.yearSelected.emit(date);
        this.view.set('year');
    }

    /** The date of the cell Aria's grid currently marks active (roving target). */
    private focusedDate(): Date | null {
        const el = this.gridDir()?._pattern.activeCell()?.element();
        const t = el?.getAttribute('data-time');
        return t ? new Date(+t) : null;
    }

    /**
     * Date-domain keys on top of Aria's in-window navigation: month paging
     * and arrow moves that leave the rendered 6-week window. Both re-anchor
     * the grid, so focus must be restored to the target date after render.
     */
    protected onMonthKeydown(event: KeyboardEvent): void {
        const focused = this.focusedDate() ?? this.active();
        let target: Date;
        switch (event.key) {
            case 'ArrowLeft': target = addDays(focused, -1); break;
            case 'ArrowRight': target = addDays(focused, 1); break;
            case 'ArrowUp': target = addDays(focused, -7); break;
            case 'ArrowDown': target = addDays(focused, 7); break;
            case 'PageUp': target = addMonths(focused, -1); break;
            case 'PageDown': target = addMonths(focused, 1); break;
            case 'Enter':
            case ' ':
                // Aria's grid consumes Enter/Space (selection toggle), so the
                // native button click never fires — emit the pick here.
                event.preventDefault();
                this.selectDay(focused);
                return;
            default:
                return;
        }
        target = clampDate(startOfDay(target), this.minDate(), this.maxDate());
        const isPaging = event.key === 'PageUp' || event.key === 'PageDown';
        // Plain arrows within the rendered window are Aria's job.
        if (!isPaging && this.isInWindow(target)) return;
        event.preventDefault();
        this.active.set(target); // re-anchors the month grid
        this.focusDateAfterRender(target);
    }

    /** Enter/Space pick for the year and multi-year grids (see above). */
    protected onPeriodKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const el = this.gridDir()?._pattern.activeCell()?.element();
        const period = el?.getAttribute('data-period');
        if (period == null) return;
        event.preventDefault();
        if (this.view() === 'year') this.selectMonth(+period);
        else this.selectYear(+period);
    }

    private isInWindow(date: Date): boolean {
        const weeks = this.monthGrid();
        const start = weeks[0][0].date;
        const end = weeks[5][6].date;
        return !isBefore(date, start) && !isAfter(date, end);
    }

    private focusDateAfterRender(date: Date): void {
        const t = startOfDay(date).getTime();
        // The grid container survives the re-anchor; only cells regenerate.
        // Focusing the target cell also re-syncs Aria's roving state (its
        // focusin handler adopts the focused cell as the active one).
        afterNextRender(
            () => this.hostEl.querySelector<HTMLElement>(`[data-time="${t}"]`)?.focus(),
            { injector: this.injector },
        );
    }
}

function chunk<T>(items: T[], size: number): T[][] {
    const rows: T[][] = [];
    for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
    return rows;
}

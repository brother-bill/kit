import {
    Component,
    ChangeDetectionStrategy,
    ViewEncapsulation,
    computed,
    input,
    output,
    model,
    inject,
    ElementRef,
    OnInit,
    OnDestroy,
    NgZone,
} from '@angular/core';
import { DateService } from '../../../services/date/date.service';
import type { WeekDay, WeekStripDaySelectEvent, WeekStripWeekChangeEvent } from './lib-week-strip.types';

const DAY_ABBREVS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const SWIPE_THRESHOLD = 50;
const SWIPE_RATIO = 2;

@Component({
    selector: 'lib-week-strip',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    template: `
        <div class="week-strip-header">{{ monthYearLabel() }}</div>
        <div class="week-strip-grid">
            <!-- Day abbreviation header row -->
            @for (abbrev of dayAbbrevs; track $index) {
                <div class="week-strip-day-header">{{ abbrev }}</div>
            }
            <!-- Month day cells -->
            @for (day of monthDays(); track day.dateKey) {
                <button
                    class="week-strip-day"
                    [class.week-strip-day--today]="day.isToday"
                    [class.week-strip-day--selected]="day.isSelected"
                    [class.week-strip-day--outside]="day.isOutsideMonth"
                    (click)="onDayTap(day)"
                    [attr.aria-label]="day.dateKey"
                    [attr.aria-pressed]="day.isSelected">
                    <span class="week-strip-day__number">{{ day.dayOfMonth }}</span>
                    @if (day.hasEvents) {
                        <span class="week-strip-day__dot"></span>
                    }
                </button>
            }
        </div>
    `,
    styles: `
        lib-week-strip {
            display: block;
            user-select: none;
            touch-action: pan-y;
            background: var(--mat-toolbar-container-background-color);
            padding: 0 4px 4px;
        }

        .week-strip-header {
            text-align: center;
            font-size: 14px;
            font-weight: 600;
            padding: 8px 0 4px;
            color: var(--mat-sys-on-surface);
        }

        .week-strip-grid {
            display: grid;
            grid-template-columns: repeat(7, 1fr);
            gap: 0;
        }

        .week-strip-day-header {
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 11px;
            font-weight: 600;
            color: var(--mat-sys-on-surface-variant);
            padding: 2px 0 4px;
        }

        .week-strip-day {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 1px;
            padding: 2px 0 3px;
            background: none;
            border: none;
            cursor: pointer;
            border-radius: 8px;
            min-width: 0;
            -webkit-tap-highlight-color: transparent;
            position: relative;
        }

        .week-strip-day__number {
            font-size: 14px;
            font-weight: 400;
            color: var(--mat-sys-on-surface);
            width: 30px;
            height: 30px;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 50%;
            line-height: 1;
        }

        .week-strip-day--outside .week-strip-day__number {
            color: var(--mat-sys-on-surface-variant);
            opacity: 0.4;
        }

        .week-strip-day--today .week-strip-day__number {
            color: var(--mat-sys-primary);
            font-weight: 600;
        }

        .week-strip-day--selected .week-strip-day__number {
            background: var(--mat-sys-primary);
            color: var(--mat-sys-on-primary);
            font-weight: 600;
        }

        .week-strip-day__dot {
            width: 4px;
            height: 4px;
            border-radius: 50%;
            background: var(--mat-sys-primary);
        }

        .week-strip-day--outside .week-strip-day__dot {
            opacity: 0.4;
        }

        .week-strip-day--selected .week-strip-day__dot {
            background: var(--mat-sys-on-primary-container);
        }
    `,
})
export class LibWeekStripComponent implements OnInit, OnDestroy {
    private readonly dateService = inject(DateService);
    private readonly elementRef = inject(ElementRef<HTMLElement>);
    private readonly ngZone = inject(NgZone);

    /** The currently selected date */
    readonly selectedDate = model<Date>(new Date());

    /** Set of YYYY-MM-DD date keys that have events (drives dots) */
    readonly eventDateKeys = input<Set<string>>(new Set());

    /** Emitted when a day is tapped */
    readonly daySelect = output<WeekStripDaySelectEvent>();

    /** Emitted when swiping to prev/next month */
    readonly weekChange = output<WeekStripWeekChangeEvent>();

    protected readonly dayAbbrevs = DAY_ABBREVS;

    private pointerStartX = 0;
    private pointerStartY = 0;
    private pointerId: number | null = null;

    private readonly todayKey = this.dateService.getTodayKey();

    readonly selectedDateKey = computed(() => this.dateService.formatDateKey(this.selectedDate()));

    /** The displayed month (year + month from the selected date) */
    private readonly displayedMonth = computed(() => {
        const d = this.selectedDate();
        return { year: d.getFullYear(), month: d.getMonth() };
    });

    readonly monthYearLabel = computed(() => {
        const date = this.selectedDate();
        return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    });

    /** All day cells for the displayed month grid (including leading/trailing days) */
    readonly monthDays = computed<WeekDay[]>(() => {
        const { year, month } = this.displayedMonth();
        const selectedKey = this.selectedDateKey();
        const eventKeys = this.eventDateKeys();
        const days: WeekDay[] = [];

        // First day of this month
        const firstOfMonth = new Date(year, month, 1);
        const startDayOfWeek = firstOfMonth.getDay(); // 0=Sun

        // Last day of this month
        const lastOfMonth = new Date(year, month + 1, 0);
        const totalDaysInMonth = lastOfMonth.getDate();

        // Fill leading days from previous month
        if (startDayOfWeek > 0) {
            const prevMonthLast = new Date(year, month, 0);
            const prevDays = prevMonthLast.getDate();
            for (let i = startDayOfWeek - 1; i >= 0; i--) {
                const d = new Date(year, month - 1, prevDays - i);
                days.push(this.createDay(d, selectedKey, eventKeys, true));
            }
        }

        // Days of current month
        for (let day = 1; day <= totalDaysInMonth; day++) {
            const d = new Date(year, month, day);
            days.push(this.createDay(d, selectedKey, eventKeys, false));
        }

        // Fill trailing days to complete last week
        const remaining = 7 - (days.length % 7);
        if (remaining < 7) {
            for (let i = 1; i <= remaining; i++) {
                const d = new Date(year, month + 1, i);
                days.push(this.createDay(d, selectedKey, eventKeys, true));
            }
        }

        return days;
    });

    private onPointerDown = (e: PointerEvent): void => {
        this.pointerStartX = e.clientX;
        this.pointerStartY = e.clientY;
        this.pointerId = e.pointerId;
    };

    private onPointerUp = (e: PointerEvent): void => {
        if (this.pointerId !== e.pointerId) return;

        const dx = e.clientX - this.pointerStartX;
        const dy = e.clientY - this.pointerStartY;
        const absDx = Math.abs(dx);
        const absDy = Math.abs(dy);

        if (absDx >= SWIPE_THRESHOLD && absDx > absDy * SWIPE_RATIO) {
            const direction = dx < 0 ? 'next' : 'prev';
            this.navigateMonth(direction);
        }

        this.pointerId = null;
    };

    ngOnInit(): void {
        const el = this.elementRef.nativeElement;
        this.ngZone.runOutsideAngular(() => {
            el.addEventListener('pointerdown', this.onPointerDown, { passive: true });
            el.addEventListener('pointerup', this.onPointerUp, { passive: true });
        });
    }

    ngOnDestroy(): void {
        const el = this.elementRef.nativeElement;
        el.removeEventListener('pointerdown', this.onPointerDown);
        el.removeEventListener('pointerup', this.onPointerUp);
    }

    onDayTap(day: WeekDay): void {
        this.selectedDate.set(day.date);
        this.daySelect.emit({ date: day.date, dateKey: day.dateKey });
    }

    private navigateMonth(direction: 'prev' | 'next'): void {
        const current = this.selectedDate();
        const offset = direction === 'next' ? 1 : -1;
        const newDate = new Date(current.getFullYear(), current.getMonth() + offset, 1);
        this.selectedDate.set(newDate);
        this.weekChange.emit({ direction, weekStartDate: newDate });
    }

    private createDay(
        date: Date,
        selectedKey: string,
        eventKeys: Set<string>,
        isOutsideMonth: boolean,
    ): WeekDay {
        const dateKey = this.dateService.formatDateKey(date);
        return {
            date: new Date(date),
            dateKey,
            dayOfMonth: date.getDate(),
            dayAbbrev: DAY_ABBREVS[date.getDay()],
            isToday: dateKey === this.todayKey,
            isSelected: dateKey === selectedKey,
            hasEvents: eventKeys.has(dateKey),
            isOutsideMonth,
        };
    }
}

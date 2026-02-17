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
            @for (day of weekDays(); track day.dateKey) {
                <button
                    class="week-strip-day"
                    [class.week-strip-day--today]="day.isToday"
                    [class.week-strip-day--selected]="day.isSelected"
                    (click)="onDayTap(day)"
                    [attr.aria-label]="day.dateKey"
                    [attr.aria-pressed]="day.isSelected">
                    <span class="week-strip-day__abbrev">{{ day.dayAbbrev }}</span>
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
            padding: 0 4px 8px;
        }

        .week-strip-header {
            text-align: center;
            font-size: 13px;
            font-weight: 600;
            padding: 8px 0 6px;
            color: var(--mat-sys-on-surface);
        }

        .week-strip-grid {
            display: grid;
            grid-template-columns: repeat(7, 1fr);
            gap: 0;
        }

        .week-strip-day {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 2px;
            padding: 4px 0 6px;
            background: none;
            border: none;
            cursor: pointer;
            border-radius: 8px;
            min-width: 0;
            -webkit-tap-highlight-color: transparent;
            position: relative;
        }

        .week-strip-day__abbrev {
            font-size: 11px;
            font-weight: 500;
            color: var(--mat-sys-on-surface-variant);
            line-height: 1;
        }

        .week-strip-day__number {
            font-size: 16px;
            font-weight: 400;
            color: var(--mat-sys-on-surface);
            width: 32px;
            height: 32px;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 50%;
            line-height: 1;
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
            width: 5px;
            height: 5px;
            border-radius: 50%;
            background: var(--mat-sys-primary);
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

    /** Emitted when swiping to prev/next week */
    readonly weekChange = output<WeekStripWeekChangeEvent>();

    private pointerStartX = 0;
    private pointerStartY = 0;
    private pointerId: number | null = null;

    private readonly todayKey = this.dateService.getTodayKey();

    readonly selectedDateKey = computed(() => this.dateService.formatDateKey(this.selectedDate()));

    readonly weekStartDate = computed(() => {
        const date = new Date(this.selectedDate());
        const day = date.getDay();
        date.setDate(date.getDate() - day);
        date.setHours(0, 0, 0, 0);
        return date;
    });

    readonly monthYearLabel = computed(() => {
        const date = this.selectedDate();
        return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    });

    readonly weekDays = computed<WeekDay[]>(() => {
        const start = this.weekStartDate();
        const selectedKey = this.selectedDateKey();
        const eventKeys = this.eventDateKeys();
        const days: WeekDay[] = [];

        for (let i = 0; i < 7; i++) {
            const date = new Date(start);
            date.setDate(start.getDate() + i);
            const dateKey = this.dateService.formatDateKey(date);

            days.push({
                date: new Date(date),
                dateKey,
                dayOfMonth: date.getDate(),
                dayAbbrev: DAY_ABBREVS[date.getDay()],
                isToday: dateKey === this.todayKey,
                isSelected: dateKey === selectedKey,
                hasEvents: eventKeys.has(dateKey),
            });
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
            this.navigateWeek(direction);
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

    private navigateWeek(direction: 'prev' | 'next'): void {
        const current = this.selectedDate();
        const offset = direction === 'next' ? 7 : -7;
        const newDate = new Date(current);
        newDate.setDate(newDate.getDate() + offset);
        this.selectedDate.set(newDate);
        this.weekChange.emit({ direction, weekStartDate: this.weekStartDate() });
    }
}

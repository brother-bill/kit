/**
 * Minimal native-`Date` drop-in for the subset of Angular Material's `DateAdapter`
 * + `MatDateFormats` that {@link LibGridCalendarComponent} uses — so the component
 * can drop `@angular/material/core` without rewriting its ~70 call sites.
 */

type DayNameStyle = 'long' | 'short' | 'narrow';

const dayNames = (style: DayNameStyle): string[] => {
    const fmt = new Intl.DateTimeFormat('en-US', { weekday: style });
    // 2017-01-01 is a Sunday → index 0 = Sunday … 6 = Saturday.
    return Array.from({ length: 7 }, (_v, i) => fmt.format(new Date(2017, 0, 1 + i)));
};

export class NativeDateHelper {
    getYear(date: Date): number {
        return date.getFullYear();
    }
    getMonth(date: Date): number {
        return date.getMonth();
    }
    getDate(date: Date): number {
        return date.getDate();
    }
    getDayOfWeek(date: Date): number {
        return date.getDay();
    }
    getFirstDayOfWeek(): number {
        return 0; // Sunday (en-US)
    }
    getNumDaysInMonth(date: Date): number {
        return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    }
    today(): Date {
        return new Date();
    }
    createDate(year: number, month: number, date: number): Date {
        return new Date(year, month, date);
    }
    addCalendarMonths(date: Date, months: number): Date {
        const day = date.getDate();
        const result = new Date(date.getFullYear(), date.getMonth() + months, 1);
        result.setDate(Math.min(day, this.getNumDaysInMonth(result)));
        return result;
    }
    /** Negative if a < b, 0 if same day, positive if a > b. */
    compareDate(a: Date, b: Date): number {
        return (
            a.getFullYear() - b.getFullYear() ||
            a.getMonth() - b.getMonth() ||
            a.getDate() - b.getDate()
        );
    }
    getDayOfWeekNames(style: DayNameStyle): string[] {
        return dayNames(style);
    }
    format(date: Date, displayFormat: Intl.DateTimeFormatOptions): string {
        return new Intl.DateTimeFormat('en-US', displayFormat).format(date);
    }
}

/** Mirrors Material's `MAT_NATIVE_DATE_FORMATS.display` for the labels we render. */
export const NATIVE_DATE_FORMATS = {
    display: {
        monthYearLabel: { year: 'numeric', month: 'short' } as Intl.DateTimeFormatOptions,
        monthYearA11yLabel: { year: 'numeric', month: 'long' } as Intl.DateTimeFormatOptions,
        dateA11yLabel: {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        } as Intl.DateTimeFormatOptions,
    },
};

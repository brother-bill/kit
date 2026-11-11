/**
 * Calendar dates in the reader's own time zone, and the API's `YYYY-MM-DD`
 * DateOnly form of them. The one copy of each helper: the apps and
 * `lib-date-cell` share it (moved from tt-budget, audit CT-10).
 *
 * Every `Date` here is built from local year/month/day parts, never by
 * adding milliseconds, so a daylight-saving change (a 23- or 25-hour day)
 * cannot move a date onto the wrong day. The string helpers that do step in
 * milliseconds pin themselves to UTC, where every day is 24 hours.
 */

const MS_PER_DAY = 86_400_000;

function pad(n: number): string {
    return String(n).padStart(2, '0');
}

/** Local calendar date as `YYYY-MM-DD`; null stays null. */
export function toDateOnly(value: Date): string;
export function toDateOnly(value: Date | null): string | null;
export function toDateOnly(value: Date | null): string | null {
    if (!value) return null;
    return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
}

/**
 * "2026-09-23" → a local Date at midnight. Unchecked: the caller vouches for
 * the string, and anything else comes back as an Invalid Date.
 */
export function fromDateOnly(value: string): Date {
    return new Date(`${value}T00:00:00`);
}

/**
 * {@link fromDateOnly} for input that has not been vouched for (a persisted
 * value, say): null unless it is a `YYYY-MM-DD` string the Date parser
 * accepts.
 */
export function parseDateOnly(value: unknown): Date | null {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const parsed = fromDateOnly(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * {@link parseDateOnly}, and the date must exist: null for `2026-02-30`,
 * which the Date parser rolls over into March. For a date someone typed or
 * asked for, where a day that does not exist is a mistake, not a nearby day.
 */
export function parseExactDateOnly(value: unknown): Date | null {
    const parsed = parseDateOnly(value);
    return parsed && toDateOnly(parsed) === value ? parsed : null;
}

/** The first and last day (local midnights) of the month `date` falls in. */
export function monthOf(date: Date): { start: Date; end: Date } {
    return {
        start: new Date(date.getFullYear(), date.getMonth(), 1),
        end: new Date(date.getFullYear(), date.getMonth() + 1, 0),
    };
}

/** {@link monthOf} as `YYYY-MM-DD` bounds. */
export function monthWindow(date: Date): { start: string; end: string } {
    const { start, end } = monthOf(date);
    return { start: toDateOnly(start), end: toDateOnly(end) };
}

/** Local midnight `days` calendar days after `value` (before, when negative). */
export function addDays(value: Date, days: number): Date {
    return new Date(value.getFullYear(), value.getMonth(), value.getDate() + days);
}

/** "2026-09-23" moved by `days`, in UTC so no daylight-saving day is 23 hours long. */
export function addDaysToDateOnly(value: string, days: number): string {
    return new Date(Date.parse(`${value}T00:00:00Z`) + days * MS_PER_DAY)
        .toISOString()
        .slice(0, 10);
}

/**
 * How many whole calendar months `start`..`end` is — the 1st of one month to
 * the last day of the same or a later one — or null when it is not that shape.
 */
export function wholeMonthsBetween(start: Date, end: Date): number | null {
    if (start.getDate() !== 1) return null;
    if (addDays(end, 1).getDate() !== 1) return null;
    const months =
        (end.getFullYear() - start.getFullYear()) * 12 + end.getMonth() - start.getMonth() + 1;
    return months >= 1 ? months : null;
}

/** Whether `from`..`to` (`YYYY-MM-DD`) is exactly one whole calendar month. */
export function isWholeMonth(from: string, to: string): boolean {
    return wholeMonthsBetween(fromDateOnly(from), fromDateOnly(to)) === 1;
}

/** The Monday and Sunday (local midnights) of the week containing `anchor`. */
export function mondayWeekOf(anchor: Date): { start: Date; end: Date } {
    // getDay(): Sunday is 0, so Sunday belongs to the week that began six days earlier.
    const start = addDays(anchor, -((anchor.getDay() + 6) % 7));
    return { start, end: addDays(start, 6) };
}

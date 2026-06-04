/** Minimal native-Date helpers for lib-calendar (no Material DateAdapter). */

export function startOfDay(d: Date): Date {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
export function isSameDay(a: Date | null, b: Date | null): boolean {
    return !!a && !!b && a.toDateString() === b.toDateString();
}
export function isSameMonth(a: Date | null, b: Date | null): boolean {
    return !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}
export function addDays(d: Date, n: number): Date {
    const r = new Date(d);
    r.setDate(r.getDate() + n);
    return r;
}
export function addMonths(d: Date, n: number): Date {
    const r = new Date(d);
    const day = r.getDate();
    r.setDate(1);
    r.setMonth(r.getMonth() + n);
    // clamp day to the new month's length
    r.setDate(Math.min(day, daysInMonth(r.getFullYear(), r.getMonth())));
    return r;
}
export function addYears(d: Date, n: number): Date {
    return addMonths(d, n * 12);
}
export function daysInMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
}
/** Clamp a date into [min, max] (either may be null). */
export function clampDate(d: Date, min: Date | null, max: Date | null): Date {
    if (min && d < min) return min;
    if (max && d > max) return max;
    return d;
}
export function isBefore(a: Date, b: Date | null): boolean {
    return !!b && startOfDay(a) < startOfDay(b);
}
export function isAfter(a: Date, b: Date | null): boolean {
    return !!b && startOfDay(a) > startOfDay(b);
}

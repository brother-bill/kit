import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
    addDays,
    addDaysToDateOnly,
    fromDateOnly,
    isWholeMonth,
    monthOf,
    monthWindow,
    mondayWeekOf,
    parseDateOnly,
    parseExactDateOnly,
    toDateOnly,
    wholeMonthsBetween,
} from './date-only';

/** Local midnight, month 1-based. */
function d(year: number, month: number, day: number): Date {
    return new Date(year, month - 1, day);
}

function isLocalMidnight(value: Date): boolean {
    return value.getHours() === 0 && value.getMinutes() === 0 && value.getSeconds() === 0;
}

describe('toDateOnly', () => {
    it('reads the local calendar date, zero-padded', () => {
        expect(toDateOnly(d(2026, 9, 3))).toBe('2026-09-03');
        expect(toDateOnly(d(2026, 12, 31))).toBe('2026-12-31');
    });

    it('keys a date in local time, not UTC', () => {
        // 23:30 local on the 14th is the 15th in UTC anywhere east of it,
        // and `toISOString().split("T")[0]` would say so.
        expect(toDateOnly(new Date(2026, 8, 14, 23, 30))).toBe('2026-09-14');
    });

    it('keeps the local day late in the evening, where UTC may already be tomorrow', () => {
        expect(toDateOnly(new Date(2026, 8, 30, 23, 59, 59))).toBe('2026-09-30');
    });

    it('passes null through (the period store persists All Time as null)', () => {
        expect(toDateOnly(null)).toBeNull();
    });
});

describe('fromDateOnly', () => {
    it('is local midnight of that day', () => {
        const date = fromDateOnly('2026-09-23');
        expect(date.getTime()).toBe(d(2026, 9, 23).getTime());
        expect(isLocalMidnight(date)).toBe(true);
    });

    it('does not validate: garbage is an Invalid Date, not null', () => {
        expect(Number.isNaN(fromDateOnly('not a date').getTime())).toBe(true);
    });
});

describe('parseDateOnly', () => {
    it('reads a well-formed day as local midnight', () => {
        expect(parseDateOnly('2026-09-23')?.getTime()).toBe(d(2026, 9, 23).getTime());
    });

    it('is null for anything a persisted period could hold that is not a day', () => {
        for (const value of [null, undefined, 42, {}, '', '2026-9-23', '2026-09-23T00:00:00', 'x']) {
            expect(parseDateOnly(value)).toBeNull();
        }
    });

    it('is null for a well-shaped string the Date parser rejects', () => {
        expect(parseDateOnly('2026-13-45')).toBeNull();
    });

    it('does not round-trip check: an overflowing day the parser accepts still reads', () => {
        // parseExactDateOnly refuses this; the period store never did.
        expect(parseDateOnly('2026-02-30')).not.toBeNull();
    });
});

describe('parseExactDateOnly', () => {
    it('reads a day that exists as local midnight', () => {
        expect(parseExactDateOnly('2026-09-23')?.getTime()).toBe(d(2026, 9, 23).getTime());
        expect(parseExactDateOnly('2024-02-29')?.getTime()).toBe(d(2024, 2, 29).getTime());
    });

    it('is null for a day that does not exist, where parseDateOnly rolls it over', () => {
        expect(parseExactDateOnly('2026-02-30')).toBeNull();
        expect(parseExactDateOnly('2026-02-29')).toBeNull();
        expect(parseExactDateOnly('2026-04-31')).toBeNull();
    });

    it('is null for anything parseDateOnly refuses', () => {
        for (const value of [null, undefined, 42, '', '2026-9-23', '2026-09-23T00:00:00', '2026-13-45']) {
            expect(parseExactDateOnly(value)).toBeNull();
        }
    });
});

describe('monthOf / monthWindow', () => {
    it('bounds a month inclusively, as local midnights and as date keys', () => {
        const { start, end } = monthOf(d(2026, 2, 9));
        expect(start.getTime()).toBe(d(2026, 2, 1).getTime());
        expect(end.getTime()).toBe(d(2026, 2, 28).getTime());
        expect(monthWindow(d(2026, 2, 9))).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    });

    it('knows leap years and 31-day months', () => {
        expect(monthWindow(d(2024, 2, 29))).toEqual({ start: '2024-02-01', end: '2024-02-29' });
        expect(monthWindow(d(2026, 12, 31))).toEqual({ start: '2026-12-01', end: '2026-12-31' });
    });

    it('reads the month the local date is in, however late in the day', () => {
        expect(monthWindow(new Date(2026, 8, 30, 23, 30))).toEqual({
            start: '2026-09-01',
            end: '2026-09-30',
        });
    });
});

describe('addDays', () => {
    it('steps calendar days across month and year ends', () => {
        expect(addDays(d(2026, 9, 30), 1)).toEqual(d(2026, 10, 1));
        expect(addDays(d(2026, 1, 1), -1)).toEqual(d(2025, 12, 31));
        expect(addDays(d(2026, 3, 1), -1)).toEqual(d(2026, 2, 28));
        expect(addDays(d(2026, 9, 23), 0)).toEqual(d(2026, 9, 23));
    });

    it('drops the time of day: the result is always local midnight', () => {
        expect(addDays(new Date(2026, 8, 23, 18, 30), 1)).toEqual(d(2026, 9, 24));
    });
});

describe('addDaysToDateOnly', () => {
    it('steps calendar days across month and year ends', () => {
        expect(addDaysToDateOnly('2026-09-30', 1)).toBe('2026-10-01');
        expect(addDaysToDateOnly('2026-01-01', -1)).toBe('2025-12-31');
        expect(addDaysToDateOnly('2024-02-28', 1)).toBe('2024-02-29');
        expect(addDaysToDateOnly('2026-09-21', 6)).toBe('2026-09-27');
    });
});

describe('wholeMonthsBetween', () => {
    it('counts whole calendar months, the 1st to a month end', () => {
        expect(wholeMonthsBetween(d(2026, 9, 1), d(2026, 9, 30))).toBe(1);
        expect(wholeMonthsBetween(d(2026, 2, 1), d(2026, 2, 28))).toBe(1);
        expect(wholeMonthsBetween(d(2024, 2, 1), d(2024, 2, 29))).toBe(1);
        expect(wholeMonthsBetween(d(2025, 10, 1), d(2026, 9, 30))).toBe(12);
    });

    it('is null for any other shape', () => {
        expect(wholeMonthsBetween(d(2026, 9, 2), d(2026, 9, 30))).toBeNull();
        expect(wholeMonthsBetween(d(2026, 9, 1), d(2026, 9, 29))).toBeNull();
        // Ends before it starts.
        expect(wholeMonthsBetween(d(2026, 9, 1), d(2026, 8, 31))).toBeNull();
    });
});

describe('isWholeMonth', () => {
    it('is true for exactly one whole calendar month', () => {
        expect(isWholeMonth('2026-09-01', '2026-09-30')).toBe(true);
        expect(isWholeMonth('2026-02-01', '2026-02-28')).toBe(true);
    });

    it('is false for part of a month, several months, or unreadable input', () => {
        expect(isWholeMonth('2026-09-01', '2026-09-29')).toBe(false);
        expect(isWholeMonth('2026-09-14', '2026-09-20')).toBe(false);
        expect(isWholeMonth('2026-08-01', '2026-09-30')).toBe(false);
        expect(isWholeMonth('', '2026-09-30')).toBe(false);
        expect(isWholeMonth('2026-09-01', 'x')).toBe(false);
    });
});

describe('mondayWeekOf', () => {
    it('spans Monday to Sunday around any weekday', () => {
        for (let day = 21; day <= 27; day++) {
            expect(mondayWeekOf(d(2026, 9, day))).toEqual({
                start: d(2026, 9, 21),
                end: d(2026, 9, 27),
            });
        }
    });

    it('crosses a month end, and ignores the time of day', () => {
        expect(mondayWeekOf(new Date(2026, 9, 1, 22, 15))).toEqual({
            start: d(2026, 9, 28),
            end: d(2026, 10, 4),
        });
    });
});

/**
 * Daylight saving, under a zone that has it. Node re-reads `TZ` when it is
 * assigned, so the zone switches for this block and is restored after it.
 * The block asserts the switch took, so it cannot pass vacuously under UTC.
 */
describe('across daylight-saving changes (America/New_York)', () => {
    const saved = process.env['TZ'];
    beforeAll(() => {
        process.env['TZ'] = 'America/New_York';
    });
    afterAll(() => {
        if (saved === undefined) delete process.env['TZ'];
        else process.env['TZ'] = saved;
    });

    it('is running in a zone with daylight saving', () => {
        // EST is UTC-5 in January, EDT UTC-4 in July.
        expect(d(2026, 1, 15).getTimezoneOffset()).toBe(300);
        expect(d(2026, 7, 15).getTimezoneOffset()).toBe(240);
    });

    it('addDays lands on local midnight over the 23-hour spring-forward day', () => {
        // 2026-03-08: clocks go 02:00 → 03:00.
        const next = addDays(d(2026, 3, 7), 2);
        expect(toDateOnly(next)).toBe('2026-03-09');
        expect(isLocalMidnight(next)).toBe(true);
        expect(toDateOnly(addDays(d(2026, 3, 9), -2))).toBe('2026-03-07');
    });

    it('addDays lands on local midnight over the 25-hour fall-back day', () => {
        // 2026-11-01: clocks go 02:00 → 01:00.
        const next = addDays(d(2026, 10, 31), 2);
        expect(toDateOnly(next)).toBe('2026-11-02');
        expect(isLocalMidnight(next)).toBe(true);
        expect(toDateOnly(addDays(d(2026, 11, 2), -2))).toBe('2026-10-31');
    });

    it('addDaysToDateOnly steps whole days over both changes', () => {
        expect(addDaysToDateOnly('2026-03-07', 2)).toBe('2026-03-09');
        expect(addDaysToDateOnly('2026-10-31', 2)).toBe('2026-11-02');
        expect(addDaysToDateOnly('2026-11-02', -2)).toBe('2026-10-31');
    });

    it('fromDateOnly and parseDateOnly read the change days themselves as local midnight', () => {
        for (const day of ['2026-03-08', '2026-11-01']) {
            expect(toDateOnly(fromDateOnly(day))).toBe(day);
            expect(isLocalMidnight(fromDateOnly(day))).toBe(true);
            expect(toDateOnly(parseDateOnly(day))).toBe(day);
        }
    });

    it('toDateOnly keeps the local day at the edges of the change days', () => {
        expect(toDateOnly(new Date(2026, 2, 8, 23, 59))).toBe('2026-03-08');
        expect(toDateOnly(new Date(2026, 10, 1, 23, 59))).toBe('2026-11-01');
    });

    it('whole months that contain a change are still whole', () => {
        expect(isWholeMonth('2026-03-01', '2026-03-31')).toBe(true);
        expect(isWholeMonth('2026-11-01', '2026-11-30')).toBe(true);
        expect(wholeMonthsBetween(d(2026, 3, 1), d(2026, 11, 30))).toBe(9);
    });

    it('a week holding a change is still Monday to Sunday, at local midnights', () => {
        // Spring-forward Sunday closes its week; fall-back Sunday likewise.
        const spring = mondayWeekOf(new Date(2026, 2, 8, 12));
        expect(toDateOnly(spring.start)).toBe('2026-03-02');
        expect(toDateOnly(spring.end)).toBe('2026-03-08');
        expect(isLocalMidnight(spring.end)).toBe(true);

        const fall = mondayWeekOf(d(2026, 11, 2));
        expect(toDateOnly(fall.start)).toBe('2026-11-02');
        expect(toDateOnly(fall.end)).toBe('2026-11-08');

        const across = mondayWeekOf(d(2026, 11, 1));
        expect(toDateOnly(across.start)).toBe('2026-10-26');
        expect(toDateOnly(across.end)).toBe('2026-11-01');
    });
});

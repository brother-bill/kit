import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach } from 'vitest';
import { DateService } from './date.service';

describe('DateService', () => {
    let svc: DateService;

    beforeEach(() => {
        TestBed.configureTestingModule({ providers: [DateService] });
        svc = TestBed.inject(DateService);
    });

    describe('parseLocalDate', () => {
        it('parses YYYY-MM-DD as a local-midnight Date (no UTC offset bug)', () => {
            const d = svc.parseLocalDate('2024-12-03');
            expect(d).not.toBeNull();
            // Verify local components match the input — this is the whole point of parseLocalDate.
            expect(d!.getFullYear()).toBe(2024);
            expect(d!.getMonth()).toBe(11); // Month 0-indexed
            expect(d!.getDate()).toBe(3);
            expect(d!.getHours()).toBe(0);
        });

        it('returns null for invalid or empty input', () => {
            expect(svc.parseLocalDate('')).toBeNull();
            expect(svc.parseLocalDate('not-a-date')).toBeNull();
            expect(svc.parseLocalDate('2024-13')).toBeNull();
            expect(svc.parseLocalDate('2024-aa-bb')).toBeNull();
        });
    });

    describe('formatDateKey', () => {
        it('formats a Date as YYYY-MM-DD with zero-padding', () => {
            const d = new Date(2024, 0, 5); // Jan 5, 2024 local
            expect(svc.formatDateKey(d)).toBe('2024-01-05');
        });

        it('round-trips with parseLocalDate for the same calendar day', () => {
            const original = '2024-07-15';
            const parsed = svc.parseLocalDate(original)!;
            expect(svc.formatDateKey(parsed)).toBe(original);
        });
    });

    describe('isDateInRange', () => {
        it('returns true when the date is within [start, end] inclusive', () => {
            const start = new Date(2024, 0, 1);
            const end = new Date(2024, 0, 31);
            expect(svc.isDateInRange('2024-01-15', start, end)).toBe(true);
            expect(svc.isDateInRange('2024-01-01', start, end)).toBe(true);
            expect(svc.isDateInRange('2024-01-31', start, end)).toBe(true);
        });

        it('returns false outside the range', () => {
            const start = new Date(2024, 0, 1);
            const end = new Date(2024, 0, 31);
            expect(svc.isDateInRange('2023-12-31', start, end)).toBe(false);
            expect(svc.isDateInRange('2024-02-01', start, end)).toBe(false);
        });

        it('treats null bounds as "no bound on that side"', () => {
            expect(svc.isDateInRange('2024-01-15', null, new Date(2024, 0, 31))).toBe(true);
            expect(svc.isDateInRange('2024-01-15', new Date(2024, 0, 1), null)).toBe(true);
            expect(svc.isDateInRange('2024-01-15', null, null)).toBe(true);
        });
    });

    describe('compareDateStrings', () => {
        it('orders dates ascending when used as a sort comparator', () => {
            const arr = ['2024-03-01', '2024-01-01', '2024-02-01'];
            arr.sort((a, b) => svc.compareDateStrings(a, b));
            expect(arr).toEqual(['2024-01-01', '2024-02-01', '2024-03-01']);
        });
    });

    describe('today helpers', () => {
        it('isToday matches getTodayKey()', () => {
            const today = svc.getTodayKey();
            expect(svc.isToday(today)).toBe(true);
            expect(svc.isToday('1970-01-01')).toBe(false);
        });

        it('isSameDay compares the strings exactly', () => {
            expect(svc.isSameDay('2024-12-03', '2024-12-03')).toBe(true);
            expect(svc.isSameDay('2024-12-03', '2024-12-04')).toBe(false);
        });
    });
});

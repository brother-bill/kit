import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from './relative-time';

const NOW = Date.parse('2026-11-10T12:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function ago(ms: number, locale?: string): string {
    return formatRelativeTime(NOW - ms, { now: NOW, locale });
}

function narrow(ms: number): string {
    return formatRelativeTime(NOW - ms, { now: NOW, style: 'narrow' });
}

describe('formatRelativeTime', () => {
    it('says "this minute" under a minute, never a count of seconds', () => {
        expect(ago(0)).toBe('this minute');
        expect(ago(59_000)).toBe('this minute');
        expect(ago(-30_000)).toBe('this minute');
    });

    it('spells out the largest whole unit, up to days', () => {
        expect(ago(MINUTE)).toBe('1 minute ago');
        expect(ago(3 * MINUTE)).toBe('3 minutes ago');
        expect(ago(59 * MINUTE)).toBe('59 minutes ago');
        expect(ago(HOUR)).toBe('1 hour ago');
        expect(ago(2 * HOUR)).toBe('2 hours ago');
        expect(ago(DAY)).toBe('yesterday');
        expect(ago(5 * DAY)).toBe('5 days ago');
        expect(ago(45 * DAY)).toBe('45 days ago');
    });

    it('rounds within the unit it picked', () => {
        expect(ago(90 * MINUTE)).toBe('2 hours ago');
        expect(ago(89 * MINUTE)).toBe('1 hour ago');
        expect(ago(36 * HOUR)).toBe('2 days ago');
    });

    it('picks the unit on the rounded count, so it never says 60 minutes or 24 hours', () => {
        expect(ago(59.5 * MINUTE)).toBe('1 hour ago');
        expect(ago(23.6 * HOUR)).toBe('yesterday');
        expect(ago(-59.5 * MINUTE)).toBe('in 1 hour');
    });

    it('reads a future instant forwards', () => {
        expect(ago(-3 * MINUTE)).toBe('in 3 minutes');
        expect(ago(-2 * HOUR)).toBe('in 2 hours');
        expect(ago(-DAY)).toBe('tomorrow');
    });

    it('takes an ISO string, a Date or epoch milliseconds alike', () => {
        const iso = new Date(NOW - 3 * MINUTE).toISOString();
        expect(formatRelativeTime(iso, { now: NOW })).toBe('3 minutes ago');
        expect(formatRelativeTime(new Date(iso), { now: NOW })).toBe('3 minutes ago');
        expect(formatRelativeTime(Date.parse(iso), { now: NOW })).toBe('3 minutes ago');
    });

    it('returns nothing for an instant that does not parse', () => {
        expect(formatRelativeTime('not a date', { now: NOW })).toBe('');
        expect(formatRelativeTime(Number.NaN, { now: NOW })).toBe('');
        expect(formatRelativeTime(new Date('nope'), { now: NOW })).toBe('');
    });

    it('words it in the locale it is given', () => {
        expect(ago(3 * MINUTE, 'fr')).toBe('il y a 3 minutes');
        expect(ago(DAY, 'de')).toBe('gestern');
    });

    it('has a compact narrow style that is always a number', () => {
        expect(narrow(30_000)).toBe('this minute');
        expect(narrow(20 * MINUTE)).toBe('20m ago');
        expect(narrow(3 * HOUR)).toBe('3h ago');
        expect(narrow(DAY)).toBe('1d ago');
        expect(narrow(5 * DAY)).toBe('5d ago');
        expect(narrow(-2 * HOUR)).toBe('in 2h');
    });

    it('measures from the clock when no `now` is given', () => {
        expect(formatRelativeTime(Date.now() - 2 * HOUR)).toBe('2 hours ago');
    });
});

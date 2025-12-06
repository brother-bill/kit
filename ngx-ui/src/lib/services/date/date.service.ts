import { Injectable } from '@angular/core';

/**
 * Service for consistent date handling across the application.
 *
 * Key concepts:
 * - Transaction dates from the API are in YYYY-MM-DD format (date-only, no time)
 * - These dates represent the transaction date in the user's local context
 * - JavaScript's `new Date("YYYY-MM-DD")` parses as UTC midnight, which causes
 *   off-by-one errors in timezones behind UTC when using local time methods
 *
 * This service provides methods to:
 * - Parse date strings as local dates (not UTC)
 * - Format dates to YYYY-MM-DD strings consistently
 * - Compare date strings with Date objects correctly
 */
@Injectable({
    providedIn: 'root',
})
export class DateService {
    /**
     * Parse a YYYY-MM-DD date string as a local date (midnight in local timezone).
     *
     * This avoids the issue where `new Date("2024-12-03")` creates a UTC date
     * that becomes the previous day in timezones behind UTC.
     *
     * @param dateStr - Date string in YYYY-MM-DD format
     * @returns Date object at local midnight, or null if invalid
     *
     * @example
     * // In EST (UTC-5):
     * new Date("2024-12-03")        // → 2024-12-02T19:00:00 EST (wrong!)
     * parseLocalDate("2024-12-03")  // → 2024-12-03T00:00:00 EST (correct!)
     */
    parseLocalDate(dateStr: string): Date | null {
        if (!dateStr) return null;

        const parts = dateStr.split('-');
        if (parts.length !== 3) return null;

        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1; // Month is 0-indexed
        const day = parseInt(parts[2], 10);

        if (isNaN(year) || isNaN(month) || isNaN(day)) return null;

        return new Date(year, month, day);
    }

    /**
     * Format a Date object to YYYY-MM-DD string using local timezone.
     *
     * @param date - Date object to format
     * @returns Date string in YYYY-MM-DD format
     */
    formatDateKey(date: Date): string {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    }

    /**
     * Check if a date string falls within a date range (inclusive).
     *
     * Handles the timezone issue by parsing the date string as local time
     * and comparing dates at midnight.
     *
     * @param dateStr - Date string in YYYY-MM-DD format
     * @param start - Start date (inclusive), or null/undefined for no lower bound
     * @param end - End date (inclusive), or null/undefined for no upper bound
     * @returns true if the date is within the range
     */
    isDateInRange(
        dateStr: string,
        start: Date | null | undefined,
        end: Date | null | undefined,
    ): boolean {
        const date = this.parseLocalDate(dateStr);
        if (!date) return false;

        // Normalize dates to midnight for comparison
        const dateTime = this.startOfDay(date).getTime();

        if (start) {
            const startTime = this.startOfDay(start).getTime();
            if (dateTime < startTime) return false;
        }

        if (end) {
            const endTime = this.startOfDay(end).getTime();
            if (dateTime > endTime) return false;
        }

        return true;
    }

    /**
     * Get the start of day (midnight) for a date in local timezone.
     *
     * @param date - Date to normalize
     * @returns New Date object at local midnight
     */
    startOfDay(date: Date): Date {
        const result = new Date(date);
        result.setHours(0, 0, 0, 0);
        return result;
    }

    /**
     * Get the end of day (23:59:59.999) for a date in local timezone.
     *
     * @param date - Date to normalize
     * @returns New Date object at end of day
     */
    endOfDay(date: Date): Date {
        const result = new Date(date);
        result.setHours(23, 59, 59, 999);
        return result;
    }

    /**
     * Compare two date strings for sorting.
     *
     * @param a - First date string (YYYY-MM-DD)
     * @param b - Second date string (YYYY-MM-DD)
     * @returns Negative if a < b, positive if a > b, 0 if equal
     */
    compareDateStrings(a: string, b: string): number {
        // Since YYYY-MM-DD format is lexicographically sortable, we can compare strings directly
        return a.localeCompare(b);
    }

    /**
     * Get today's date as a YYYY-MM-DD string.
     */
    getTodayKey(): string {
        return this.formatDateKey(new Date());
    }

    /**
     * Get today's date at local midnight.
     */
    getToday(): Date {
        return this.startOfDay(new Date());
    }

    /**
     * Check if two date strings represent the same day.
     *
     * @param dateStr1 - First date string (YYYY-MM-DD)
     * @param dateStr2 - Second date string (YYYY-MM-DD)
     */
    isSameDay(dateStr1: string, dateStr2: string): boolean {
        return dateStr1 === dateStr2;
    }

    /**
     * Check if a date string represents today.
     *
     * @param dateStr - Date string in YYYY-MM-DD format
     */
    isToday(dateStr: string): boolean {
        return dateStr === this.getTodayKey();
    }

    /**
     * Get timezone debugging information.
     * Useful for diagnosing date handling issues.
     */
    getDebugInfo(): {
        timezone: string;
        timezoneOffset: number;
        todayKey: string;
        utcExample: string;
        localExample: string;
    } {
        const testDateStr = '2024-12-03';
        const utcParsed = new Date(testDateStr);
        const localParsed = this.parseLocalDate(testDateStr);

        return {
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            timezoneOffset: new Date().getTimezoneOffset(),
            todayKey: this.getTodayKey(),
            utcExample: `"${testDateStr}" parsed as UTC: ${utcParsed.toISOString()} (local: ${utcParsed.toString()})`,
            localExample: `"${testDateStr}" parsed as local: ${localParsed?.toISOString()} (local: ${localParsed?.toString()})`,
        };
    }
}

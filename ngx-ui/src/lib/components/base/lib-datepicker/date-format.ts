/**
 * Minimal date parse/format for {@link LibDatepickerInputDirective} — mirrors the
 * native Material date adapter's default display (en-US `MM/DD/YYYY`). No
 * `DateAdapter`; keeps lib-datepicker framework-neutral.
 */

/** Format a `Date` as `MM/DD/YYYY` (empty string for null/invalid). */
export function formatDate(date: Date | null): string {
    if (!date || isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
}

/**
 * Parse user input into a `Date`. Accepts `M/D/YYYY` (display format) and
 * ISO `YYYY-MM-DD`, falling back to the native `Date` parser. Returns null for
 * empty or unparseable input. Dates are constructed at local midnight.
 */
export function parseDate(value: string): Date | null {
    const trimmed = value?.trim();
    if (!trimmed) return null;

    const mdy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
    if (mdy) {
        const d = new Date(+mdy[3], +mdy[1] - 1, +mdy[2]);
        return isNaN(d.getTime()) ? null : d;
    }

    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);
    if (iso) {
        const d = new Date(+iso[1], +iso[2] - 1, +iso[3]);
        return isNaN(d.getTime()) ? null : d;
    }

    const fallback = new Date(trimmed);
    return isNaN(fallback.getTime()) ? null : fallback;
}

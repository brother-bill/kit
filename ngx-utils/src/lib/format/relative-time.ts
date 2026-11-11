/**
 * "3 minutes ago", "yesterday", "in 2 hours": an instant relative to now, in
 * the largest whole unit up to days. `Intl.RelativeTimeFormat` does the
 * wording, so it follows the locale it is given.
 *
 * Two styles, one algorithm:
 * - `'long'` (the default) spells the unit out ("3 minutes ago", "yesterday"),
 *   which is what a screen reader should say beside a `<time>`.
 * - `'narrow'` is the compact column form ("3m ago", "1d ago"), always a
 *   number, so a list of stamps lines up and "yesterday" never sits among
 *   "3h ago"s. The admin console's stamps are this.
 *
 * Coarse on purpose: under a minute is "this minute", never a count of
 * seconds, because no caller polls often enough to back that up. The exact
 * instant belongs in a `title` or a `<time datetime>` beside it.
 *
 * Framework-free. Formatters are built per locale and style on first use and
 * cached.
 */

export interface RelativeTimeOptions {
    /** The instant to measure from, in epoch milliseconds. Defaults to `Date.now()`. */
    readonly now?: number;
    /** A BCP 47 locale for the wording. Defaults to `'en'`. */
    readonly locale?: string;
    /** `'long'` ("3 minutes ago", the default) or `'narrow'` ("3m ago"). */
    readonly style?: 'long' | 'narrow';
}

const MINUTE = 60;
const HOUR = 3_600;
const DAY = 86_400;

const formatters = new Map<string, Intl.RelativeTimeFormat>();

function formatter(
    locale: string,
    style: 'long' | 'narrow',
    numeric: 'auto' | 'always',
): Intl.RelativeTimeFormat {
    const key = `${locale}:${style}:${numeric}`;
    let f = formatters.get(key);
    if (!f) {
        f = new Intl.RelativeTimeFormat(locale, { style, numeric });
        formatters.set(key, f);
    }
    return f;
}

/** Epoch milliseconds for an ISO string, a `Date` or a number; `NaN` if it does not parse. */
function epoch(at: string | number | Date): number {
    if (typeof at === 'number') return at;
    if (at instanceof Date) return at.getTime();
    return Date.parse(at);
}

/**
 * The unit and the whole count in it. The unit is chosen on the rounded count,
 * so 59.5 minutes is "1 hour ago", never "60 minutes ago".
 */
function count(seconds: number): [unit: Intl.RelativeTimeFormatUnit, value: number] {
    const minutes = Math.round(seconds / MINUTE);
    if (minutes < 60) return ['minute', minutes];
    const hours = Math.round(seconds / HOUR);
    if (hours < 24) return ['hour', hours];
    return ['day', Math.round(seconds / DAY)];
}

/**
 * `at` relative to `options.now`: "3 minutes ago", "in 2 hours", "this
 * minute". Returns '' for an instant that does not parse, so a missing
 * timestamp renders as nothing rather than as "NaN days ago".
 */
export function formatRelativeTime(at: string | number | Date, options: RelativeTimeOptions = {}): string {
    const then = epoch(at);
    if (Number.isNaN(then)) return '';
    const locale = options.locale ?? 'en';
    const style = options.style ?? 'long';
    const seconds = ((options.now ?? Date.now()) - then) / 1000;
    if (Math.abs(seconds) < MINUTE) return formatter(locale, style, 'auto').format(0, 'minute');
    const [unit, value] = count(Math.abs(seconds));
    const signed = seconds > 0 ? -value : value;
    return formatter(locale, style, style === 'long' ? 'auto' : 'always').format(signed, unit);
}

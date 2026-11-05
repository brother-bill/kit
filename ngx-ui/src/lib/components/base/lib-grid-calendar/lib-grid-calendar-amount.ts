/**
 * A day's amount as the cell shows it: ONE sign, then the magnitude, written
 * as long as the cell can hold it and abbreviated when it cannot.
 *
 * The sign is the direction (+ money in, − money out), and it is the part
 * that must survive any width: colour is a second channel and goes entirely
 * on the filled today cell (WCAG 1.4.1). So a figure too wide for its cell
 * is abbreviated ("+$3,243" → "+$3.2K" → "+$3K") rather than cut, and if
 * even the shortest form overflows, the ellipsis eats the end of the number,
 * never the sign in front of it. The full figure is always in the day
 * button's aria-label, its tooltip and the day panel.
 */

/** + money in, − (U+2212, not a hyphen) money out, nothing for zero. */
export type DayAmountSign = '+' | '−' | '';

/** The sign a signed amount wears: a zero net has no direction. */
export function signOf(value: number): DayAmountSign {
    if (value > 0) return '+';
    if (value < 0) return '−';
    return '';
}

/**
 * How wide `text` sets, in em, at the cell's 600 weight with tabular
 * figures: digits, signs and currency symbols about 0.6em, letters (the K,
 * M, B of compact notation) 0.7em, separators 0.3em. Measured in Chromium
 * against Arial (digits 0.556em) and allowing for wider faces such as Public
 * Sans; on the generous side, so a figure judged to fit is never the one
 * that ellipsizes.
 */
export function amountWidthEm(text: string): number {
    let em = 0;
    for (const ch of text) {
        if (ch === '.' || ch === ',' || ch === ' ' || ch === ' ' || ch === ' ') em += 0.3;
        else if (/\p{L}/u.test(ch)) em += 0.7;
        else em += 0.6;
    }
    return em;
}

/** The ways of writing one magnitude, longest first. */
export interface DayAmountFormats {
    /** "$3,243": whole currency units, the calendar's usual figure. */
    readonly full: (magnitude: number) => string;
    /** "$3.2K": compact notation, one decimal. */
    readonly short: (magnitude: number) => string;
    /** "$3K": compact notation, no decimal. */
    readonly shortest: (magnitude: number) => string;
    /**
     * The same three without the currency symbol ("3,243", "3.2K", "3K"):
     * a 3-digit figure is as long compact as in full, and on a phone the
     * symbol is the one part a day cell can spare — the calendar is money
     * throughout, and the day's label and tooltip carry the currency.
     */
    readonly bare: readonly [(magnitude: number) => string, (magnitude: number) => string, (magnitude: number) => string];
}

/** Intl formatters for a locale and currency, built once and reused. */
export function dayAmountFormats(locale: string, currency: string): DayAmountFormats {
    const full = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        currencyDisplay: 'symbol',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    });
    const compact = (digits: number): Intl.NumberFormat =>
        new Intl.NumberFormat(locale, {
            style: 'currency',
            currency,
            currencyDisplay: 'narrowSymbol',
            notation: 'compact',
            minimumFractionDigits: 0,
            maximumFractionDigits: digits,
        });
    const short = compact(1);
    const shortest = compact(0);
    // The parts without the symbol and the space that may sit beside it.
    const bare =
        (format: Intl.NumberFormat) =>
        (v: number): string =>
            format
                .formatToParts(v)
                .filter(part => part.type !== 'currency')
                .map(part => part.value)
                .join('')
                .trim();
    return {
        full: v => full.format(v),
        short: v => short.format(v),
        shortest: v => shortest.format(v),
        bare: [bare(full), bare(short), bare(shortest)],
    };
}

/** A day's figure as drawn: its text, and the type scale it needs (1 = as set). */
export interface FittedDayAmount {
    readonly text: string;
    readonly scale: number;
}

/**
 * The smallest the type of a figure may be scaled to fit: 0.8 of the line's
 * size, which at the calendar's label-large floor is still about 11px. Below
 * the narrowest phone column it would need, the day is on the tiny rung (a
 * dot, no figure) anyway.
 */
export const DAY_AMOUNT_MIN_SCALE = 0.8;

/**
 * `sign` + the longest form of `magnitude` that fits `availablePx` at
 * `fontPx`: in full, compact, compact without a decimal, then the same
 * three without the currency symbol. If even the shortest of those does not
 * fit, it is set smaller — never ellipsized, so the number is never lost.
 * Without a measured width (zero, before layout) the full form: nothing is
 * known to be too narrow yet.
 */
export function fitDayAmount(
    sign: DayAmountSign,
    magnitude: number,
    formats: DayAmountFormats,
    availablePx: number,
    fontPx: number,
): FittedDayAmount {
    const value = Math.abs(magnitude);
    const full = sign + formats.full(value);
    if (availablePx <= 0 || fontPx <= 0) return { text: full, scale: 1 };
    const width = (text: string): number => amountWidthEm(text) * fontPx;
    const ladder = [formats.short, formats.shortest, ...formats.bare].map(f => sign + f(value));
    for (const text of [full, ...ladder]) {
        if (width(text) <= availablePx) return { text, scale: 1 };
    }
    const last = ladder[ladder.length - 1];
    const scale = Math.max(DAY_AMOUNT_MIN_SCALE, Math.floor((availablePx / width(last)) * 100) / 100);
    return { text: last, scale };
}

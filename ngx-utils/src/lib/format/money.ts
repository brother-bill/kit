/**
 * Money formatting, en-US throughout. `formatMoney` and its siblings are USD,
 * like tt-budget's Overview; `formatMoneyIn` is for an amount in a record's
 * own currency (an account balance with its `iso_currency_code`);
 * `formatAmount` and `formatSignedAmount` are for an amount whose record does
 * not say which currency it is in, so no symbol is printed.
 *
 * Imported by tt-budget's app shell, so it is in that initial bundle: keep it
 * free of Angular and `@singularity/contracts`. Formatters are built on first
 * use and cached, never one per call.
 */

export interface MoneyInOptions {
    /**
     * `2` forces cents, even for JPY ("¥1,234.57") or KWD ("KWD 1,234.57");
     * `0` drops them ("$1,235"), for a figure where the cents are noise (a
     * nav balance); `'currency-default'` uses the currency's own digits
     * ("¥1,235", "KWD 1,234.568").
     */
    readonly fractionDigits: 0 | 2 | 'currency-default';
}

const formatters = new Map<string, Intl.NumberFormat>();

function formatter(key: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
    let f = formatters.get(key);
    if (!f) {
        f = new Intl.NumberFormat('en-US', options);
        formatters.set(key, f);
    }
    return f;
}

/**
 * "¥1,234.57" / "¥1,235" — `amount` in `currency` (an ISO 4217 code). An
 * amount that rounds to zero is unsigned ("$0.00", never "-$0.00").
 */
export function formatMoneyIn(amount: number, currency: string, options: MoneyInOptions): string {
    const { fractionDigits } = options;
    const digits =
        fractionDigits === 'currency-default'
            ? {}
            : { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits };
    const f = formatter(`${currency}:${fractionDigits}`, {
        style: 'currency',
        currency,
        ...digits,
    });
    // No minus on a figure that rounds to zero (-0, -0.004): "-$0.00" reads
    // as a debt, and Angular's `| currency` never printed it. (Intl's
    // `signDisplay: 'negative'` says the same, but is newer than this lib.)
    const scale = 10 ** (f.resolvedOptions().maximumFractionDigits ?? 2);
    return f.format(Math.round(Math.abs(amount) * scale) === 0 ? 0 : amount);
}

/** "$1,234.56" — every amount a reader is asked to trust. */
export function formatMoney(n: number): string {
    return formatMoneyIn(n, 'USD', { fractionDigits: 'currency-default' });
}

/** "$1,235" — a stat tile mid count-up, before the cents settle. */
export function formatMoneyWhole(n: number): string {
    return formatMoneyIn(n, 'USD', { fractionDigits: 0 });
}

/** "$1.2K" — axis ticks and end labels, where the table carries the cents. */
export function formatMoneyCompact(n: number): string {
    return formatter('USD:compact', {
        style: 'currency',
        currency: 'USD',
        notation: 'compact',
        minimumFractionDigits: 0,
        maximumFractionDigits: 1,
    }).format(n);
}

/** "+$120.00" / "−$45.10" / "±$0.00" — a change, always signed. */
export function formatSignedMoney(n: number): string {
    const abs = formatMoney(Math.abs(n));
    if (n > 0) return `+${abs}`;
    if (n < 0) return `−${abs}`;
    return `±${abs}`;
}

/**
 * "1,234.50" — two decimals and no currency symbol, for an amount whose record
 * does not say which currency it is in.
 */
export function formatAmount(n: number): string {
    return formatter('plain', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(n);
}

/**
 * "+12.40" / "-12.40" / "0.00" — `formatAmount` with an explicit sign, for an
 * amount whose sign is the story (money appeared, or went missing). Zero is
 * unsigned: there is no direction to report.
 */
export function formatSignedAmount(n: number): string {
    return formatter('plain:signed', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
        signDisplay: 'exceptZero',
    }).format(n);
}

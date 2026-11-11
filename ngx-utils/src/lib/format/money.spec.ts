import { describe, it, expect } from 'vitest';
import {
    formatAmount,
    formatMoney,
    formatMoneyCompact,
    formatMoneyIn,
    formatMoneyWhole,
    formatSignedAmount,
    formatSignedMoney,
} from './money';

/** What each caller used to build inline, one `Intl.NumberFormat` per call. */
function inline(amount: number, options: Intl.NumberFormatOptions): string {
    return new Intl.NumberFormat('en-US', { style: 'currency', ...options }).format(amount);
}

/**
 * Amounts the inline formatters printed right. Not -0 or a negative that
 * rounds to zero: those printed "-$0.00", which `formatMoneyIn` does not.
 */
const AMOUNTS = [0, 1234.5678, -45.1, 0.005, 1_234_567.891];
const CURRENCIES = ['USD', 'EUR', 'JPY', 'KWD', 'GBP'];

describe('formatMoney', () => {
    it('is USD with cents', () => {
        expect(formatMoney(1234.56)).toBe('$1,234.56');
        expect(formatMoney(-45.1)).toBe('-$45.10');
        expect(formatMoney(0)).toBe('$0.00');
    });

    it('matches the USD formatters it replaced, with or without forced cents', () => {
        for (const n of AMOUNTS) {
            expect(formatMoney(n)).toBe(inline(n, { currency: 'USD' }));
            expect(formatMoney(n)).toBe(
                inline(n, { currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            );
        }
    });
});

describe('formatMoneyWhole', () => {
    it('drops the cents', () => {
        expect(formatMoneyWhole(1234.56)).toBe('$1,235');
        expect(formatMoneyWhole(-0.4)).toBe('$0');
        expect(formatMoneyWhole(-0.6)).toBe('-$1');
    });
});

describe('formatMoneyCompact', () => {
    it('abbreviates to one decimal at most', () => {
        expect(formatMoneyCompact(1234)).toBe('$1.2K');
        expect(formatMoneyCompact(2_000_000)).toBe('$2M');
        expect(formatMoneyCompact(950)).toBe('$950');
    });
});

describe('formatSignedMoney', () => {
    it('always carries a sign', () => {
        expect(formatSignedMoney(120)).toBe('+$120.00');
        expect(formatSignedMoney(-45.1)).toBe('−$45.10');
        expect(formatSignedMoney(0)).toBe('±$0.00');
    });
});

describe('formatMoneyIn', () => {
    it('forces two decimals when asked, whatever the currency', () => {
        expect(formatMoneyIn(1234.5678, 'JPY', { fractionDigits: 2 })).toBe('¥1,234.57');
        expect(formatMoneyIn(1234.5678, 'KWD', { fractionDigits: 2 })).toBe('KWD 1,234.57');
        expect(formatMoneyIn(1234.5, 'USD', { fractionDigits: 2 })).toBe('$1,234.50');
    });

    it("uses the currency's own digits by default", () => {
        expect(formatMoneyIn(1234.5678, 'JPY', { fractionDigits: 'currency-default' })).toBe(
            '¥1,235',
        );
        expect(formatMoneyIn(1234.5678, 'KWD', { fractionDigits: 'currency-default' })).toBe(
            'KWD 1,234.568',
        );
        expect(formatMoneyIn(1234.5678, 'EUR', { fractionDigits: 'currency-default' })).toBe(
            '€1,234.57',
        );
    });

    it('matches the inline formatters it replaced', () => {
        for (const currency of CURRENCIES) {
            for (const n of AMOUNTS) {
                expect(formatMoneyIn(n, currency, { fractionDigits: 2 })).toBe(
                    inline(n, { currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                );
                expect(formatMoneyIn(n, currency, { fractionDigits: 'currency-default' })).toBe(
                    inline(n, { currency }),
                );
            }
        }
    });

    it('drops the cents on 0, whatever the currency', () => {
        expect(formatMoneyIn(1234.56, 'USD', { fractionDigits: 0 })).toBe('$1,235');
        expect(formatMoneyIn(-1234.56, 'EUR', { fractionDigits: 0 })).toBe('-€1,235');
        expect(formatMoneyIn(1234.56, 'KWD', { fractionDigits: 0 })).toBe('KWD\u00a01,235');
    });

    it('never signs an amount that rounds to zero', () => {
        for (const n of [-0, -0.004, -0.0001]) {
            expect(formatMoneyIn(n, 'USD', { fractionDigits: 2 })).toBe('$0.00');
            expect(formatMoneyIn(n, 'EUR', { fractionDigits: 'currency-default' })).toBe('€0.00');
            expect(formatMoney(n)).toBe('$0.00');
        }
        expect(formatMoneyIn(-0.4, 'JPY', { fractionDigits: 'currency-default' })).toBe('¥0');
        expect(formatMoneyIn(-0.6, 'JPY', { fractionDigits: 'currency-default' })).toBe('-¥1');
        expect(formatSignedMoney(-0)).toBe('±$0.00');
    });

    it('keeps the two digit modes of one currency apart', () => {
        expect(formatMoneyIn(5, 'JPY', { fractionDigits: 'currency-default' })).toBe('¥5');
        expect(formatMoneyIn(5, 'JPY', { fractionDigits: 2 })).toBe('¥5.00');
        expect(formatMoneyIn(5, 'JPY', { fractionDigits: 'currency-default' })).toBe('¥5');
    });

    it('builds one Intl.NumberFormat per currency and digit mode, not one per call', () => {
        const Real = Intl.NumberFormat;
        let built = 0;
        Intl.NumberFormat = class extends Real {
            constructor(...args: ConstructorParameters<typeof Real>) {
                super(...args);
                built++;
            }
        } as typeof Intl.NumberFormat;
        try {
            for (let i = 0; i < 5; i++) {
                formatMoneyIn(i, 'CHF', { fractionDigits: 2 });
                formatMoneyIn(i, 'CHF', { fractionDigits: 'currency-default' });
            }
            expect(built).toBe(2);
        } finally {
            Intl.NumberFormat = Real;
        }
    });

    it('throws on an unknown currency code, as Intl does', () => {
        expect(() => formatMoneyIn(1, 'NOT_A_CODE', { fractionDigits: 2 })).toThrow(RangeError);
    });
});

describe('formatAmount', () => {
    it('is two decimals with no currency symbol', () => {
        expect(formatAmount(1234.5)).toBe('1,234.50');
        expect(formatAmount(-12.4)).toBe('-12.40');
        expect(formatAmount(0)).toBe('0.00');
    });
});

describe('formatSignedAmount', () => {
    it('prints the sign of a non-zero amount, and none on zero', () => {
        expect(formatSignedAmount(12.4)).toBe('+12.40');
        expect(formatSignedAmount(-12.4)).toBe('-12.40');
        expect(formatSignedAmount(0)).toBe('0.00');
        expect(formatSignedAmount(1234.567)).toBe('+1,234.57');
    });
});

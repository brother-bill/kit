import { describe, expect, it } from 'vitest';
import {
    DAY_AMOUNT_MIN_SCALE,
    amountWidthEm,
    dayAmountFormats,
    fitDayAmount,
    signOf,
} from './lib-grid-calendar-amount';

/**
 * A day's figure: one sign, then the longest form of the magnitude the cell
 * can hold. The review that found '↑±$3,243' on a day that netted +$3,243,
 * and '+$…' on a phone, is what these pin down.
 */
describe('lib-grid-calendar day amounts', () => {
    const usd = dayAmountFormats('en-US', 'USD');
    /** The text alone, for the cases that fit at the line's own size. */
    const fit = (...args: Parameters<typeof fitDayAmount>): string => {
        const fitted = fitDayAmount(...args);
        expect(fitted.scale).toBe(1);
        return fitted.text;
    };

    it('signs a net by its direction, and leaves a zero net unsigned', () => {
        expect(signOf(3243)).toBe('+');
        expect(signOf(-87.5)).toBe('−');
        expect(signOf(0)).toBe('');
        // The minus is U+2212, the typographic minus, not a hyphen.
        expect(signOf(-1).codePointAt(0)).toBe(0x2212);
    });

    it('writes the full figure, with exactly one sign, when there is room', () => {
        expect(fit('+', 3243, usd, 200, 16)).toBe('+$3,243');
        expect(fit('−', 757, usd, 200, 16)).toBe('−$757');
        // The magnitude is never signed again, whatever sign it arrives with.
        expect(fit('−', -757, usd, 200, 16)).toBe('−$757');
        expect(fit('', 0, usd, 200, 16)).toBe('$0');
        for (const text of [fit('+', 3243, usd, 200, 16), fit('−', 3243, usd, 200, 16)]) {
            expect(text.match(/[+−±-]/g)).toHaveLength(1);
            expect(text).not.toMatch(/[↑↓±]/);
        }
    });

    it('abbreviates a figure too wide for its cell, keeping the sign in front', () => {
        const font = 15.6;
        const width = (text: string): number => amountWidthEm(text) * font;
        expect(fit('+', 3243, usd, width('+$3.2K'), font)).toBe('+$3.2K');
        expect(fit('+', 3243, usd, width('+$3.2K') - 1, font)).toBe('+$3K');
        expect(fit('−', 12_480, usd, width('−$12.5K'), font)).toBe('−$12.5K');
        expect(fit('−', 12_480, usd, width('−$12.5K') - 1, font)).toBe('−$12K');
        // Past the symbol's room: the figure without it.
        expect(fit('−', 3243, usd, width('−$3K') - 1, font)).toBe('−3K');
    });

    /**
     * The 2026-11-04 review: a 390px phone showed a 3-digit spend as '−$…'.
     * It is as long compact as in full, so abbreviating could not help; it
     * drops its symbol instead, and if even that is too wide it is set
     * smaller. The number itself is never what goes.
     */
    it('keeps a 3-digit figure whole: without its symbol, then smaller', () => {
        // The 390px phone measured in Chromium: a 14px line, 36.5px of room.
        expect(fit('−', 114.57, usd, 36.5, 14)).toBe('−115');
        expect(fit('−', 999.99, usd, 36.5, 14)).toBe('−$1K');
        expect(fit('+', 42, usd, 36.5, 14)).toBe('+$42');
        // A 320px phone: 12.6px type in 29px.
        const narrow = fitDayAmount('−', 114.57, usd, 29, 12.6);
        expect(narrow.text).toBe('−115');
        expect(narrow.scale).toBeLessThan(1);
        expect(amountWidthEm(narrow.text) * 12.6 * narrow.scale).toBeLessThanOrEqual(29);
        // However narrow: the shortest bare form, never below the scale
        // floor, never cut.
        const tiny = fitDayAmount('−', 3243, usd, 4, 15.6);
        expect(tiny).toEqual({ text: '−3K', scale: DAY_AMOUNT_MIN_SCALE });
        expect(fitDayAmount('−', 87, usd, 4, 15.6).text).toBe('−87');
    });

    it('estimates widths at or above what Chromium sets in Arial', () => {
        // Measured at 14px in the app (2026-11-04): +$3,243 51px, +$3.2K
        // 45.5px, +$3K 33.9px. The estimate may be wider, never narrower.
        expect(amountWidthEm('+$3,243') * 14).toBeGreaterThanOrEqual(51);
        expect(amountWidthEm('+$3.2K') * 14).toBeGreaterThanOrEqual(45.5);
        expect(amountWidthEm('+$3K') * 14).toBeGreaterThanOrEqual(33.9);
    });

    it('picks the full form exactly when its estimated width fits', () => {
        const font = 16;
        const full = '+$3,243';
        const width = amountWidthEm(full) * font;
        expect(fit('+', 3243, usd, width, font)).toBe(full);
        expect(fit('+', 3243, usd, width - 1, font)).toBe('+$3.2K');
    });

    it('writes the full figure before the cell has been measured', () => {
        expect(fit('+', 3243, usd, 0, 16)).toBe('+$3,243');
    });

    it('follows the locale and currency', () => {
        const eur = dayAmountFormats('de-DE', 'EUR');
        expect(fit('+', 3243, eur, 400, 16).replace(/\s/g, ' ')).toBe('+3.243 €');
        expect(fitDayAmount('+', 3243, eur, 10, 16).text).toMatch(/^\+\d/);
    });
});

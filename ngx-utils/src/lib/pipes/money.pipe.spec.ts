import { CurrencyPipe } from '@angular/common';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { formatMoney, formatMoneyIn, formatMoneyWhole } from '../format/money';
import { MoneyPipe } from './money.pipe';

const pipe = new MoneyPipe();
const AMOUNTS = [0, -0, -0.004, 1234.5678, -45.1, 0.005, -0.4, 1_234_567.891];

describe('MoneyPipe', () => {
    it('is formatMoney with no currency', () => {
        for (const n of AMOUNTS) expect(pipe.transform(n)).toBe(formatMoney(n));
        expect(pipe.transform(-45.1)).toBe('-$45.10');
        expect(pipe.transform(1234.5, null)).toBe('$1,234.50');
        expect(pipe.transform(1234.5, '')).toBe('$1,234.50');
    });

    it("prints a currency in that currency's own digits", () => {
        expect(pipe.transform(1234.5678, 'EUR')).toBe('€1,234.57');
        expect(pipe.transform(1234.5678, 'JPY')).toBe('¥1,235');
        expect(pipe.transform(1234.5678, 'KWD')).toBe('KWD\u00a01,234.568');
        for (const n of AMOUNTS) {
            expect(pipe.transform(n, 'GBP')).toBe(
                formatMoneyIn(n, 'GBP', { fractionDigits: 'currency-default' }),
            );
        }
    });

    it('drops the cents on 0, as formatMoneyWhole does', () => {
        for (const n of AMOUNTS) expect(pipe.transform(n, 'USD', 0)).toBe(formatMoneyWhole(n));
        expect(pipe.transform(-1234.56, null, 0)).toBe('-$1,235');
        expect(pipe.transform(1234.56, 'EUR', 0)).toBe('€1,235');
    });

    it('forces cents on 2, whatever the currency', () => {
        expect(pipe.transform(1234.5, 'JPY', 2)).toBe('¥1,234.50');
        for (const n of AMOUNTS) {
            expect(pipe.transform(n, 'KWD', 2)).toBe(formatMoneyIn(n, 'KWD', { fractionDigits: 2 }));
        }
    });

    it('prints nothing for an amount it does not have, never $0.00', () => {
        expect(pipe.transform(null)).toBe('');
        expect(pipe.transform(undefined)).toBe('');
        expect(pipe.transform(Number.NaN)).toBe('');
        expect(pipe.transform(Number.POSITIVE_INFINITY, 'EUR')).toBe('');
    });

    it("matches the en-US | currency it replaced in tt-budget's templates", () => {
        // tt-budget provides no LOCALE_ID, so | currency was en-US and USD.
        const currency = new CurrencyPipe('en-US', 'USD');
        for (const n of AMOUNTS) {
            expect(pipe.transform(n)).toBe(currency.transform(n));
            expect(pipe.transform(n, 'USD', 0)).toBe(currency.transform(n, 'USD', 'symbol', '1.0-0'));
            for (const code of ['EUR', 'JPY', 'GBP']) {
                expect(pipe.transform(n, code)).toBe(currency.transform(n, code));
                expect(pipe.transform(n, code, 2)).toBe(currency.transform(n, code, 'symbol', '1.2-2'));
            }
        }
    });

    it('renders in a template', () => {
        @Component({
            imports: [MoneyPipe],
            template: `<p>{{ amount() | money }}</p><p>{{ amount() | money : 'JPY' }}</p><p>{{ amount() | money : null : 0 }}</p>`,
        })
        class Host {
            readonly amount = signal<number | null>(1234.5);
        }
        const fixture = TestBed.createComponent(Host);
        fixture.detectChanges();
        const text = (): string[] =>
            Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('p'), p => p.textContent);
        expect(text()).toEqual(['$1,234.50', '¥1,235', '$1,235']);

        fixture.componentInstance.amount.set(null);
        fixture.detectChanges();
        expect(text()).toEqual(['', '', '']);
    });
});

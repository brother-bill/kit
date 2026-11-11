import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { LibCurrencyCellComponent } from './lib-currency-cell.component';

/**
 * The amount reads the way `formatMoneyIn(amount, code, { fractionDigits: 2 })`
 * in `@singularity/ngx-utils` prints it, so a transaction's cell agrees with the
 * running balance and the totals the app formats beside it. en-US whatever the
 * app's `LOCALE_ID`, and the accessible name says the same amount the cell
 * shows.
 */
describe('LibCurrencyCellComponent', () => {
    let fixture: ComponentFixture<LibCurrencyCellComponent>;

    const render = (value: number, currencyCode?: string) => {
        fixture = TestBed.createComponent(LibCurrencyCellComponent);
        fixture.componentRef.setInput('value', value);
        if (currencyCode) fixture.componentRef.setInput('currencyCode', currencyCode);
        fixture.componentRef.setInput('readonly', true);
        fixture.detectChanges();
    };
    const shown = () =>
        (fixture.nativeElement as HTMLElement).querySelector('.cell-value')?.textContent.trim();
    const label = () =>
        (fixture.nativeElement as HTMLElement).querySelector('button')?.getAttribute('aria-label');

    beforeEach(() => {
        TestBed.configureTestingModule({});
    });

    it('prints USD by default, always with cents', () => {
        render(1234.5);
        expect(shown()).toBe('$1,234.50');
        render(-45.1);
        expect(shown()).toBe('-$45.10');
        render(0);
        expect(shown()).toBe('$0.00');
    });

    it('prints no minus on an amount that rounds to zero', () => {
        render(-0);
        expect(shown()).toBe('$0.00');
        render(-0.004, 'EUR');
        expect(shown()).toBe('€0.00');
        render(-0.006);
        expect(shown()).toBe('-$0.01');
    });

    it('prints a record in its own currency, still with cents', () => {
        render(1234.567, 'JPY');
        expect(shown()).toBe('¥1,234.57');
        render(12, 'CAD');
        expect(shown()).toBe('CA$12.00');
    });

    it('names the same amount it shows', () => {
        render(-1234.567, 'JPY');
        expect(label()).toBe('Amount: ¥1,234.57');
    });

    it('prints the number and the code for a currency Intl rejects, rather than failing the row', () => {
        render(12.5, 'NOT_A_CODE');
        expect(shown()).toBe('12.50 NOT_A_CODE');
        expect(label()).toBe('Amount: 12.50 NOT_A_CODE');
    });
});

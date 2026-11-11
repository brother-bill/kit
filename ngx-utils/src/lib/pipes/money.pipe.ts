import { Pipe, type PipeTransform } from '@angular/core';
import { formatMoneyIn, type MoneyInOptions } from '../format/money';

/**
 * `{{ amount | money }}` → "$1,234.56"; `{{ amount | money : 'JPY' }}` →
 * "¥1,235"; `{{ amount | money : account.currency : 0 }}` → "$1,235";
 * `{{ amount | money : 'JPY' : 2 }}` → "¥1,234.57".
 *
 * The template face of `formatMoneyIn`, taking its `fractionDigits` as the
 * last argument (default `'currency-default'`), so an amount in a template
 * and the same amount formatted in code are one spelling (audit TTB-08),
 * where Angular's `| currency` followed the app's `LOCALE_ID` and its own
 * currency data. en-US throughout, like the formatters. A missing currency
 * is USD, as `formatMoney` assumes.
 *
 * Nothing to format (`null`, `undefined`, `NaN`) prints nothing, never
 * "$0.00": an unknown amount is not a zero one.
 */
@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
    transform(
        amount: number | null | undefined,
        currency?: string | null,
        fractionDigits: MoneyInOptions['fractionDigits'] = 'currency-default',
    ): string {
        if (amount === null || amount === undefined || !Number.isFinite(amount)) return '';
        // A blank code is as missing as a null one (Intl would throw on it).
        let code = 'USD';
        if (currency) code = currency;
        return formatMoneyIn(amount, code, { fractionDigits });
    }
}

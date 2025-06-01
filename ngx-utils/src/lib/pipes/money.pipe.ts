import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'money', standalone: true })
export class MoneyPipe implements PipeTransform {
    transform(cents: number, currency = 'USD'): string {
        return (cents / 100).toLocaleString('en-US', {
            style: 'currency',
            currency,
            minimumFractionDigits: 2,
        });
    }
}

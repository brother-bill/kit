import { Directive } from '@angular/core';

/**
 * When you cannot render <th scope="row"> in Material rows, apply this to the first cell
 * in a data row to provide a row-header role for AT.
 */
@Directive({
    selector: '[libRowHeaderCell]',
    host: { role: 'rowheader' },
})
export class UxRowHeaderCellDirective {}

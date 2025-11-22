import { Directive, input } from '@angular/core';

/**
 * Sets a proper `scope` on header cells (H63).
 * Use on <th mat-header-cell> when you need explicit scope (col/row/colgroup/rowgroup).
 */
@Directive({
    selector: 'th[mat-header-cell][libScope]',
    host: {
        '[attr.scope]': 'scope()',
    },
})
export class UxScopeDirective {
    readonly scope = input<'col' | 'row' | 'colgroup' | 'rowgroup'>('col');
}

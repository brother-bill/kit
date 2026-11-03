import { Directive, TemplateRef, inject, input } from '@angular/core';
import type { LibGameMenuOption } from './lib-game-menu.types';

/** What a row template is handed: the option, and its index in the menu. */
export interface LibGameMenuRowContext<T = unknown> {
    $implicit: LibGameMenuOption<T>;
    index: number;
    /** Is this the cursor row? */
    active: boolean;
}

/**
 * A row's content, for a menu whose rows say more than a label: a name and a
 * count, a glyph, a warning. Goes on an `ng-template` inside the menu, and
 * replaces the label span in every row; the row itself (the option, its
 * cursor, focus, ring and activation) stays the menu's.
 *
 * The option's `label` is still what typeahead matches and, without an
 * `ariaLabel`, what a screen reader reads, so keep it the row's words.
 *
 * Bind the same options to it (`[libGameMenuRow]="rows()"`) and `let-row`
 * is typed with their `value`; the bare attribute works too, untyped.
 *
 * @example
 * ```html
 * <lib-game-menu [options]="rows()" (selected)="pick($event)">
 *   <ng-template [libGameMenuRow]="rows()" let-row let-i="index">
 *     <span>{{ row.label }}</span><span>x{{ row.value?.count }}</span>
 *   </ng-template>
 * </lib-game-menu>
 * ```
 */
@Directive({
    selector: 'ng-template[libGameMenuRow]',
    standalone: true,
})
export class LibGameMenuRowDirective<T = unknown> {
    readonly template = inject<TemplateRef<LibGameMenuRowContext<T>>>(TemplateRef);
    /** The menu's options, for typing `let-row` only; never read. */
    readonly rows = input<readonly LibGameMenuOption<T>[] | ''>('', { alias: 'libGameMenuRow' });

    static ngTemplateContextGuard<T>(
        _dir: LibGameMenuRowDirective<T>,
        ctx: unknown,
    ): ctx is LibGameMenuRowContext<T> {
        return true;
    }
}

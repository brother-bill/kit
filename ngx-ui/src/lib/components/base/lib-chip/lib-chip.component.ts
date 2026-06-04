import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    booleanAttribute,
    input,
} from '@angular/core';

/**
 * Static display chip — replaces `mat-chip` for read-only tag/status/badge usage.
 * (The repo uses chips display-only: no listbox/grid/remove behaviour.) Visual
 * variants via `color`; `highlighted`/`selected` give the filled emphasis style.
 * Consumers may still target `lib-chip` (with their own classes) for bespoke colours.
 *
 * @example
 * ```html
 * <lib-chip color="warn" highlighted>High confidence</lib-chip>
 * <lib-chip [class]="'status-' + status">{{ status }}</lib-chip>
 * ```
 */
@Component({
    selector: 'lib-chip',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    template: `<ng-content />`,
    styleUrl: './lib-chip.component.scss',
    host: {
        class: 'lib-chip',
        '[class.lib-chip--primary]': "color() === 'primary'",
        '[class.lib-chip--warn]': "color() === 'warn'",
        '[class.lib-chip--accent]': "color() === 'accent'",
        '[class.lib-chip--emphasis]': 'highlighted() || selected()',
    },
})
export class LibChipComponent {
    /** Colour variant. Empty = neutral surface chip. */
    readonly color = input<'primary' | 'warn' | 'accent' | ''>('');
    /** Filled emphasis style (mirrors Material's `highlighted`). */
    readonly highlighted = input(false, { transform: booleanAttribute });
    /** Filled emphasis style (mirrors Material's `selected`). */
    readonly selected = input(false, { transform: booleanAttribute });
}

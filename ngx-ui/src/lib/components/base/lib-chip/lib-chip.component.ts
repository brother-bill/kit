import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    booleanAttribute,
    input,
} from '@angular/core';

/**
 * Static display chip for read-only tag/status/badge usage.
 * (Display-only: no listbox/grid/remove behaviour.) Visual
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
        '[class.lib-chip--wrap]': 'wrap()',
    },
})
export class LibChipComponent {
    /** Colour variant. Empty = neutral surface chip. */
    readonly color = input<'primary' | 'warn' | 'accent' | ''>('');
    /** Filled emphasis style. */
    readonly highlighted = input(false, { transform: booleanAttribute });
    /** Filled emphasis style. */
    readonly selected = input(false, { transform: booleanAttribute });
    /**
     * Let a long label wrap onto more lines instead of running past its
     * container: the chip keeps its height as a floor and grows with the
     * text. For chips in a narrow, width-bound box (a board card), where a
     * single line would be clipped by the box rather than ellipsised.
     */
    readonly wrap = input(false, { transform: booleanAttribute });
}

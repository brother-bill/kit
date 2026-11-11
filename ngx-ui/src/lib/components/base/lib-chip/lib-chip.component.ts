import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    HostAttributeToken,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    inject,
    input,
} from '@angular/core';

/** `selected` unset stays `undefined`: a chip that is not a toggle has no pressed state. */
function optionalBoolean(value: unknown): boolean | undefined {
    return value === undefined || value === null ? undefined : booleanAttribute(value);
}

/**
 * Static display chip for read-only tag/status/badge usage.
 * (Display-only: no listbox/grid/remove behavior.) Visual
 * variants via `color`; `highlighted`/`selected` give the filled emphasis style.
 * Consumers may still target `lib-chip` (with their own classes) for bespoke colors.
 *
 * A filter/toggle chip is a button: `<button type="button" libChip [selected]>`.
 * There `selected` is the button's `aria-pressed`, so assistive tech hears the
 * state the fill shows (audit LIB-29); `[selected]` left unbound means not a
 * toggle, and no `aria-pressed`. On a display chip (`<lib-chip>`, no role)
 * `aria-pressed` is not allowed, so `selected` stays visual there: say the
 * state in the text if it matters.
 *
 * @example
 * ```html
 * <lib-chip color="warn" highlighted>High confidence</lib-chip>
 * <lib-chip [class]="'status-' + status">{{ status }}</lib-chip>
 * <button type="button" libChip [selected]="onlyUnread()" (click)="toggleUnread()">Unread</button>
 * ```
 */
@Component({
    selector: 'lib-chip, button[libChip]',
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
        '[attr.aria-pressed]': 'pressed()',
    },
})
export class LibChipComponent {
    /** Color variant. Empty = neutral surface chip. */
    readonly color = input<'primary' | 'warn' | 'accent' | ''>('');
    /** Filled emphasis style. */
    readonly highlighted = input(false, { transform: booleanAttribute });
    /**
     * Filled emphasis style. On a button host (`button[libChip]`, or a
     * `role="button"` host), also its `aria-pressed` toggle state.
     */
    readonly selected = input<boolean | undefined, unknown>(undefined, { transform: optionalBoolean });
    /**
     * Let a long label wrap onto more lines instead of running past its
     * container: the chip keeps its height as a floor and grows with the
     * text. For chips in a narrow, width-bound box (a board card), where a
     * single line would be clipped by the box rather than ellipsized.
     */
    readonly wrap = input(false, { transform: booleanAttribute });

    private readonly isButton =
        (inject(ElementRef).nativeElement as HTMLElement).tagName === 'BUTTON' ||
        inject(new HostAttributeToken('role'), { optional: true }) === 'button';

    /** `aria-pressed` for a toggle chip on a button; none otherwise. */
    protected readonly pressed = computed(() => {
        const selected = this.selected();
        return this.isButton && selected !== undefined ? String(selected) : null;
    });
}

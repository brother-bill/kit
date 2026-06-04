import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    InjectionToken,
    type Signal,
    ViewEncapsulation,
    computed,
    inject,
    input,
} from '@angular/core';

let nextOptionId = 0;

/** Minimal contract a {@link LibSelectComponent} exposes to its options. */
export interface LibSelectHost {
    /** The select's current model value. */
    readonly currentValue: Signal<unknown>;
    /** Id of the option currently active (keyboard highlight), or null. */
    readonly activeOptionId: Signal<string | null>;
}

export const LIB_SELECT_HOST = new InjectionToken<LibSelectHost>('LIB_SELECT_HOST');

/**
 * A single option within a {@link LibSelectComponent}. Replaces `mat-option`.
 * Derives its selected/active state from the parent select via {@link LIB_SELECT_HOST}.
 */
@Component({
    selector: 'lib-option',
    standalone: true,
    exportAs: 'libOption',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: '<ng-content />',
    host: {
        class: 'lib-option',
        role: 'option',
        '[id]': 'id',
        '[attr.aria-selected]': 'selected()',
        '[attr.aria-disabled]': 'disabled() || null',
        '[class.lib-option--selected]': 'selected()',
        '[class.lib-option--active]': 'active()',
    },
})
export class LibOptionComponent {
    /** The value contributed to the select's model when this option is chosen. */
    readonly value = input<unknown>(undefined);

    /** When true the option can't be selected. */
    readonly disabled = input(false);

    readonly id = `lib-option-${nextOptionId++}`;
    private readonly element = inject(ElementRef<HTMLElement>);
    private readonly host = inject(LIB_SELECT_HOST, { optional: true });

    protected readonly selected = computed(() =>
        this.host ? this.host.currentValue() === this.value() : false,
    );
    protected readonly active = computed(() =>
        this.host ? this.host.activeOptionId() === this.id : false,
    );

    /** Visible text of the option, used for the trigger label + type-ahead. */
    get label(): string {
        return (this.element.nativeElement.textContent ?? '').trim();
    }

    get nativeElement(): HTMLElement {
        return this.element.nativeElement;
    }
}

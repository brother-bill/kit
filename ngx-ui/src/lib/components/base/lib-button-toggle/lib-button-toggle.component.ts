import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    InjectionToken,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    effect,
    inject,
    input,
    numberAttribute,
    output,
    signal,
} from '@angular/core';
import { NgControl, type ControlValueAccessor } from '@angular/forms';
import { Directionality } from '@angular/cdk/bidi';

/** Contract a {@link LibButtonToggleComponent} uses to talk to its group. */
export interface LibButtonToggleGroup {
    isSelected(value: unknown): boolean;
    select(value: unknown): void;
    /** The `tabindex` every option's button carries; null leaves the native default. */
    optionTabIndex(): number | null;
}

/**
 * `default` draws with the look's `--ui-*` tokens (an outlined segmented
 * control); `game` draws each option as a game button from the
 * `--lib-game-btn-*` tokens (styles/components/_game-toggle.scss).
 */
export type LibButtonToggleVariant = 'default' | 'game';

export const LIB_BUTTON_TOGGLE_GROUP = new InjectionToken<LibButtonToggleGroup>(
    'LIB_BUTTON_TOGGLE_GROUP',
);

/**
 * Single-select segmented control group.
 * `ControlValueAccessor` (`formControlName` / `[(ngModel)]`) + a non-form `[value]`
 * input. WCAG: `role="radiogroup"` with `role="radio"` children.
 *
 * Keyboard: every option is a native button, so Tab reaches each one and
 * Space or Enter selects it; the arrow keys (and Home/End) move focus to the
 * adjacent enabled option and select it, as a radio group does, wrapping at
 * either end and RTL-aware. Every option stays a tab stop on purpose: the
 * group sits inside forms and panels whose keyboard flows tab through it.
 * A panel that rests out of the tab order passes `tabindex="-1"` to the group,
 * which gives it to every option (the group element itself never takes one):
 * Tab skips them, and focus moved from code, Space, Enter and the arrows work
 * as before.
 *
 * `variant="game"` draws the options as game buttons (the selected one in the
 * `aria-pressed` `libGameBtn` look, focus the game ring on `:focus`), for a
 * game panel; the default draws with the look's tokens.
 *
 * @example
 * ```html
 * <lib-button-toggle-group [(ngModel)]="direction" aria-label="direction">
 *   <lib-button-toggle value="add">Add</lib-button-toggle>
 *   <lib-button-toggle value="withdraw">Withdraw</lib-button-toggle>
 * </lib-button-toggle-group>
 * ```
 */
@Component({
    selector: 'lib-button-toggle-group',
    standalone: true,
    exportAs: 'libButtonToggleGroup',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `<ng-content />`,
    styleUrl: './lib-button-toggle.component.scss',
    host: {
        class: 'lib-button-toggle-group',
        role: 'radiogroup',
        '[class.lib-button-toggle-group--game]': "variant() === 'game'",
        '[attr.aria-label]': 'ariaLabel() || null',
        // The `tabindex` input is for the options: a static `tabindex="-1"`
        // would otherwise also land on this element and make it focusable.
        '[attr.tabindex]': 'null',
        '(keydown)': 'onKeydown($event)',
    },
    providers: [
        { provide: LIB_BUTTON_TOGGLE_GROUP, useExisting: LibButtonToggleGroupComponent },
    ],
})
export class LibButtonToggleGroupComponent implements ControlValueAccessor, LibButtonToggleGroup {
    private readonly ngControl = inject(NgControl, { optional: true, self: true });
    private readonly host: HTMLElement = inject(ElementRef).nativeElement;
    private readonly dir = inject(Directionality, { optional: true });

    /** Selected value for non-form usage. Ignored when a form control is bound. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly valueInput = input<unknown>(undefined, { alias: 'value' });
    readonly ariaLabel = input<string>('', { alias: 'aria-label' });
    /** `game` draws the options as game buttons; see {@link LibButtonToggleVariant}. */
    readonly variant = input<LibButtonToggleVariant>('default');
    /**
     * Given to every option's button, so a resting panel can take the whole
     * group out of the tab order with `tabindex="-1"`. Unset (the default),
     * each option keeps the native button's tab stop.
     */
    readonly tabIndex = input(null, {
        // eslint-disable-next-line @angular-eslint/no-input-rename -- the native attribute name, as lib-checkbox's
        alias: 'tabindex',
        transform: (value: unknown): number | null => {
            const index = value == null ? NaN : numberAttribute(value);
            return Number.isNaN(index) ? null : index;
        },
    });

    readonly valueChange = output<unknown>();

    /** The currently selected value (drives child selected state). */
    readonly value = signal<unknown>(null);

    protected onChange: (value: unknown) => void = () => {
        // no-op until registerOnChange
    };
    protected onTouched: () => void = () => {
        // no-op until registerOnTouched
    };

    constructor() {
        if (this.ngControl) {
            this.ngControl.valueAccessor = this;
        } else {
            effect(() => this.value.set(this.valueInput()));
        }
    }

    isSelected(value: unknown): boolean {
        return this.value() === value;
    }

    optionTabIndex(): number | null {
        return this.tabIndex();
    }

    select(value: unknown): void {
        if (this.value() === value) return;
        this.value.set(value);
        this.onChange(value);
        this.onTouched();
        this.valueChange.emit(value);
    }

    /**
     * Arrow keys move focus to the adjacent enabled option and select it;
     * Home/End jump to the first/last. Options are read from the live DOM in
     * document order, and selection goes through the option's own click so a
     * disabled option is never selected by the keyboard either.
     */
    protected onKeydown(event: KeyboardEvent): void {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const options = Array.from(
            this.host.querySelectorAll<HTMLButtonElement>('.lib-button-toggle__btn'),
        ).filter(button => !button.disabled);
        const current = options.findIndex(button => button.contains(event.target as Node));
        if (current === -1 || options.length === 0) return;

        const rtl = this.dir?.value === 'rtl';
        const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
        const backward = rtl ? 'ArrowRight' : 'ArrowLeft';
        let next: number;
        switch (event.key) {
            case forward:
            case 'ArrowDown':
                next = (current + 1) % options.length;
                break;
            case backward:
            case 'ArrowUp':
                next = (current - 1 + options.length) % options.length;
                break;
            case 'Home':
                next = 0;
                break;
            case 'End':
                next = options.length - 1;
                break;
            default:
                return;
        }
        event.preventDefault();
        const target = options[next];
        target.focus();
        target.click();
    }

    writeValue(value: unknown): void {
        this.value.set(value);
    }
    registerOnChange(fn: (value: unknown) => void): void {
        this.onChange = fn;
    }
    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }
}

/** One option in a {@link LibButtonToggleGroupComponent}. */
@Component({
    selector: 'lib-button-toggle',
    standalone: true,
    exportAs: 'libButtonToggle',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <button
            type="button"
            class="lib-button-toggle__btn"
            role="radio"
            [attr.aria-checked]="selected()"
            [class.is-selected]="selected()"
            [attr.tabindex]="tabIndex()"
            [disabled]="disabled()"
            (click)="select()">
            <ng-content />
        </button>
    `,
    host: { class: 'lib-button-toggle' },
})
export class LibButtonToggleComponent {
    private readonly group = inject(LIB_BUTTON_TOGGLE_GROUP);

    readonly value = input<unknown>();
    readonly disabled = input(false, { transform: booleanAttribute });

    protected readonly selected = computed(() => this.group.isSelected(this.value()));
    protected readonly tabIndex = computed(() => this.group.optionTabIndex());

    protected select(): void {
        if (!this.disabled()) {
            this.group.select(this.value());
        }
    }
}

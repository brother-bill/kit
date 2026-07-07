import {
    ChangeDetectionStrategy,
    Component,
    InjectionToken,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    effect,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import { NgControl, type ControlValueAccessor } from '@angular/forms';

/** Contract a {@link LibButtonToggleComponent} uses to talk to its group. */
export interface LibButtonToggleGroup {
    isSelected(value: unknown): boolean;
    select(value: unknown): void;
}

export const LIB_BUTTON_TOGGLE_GROUP = new InjectionToken<LibButtonToggleGroup>(
    'LIB_BUTTON_TOGGLE_GROUP',
);

/**
 * Single-select segmented control group.
 * `ControlValueAccessor` (`formControlName` / `[(ngModel)]`) + a non-form `[value]`
 * input. WCAG: `role="radiogroup"` with `role="radio"` children.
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
        '[attr.aria-label]': 'ariaLabel() || null',
    },
    providers: [
        { provide: LIB_BUTTON_TOGGLE_GROUP, useExisting: LibButtonToggleGroupComponent },
    ],
})
export class LibButtonToggleGroupComponent implements ControlValueAccessor, LibButtonToggleGroup {
    private readonly ngControl = inject(NgControl, { optional: true, self: true });

    /** Selected value for non-form usage. Ignored when a form control is bound. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly valueInput = input<unknown>(undefined, { alias: 'value' });
    readonly ariaLabel = input<string>('', { alias: 'aria-label' });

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

    select(value: unknown): void {
        if (this.value() === value) return;
        this.value.set(value);
        this.onChange(value);
        this.onTouched();
        this.valueChange.emit(value);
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

    protected select(): void {
        if (!this.disabled()) {
            this.group.select(this.value());
        }
    }
}

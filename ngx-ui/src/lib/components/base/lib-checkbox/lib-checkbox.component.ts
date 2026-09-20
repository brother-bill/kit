import {
    ChangeDetectionStrategy,
    Component,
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
import { LibIconComponent } from '../lib-icon/lib-icon.component';

let nextId = 0;

/**
 * Accessible checkbox — native `<input type="checkbox">` for built-in keyboard
 * and AT support, with a custom `--ui-*` themed box. No Angular Material
 * dependency. Implements `ControlValueAccessor`
 * (`formControlName` / `[(ngModel)]`).
 *
 * @example
 * ```html
 * <lib-checkbox formControlName="pending">Show pending</lib-checkbox>
 * ```
 */
@Component({
    selector: 'lib-checkbox',
    standalone: true,
    exportAs: 'libCheckbox',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibIconComponent],
    template: `
        <label class="lib-checkbox__label" [class.lib-checkbox--before]="labelPosition() === 'before'">
            <input
                type="checkbox"
                class="lib-checkbox__native"
                [id]="inputId"
                [attr.aria-label]="ariaLabel()"
                [attr.tabindex]="tabIndex()"
                [attr.aria-hidden]="ariaHidden() || null"
                [checked]="checkedState()"
                [indeterminate]="indeterminate()"
                [disabled]="disabled()"
                (change)="toggle($event)"
                (blur)="onTouched()" />
            <span class="lib-checkbox__box" aria-hidden="true">
                @if (indeterminate()) {
                    <span class="lib-checkbox__dash"></span>
                } @else {
                    <lib-icon class="lib-checkbox__check" name="check" />
                }
            </span>
            <span class="lib-checkbox__text"><ng-content /></span>
        </label>
    `,
    styleUrl: './lib-checkbox.component.scss',
    host: { class: 'lib-checkbox' },
})
export class LibCheckboxComponent implements ControlValueAccessor {
    private readonly ngControl = inject(NgControl, { optional: true, self: true });

    /** Checked state for non-form usage. Ignored when a form control is bound. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly checkedInput = input(false, { transform: booleanAttribute, alias: 'checked' });
    /** Place the label before the box instead of after. */
    readonly labelPosition = input<'before' | 'after'>('after');
    /** Indeterminate (tri-state) display. */
    readonly indeterminate = input(false, { transform: booleanAttribute });
    /** Disabled override for non-form usage. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly disabledInput = input(false, { transform: booleanAttribute, alias: 'disabled' });
    /**
     * Accessible name for icon-only / label-less usage (e.g. a "select all" header
     * checkbox). Forwarded to the native `<input>` so the name lands on the actual
     * control — `aria-label` on the host `<lib-checkbox>` is prohibited (no role)
     * and would not label the input. Bind with `[aria-label]="..."`.
     */
    readonly ariaLabel = input<string | null>(null, { alias: 'aria-label' });
    /**
     * Forwarded to the native `<input>` so composite widgets (roving-tabindex
     * trees/grids) can take the checkbox out of the tab order with
     * `tabindex="-1"`. Without this the inner input keeps its default
     * `tabindex=0` and every checkbox becomes a Tab stop.
     */
    readonly tabIndex = input(null, {
        // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
        alias: 'tabindex',
        transform: (value: unknown) => (value == null ? null : numberAttribute(value)),
    });
    /**
     * Forwarded to the native `<input>`. Set when the checkbox is a purely
     * visual duplicate of state already exposed by a parent composite widget
     * (e.g. `aria-selected` on a treeitem) — pair with `tabindex="-1"`.
     */
    readonly ariaHidden = input(false, { transform: booleanAttribute, alias: 'aria-hidden' });

    /** Emits the new checked state on user toggle. */
    // eslint-disable-next-line @angular-eslint/no-output-native -- established public API mirroring the native pattern
    readonly change = output<boolean>();

    readonly inputId = `lib-checkbox-${nextId++}`;

    protected readonly checkedState = signal(false);
    private readonly _disabled = signal(false);
    readonly disabled = computed(() => this._disabled() || this.disabledInput());

    protected onChange: (value: boolean) => void = () => {
        // no-op until registerOnChange
    };
    protected onTouched: () => void = () => {
        // no-op until registerOnTouched
    };

    constructor() {
        if (this.ngControl) {
            this.ngControl.valueAccessor = this;
        } else {
            // No form control: the `[checked]` input is the source of truth.
            effect(() => this.checkedState.set(this.checkedInput()));
        }
    }

    protected toggle(event: Event): void {
        // The native `change` must not escape this component. Angular binds
        // `(change)` on `<lib-checkbox>` to BOTH the output below and a DOM
        // listener on the host, so a bubbling native event delivers the
        // handler a second time — with an `Event` where a boolean is declared.
        // A host writing `(change)="setThing($event)"` then ran its handler
        // twice per click, once with `false` and once with a truthy Event:
        // the grid's select-all cleared the selection and immediately
        // re-selected everything, which is exactly "unchecking does not
        // uncheck". One event in, one emission out.
        event.stopPropagation();
        const value = (event.target as HTMLInputElement).checked;
        this.checkedState.set(value);
        this.onChange(value);
        this.change.emit(value);
    }

    writeValue(value: boolean): void {
        this.checkedState.set(!!value);
    }
    registerOnChange(fn: (value: boolean) => void): void {
        this.onChange = fn;
    }
    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }
    setDisabledState(isDisabled: boolean): void {
        this._disabled.set(isDisabled);
    }
}

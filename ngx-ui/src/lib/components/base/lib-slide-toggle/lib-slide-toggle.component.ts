import {
    ChangeDetectionStrategy,
    Component,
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

let nextId = 0;

/**
 * Accessible switch — native `<input type="checkbox" role="switch">` with a custom
 * `--ui-*` themed track/thumb. Implements `ControlValueAccessor`
 * (`formControlName` / `[(ngModel)]`) and supports the non-form
 * `[checked]` + `(change)` API.
 *
 * @example
 * ```html
 * <lib-slide-toggle [(ngModel)]="autoCategorize">Auto-categorize</lib-slide-toggle>
 * <lib-slide-toggle [checked]="s.isPublic" (change)="toggle(s)" aria-label="Share" />
 * ```
 */
@Component({
    selector: 'lib-slide-toggle',
    standalone: true,
    exportAs: 'libSlideToggle',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <label class="lib-slide-toggle__label" [class.lib-slide-toggle--before]="labelPosition() === 'before'">
            <input
                type="checkbox"
                role="switch"
                class="lib-slide-toggle__native"
                [id]="inputId"
                [attr.aria-label]="ariaLabel() || null"
                [checked]="checkedState()"
                [disabled]="disabled()"
                (change)="toggle($event)"
                (blur)="onTouched()" />
            <span class="lib-slide-toggle__track" aria-hidden="true">
                <span class="lib-slide-toggle__thumb"></span>
            </span>
            <span class="lib-slide-toggle__text"><ng-content /></span>
        </label>
    `,
    styleUrl: './lib-slide-toggle.component.scss',
    host: { class: 'lib-slide-toggle' },
})
export class LibSlideToggleComponent implements ControlValueAccessor {
    private readonly ngControl = inject(NgControl, { optional: true, self: true });

    /** Checked state for non-form usage. Ignored when a form control is bound. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly checkedInput = input(false, { transform: booleanAttribute, alias: 'checked' });
    /** Place the label before the switch instead of after. */
    readonly labelPosition = input<'before' | 'after'>('after');
    /** Disabled override for non-form usage. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly disabledInput = input(false, { transform: booleanAttribute, alias: 'disabled' });
    /** Accessible label when there's no projected text content. */
    readonly ariaLabel = input<string>('', { alias: 'aria-label' });

    /** Emits the new checked state on user toggle. */
    // eslint-disable-next-line @angular-eslint/no-output-native -- established public API mirroring the native pattern
    readonly change = output<boolean>();

    readonly inputId = `lib-slide-toggle-${nextId++}`;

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
        // The native `change` bubbles to the host element, where a
        // `(change)` binding would hear it as well as this component's
        // boolean output: the admin flags switch then PATCHed the DOM Event
        // as `enabled` and got a 400 (2026-09-29). Only the boolean leaves.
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

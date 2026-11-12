import type { OnInit } from '@angular/core';
import {
    DestroyRef,
    Directive,
    afterNextRender,
    ElementRef,
    computed,
    inject,
    signal,
    booleanAttribute,
    input,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgControl, Validators } from '@angular/forms';
import {
    LIB_FORM_FIELD_CONTROL,
    NATIVE_ALWAYS_FILLED_INPUT_TYPES,
    type LibFormFieldControl,
} from './lib-form-field-control';

let nextId = 0;

/**
 * Native input/textarea control for {@link LibFormFieldComponent}. Tracks
 * focus/empty/disabled/required/error as signals and provides itself as the
 * field's {@link LIB_FORM_FIELD_CONTROL}.
 *
 * @example
 * ```html
 * <lib-form-field>
 *   <lib-label>Email</lib-label>
 *   <input libInput type="email" [formControl]="email" />
 * </lib-form-field>
 * ```
 */
@Directive({
    selector: 'input[libInput], textarea[libInput]',
    standalone: true,
    exportAs: 'libInput',
    providers: [{ provide: LIB_FORM_FIELD_CONTROL, useExisting: LibInputDirective }],
    host: {
        class: 'lib-input',
        '[id]': 'controlId',
        '[attr.aria-invalid]': 'errorState() || null',
        '[attr.aria-required]': 'required() || null',
        '[attr.aria-describedby]': 'describedBy() || null',
        '(focus)': 'onFocus()',
        '(blur)': 'onBlur()',
        '(input)': 'refresh()',
    },
})
export class LibInputDirective implements LibFormFieldControl, OnInit {
    private readonly element = inject(ElementRef<HTMLInputElement | HTMLTextAreaElement>);
    private readonly destroyRef = inject(DestroyRef);
    /** The bound NgControl (reactive or template forms), if any. */
    readonly ngControl = inject(NgControl, { optional: true, self: true });

    /** Explicit id override; otherwise an auto id is used. */
    readonly id = input<string>('');

    /** Disabled override for non-form usages. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly disabledInput = input(false, { transform: booleanAttribute, alias: 'disabled' });

    /** Required override for non-form usages. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly requiredInput = input(false, { transform: booleanAttribute, alias: 'required' });

    /**
     * Invalid override for non-form usages: a control whose validation is the
     * page's own (checked on save, or an error the server sent back) rather
     * than an Angular validator. True shows the field's `<lib-error>` and sets
     * `aria-invalid`; with a form control bound it adds to the control's own
     * error state.
     */
    readonly invalid = input(false, { transform: booleanAttribute });

    readonly controlType =
        this.element.nativeElement.tagName.toLowerCase() === 'textarea' ? 'textarea' : 'input';

    private readonly _id = `lib-input-${nextId++}`;
    get controlId(): string {
        return this.id() || this._id;
    }

    private readonly _focused = signal(false);
    readonly focused = this._focused.asReadonly();

    // A single re-evaluation tick, bumped whenever live control state may have
    // changed (typing, blur/touch, unified control events). The derived signals
    // read the *current* NgControl state, so they stay correct for reactive,
    // template, and programmatic updates without reading the DOM mid-CD.
    private readonly tick = signal(0);
    protected readonly describedBy = signal('');

    readonly empty = computed(() => {
        this.tick();
        const v = this.ngControl ? this.ngControl.value : this.element.nativeElement.value;
        return v == null || v === '';
    });

    /**
     * Date-like inputs show `mm/dd/yyyy` (or its time/month/week equivalent)
     * even when empty, so the label floats clear of it at rest. Read off the
     * element rather than an input so a `[type]` binding is honored; the tick
     * re-reads it after first render, when that binding has landed.
     */
    readonly alwaysFloats = computed(() => {
        this.tick();
        const el = this.element.nativeElement;
        return el instanceof HTMLInputElement && NATIVE_ALWAYS_FILLED_INPUT_TYPES.has(el.type);
    });

    readonly disabled = computed(() => {
        this.tick();
        return this.ngControl ? !!this.ngControl.disabled : this.disabledInput();
    });

    readonly required = computed(() => {
        this.tick();
        const c = this.ngControl?.control;
        return this.requiredInput() || (c?.hasValidator(Validators.required) ?? false);
    });

    readonly errorState = computed(() => {
        this.tick();
        if (this.invalid()) return true;
        const c = this.ngControl?.control;
        return !!c && c.invalid && (c.touched || c.dirty);
    });

    constructor() {
        afterNextRender(() => this.refresh());
    }

    ngOnInit(): void {
        // Subscribe here, not in the constructor: a FormControlName's underlying
        // control (and its unified events) isn't bound until after init, so a
        // constructor-time subscription would attach to `null` and never fire.
        const control = this.ngControl?.control;
        if (!control) return;
        control.events
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.refresh());
    }

    protected onFocus(): void {
        this._focused.set(true);
    }

    protected onBlur(): void {
        this._focused.set(false);
        this.refresh(); // touch state may have flipped → refresh error state
    }

    protected refresh(): void {
        this.tick.update(v => v + 1);
    }

    setDescribedByIds(ids: string[]): void {
        this.describedBy.set(ids.join(' '));
    }

    focus(): void {
        this.element.nativeElement.focus();
    }
}

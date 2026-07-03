import type { OnInit } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    ViewEncapsulation,
    booleanAttribute,
    computed,
    contentChildren,
    effect,
    forwardRef,
    inject,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { NgControl, Validators, type ControlValueAccessor } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { merge } from 'rxjs';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibOptionComponent, LIB_SELECT_HOST, type LibSelectHost } from './lib-option.component';
import {
    LIB_FORM_FIELD_CONTROL,
    type LibFormFieldControl,
} from '../lib-form-field/lib-form-field-control';

let nextSelectId = 0;

/**
 * Single-select dropdown — combobox + listbox pattern, ARIA `aria-activedescendant`
 * keyboard model. Content-projected {@link LibOptionComponent} (`lib-option`). Implements
 * `ControlValueAccessor` and composes with {@link LibFormFieldComponent} via the
 * {@link LIB_FORM_FIELD_CONTROL} token.
 *
 * @example
 * ```html
 * <lib-form-field>
 *   <lib-label>Account</lib-label>
 *   <lib-select [formControl]="accountId">
 *     @for (a of accounts; track a.id) {
 *       <lib-option [value]="a.id">{{ a.label }}</lib-option>
 *     }
 *   </lib-select>
 * </lib-form-field>
 * ```
 */
@Component({
    selector: 'lib-select',
    standalone: true,
    exportAs: 'libSelect',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [LibIconComponent],
    providers: [
        { provide: LIB_FORM_FIELD_CONTROL, useExisting: forwardRef(() => LibSelectComponent) },
        { provide: LIB_SELECT_HOST, useExisting: forwardRef(() => LibSelectComponent) },
    ],
    template: `
        <button
            type="button"
            class="lib-select__trigger"
            role="combobox"
            aria-haspopup="listbox"
            [id]="controlId"
            [attr.aria-expanded]="isOpen()"
            [attr.aria-controls]="listboxId"
            [attr.aria-activedescendant]="isOpen() ? activeOption()?.id : null"
            [attr.aria-required]="required() || null"
            [attr.aria-invalid]="errorState() || null"
            [attr.aria-describedby]="describedBy() || null"
            [disabled]="disabled()"
            (focus)="onFocus(true)"
            (blur)="onBlur()"
            (click)="toggle()"
            (keydown)="onKeydown($event)">
            <span class="lib-select__value" [class.lib-select__value--placeholder]="!selectedOption()">
                {{ selectedOption()?.label || placeholder() }}
            </span>
            <lib-icon class="lib-select__arrow" name="arrow_drop_down" />
        </button>

        <div
            #panel
            class="lib-select__panel"
            [class.lib-select__panel--open]="isOpen()"
            role="listbox"
            [id]="listboxId"
            [attr.aria-label]="placeholder() || null"
            (click)="onPanelClick($event)">
            <ng-content />
        </div>
    `,
    styleUrl: './lib-select.component.scss',
    host: {
        class: 'lib-select',
        '[class.lib-select--open]': 'isOpen()',
        '[class.lib-select--disabled]': 'disabled()',
    },
})
export class LibSelectComponent
    implements LibFormFieldControl, ControlValueAccessor, LibSelectHost, OnInit
{
    /** Placeholder shown when no option is selected. */
    readonly placeholder = input<string>('');

    /** Disabled override for non-form usages. */
    readonly disabledInput = input(false, { transform: booleanAttribute, alias: 'disabled' });

    /** Required override for non-form usages. */
    readonly requiredInput = input(false, { transform: booleanAttribute, alias: 'required' });

    readonly controlType = 'select' as const;
    readonly controlId = `lib-select-${nextSelectId}`;
    readonly listboxId = `lib-select-listbox-${nextSelectId++}`;

    protected readonly options = contentChildren(LibOptionComponent, { descendants: true });

    /** Bound NgControl, self-wired in the constructor (CVA without the provider). */
    readonly ngControl = inject(NgControl, { optional: true, self: true });
    private readonly destroyRef = inject(DestroyRef);
    private readonly host = inject(ElementRef<HTMLElement>).nativeElement;
    private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');

    /** One-way value for non-form usage. Ignored when a form control is bound
     * — the control drives the value then. */
    readonly valueInput = input<unknown>(undefined, { alias: 'value' });

    /** Emitted when the selection changes; shape is `{ value }`. */
    readonly selectionChange = output<{ value: unknown }>();
    /** Two-way `[(value)]` support for non-form usage. */
    readonly valueChange = output<unknown>();

    private readonly _value = signal<unknown>(null);
    private readonly _disabled = signal(false);
    private readonly _touched = signal(false);
    private readonly _focused = signal(false);
    // Bumped whenever the bound control's value/status changes, so the derived
    // form-field state stays current (mirrors LibInputDirective).
    private readonly tick = signal(0);
    protected readonly isOpen = signal(false);
    protected readonly activeOption = signal<LibOptionComponent | null>(null);
    protected readonly describedBy = signal('');

    constructor() {
        if (this.ngControl) {
            // Self-register as the value accessor (avoids the NG_VALUE_ACCESSOR
            // circular-DI dance and exposes ngControl for the error machinery).
            this.ngControl.valueAccessor = this;
        } else {
            // No form control: the `[value]` input is the source of truth.
            effect(() => this._value.set(this.valueInput()));
        }

        // Make sure the global listeners never outlive an open panel.
        this.destroyRef.onDestroy(() => {
            document.removeEventListener('pointerdown', this.onOutsidePointer, true);
            window.removeEventListener('scroll', this.reposition, true);
            window.removeEventListener('resize', this.reposition);
        });
    }

    ngOnInit(): void {
        // Subscribe post-init: the control's status/value streams aren't bound
        // until after the FormControlName/NgModel directive initialises.
        const control = this.ngControl?.control;
        if (!control) return;
        merge(control.statusChanges, control.valueChanges)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.tick.update(v => v + 1));
    }

    protected readonly selectedOption = computed(() => {
        const v = this._value();
        return this.options().find(o => o.value() === v) ?? null;
    });

    // --- LibSelectHost (consumed by lib-option) ---
    readonly currentValue = this._value.asReadonly();
    readonly activeOptionId = computed(() => this.activeOption()?.id ?? null);

    // --- LibFormFieldControl ---
    readonly focused = this._focused.asReadonly();
    // "Empty" means no option is selected — NOT that the raw value is null. A
    // valid selection can carry a null/'' value (e.g. a "-- No Category --"
    // option) and still has a visible label; treating it as empty would keep
    // the floating label centered, overlapping that label text.
    readonly empty = computed(() => !this.selectedOption());
    readonly disabled = computed(() => this._disabled() || this.disabledInput());
    readonly required = computed(() => {
        this.tick();
        const c = this.ngControl?.control;
        return this.requiredInput() || (c?.hasValidator?.(Validators.required) ?? false);
    });
    readonly errorState = computed(() => {
        this.tick();
        const c = this.ngControl?.control;
        if (c) return c.invalid && (c.touched || c.dirty);
        return false;
    });

    setDescribedByIds(ids: string[]): void {
        this.describedBy.set(ids.join(' '));
    }
    focus(): void {
        // The trigger is the focusable element; the host focuses it on click.
        (document.getElementById(this.controlId) as HTMLElement | null)?.focus();
    }

    // --- ControlValueAccessor ---
    private onChange: (value: unknown) => void = () => {};
    private onTouched: () => void = () => {};
    writeValue(value: unknown): void {
        this._value.set(value);
    }
    registerOnChange(fn: (value: unknown) => void): void {
        this.onChange = fn;
    }
    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }
    setDisabledState(isDisabled: boolean): void {
        this._disabled.set(isDisabled);
    }

    // --- Interaction ---
    protected toggle(): void {
        this.isOpen() ? this.close() : this.open();
    }

    protected open(): void {
        if (this.disabled()) return;
        this.activeOption.set(this.selectedOption() ?? this.firstEnabled());
        this.isOpen.set(true);
        // Position + wire close/reposition listeners once the panel is visible.
        if (typeof requestAnimationFrame === 'function') {
            requestAnimationFrame(() => {
                if (!this.isOpen()) return;
                this.positionPanel();
                document.addEventListener('pointerdown', this.onOutsidePointer, true);
                window.addEventListener('scroll', this.reposition, true);
                window.addEventListener('resize', this.reposition);
            });
        }
    }

    protected close(): void {
        this.isOpen.set(false);
        this.activeOption.set(null);
        document.removeEventListener('pointerdown', this.onOutsidePointer, true);
        window.removeEventListener('scroll', this.reposition, true);
        window.removeEventListener('resize', this.reposition);
        this.resetPanelStyles();
    }

    protected onFocus(focused: boolean): void {
        this._focused.set(focused);
    }

    protected onBlur(): void {
        this.markTouched();
        // The form-field's focused state follows the trigger. Closing/selecting
        // refocuses the trigger, so the highlight stays correct.
        this._focused.set(false);
    }

    // NOTE: the panel is deliberately NOT closed on `focusout`. Clicking a
    // non-focusable option moves focus to <body>, which (especially inside a
    // dialog's focus context) reports a non-null relatedTarget and would close
    // the panel before the option's click can select. Closing is driven instead
    // by an outside pointer press, Escape, Tab, and selection — none of which
    // misfire on an in-panel interaction like dragging the scrollbar.

    /** Close on a pointer press anywhere outside the trigger + panel. */
    private readonly onOutsidePointer = (event: PointerEvent): void => {
        const target = event.target as Node | null;
        if (target && !this.host.contains(target)) {
            this._focused.set(false);
            this.close();
        }
    };

    private readonly reposition = (): void => this.positionPanel();

    /**
     * Position the panel as a viewport-fixed layer anchored to the trigger, so
     * it escapes the dialog's scroll container (an in-flow/absolute panel would
     * grow the dialog's scrollHeight and add a scrollbar to the *dialog* instead
     * of the panel). On narrow viewports it spans the width with a capped height.
     */
    private positionPanel(): void {
        const trigger = this.host.querySelector('.lib-select__trigger') as HTMLElement | null;
        const panel = this.panelRef()?.nativeElement;
        if (!trigger || !panel) return;
        const r = trigger.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        panel.style.position = 'fixed';
        panel.style.zIndex = '1000';

        if (vw <= 600) {
            // Mobile: near-full-width sheet anchored under the trigger, clamped.
            const margin = 12;
            panel.style.left = `${margin}px`;
            panel.style.right = `${margin}px`;
            panel.style.width = 'auto';
            panel.style.maxHeight = '50vh';
            const h = Math.min(panel.scrollHeight, vh * 0.5);
            const top = r.bottom + 4 + h > vh - margin ? Math.max(margin, vh - margin - h) : r.bottom + 4;
            panel.style.top = `${top}px`;
        } else {
            panel.style.left = `${r.left}px`;
            panel.style.right = 'auto';
            panel.style.width = `${r.width}px`;
            panel.style.maxHeight = '16rem';
            const h = panel.offsetHeight;
            const top = r.bottom + 4 + h > vh - 8 ? Math.max(8, r.top - h - 4) : r.bottom + 4;
            panel.style.top = `${top}px`;
        }
    }

    private resetPanelStyles(): void {
        const panel = this.panelRef()?.nativeElement;
        // The only inline styles on the panel are the ones positionPanel() sets.
        if (panel) panel.style.cssText = '';
    }

    protected onPanelClick(event: MouseEvent): void {
        const target = (event.target as HTMLElement).closest('lib-option');
        const opt = target ? this.options().find(o => o.nativeElement === target) : null;
        if (opt && !opt.disabled()) this.selectOption(opt);
    }

    protected onKeydown(event: KeyboardEvent): void {
        const opts = this.enabledOptions();
        switch (event.key) {
            case 'ArrowDown':
            case 'ArrowUp': {
                event.preventDefault();
                if (!this.isOpen()) {
                    this.open();
                    return;
                }
                const dir = event.key === 'ArrowDown' ? 1 : -1;
                const idx = opts.indexOf(this.activeOption() as LibOptionComponent);
                const nextIdx = Math.max(0, Math.min(opts.length - 1, idx + dir));
                this.activeOption.set(opts[nextIdx] ?? null);
                break;
            }
            case 'Home':
                if (this.isOpen()) {
                    event.preventDefault();
                    this.activeOption.set(opts[0] ?? null);
                }
                break;
            case 'End':
                if (this.isOpen()) {
                    event.preventDefault();
                    this.activeOption.set(opts[opts.length - 1] ?? null);
                }
                break;
            case 'Enter':
            case ' ':
                event.preventDefault();
                if (this.isOpen() && this.activeOption()) this.selectOption(this.activeOption()!);
                else this.open();
                break;
            case 'Escape':
                if (this.isOpen()) {
                    event.preventDefault();
                    // The panel is inline (not a CDK overlay), so it's invisible to
                    // the CDK OverlayKeyboardDispatcher: without stopping propagation
                    // the Escape bubbles to <body> and the dispatcher hands it to the
                    // topmost overlay — a containing dialog, which then closes.
                    event.stopPropagation();
                    this.close();
                }
                break;
            case 'Tab':
                this.close();
                break;
        }
    }

    private selectOption(opt: LibOptionComponent): void {
        const v = opt.value();
        this._value.set(v);
        this.onChange(v); // CVA (form usage)
        this.valueChange.emit(v); // [(value)] (non-form)
        this.selectionChange.emit({ value: v }); // $event.value
        this.markTouched();
        this.close();
        // A click selection blurs the trigger (the option isn't focusable);
        // restore focus so keyboard use continues and the field stays highlighted.
        this.focus();
    }

    private markTouched(): void {
        if (!this._touched()) {
            this._touched.set(true);
            this.onTouched();
        }
        this.tick.update(v => v + 1); // refresh errorState after touch
    }

    private enabledOptions(): LibOptionComponent[] {
        return this.options().filter(o => !o.disabled());
    }
    private firstEnabled(): LibOptionComponent | null {
        return this.enabledOptions()[0] ?? null;
    }
}

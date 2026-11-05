import type { OnInit } from '@angular/core';
import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    ViewEncapsulation,
    afterRenderEffect,
    booleanAttribute,
    computed,
    contentChildren,
    effect,
    forwardRef,
    inject,
    input,
    output,
    signal,
    untracked,
    viewChild,
    viewChildren,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { NgControl, Validators, type ControlValueAccessor } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { merge } from 'rxjs';
import { Combobox, ComboboxInput } from '@angular/aria/combobox';
import { Listbox, Option } from '@angular/aria/listbox';
import { createLibOverlay } from '../../../overlay/lib-overlay-controller';
import { LIB_OVERLAY_ORIGIN } from '../../../overlay/lib-overlay-origin';
import { LibIconComponent } from '../lib-icon/lib-icon.component';
import { LibOptionComponent } from './lib-option.component';
import type { LibOptgroupComponent } from './lib-optgroup.component';
import {
    LIB_FORM_FIELD_CONTROL,
    type LibFormFieldControl,
} from '../lib-form-field/lib-form-field-control';

let nextSelectId = 0;

type RenderEntry =
    | { kind: 'option'; option: LibOptionComponent }
    | { kind: 'group'; group: LibOptgroupComponent; options: LibOptionComponent[] };

/**
 * Single-select dropdown built on Angular Aria's combobox + listbox primitives
 * (readonly "select-only" combobox pattern): the trigger is a readonly
 * `input[ngComboboxInput]`, the panel an `ngListbox` of `ngOption` rows, and
 * all keyboard/pointer/ARIA behavior (`aria-activedescendant`, open-on-arrows,
 * Escape containment, Enter/Space selection) comes from Aria.
 *
 * Content-projected {@link LibOptionComponent}s are blueprints (like
 * `lib-tab`): their templates are stamped into the panel, optionally grouped
 * by {@link LibOptgroupComponent}. Implements `ControlValueAccessor` and
 * composes with {@link LibFormFieldComponent} via {@link LIB_FORM_FIELD_CONTROL}.
 *
 * While open, the panel is lifted into a CDK overlay pane
 * ({@link createLibOverlay}), which positions it, matches the trigger width,
 * and keeps it in the overlay stack above any containing dialog.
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
    imports: [NgTemplateOutlet, Combobox, ComboboxInput, Listbox, Option, LibIconComponent],
    providers: [
        { provide: LIB_FORM_FIELD_CONTROL, useExisting: forwardRef(() => LibSelectComponent) },
    ],
    template: `
        <div
            class="lib-select__combobox"
            ngCombobox
            filterMode="manual"
            [readonly]="true"
            [disabled]="disabled()">
            <input
                class="lib-select__trigger"
                ngComboboxInput
                [id]="controlId"
                [value]="displayLabel()"
                [placeholder]="placeholder()"
                [disabled]="disabled()"
                [attr.aria-label]="hostAriaLabel"
                [attr.aria-required]="required() || null"
                [attr.aria-invalid]="errorState() || null"
                [attr.aria-describedby]="describedBy() || null"
                (focus)="onFocus(true)"
                (blur)="onBlur()"
                (keydown)="onTriggerKeydown($event)" />
            <lib-icon class="lib-select__arrow" name="arrow_drop_down" />

            <div
                #panel
                class="lib-select__panel"
                [class.lib-select__panel--open]="isOpen()"
                ngListbox
                [values]="listboxValues()"
                (valuesChange)="onValuesChange($event)"
                [attr.aria-label]="placeholder() || null"
                (pointerdown)="onPanelPointerdown($event)"
                (click)="onPanelClick($event)">
                <!-- Selected/active styling keys off the attributes the ngOption
                     directive binds itself (aria-selected / data-active). -->
                <ng-template #optionRow let-opt>
                    <div
                        class="lib-option"
                        ngOption
                        [value]="opt.value()"
                        [disabled]="opt.disabled()"
                        [label]="opt.label()">
                        <ng-container [ngTemplateOutlet]="opt.content()" />
                    </div>
                </ng-template>
                @for (entry of renderEntries(); track $index) {
                    @if (entry.kind === 'group') {
                        <div class="lib-optgroup" role="group" [attr.aria-label]="entry.group.label()">
                            <span class="lib-optgroup__label" aria-hidden="true">{{ entry.group.label() }}</span>
                            @for (opt of entry.options; track $index) {
                                <ng-container
                                    [ngTemplateOutlet]="optionRow"
                                    [ngTemplateOutletContext]="{ $implicit: opt }" />
                            }
                        </div>
                    } @else {
                        <ng-container
                            [ngTemplateOutlet]="optionRow"
                            [ngTemplateOutletContext]="{ $implicit: entry.option }" />
                    }
                }
            </div>
        </div>
    `,
    styleUrl: './lib-select.component.scss',
    host: {
        class: 'lib-select',
        '[class.lib-select--open]': 'isOpen()',
        '[class.lib-select--disabled]': 'disabled()',
    },
})
export class LibSelectComponent implements LibFormFieldControl, ControlValueAccessor, OnInit {
    /** Placeholder shown when no option is selected. */
    readonly placeholder = input<string>('');

    /** Disabled override for non-form usages. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly disabledInput = input(false, { transform: booleanAttribute, alias: 'disabled' });

    /** Required override for non-form usages. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
    readonly requiredInput = input(false, { transform: booleanAttribute, alias: 'required' });

    readonly controlType = 'select' as const;
    readonly controlId = `lib-select-${nextSelectId++}`;

    protected readonly options = contentChildren(LibOptionComponent, { descendants: true });

    /** Bound NgControl, self-wired in the constructor (CVA without the provider). */
    readonly ngControl = inject(NgControl, { optional: true, self: true });
    private readonly destroyRef = inject(DestroyRef);
    private readonly host = inject(ElementRef<HTMLElement>).nativeElement;
    /** The containing form field's outlined box, when there is one. */
    private readonly overlayOrigin = inject(LIB_OVERLAY_ORIGIN, { optional: true });
    private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');
    private readonly combobox = viewChild(Combobox);
    private readonly optionDirs = viewChildren(Option);

    /** `aria-label` forwarded from the host to the trigger input (label-less usage). */
    protected readonly hostAriaLabel: string | null;

    /** One-way value for non-form usage. Ignored when a form control is bound
     * — the control drives the value then. */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- established public binding name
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
    protected readonly describedBy = signal('');

    protected readonly isOpen = computed(() => this.combobox()?.expanded() ?? false);

    constructor() {
        this.hostAriaLabel = this.host.getAttribute('aria-label');

        if (this.ngControl) {
            // Self-register as the value accessor (avoids the NG_VALUE_ACCESSOR
            // circular-DI dance and exposes ngControl for the error machinery).
            this.ngControl.valueAccessor = this;
        } else {
            // No form control: the `[value]` input is the source of truth.
            effect(() => this._value.set(this.valueInput()));
        }

        // Mirror Aria's expanded state into the overlay: the panel is lifted
        // into a CDK overlay pane while open and returned on close.
        effect(() => {
            const open = this.isOpen();
            untracked(() => {
                const panel = this.panelRef()?.nativeElement;
                if (open && panel) {
                    this.panelOverlay.open({
                        trigger: this.host,
                        origin: this.overlayOrigin?.overlayOrigin(),
                        element: panel,
                    });
                } else {
                    this.panelOverlay.close({ restoreFocus: false });
                }
            });
        });

        // aria-activedescendant scrolling: keep the active option in view
        // while navigating with the keyboard (focus stays on the trigger).
        afterRenderEffect(() => {
            if (!this.isOpen()) return;
            const active = this.optionDirs().find(o => o.active());
            active?.element.scrollIntoView({ block: 'nearest' });
        });
    }

    ngOnInit(): void {
        // Subscribe post-init: the control's status/value streams aren't bound
        // until after the FormControlName/NgModel directive initializes.
        const control = this.ngControl?.control;
        if (!control) return;
        merge(control.statusChanges, control.valueChanges)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => this.tick.update(v => v + 1));
    }

    /** Options + groups interleaved in declaration order, for the panel @for. */
    protected readonly renderEntries = computed<RenderEntry[]>(() => {
        const entries: RenderEntry[] = [];
        const seen = new Set<LibOptgroupComponent>();
        for (const option of this.options()) {
            const group = option.group;
            if (!group) {
                entries.push({ kind: 'option', option });
            } else if (!seen.has(group)) {
                seen.add(group);
                entries.push({
                    kind: 'group',
                    group,
                    options: this.options().filter(o => o.group === group),
                });
            }
        }
        return entries;
    });

    protected readonly selectedOption = computed(() => {
        const v = this._value();
        return this.options().find(o => o.value() === v) ?? null;
    });

    /** Trigger display text: explicit option label, else its rendered text. */
    protected readonly displayLabel = computed(() => {
        const v = this._value();
        const dir = this.optionDirs().find(d => d.value() === v);
        if (!dir) return '';
        return dir.label() ?? dir.element.textContent.trim();
    });

    /**
     * The listbox's `values` model. Recomputed (fresh array identity) whenever
     * the rendered options change: the Aria listbox strips values that match
     * no option, so late-arriving options (async data) need the value re-set.
     */
    protected readonly listboxValues = computed<unknown[]>(() => {
        this.optionDirs();
        return [this._value()];
    });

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
        return this.requiredInput() || (c?.hasValidator(Validators.required) ?? false);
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
    private onChange: (value: unknown) => void = () => {
        // no-op until registerOnChange
    };
    private onTouched: () => void = () => {
        // no-op until registerOnTouched
    };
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

    // The overlay only positions/layers the panel — Aria owns focus (it stays
    // on the trigger; the panel uses aria-activedescendant) and dismissal
    // (focusout + Escape). Outside-pointer close is the overlay's job because
    // a pointerdown on empty space doesn't always move focus.
    private readonly panelOverlay = createLibOverlay({
        panelClass: 'lib-select-overlay',
        matchTriggerWidth: 'exact',
        trapFocus: false,
        restoreFocus: false,
        initialFocus: 'none',
        onClosed: () => {
            const combobox = this.combobox();
            if (combobox?.expanded()) combobox.close();
        },
    });

    /**
     * The panel lives in the overlay container, outside the `ngCombobox`
     * element, so option clicks don't bubble to Aria's container-level click
     * handler — forward them explicitly.
     */
    protected onPanelClick(event: MouseEvent): void {
        this.combobox()?._pattern.onClick(event as PointerEvent);
    }

    /**
     * Keep focus on the trigger while pressing options: the combobox pattern
     * closes on focusout, which would otherwise beat the click's selection.
     */
    protected onPanelPointerdown(event: PointerEvent): void {
        event.preventDefault();
    }

    protected onTriggerKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Escape' || this.isOpen()) return;
        // Collapsed select: Aria's combobox would swallow Escape (its manager
        // preventDefaults + stops propagation even with nothing to close),
        // starving a containing dialog. Consume it here and re-dispatch from
        // the host so ancestors — and only ancestors — still see it.
        event.stopPropagation();
        this.host.dispatchEvent(
            new KeyboardEvent('keydown', {
                key: event.key,
                code: event.code,
                keyCode: event.keyCode,
                bubbles: true,
                cancelable: true,
            } as KeyboardEventInit),
        );
    }

    protected onFocus(focused: boolean): void {
        this._focused.set(focused);
    }

    protected onBlur(): void {
        this.markTouched();
        // The form-field's focused state follows the trigger. Closing/selecting
        // keeps focus on the trigger, so the highlight stays correct.
        this._focused.set(false);
    }

    protected onValuesChange(values: unknown[]): void {
        // Empty emissions come from the listbox stripping a value that matches
        // no (yet-rendered) option — a single-select readonly combobox has no
        // user gesture that deselects, so they're never a real "cleared".
        if (values.length === 0) return;
        const v = values[0];
        // Echo guard: the [values] binding re-supplies the current value with
        // a fresh array identity whenever the option set changes — only a
        // genuinely different selection should propagate outward.
        if (v === this._value()) return;
        this._value.set(v);
        this.onChange(v); // CVA (form usage)
        this.valueChange.emit(v); // [(value)] (non-form)
        this.selectionChange.emit({ value: v }); // $event.value
        this.markTouched();
    }

    private markTouched(): void {
        if (!this._touched()) {
            this._touched.set(true);
            this.onTouched();
        }
        this.tick.update(v => v + 1); // refresh errorState after touch
    }
}

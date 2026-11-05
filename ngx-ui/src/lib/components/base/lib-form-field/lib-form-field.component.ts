import {
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    ViewEncapsulation,
    afterNextRender,
    computed,
    contentChild,
    contentChildren,
    effect,
    inject,
    input,
    signal,
    viewChild,
} from '@angular/core';
import { LIB_OVERLAY_ORIGIN, type LibOverlayOrigin } from '../../../overlay/lib-overlay-origin';
import { LIB_FORM_FIELD_CONTROL, NATIVE_ALWAYS_FILLED_INPUT_TYPES } from './lib-form-field-control';
import { LibHintComponent, LibErrorComponent, LibLabelComponent } from './lib-form-field-parts';

/**
 * Outlined form field — floating label, focus ring, error subscript,
 * prefix/suffix slots. Composes with {@link LibInputDirective} (or lib-select)
 * via the {@link LIB_FORM_FIELD_CONTROL} token.
 *
 * @example
 * ```html
 * <lib-form-field>
 *   <lib-label>Email</lib-label>
 *   <input libInput type="email" [formControl]="email" />
 *   <lib-hint>We never share it</lib-hint>
 *   <lib-error>Enter a valid email</lib-error>
 * </lib-form-field>
 * ```
 */
@Component({
    selector: 'lib-form-field',
    standalone: true,
    exportAs: 'libFormField',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: LIB_OVERLAY_ORIGIN, useExisting: LibFormFieldComponent }],
    template: `
        <div #box class="lib-form-field__box" (click)="focusControl()">
            <ng-content select="[libPrefix]" />
            <div class="lib-form-field__infix">
                <label class="lib-form-field__label" [attr.for]="control()?.controlId">
                    <ng-content select="lib-label" />
                    @if (control()?.required()) {
                        <span class="lib-form-field__required" aria-hidden="true">*</span>
                    }
                </label>
                <ng-content />
            </div>
            <ng-content select="[libSuffix]" />
        </div>
        <div class="lib-form-field__subscript">
            @if (control()?.errorState()) {
                <ng-content select="lib-error" />
            } @else {
                <ng-content select="lib-hint" />
            }
        </div>
    `,
    styleUrl: './lib-form-field.component.scss',
    host: {
        class: 'lib-form-field',
        '[class.lib-form-field--no-subscript]': '!reserveSubscript()',
        '[class.lib-form-field--no-label]': '!label()',
        '[class.lib-form-field--textarea]': 'isTextarea()',
        '[class.lib-form-field--floating]': 'shouldFloat()',
        '[class.lib-form-field--focused]': 'control()?.focused() || adoptedFocused()',
        '[class.lib-form-field--invalid]': 'control()?.errorState()',
        '[class.lib-form-field--disabled]': 'control()?.disabled()',
    },
})
export class LibFormFieldComponent implements LibOverlayOrigin {
    /**
     * Reserve subscript space even when empty (prevents layout shift when an
     * error appears). Set `false` on fields that can never show a hint or
     * error — a popup's search box, say — where the reserved strip is just a
     * dead ~21px band under the control.
     */
    readonly reserveSubscript = input(true);

    private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');

    protected readonly control = contentChild(LIB_FORM_FIELD_CONTROL);
    /**
     * Label-less usage (placeholder-only fields, e.g. a search/command bar):
     * without this the resting-state placeholder-hiding rule (which exists so
     * the placeholder and the resting label don't overlap) makes the
     * placeholder — the field's only affordance — permanently invisible.
     */
    protected readonly label = contentChild(LibLabelComponent);
    private readonly hints = contentChildren(LibHintComponent);
    private readonly errors = contentChildren(LibErrorComponent);

    /**
     * Multi-line fields need their own box/label geometry — a top-aligned box
     * and a label that floats out of the FIRST line rather than up from the
     * box's center. Derived from the control's `controlType` so a consumer
     * never has to remember a modifier class; see the textarea section of the
     * stylesheet for what the class drives.
     */
    protected readonly isTextarea = computed(
        () => this.control()?.controlType === 'textarea' || this.adoptedTextarea(),
    );

    protected readonly shouldFloat = computed(() => {
        const c = this.control();
        if (c) return c.focused() || !c.empty() || !!c.alwaysFloats?.();
        // Adopted bare control — see adoptNativeControl below.
        return this.adoptedFocused() || this.adoptedFilled();
    });

    /**
     * State for a native input/textarea used WITHOUT the libInput directive.
     *
     * Forgetting `libInput` used to fail in the worst possible way: silently and
     * visually. No control registers, so shouldFloat is permanently false and
     * the label never leaves its resting position, while the placeholder-hiding
     * rule — which keys off the `lib-input` class the directive adds — never
     * applies either. The result is a label sitting on top of a placeholder,
     * which reads as a broken component rather than a missing attribute.
     *
     * Rather than require every consumer to remember, the field adopts a bare
     * control: it adds the class the CSS expects and tracks focus and emptiness
     * itself. `libInput` remains the better path — it also wires validation
     * state, aria-describedby and disabled — so a dev-mode warning points at it.
     */
    // protected, not private: the host binding reads it from the template context.
    protected readonly adoptedFocused = signal(false);
    protected readonly adoptedFilled = signal(false);
    protected readonly adoptedTextarea = signal(false);

    constructor() {
        afterNextRender(() => this.adoptNativeControl());

        // Keep the control's aria-describedby in sync with projected hints/errors.
        effect(() => {
            const c = this.control();
            if (!c) return;
            const ids = [
                ...this.errors().map(e => e.id()),
                ...this.hints().map(h => h.id()),
            ];
            c.setDescribedByIds(ids);
        });
    }

    private adoptNativeControl(): void {
        if (this.control()) return;
        const host = this.hostRef.nativeElement;
        const native = host.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
            'input:not([type=checkbox]):not([type=radio]), textarea, select',
        );
        if (!native) return;

        if (ngDevMode) {
            console.warn(
                '[lib-form-field] found a native control without the libInput directive. ' +
                    'Adopting it so the label and placeholder do not overlap, but add `libInput` ' +
                    'to also get validation state, disabled handling and aria-describedby.',
                native,
            );
        }

        // The class the existing stylesheet keys off, so the resting-state
        // placeholder rule and the input typography both apply.
        native.classList.add('lib-input');
        // Same reason: the multi-line geometry keys off the control's type,
        // which an adopted control never reports through the token.
        this.adoptedTextarea.set(native instanceof HTMLTextAreaElement);

        // A select always shows an option, and a date-like input always shows
        // the browser's own mm/dd/yyyy — neither is ever visually empty.
        const sync = (): void =>
            this.adoptedFilled.set(
                native instanceof HTMLSelectElement ||
                    (native instanceof HTMLInputElement &&
                        NATIVE_ALWAYS_FILLED_INPUT_TYPES.has(native.type)) ||
                    native.value !== '',
            );
        native.addEventListener('focus', () => this.adoptedFocused.set(true));
        native.addEventListener('blur', () => {
            this.adoptedFocused.set(false);
            sync();
        });
        native.addEventListener('input', sync);
        native.addEventListener('change', sync);
        // Programmatic values (ngModel writing an initial value) land before
        // any event fires, so read once now rather than waiting for a keystroke.
        sync();
    }

    /**
     * The outlined box. Panels opened by a projected control (lib-select,
     * lib-autocomplete, lib-datepicker) anchor here via
     * {@link LIB_OVERLAY_ORIGIN}, so they sit flush with the visible border
     * instead of inset by the box padding and any prefix.
     */
    overlayOrigin(): HTMLElement {
        return this.box().nativeElement;
    }

    protected focusControl(): void {
        this.control()?.focus();
    }
}

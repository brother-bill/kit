import {
    ChangeDetectionStrategy,
    Component,
    ViewEncapsulation,
    computed,
    contentChild,
    contentChildren,
    effect,
    input,
} from '@angular/core';
import { LIB_FORM_FIELD_CONTROL } from './lib-form-field-control';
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
    template: `
        <div class="lib-form-field__box" (click)="focusControl()">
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
        '[class.lib-form-field--floating]': 'shouldFloat()',
        '[class.lib-form-field--focused]': 'control()?.focused()',
        '[class.lib-form-field--invalid]': 'control()?.errorState()',
        '[class.lib-form-field--disabled]': 'control()?.disabled()',
    },
})
export class LibFormFieldComponent {
    /**
     * Reserve subscript space even when empty (prevents layout shift when an
     * error appears). Set `false` on fields that can never show a hint or
     * error — a popup's search box, say — where the reserved strip is just a
     * dead ~21px band under the control.
     */
    readonly reserveSubscript = input(true);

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

    protected readonly shouldFloat = computed(() => {
        const c = this.control();
        return !!c && (c.focused() || !c.empty());
    });

    constructor() {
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

    protected focusControl(): void {
        this.control()?.focus();
    }
}

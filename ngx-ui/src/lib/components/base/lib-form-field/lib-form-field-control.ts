import { InjectionToken, type Signal } from '@angular/core';

/**
 * Contract a form control (e.g. {@link LibInputDirective}, lib-select) provides
 * so {@link LibFormFieldComponent} can render its chrome — floating label, focus
 * ring, error subscript, accessible wiring — without knowing the concrete control.
 *
 * Signal-based and composition-first: controls expose reactive state and the
 * form-field derives everything from it. Avoids a base class / inheritance.
 */
export interface LibFormFieldControl {
    /** Stable id for the control element; the label's `for` points at this. */
    readonly controlId: string;
    /** True while the control has DOM focus. */
    readonly focused: Signal<boolean>;
    /** True when the control has no value (drives the floating label). */
    readonly empty: Signal<boolean>;
    /**
     * True when the control paints its own text even with no value, so a
     * resting label would sit on top of it — see
     * {@link NATIVE_ALWAYS_FILLED_INPUT_TYPES}. Optional: a control that never
     * does that (lib-select, a plain text input) leaves it out and floats on
     * focus/value alone.
     */
    readonly alwaysFloats?: Signal<boolean>;
    /** True when the control is disabled. */
    readonly disabled: Signal<boolean>;
    /** True when the control is required (drives the required indicator). */
    readonly required: Signal<boolean>;
    /** True when the control should display as errored (invalid + touched/submitted). */
    readonly errorState: Signal<boolean>;
    /** ARIA role of the control, for label association heuristics. */
    readonly controlType: 'input' | 'textarea' | 'select';
    /** Called by the form-field to wire `aria-describedby` (hint + error ids). */
    setDescribedByIds(ids: string[]): void;
    /** Focus the underlying control (used when the user clicks the field chrome). */
    focus(): void;
}

/**
 * Native input types whose empty state is not blank: the browser draws its own
 * segment placeholder (`mm/dd/yyyy`, `--:-- --`, `-------- ----`) in the text
 * box and ignores the `placeholder` attribute. A resting label sits on exactly
 * that text, so the form field floats the label for these from the start —
 * what Material's `matInput` did for the same list before the lib replaced it.
 */
export const NATIVE_ALWAYS_FILLED_INPUT_TYPES: ReadonlySet<string> = new Set([
    'date',
    'datetime-local',
    'month',
    'time',
    'week',
]);

export const LIB_FORM_FIELD_CONTROL = new InjectionToken<LibFormFieldControl>(
    'LIB_FORM_FIELD_CONTROL',
);

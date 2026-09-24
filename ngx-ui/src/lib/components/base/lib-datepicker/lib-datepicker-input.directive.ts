import { Directive, ElementRef, effect, inject, input } from '@angular/core';
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from '@angular/forms';
import { LIB_OVERLAY_ORIGIN } from '../../../overlay/lib-overlay-origin';
import type { LibDatepickerComponent } from './lib-datepicker.component';
import { formatDate, parseDate } from './date-format';

/**
 * Value accessor for a `lib-datepicker` text input. Holds a `Date | null`,
 * formats it for display, parses typed input, and is driven by the calendar popup.
 *
 * Provides `NG_VALUE_ACCESSOR` (overrides the native input's default accessor),
 * so `formControlName`/`ngModel` bind to a `Date`. Designed to sit alongside
 * `libInput`, which supplies the form-field's focus/empty/error chrome.
 *
 * @example
 * ```html
 * <input libInput [libDatepicker]="picker" formControlName="date" />
 * <lib-datepicker #picker />
 * ```
 */
@Directive({
    selector: 'input[libDatepicker]',
    standalone: true,
    exportAs: 'libDatepickerInput',
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: LibDatepickerInputDirective, multi: true },
    ],
    host: {
        '(input)': 'onInput()',
        '(blur)': 'onTouched()',
        '(keydown.alt.arrowDown)': 'openPanel($event)',
    },
})
export class LibDatepickerInputDirective implements ControlValueAccessor {
    /** Public so the popup can anchor its overlay to the input element. */
    readonly elementRef = inject(ElementRef<HTMLInputElement>);
    private readonly formFieldOrigin = inject(LIB_OVERLAY_ORIGIN, { optional: true });

    /** The popup this input drives (from `[libDatepicker]="picker"`). */
    readonly datepicker = input<LibDatepickerComponent | null>(null, { alias: 'libDatepicker' });

    private value: Date | null = null;
    private onChange: (value: Date | null) => void = () => {
        // no-op until registerOnChange
    };
    /** Public so the popup can mark the control touched after a pick. */
    onTouched: () => void = () => {
        // no-op until registerOnTouched
    };

    constructor() {
        // Register with the popup once its reference resolves (declarative
        // signal alternative to an @Input setter side effect).
        effect(() => this.datepicker()?.registerInput(this));
    }

    /**
     * The containing form field's outlined box, which the popup anchors to
     * instead of the inset input so the calendar lines up with the visible
     * border. Null when the input is used bare.
     */
    formFieldBox(): HTMLElement | null {
        return this.formFieldOrigin?.overlayOrigin() ?? null;
    }

    /** Current model value, read by the popup to seed the calendar. */
    getValue(): Date | null {
        return this.value;
    }

    /** Called by the popup when a calendar day is chosen. */
    selectDate(date: Date): void {
        this.value = date;
        this.elementRef.nativeElement.value = formatDate(date);
        this.onChange(date);
        this.onTouched();
    }

    focus(): void {
        this.elementRef.nativeElement.focus();
    }

    // --- ControlValueAccessor ---
    writeValue(value: Date | null): void {
        this.value = value;
        this.elementRef.nativeElement.value = formatDate(value);
    }
    registerOnChange(fn: (value: Date | null) => void): void {
        this.onChange = fn;
    }
    registerOnTouched(fn: () => void): void {
        this.onTouched = fn;
    }
    setDisabledState(isDisabled: boolean): void {
        this.elementRef.nativeElement.disabled = isDisabled;
    }

    protected onInput(): void {
        const parsed = parseDate(this.elementRef.nativeElement.value);
        this.value = parsed;
        this.onChange(parsed);
    }

    protected openPanel(event: Event): void {
        event.preventDefault();
        this.datepicker()?.open();
    }
}

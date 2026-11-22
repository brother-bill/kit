import {
    ChangeDetectionStrategy,
    Component,
    type ElementRef,
    Renderer2,
    ViewEncapsulation,
    afterRenderEffect,
    booleanAttribute,
    computed,
    inject,
    input,
    linkedSignal,
    model,
    numberAttribute,
    signal,
    viewChild,
} from '@angular/core';
import { hasModifierKey } from '@angular/cdk/keycodes';
import { LibGameButtonDirective } from '../lib-game-button/lib-game-button.directive';

let nextId = 0;

/** The bounds a value text is built from. */
export interface LibGameStepperBounds {
    readonly min: number;
    /** `null`: no upper bound. */
    readonly max: number | null;
}

/**
 * What a screen reader says for the value (`aria-valuetext`): a function of
 * the value and the bounds (`(n, { max }) => t('qty', { count: n, max })`),
 * or a template string whose `{value}`, `{min}` and `{max}` are filled in
 * (`'{value} of {max}'`).
 */
export type LibGameStepperValueText = string | ((value: number, bounds: LibGameStepperBounds) => string);

/** A typed entry the stepper had to change on Enter or blur, and why. */
export interface LibGameStepperCorrection extends LibGameStepperBounds {
    /** `invalid`: not a whole number; `below` / `above`: outside the bounds. */
    readonly reason: 'invalid' | 'below' | 'above';
    /** What the player typed. */
    readonly entered: string;
    /** What the value is now. */
    readonly value: number;
}

/** The English correction line; an app with i18n passes its own `correctionText`. */
export function libGameStepperCorrectionText(correction: LibGameStepperCorrection): string {
    switch (correction.reason) {
        case 'invalid':
            return `Not a number. Kept ${correction.value}.`;
        case 'below':
            return `The lowest is ${correction.min}. Set to ${correction.value}.`;
        case 'above':
            return `The highest is ${correction.max}. Set to ${correction.value}.`;
    }
}

/**
 * Attributes the stepper owns on its spinbutton: `spinbuttonAttrs` never
 * overwrites them, so a consumer cannot break the semantics by accident.
 */
const OWNED_ATTRIBUTES: ReadonlySet<string> = new Set([
    'id',
    'class',
    'role',
    'tabindex',
    'type',
    'value',
    'inputmode',
    'aria-label',
    'aria-valuenow',
    'aria-valuemin',
    'aria-valuemax',
    'aria-valuetext',
    'aria-describedby',
]);

/** A whole number, optionally signed (an ASCII or a typographic minus). */
const WHOLE_NUMBER = /^[-−]?\d+$/;

/**
 * A game quantity / number stepper: a minus and a plus (`libGameBtn`)
 * around a value with `role="spinbutton"`. A bag's "how many", a stake, a
 * price.
 *
 * - **Keys on the value** (the APG spinbutton): Up/Down by `step`,
 *   PageUp/PageDown by `bigStep`, Home/End to `min`/`max` (End does nothing
 *   without a `max`). Each is consumed, so an enclosing screen's own
 *   PageUp/Home does not also run. Left/Right, Enter and everything else
 *   bubble, so a host can walk focus sideways or act on Enter.
 * - **The minus and plus** step by `step` and never go `disabled`: at an end
 *   they say `aria-disabled="true"` and do nothing, because a disabled
 *   button drops the focus it holds. They are in the tab order, so a pad's
 *   focus walk reaches them.
 * - **`editable`**: the value is a native `<input inputmode="numeric"
 *   role="spinbutton">` that takes typed digits. The entry is read on Enter
 *   or blur (and before a key or a button steps from it): a whole number in
 *   range becomes the value; anything else is corrected (clamped to the
 *   nearest end, or the value kept) and the correction is written to a
 *   visible line the field names with `aria-describedby`, which is also a
 *   polite live region, so the change is said out loud, never made
 *   silently. The line clears when the player types or steps again. Its
 *   words are `correctionText` (English by default).
 * - **`value`** is a model (`[(value)]`); `min` defaults to 0, `max` to none.
 *   A step never leaves the bounds.
 * - **Names**: `label` names the spinbutton (and the group around it);
 *   `decreaseLabel` / `increaseLabel` name the buttons (English defaults).
 *   `valueText` sets `aria-valuetext` (see `LibGameStepperValueText`).
 * - **`spinbuttonAttrs`** puts the consumer's own attributes on the
 *   spinbutton element (`{ 'data-pmd-arrow-owner': '' }`; `true` is a bare
 *   attribute, `null`/`false` removes it). The attributes the stepper owns
 *   (`role`, `aria-value*`, `aria-label`, `id`, ...) are never overwritten.
 *
 * Focus is the game ring, drawn by the look (`game-stepper-component()`,
 * the same `--lib-game-ring-*` ring as `libGameBtn`); this component never
 * styles `:focus` itself. Sizes are in `em` and every target is at least
 * 24 CSS px (WCAG 2.5.8). It reads the game button's tokens for its edge
 * and the menu's for its text.
 *
 * @example
 * ```html
 * <lib-game-stepper
 *   [(value)]="qty"
 *   [min]="1"
 *   [max]="stack.qty"
 *   label="How many"
 *   valueText="{value} of {max}"
 *   [spinbuttonAttrs]="{ 'data-pmd-arrow-owner': '' }" />
 *
 * <lib-game-stepper [(value)]="price" [min]="1" [max]="9999" [bigStep]="100" editable label="Price" />
 * ```
 */
@Component({
    selector: 'lib-game-stepper',
    standalone: true,
    exportAs: 'libGameStepper',
    imports: [LibGameButtonDirective],
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <button
            type="button"
            libGameBtn
            variant="secondary"
            class="lib-game-stepper__step lib-game-stepper__step--decrease"
            [attr.aria-label]="decreaseLabel()"
            [attr.aria-controls]="valueId"
            [attr.aria-disabled]="atMin() ? 'true' : null"
            (click)="stepBy(-step())">
            <span aria-hidden="true">&minus;</span>
        </button>
        @if (editable()) {
            <input
                #valueEl
                class="lib-game-stepper__value lib-game-stepper__value--field"
                type="text"
                inputmode="numeric"
                autocomplete="off"
                role="spinbutton"
                [id]="valueId"
                [attr.aria-label]="label()"
                [attr.aria-valuenow]="value()"
                [attr.aria-valuemin]="min()"
                [attr.aria-valuemax]="max()"
                [attr.aria-valuetext]="ariaValueText()"
                [attr.aria-describedby]="noteId"
                [value]="draft()"
                (input)="onInput($event)"
                (keydown)="onKeydown($event)"
                (blur)="commit()" />
        } @else {
            <span
                #valueEl
                class="lib-game-stepper__value"
                role="spinbutton"
                tabindex="0"
                [id]="valueId"
                [attr.aria-label]="label()"
                [attr.aria-valuenow]="value()"
                [attr.aria-valuemin]="min()"
                [attr.aria-valuemax]="max()"
                [attr.aria-valuetext]="ariaValueText()"
                (keydown)="onKeydown($event)">
                {{ value() }}
            </span>
        }
        <button
            type="button"
            libGameBtn
            variant="secondary"
            class="lib-game-stepper__step lib-game-stepper__step--increase"
            [attr.aria-label]="increaseLabel()"
            [attr.aria-controls]="valueId"
            [attr.aria-disabled]="atMax() ? 'true' : null"
            (click)="stepBy(step())">
            <span aria-hidden="true">+</span>
        </button>
        @if (editable()) {
            <span class="lib-game-stepper__note" role="status" [id]="noteId">{{ note() }}</span>
        }
    `,
    styles: `
        .lib-game-stepper {
            display: inline-flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 0.375em;
            color: inherit;
            font-family: inherit;
        }
        .lib-game-stepper .lib-game-stepper__step {
            box-sizing: border-box;
            /* A compact square, never under 24 CSS px (WCAG 2.5.8); on a
               coarse pointer the game button's own touch floor. */
            min-width: max(1.75em, 24px);
            min-height: max(1.75em, 24px);
            padding: 0.125em 0.375em;
            line-height: 1;
        }
        @media (pointer: coarse) {
            .lib-game-stepper .lib-game-stepper__step {
                min-width: max(1.75em, var(--lib-game-btn-touch-target, 44px));
                min-height: max(1.75em, var(--lib-game-btn-touch-target, 44px));
            }
        }
        .lib-game-stepper__value {
            box-sizing: border-box;
            /* Wide enough for a few digits, so the plus does not move as
               the number grows. */
            min-width: 3em;
            min-height: max(1.75em, 24px);
            padding: 0.125em 0.25em;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            text-align: center;
            font-variant-numeric: tabular-nums;
            line-height: 1.2;
            border-radius: var(--lib-game-btn-radius, 0);
            cursor: default;
        }
        .lib-game-stepper__value--field {
            width: 4em;
            margin: 0;
            font: inherit;
            color: inherit;
            background: var(--lib-game-btn-bg, transparent);
            border: var(--lib-game-btn-border-width, 2px) solid var(--lib-game-btn-border-color, currentColor);
            cursor: text;
        }
        .lib-game-stepper__note {
            flex-basis: 100%;
            font-size: 0.875em;
        }
        @media (forced-colors: active) {
            .lib-game-stepper__value--field {
                border-color: CanvasText;
            }
        }
    `,
    host: {
        class: 'lib-game-stepper',
        role: 'group',
        '[attr.aria-label]': 'label()',
    },
})
export class LibGameStepperComponent {
    private readonly renderer = inject(Renderer2);

    /** The number. Two-way: `[(value)]`. */
    readonly value = model(0);
    /** The lowest value. */
    readonly min = input(0, { transform: numberAttribute });
    /** The highest value; `null` (the default) for none. */
    readonly max = input<number | null, unknown>(null, {
        transform: (v: unknown) => (v === null || v === undefined || v === '' ? null : numberAttribute(v)),
    });
    /** Up/Down and the buttons. */
    readonly step = input(1, { transform: numberAttribute });
    /** PageUp/PageDown. */
    readonly bigStep = input(10, { transform: numberAttribute });
    /** `aria-valuetext`: a function, or a `{value}` / `{min}` / `{max}` template. Unset, the number is read. */
    readonly valueText = input<LibGameStepperValueText | null>(null);
    /** Names the spinbutton and the group around it. */
    readonly label = input<string | null>(null);
    /** The value is a field that takes typed digits (see the class doc). */
    readonly editable = input(false, { transform: booleanAttribute });
    /** The minus button's name. */
    readonly decreaseLabel = input('Decrease');
    /** The plus button's name. */
    readonly increaseLabel = input('Increase');
    /** The words of an `editable` correction (English by default). */
    readonly correctionText = input<(correction: LibGameStepperCorrection) => string>(libGameStepperCorrectionText);
    /** The consumer's own attributes on the spinbutton element (see the class doc). */
    readonly spinbuttonAttrs = input<Readonly<Record<string, string | boolean | null>>>({});

    protected readonly valueId = `lib-game-stepper-${nextId++}`;
    protected readonly noteId = `${this.valueId}-note`;

    /** What the field shows: the value, or what the player is typing. */
    protected readonly draft = linkedSignal(() => String(this.value()));
    /** The last correction, said out loud and shown under the field. */
    protected readonly note = signal('');

    protected readonly atMin = computed(() => this.value() <= this.min());
    protected readonly atMax = computed(() => {
        const max = this.max();
        return max !== null && this.value() >= max;
    });

    protected readonly ariaValueText = computed(() => {
        const text = this.valueText();
        if (text === null) return null;
        const bounds: LibGameStepperBounds = { min: this.min(), max: this.max() };
        if (typeof text === 'function') return text(this.value(), bounds);
        const fill: Record<string, string> = {
            value: String(this.value()),
            min: String(bounds.min),
            max: bounds.max === null ? '' : String(bounds.max),
        };
        return text.replace(/\{(value|min|max)\}/g, (_, name: string) => fill[name] ?? '');
    });

    private readonly valueEl = viewChild.required<ElementRef<HTMLElement>>('valueEl');
    /** A draft the player has typed and not yet committed. */
    private dirty = false;

    constructor() {
        let applied: { element: HTMLElement; names: string[] } | null = null;
        afterRenderEffect({
            write: () => {
                const element = this.valueEl().nativeElement;
                const attrs = this.spinbuttonAttrs();
                if (applied?.element === element) {
                    for (const name of applied.names) {
                        if (!(name in attrs)) this.renderer.removeAttribute(element, name);
                    }
                }
                const names: string[] = [];
                for (const [name, attrValue] of Object.entries(attrs)) {
                    if (OWNED_ATTRIBUTES.has(name.toLowerCase())) continue;
                    names.push(name);
                    if (attrValue === null || attrValue === false) this.renderer.removeAttribute(element, name);
                    else this.renderer.setAttribute(element, name, attrValue === true ? '' : attrValue);
                }
                applied = { element, names };
            },
        });
    }

    /** Focus the spinbutton (the number or the field). */
    focus(options?: FocusOptions): void {
        this.valueEl().nativeElement.focus(options);
    }

    /** Step by `delta` from the current value (a pending typed entry first), within the bounds. */
    stepBy(delta: number): void {
        this.commitDraft();
        this.note.set('');
        this.value.set(this.clamp(this.value() + delta));
    }

    /**
     * Read the typed entry (an `editable` stepper; Enter and blur call it):
     * a whole number in range becomes the value, anything else is corrected
     * and the correction is announced.
     */
    commit(): void {
        this.commitDraft();
    }

    protected onInput(event: Event): void {
        this.draft.set((event.target as HTMLInputElement).value);
        this.dirty = true;
        this.note.set('');
    }

    protected onKeydown(event: KeyboardEvent): void {
        if (hasModifierKey(event)) return;
        switch (event.key) {
            case 'ArrowUp':
                this.stepBy(this.step());
                break;
            case 'ArrowDown':
                this.stepBy(-this.step());
                break;
            case 'PageUp':
                this.stepBy(this.bigStep());
                break;
            case 'PageDown':
                this.stepBy(-this.bigStep());
                break;
            case 'Home':
                this.commitDraft();
                this.note.set('');
                this.value.set(this.min());
                break;
            case 'End': {
                const max = this.max();
                if (max === null) return;
                this.commitDraft();
                this.note.set('');
                this.value.set(max);
                break;
            }
            case 'Enter':
                // Committed, then left to bubble: the host may act on Enter
                // (move that many), and a form may submit.
                if (this.editable()) this.commitDraft();
                return;
            default:
                return;
        }
        event.preventDefault();
        event.stopPropagation();
    }

    private commitDraft(): void {
        if (!this.editable() || !this.dirty) return;
        this.dirty = false;
        const entered = this.draft();
        const text = entered.trim();
        const min = this.min();
        const max = this.max();
        let correction: LibGameStepperCorrection['reason'] | null = null;
        let next = this.value();
        if (!WHOLE_NUMBER.test(text)) {
            correction = 'invalid';
        } else {
            const typed = Number(text.replace('−', '-'));
            if (typed < min) {
                correction = 'below';
                next = min;
            } else if (max !== null && typed > max) {
                correction = 'above';
                next = max;
            } else {
                next = typed;
            }
        }
        this.value.set(next);
        // The field shows the value again, even when it did not change
        // ("05" reads 5; a rejected entry reads the kept value).
        this.draft.set(String(next));
        this.note.set(
            correction === null ? '' : this.correctionText()({ reason: correction, entered, value: next, min, max }),
        );
    }

    private clamp(value: number): number {
        const max = this.max();
        const low = Math.max(this.min(), value);
        return max === null ? low : Math.min(max, low);
    }
}

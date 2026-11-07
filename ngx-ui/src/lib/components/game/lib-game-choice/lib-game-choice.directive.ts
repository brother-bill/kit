import { Directive, ElementRef, inject } from '@angular/core';
import { isActivationKey } from '../../../a11y/lib-key-activation';

/**
 * A game choice ROW: the `<label>` around one `libGameCheckbox` or
 * `libGameRadio` and its words, a settings toggle or one option of a group.
 *
 * The label is the hit area, so a tap anywhere on the row (the words, the
 * state text, the space between) toggles the box, natively. The row is at
 * least `--lib-game-choice-min-height` tall (default 44px, WCAG 2.5.5) and
 * draws the game focus ring around itself while its input has focus, in
 * place of a ring squeezed inside a 20px box; hover is a light wash. Its
 * look is `_game-choice.scss`, driven by `--lib-game-choice-*` tokens.
 *
 * Everything else stays native: the label names the input, Space toggles a
 * checkbox, the arrow keys move a radio group's choice, a form reads
 * `checked`. Lay a radio group out as you like (an even grid of rows is
 * the usual one) under one `role="radiogroup"` with its own label.
 *
 * @example
 * ```html
 * <label libGameChoice>
 *     <input type="checkbox" libGameCheckbox [checked]="muted()" (change)="toggleMute()" />
 *     Mute music
 * </label>
 *
 * <div role="radiogroup" aria-labelledby="speed-label">
 *     <span id="speed-label">Text speed</span>
 *     @for (speed of speeds; track speed) {
 *         <label libGameChoice>
 *             <input type="radio" libGameRadio name="speed" [value]="speed" [checked]="speed === current()" (change)="pick(speed)" />
 *             {{ speed }}
 *         </label>
 *     }
 * </div>
 * ```
 */
@Directive({
    selector: 'label[libGameChoice]',
    standalone: true,
    host: { class: 'lib-game-choice' },
})
export class LibGameChoiceDirective {}

/**
 * Shared by the two inputs: Enter presses the control too. A checkbox or
 * radio ignores Enter natively (outside a form it does nothing), while every
 * button in a game screen answers it, so a keyboard player pressing Enter on
 * a toggle got nothing. Same rule as a button's Enter: on keydown, never on
 * auto-repeat, never as a shortcut, and never when a handler before this one
 * already took the key (`defaultPrevented`).
 */
function enterPresses(event: KeyboardEvent, input: HTMLInputElement): boolean {
    if (event.key !== 'Enter' || !isActivationKey(event) || event.repeat || event.defaultPrevented) return false;
    if (input.disabled) return false;
    event.preventDefault();
    return true;
}

/**
 * Game-style checkbox for a native `<input type="checkbox">`. Inside a
 * `libGameChoice` row it is drawn larger than the browser's box
 * (`--lib-game-choice-box-size`, default 1.5em of the row's text) and the
 * row carries the focus ring; on its own it keeps the ring itself.
 *
 * Keyboard: Space (native) and Enter toggle it. A gamepad's confirm button
 * reaches it as a `click()` on the focused element, which is what a game's
 * pad focus walk sends.
 */
@Directive({
    selector: 'input[type=checkbox][libGameCheckbox]',
    standalone: true,
    host: {
        class: 'lib-game-checkbox',
        '[class.lib-game-choice__input]': 'inRow',
        '(keydown)': 'onKeydown($event)',
    },
})
export class LibGameCheckboxDirective {
    private readonly host = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    /** Inside a `libGameChoice` row, which then draws the focus ring for it. */
    protected readonly inRow = inject(LibGameChoiceDirective, { optional: true }) !== null;

    protected onKeydown(event: KeyboardEvent): void {
        if (enterPresses(event, this.host)) this.host.click();
    }
}

/**
 * Game-style radio for a native `<input type="radio">`: a round box whose
 * checked state is a filled dot (shape, not color alone). Inside a
 * `libGameChoice` row it is drawn at `--lib-game-choice-box-size` and the row
 * carries the focus ring.
 *
 * Keyboard: the arrow keys move the choice within its `name` group (native),
 * Space checks the focused one (native) and so does Enter. A gamepad's
 * confirm button reaches it as a `click()`.
 */
@Directive({
    selector: 'input[type=radio][libGameRadio]',
    standalone: true,
    host: {
        class: 'lib-game-radio',
        '[class.lib-game-choice__input]': 'inRow',
        '(keydown)': 'onKeydown($event)',
    },
})
export class LibGameRadioDirective {
    private readonly host = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    /** Inside a `libGameChoice` row, which then draws the focus ring for it. */
    protected readonly inRow = inject(LibGameChoiceDirective, { optional: true }) !== null;

    protected onKeydown(event: KeyboardEvent): void {
        // A checked radio is already the choice: Enter on it does nothing.
        if (enterPresses(event, this.host) && !this.host.checked) this.host.click();
    }
}

/** The three, for one `imports` entry. */
export const LIB_GAME_CHOICE = [LibGameChoiceDirective, LibGameCheckboxDirective, LibGameRadioDirective] as const;
